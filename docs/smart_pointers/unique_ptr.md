# Build `unique_ptr` from Scratch

`std::unique_ptr<T>` owns an object **alone**. When the `unique_ptr` dies, the object dies
with it. In this guide you'll write one, `mini::unique_ptr`, in nine small steps. Each step
fixes one problem the previous version had.

## 0. The Goal

By the end, this code should compile and behave exactly as the comments say:

```cpp
#include "unique_ptr.hpp"

struct widget {
    int id;
    explicit widget(int i) : id(i) {}
    void draw() const;
};

void demo() {
    auto p = mini::make_unique<widget>(42);   // allocate and take ownership
    p->draw();                                // use it like a pointer
    auto q = std::move(p);                    // hand ownership to q; p becomes empty
    // auto r = q;                            // must NOT compile: two owners
    if (!p) { /* p is empty now */ }
}                                             // q's destructor deletes the widget, once
```

---

## Step 1. Own a Pointer, Delete It in the Destructor

The core of RAII: take the pointer in the constructor, `delete` it in the destructor.

```cpp
template <class T>
class unique_ptr {
public:
    unique_ptr() = default;                  // empty: owns nothing
    explicit unique_ptr(T* p) : ptr_(p) {}   // take ownership of p
    ~unique_ptr() { delete ptr_; }           // delete nullptr is a harmless no-op

private:
    T* ptr_ = nullptr;
};
```

```cpp
void render() {
    unique_ptr<widget> w{new widget{1}};
    if (bad()) return;                       // no leak: ~unique_ptr runs
}                                            // no leak: ~unique_ptr runs
```

!!! question "Why is the constructor `explicit`?"
    Without it, any `T*` would silently convert to an owning `unique_ptr`:

    ```cpp
    void consume(unique_ptr<widget> w);
    widget local{1};
    consume(&local);   // would compile, then delete a stack object!
    ```

    With `explicit`, taking ownership has to be written out where everyone can see it.

That fixes leaks. But version 1 has a nasty bug hiding in code the compiler wrote for us.

---

## Step 2. Forbid Copying

We never declared a copy constructor, so the compiler generated one, and it **copies the
pointer**. Now two objects both think they own the widget:

```cpp
{
    unique_ptr<widget> a{new widget{1}};
    unique_ptr<widget> b = a;   // compiler-generated copy: b.ptr_ == a.ptr_
}                               // ~b deletes the widget, then ~a deletes it AGAIN
```

--8<-- "snippets/smart_pointers/copy_problem.svg"

The fix is to **delete** the copy operations, so the mistake can't compile:

```cpp
--8<-- "snippets/smart_pointers/unique_ptr.hpp:no_copy"
```

```text
error: call to deleted constructor of 'mini::unique_ptr<widget>'
    unique_ptr<widget> b = a;
                       ^   ~
```

This is the defining property: **the type system enforces a single owner.**

---

## Step 3. `release()` and `reset()`: the Two Ownership Primitives

Before we can move ownership around, we need two basic operations:

* **`release()`** gives up ownership *without deleting*, and hands back the raw pointer.
  The caller is now responsible for it.
* **`reset(p)`** deletes the current object (if any) and takes ownership of `p` instead.

```cpp
// Give up ownership without deleting: the caller is now responsible.
[[nodiscard]] T* release() noexcept {
    return std::exchange(ptr_, nullptr);
}

// Delete the current object (if any) and own p instead.
void reset(T* p = nullptr) noexcept {
    T* old = std::exchange(ptr_, p);  // 1. install the new pointer first,
    delete old;                       // 2. then delete the old object
}

void swap(unique_ptr& other) noexcept {
    std::swap(ptr_, other.ptr_);
}
```

`std::exchange(ptr_, p)` stores `p` into `ptr_` and returns the old value, all in one
expression.

!!! warning "Why does `reset` install the new pointer *before* deleting the old one?"
    Deleting runs the object's destructor, and that destructor might reach back into *this*
    `unique_ptr`. (Think of a node whose destructor walks a structure that includes its
    owner.) If we deleted first, that code would see `ptr_` still pointing at a
    half-destroyed object. Updating first means the `unique_ptr` is always in a valid state.
    `std::unique_ptr::reset` is specified to work this way.

`release()` is marked `[[nodiscard]]`, because ignoring its return value is a guaranteed leak:

```cpp
p.release();               // warning: ignoring return value... (and the widget leaks)
widget* raw = p.release(); // OK: you've taken responsibility
delete raw;
```

---

## Step 4. Moving: Transfer Ownership

Copying is banned, but we still want to *hand over* ownership: return a `unique_ptr` from a
factory, store it in a `std::vector`, pass it to a function that keeps it. That's exactly what
a **move** means: the source gives its pointer to the destination and is left empty.

--8<-- "snippets/smart_pointers/move_transfer.svg"

With `release()` and `reset()`, the move operations are one line each:

```cpp
unique_ptr(unique_ptr&& other) noexcept : ptr_(other.release()) {}

unique_ptr& operator=(unique_ptr&& other) noexcept {
    reset(other.release());           // safe even for p = std::move(p)
    return *this;
}

unique_ptr& operator=(std::nullptr_t) noexcept {   // p = nullptr; means p.reset();
    reset();
    return *this;
}
```

Read `reset(other.release())` from the inside out:

1. `other.release()`: `other` lets go and becomes empty.
2. `reset(...)`: we delete whatever **we** owned before and take the new pointer.

!!! note "Self-move is safe for free"
    In `p = std::move(p)`, `other` *is* `*this`. `release()` sets `ptr_` to null and returns
    the pointer, then `reset()` installs that same pointer again, and its old value (null)
    needs no deleting. Nothing is lost and nothing is deleted.

The move operations are `noexcept`: they only copy pointers. This matters because
`std::vector` will only *move* its elements when it grows if the move constructor is
`noexcept`. Otherwise it falls back to copying, which `unique_ptr` doesn't allow.

```cpp
mini::unique_ptr<widget> make_widget(int id) {
    return mini::unique_ptr<widget>(new widget{id});    // moved (or elided) out
}

std::vector<mini::unique_ptr<widget>> widgets;
widgets.push_back(make_widget(1));                      // moved in
auto w = make_widget(2);
widgets.push_back(std::move(w));                        // explicit move; w is now empty
```

Try it: run these statements in any order, including the ones that go wrong.

<div class="cpp-widget" data-widget="unique-ownership"></div>

---

## Step 5. Make It Feel Like a Pointer

```cpp
T* get() const noexcept { return ptr_; }
T& operator*() const noexcept { return *ptr_; }
T* operator->() const noexcept { return ptr_; }
explicit operator bool() const noexcept { return ptr_ != nullptr; }
```

Three details are worth a closer look:

**`operator->` returns a raw pointer.** When you write `p->draw()`, the compiler calls
`p.operator->()`, gets a `widget*`, and then applies `->draw()` to *that*.

**The operators are `const` but return non-const `T&`.** A `const unique_ptr<widget>` is like
a `widget* const`: you can't make it point elsewhere, but the widget itself is still mutable.
For a read-only object, use `unique_ptr<const widget>`.

**`operator bool` is `explicit`.** It works in conditions, but not where an accidental
conversion to `bool` (and then to `int`) would compile nonsense:

```cpp
if (p) { /* ... */ }        // OK: a condition allows explicit bool conversion
bool ok = !p;               // OK
int n = p;                  // error, as it should be
auto x = p + 1;             // error, as it should be
```

!!! abstract "Checkpoint: a working `unique_ptr`"
    Steps 1–5 together give a complete, usable `unique_ptr<T>`. Its only limitation is that
    `delete` is written directly into the destructor and `reset()`, so it can only manage
    objects created with `new`. Step 6 removes that limitation.

---

## Step 6. Custom Deleters at Zero Cost

Our `unique_ptr` always frees with `delete`. That's wrong for many pointers:

| How you got the pointer | How you must free it |
| :--- | :--- |
| `new widget` | `delete p` |
| `new int[10]` | `delete[] p` |
| `std::fopen("log.txt", "w")` | `std::fclose(p)` |
| `std::malloc(100)` | `std::free(p)` |

So we make *how to free* replaceable. Instead of calling `delete` itself, the `unique_ptr`
stores a small object called a **deleter**, in a new member `del_`, and asks it to do the
freeing:

* `ptr_` is **what** to free.
* `del_` is **how** to free it.

A deleter is any object you can call like a function with the pointer: `del_(ptr_)`. The
default one, `default_delete`, is a tiny struct whose `operator()` simply calls `delete`, so
by default `del_(ptr_)` does exactly what `delete ptr_` did before:

```cpp
--8<-- "snippets/smart_pointers/unique_ptr.hpp:default_delete"
```

(The converting constructor lets a `default_delete<derived>` turn into a
`default_delete<base>`; Step 8 needs it. The `T[]` version is for Step 9.)

### What changes in the class

The deleter's type becomes a second template parameter `D`, with `default_delete<T>` as
the default, so `unique_ptr<widget>` still works unchanged. Then every place that touched
`delete`, or that moves or swaps the pointer, now also handles `del_`:

| Where | Steps 1–5 | Step 6 |
| :--- | :--- | :--- |
| Template | `template <class T>` | `template <class T, class D = default_delete<T>>` |
| New member | | `[[no_unique_address]] D del_{};` |
| New constructor | | `unique_ptr(T* p, D d) : ptr_(p), del_(std::move(d)) {}` |
| Destructor | `delete ptr_;` | `if (ptr_) del_(ptr_);` |
| `reset()` | `delete old;` | `if (old) del_(old);` |
| Move constructor | `: ptr_(other.release())` | `: ptr_(other.release()), del_(std::move(other.del_))` |
| Move assignment | `reset(other.release());` | `reset(other.release());` then `del_ = std::move(other.del_);` |
| `swap()` | swaps `ptr_` | swaps `ptr_` **and** `del_` |
| New accessor | | `D& get_deleter()` returns `del_` |

(Why `if (ptr_)` now? `delete nullptr` is a harmless no-op, but a custom deleter such as
`fclose` might not accept a null pointer, so we only call it when there's something to free.)

After the change, the two members look like this:

```cpp
template <class T, class D = default_delete<T>>
class unique_ptr {
    // ...
private:
    T* ptr_ = nullptr;                   // what to free
    [[no_unique_address]] D del_{};      // how to free it (0 bytes when D is empty)
};
```

The finished versions of every member are in
[the complete implementation](#the-complete-implementation) below.

### Why `[[no_unique_address]]`?

`default_delete` has no data members, but in C++ every member normally takes at least one
byte, and padding rounds that up to 8 on a 64-bit machine. That would make our `unique_ptr`
**twice** the size of a raw pointer. The C++20 attribute `[[no_unique_address]]` lets an
empty member share its address with another member, so it takes **no space**.

--8<-- "snippets/smart_pointers/unique_layout.svg"

```cpp
#include <cstdio>
#include "unique_ptr.hpp"

// A stateless lambda is an empty class too: still 8 bytes.
auto closer = [](std::FILE* f) { std::fclose(f); };
mini::unique_ptr<std::FILE, decltype(closer)> log_file(std::fopen("log.txt", "w"), closer);
static_assert(sizeof(log_file) == sizeof(std::FILE*));

// A function pointer is real data: the unique_ptr grows to 16 bytes.
mini::unique_ptr<std::FILE, int (*)(std::FILE*)> other(std::fopen("b.txt", "w"), &std::fclose);
static_assert(sizeof(other) == 2 * sizeof(void*));
```

| Deleter type | `sizeof(unique_ptr)` on 64-bit |
| :--- | :--- |
| `default_delete<T>` (empty class) | 8 |
| Stateless lambda (empty class) | 8 |
| Function pointer `int(*)(FILE*)` | 16 |
| `std::function<void(T*)>` | 40 or more: avoid |

!!! note "Before C++20 and on MSVC"
    Before `[[no_unique_address]]`, library authors got the same effect with the *empty base
    optimization*: they inherited from the deleter (usually through a compressed-pair
    helper). MSVC ignores the standard attribute and spells it
    `[[msvc::no_unique_address]]`.

---

## Step 7. `make_unique`

```cpp
--8<-- "snippets/smart_pointers/unique_ptr.hpp:make_unique"
```

`std::forward<Args>(args)...` passes each argument through to `T`'s constructor with its
value category preserved: lvalues stay lvalues, temporaries stay rvalues. (This is
[perfect forwarding](../value_semantics/move_semantics_and_perfect_forwarding.md).)

Why bother when `unique_ptr<widget>(new widget{42})` works?

* **No naked `new` in your code.** If every `new` lives inside a factory function, a leak
  can only come from a bug in the factory, never from the call site.
* **You write the type once:** `auto p = make_unique<widget>(42);`
* **Historical exception safety.** Before C++17, `f(unique_ptr<A>(new A), g())` could run
  `new A`, then `g()`, and if `g()` threw, the `A` leaked. C++17 tightened the evaluation
  order rules, but `make_unique` was never affected.

---

## Step 8. `unique_ptr<derived>` → `unique_ptr<base>`

A raw `derived*` converts to `base*` implicitly, and a `unique_ptr` should behave the same.
A converting move constructor makes that work:

```cpp
--8<-- "snippets/smart_pointers/unique_ptr.hpp:convert"
```

```cpp
struct shape { virtual ~shape() = default; virtual double area() const = 0; };
struct circle : shape { double r; explicit circle(double r) : r(r) {} double area() const override; };

mini::unique_ptr<shape> s = mini::make_unique<circle>(2.0);   // OK
```

!!! danger "The base class needs a virtual destructor"
    `default_delete<shape>` calls `delete` on a `shape*`. If `~shape()` isn't virtual,
    `~circle()` never runs, and that's undefined behavior. (`shared_ptr` has a trick that
    avoids this. You'll see it in the [next guide](shared_ptr.md#step-4-type-erased-deleters).)

---

## Step 9. Arrays: `unique_ptr<T[]>`

A partial specialization handles arrays. It uses `delete[]` (through `default_delete<T[]>`)
and replaces `*` and `->` with `operator[]`:

```cpp
--8<-- "snippets/smart_pointers/unique_ptr.hpp:array"
```

```cpp
auto buffer = mini::make_unique<int[]>(1024);   // 1024 zero-initialized ints
buffer[0] = 7;
```

In practice you'd usually prefer `std::vector<T>`. `unique_ptr<T[]>` is for buffers whose
size never changes, or ones you get from a C API.

---

## The Complete Implementation

??? example "unique_ptr.hpp (about 150 lines, click to expand)"

    ```cpp
    --8<-- "snippets/smart_pointers/unique_ptr.hpp"
    ```

### What `std::unique_ptr` Has That Ours Doesn't

| Feature | What it's for |
| :--- | :--- |
| `pointer` typedef taken from the deleter | "Fancy" pointers, such as handles or offset pointers in shared memory |
| Reference deleters `unique_ptr<T, D&>` | Sharing one stateful deleter across many pointers |
| Full comparisons (`<=>`), `std::hash`, `operator<<` | Using `unique_ptr` as a map key or in a sorted container, and printing it |
| `constexpr` everything (C++23) | Using it during constant evaluation |
| Stricter constraints | For example, rejecting a `unique_ptr<base[]>` built from a `derived*` |
| `make_unique_for_overwrite` (C++20) | Allocating without zero-initializing |

---

## Key Takeaways

- [x] A smart pointer is RAII: acquire in the constructor, release in the destructor, which always runs.
- [x] `unique_ptr` deletes its copy operations, so "one owner" is enforced at compile time.
- [x] Moving transfers ownership with two pointer writes and is `noexcept`.
- [x] `release()` and `reset()` are the primitives; the move operations are built from them.
- [x] An empty deleter plus `[[no_unique_address]]` makes `unique_ptr` exactly as big as a raw pointer.
- [x] Use `make_unique`, and make base class destructors virtual.
