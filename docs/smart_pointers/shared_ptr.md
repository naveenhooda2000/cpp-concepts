# Build `shared_ptr` from Scratch

`unique_ptr` has one owner. Sometimes ownership is genuinely shared: a texture used by many
sprites, a connection shared by several requests, a node referenced from two lists. No single
owner can be named, so **the object should die when the last owner lets go**.

`std::shared_ptr<T>` does this with **reference counting**. Copying a `shared_ptr` adds an
owner, destroying one removes an owner, and the owner that brings the count to zero deletes
the object. You'll build `mini::shared_ptr` in six steps.

## 0. The Goal

```cpp
#include "shared_ptr.hpp"

void demo() {
    auto a = mini::make_shared<widget>(1);   // count = 1
    {
        auto b = a;                          // count = 2: both own the same widget
        b->draw();
    }                                        // b gone:  count = 1, the widget lives on
    a.reset();                               // count = 0: ~widget() runs now
}
```

---

## Step 1. Where Does the Count Live?

The obvious first idea is to give each `shared_ptr` a `count` member. It doesn't work:
**copies are separate objects**, so when one copy updates its count, the others never hear
about it.

--8<-- "snippets/smart_pointers/count_where.svg"

The count has to live **outside** every `shared_ptr`, in one place that all copies point to.
So it goes on the heap, in a separately allocated **control block**.

---

## Step 2. A First Version: a Pointer and a Shared Count

Here is the whole idea in its simplest form. The control block is just a heap-allocated
`long`:

```cpp
template <class T>
class shared_ptr {                      // version 1: the idea, not thread-safe
public:
    explicit shared_ptr(T* p) : ptr_(p), count_(new long(1)) {}

    shared_ptr(const shared_ptr& other) : ptr_(other.ptr_), count_(other.count_) {
        ++*count_;                      // one more owner
    }

    ~shared_ptr() {
        if (--*count_ == 0) {           // was I the last owner?
            delete ptr_;
            delete count_;
        }
    }

private:
    T* ptr_;
    long* count_;                       // shared by every copy
};
```

Every other feature in this guide refines this design. The real control block also holds a
second count (for `weak_ptr`) and knows *how* to destroy the object, so a `shared_ptr`
carries two pointers:

--8<-- "snippets/smart_pointers/control_block.svg"

### The lifecycle, call by call

```mermaid
sequenceDiagram
    participant a as shared_ptr a
    participant b as shared_ptr b
    participant CB as control block
    participant W as widget
    Note over a,W: auto a = make_shared#60;widget#62;(1)
    a->>CB: create with strong = 1
    Note over a,W: inner scope: auto b = a
    b->>CB: add_strong(): strong = 2
    Note over a,W: end of inner scope: b is destroyed
    b->>CB: release_strong(): strong = 1
    Note over a,W: a.reset()
    a->>CB: release_strong(): strong = 0
    CB->>W: destroy_object() runs ~widget()
    CB->>CB: no weak_ptrs left: delete this
```

### Copy, move, assign, destroy

Here is the real code. Each operation is a few lines:

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:sp_copy"
```

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:sp_members"

~shared_ptr() {
    if (cb_) cb_->release_strong();   // empty shared_ptrs have no control block
}
```

* **Copy** points at the same control block and adds one to the count.
* **Move** steals both pointers and leaves the source empty. The count doesn't change,
  because the number of owners didn't change.
* **Destroy** subtracts one. The control block decides whether that was the last owner.

!!! tip "One assignment operator for everything: copy-and-swap"
    `operator=(shared_ptr other)` takes its parameter **by value**:

    1. `a = b;` → `other` is *copy*-constructed from `b` (count + 1).
       `a = std::move(b);` → `other` is *move*-constructed (no count change).
    2. `swap(other)`: `a` takes the new pointers, and `other` now holds `a`'s **old** ones.
    3. `other` goes out of scope, and its destructor releases `a`'s old object.

    It handles self-assignment (`a = a` adds one, then subtracts one) and is exception-safe
    without a single `if`.

Now play with it. Copy, move and reset, and watch the count:

<div class="cpp-widget" data-widget="refcount-lab"></div>

---

## Step 3. Thread-Safe Counting with Atomics

Two threads can each hold their own `shared_ptr` to the same object, and copy or destroy
them at the same time. Both then do `++count` or `--count` on the **same** control block.
With a plain `long` that's a [data race](../threads/shared_data.md): two decrements could
both read `2`, both write `1`, and the object would never be deleted. Or both could see `0`
and delete it twice.

The control block uses `std::atomic<long>`:

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:control_block"
--8<-- "snippets/smart_pointers/shared_ptr.hpp:control_block_virtuals"
```

The [memory orders](../memory_model/memory_orders.md) are deliberate:

| Operation | Order | Why |
| :--- | :--- | :--- |
| Increment (copy) | `relaxed` | You already hold a reference, so the object can't die during the increment. Nothing else needs ordering. |
| Decrement (destroy) | `acq_rel` | **release**: my writes to the object must be visible before I give up my reference. **acquire**: whoever brings the count to 0 must see every other owner's writes before running `~T()`. |

`fetch_sub` returns the value **before** subtracting, so `== 1` means "I just took it from 1
to 0: I was the last owner."

!!! warning "What is and isn't thread-safe"
    | Scenario | Safe? |
    | :--- | :--- |
    | Threads copying and destroying **their own** `shared_ptr` copies of one object | ✔ The control block is atomic |
    | Two threads reading the **same** `shared_ptr` variable | ✔ |
    | One thread assigning to a `shared_ptr` variable while another reads or copies **that same variable** | ✘ Data race. Use a mutex or `std::atomic<std::shared_ptr<T>>` (C++20) |
    | Threads modifying the **pointed-to object** | ✘ `shared_ptr` doesn't protect it. Synchronize as usual |

---

## Step 4. Type-Erased Deleters

The pointer type and the deleter type aren't known until the constructor runs:

```cpp
mini::shared_ptr<base> a(new derived);                       // must delete a derived*
mini::shared_ptr<FILE> f(std::fopen("x", "r"), &std::fclose);   // must call fclose
```

Yet `a` is just a `shared_ptr<base>`, and `f` is just a `shared_ptr<FILE>`. Unlike
`unique_ptr<T, D>`, the deleter is **not part of the type**. The trick is classic *type
erasure*. The control block is an abstract base class with a virtual `destroy_object()`, and
the constructor creates a derived class that remembers the real pointer type and deleter:

```mermaid
flowchart TD
    B["<b>control_block_base</b><br/>strong_ · weak_<br/>virtual destroy_object() = 0"]
    P["<b>control_block_ptr&lt;U, D&gt;</b><br/>U* ptr_ · D del_<br/>destroy_object(): del_(ptr_)"]
    I["<b>control_block_inplace&lt;T&gt;</b><br/>T obj_ (inside the block)<br/>destroy_object(): obj_.~T()"]
    B --> P
    B --> I
    SP["shared_ptr&lt;T&gt; holds a<br/>control_block_base*"] -.-> B
```

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:control_block_ptr"
```

The constructor is a template over the **real** pointer type `U` and the deleter `D`:

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:sp_construct"
```

(`hook_shared_from_this` is for `enable_shared_from_this`, covered in the
[weak_ptr guide](weak_ptr.md#step-5-enable_shared_from_this). For now, read it as "does
nothing".)

Two consequences are worth knowing:

!!! success "`shared_ptr<base>` deletes a `derived` correctly, even without a virtual destructor"
    `shared_ptr<base> p(new derived)` creates a `control_block_ptr<derived, default_delete<derived>>`.
    The `derived*` and the right deleter are captured **at construction**, so `~derived()` runs
    even if `~base()` isn't virtual. (`unique_ptr` can't do this: its deleter is
    `default_delete<base>`.) Don't rely on this as a design principle; give polymorphic bases
    a virtual destructor anyway.

!!! note "If allocating the control block throws, the object is deleted"
    `new control_block_ptr` can throw `std::bad_alloc`. At that point *we* hold the only copy
    of `p`, so the `catch` block calls the deleter before rethrowing. Otherwise
    `shared_ptr<widget>(new widget)` would leak whenever the second allocation failed.

---

## Step 5. `make_shared`: One Allocation Instead of Two

`shared_ptr<widget>(new widget)` allocates twice: once for the `widget` (your `new`) and once for the control
block. `make_shared<widget>(args...)` allocates **one block that holds both**:

--8<-- "snippets/smart_pointers/make_shared_layout.svg"

The second kind of control block stores the object *inside itself*:

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:control_block_inplace"
```

??? question "Why is the object in a `union`?"
    The object must be destroyed when the **strong** count reaches 0, but the control block
    (and the memory the object sits in) must live until the **weak** count reaches 0 too.
    That can be much later; the [weak_ptr guide](weak_ptr.md) explains why. So we have to
    run `~T()` by hand, earlier than the block's own destructor.

    A union member is never constructed or destroyed automatically. That's exactly the
    control we need: the member initializer `obj_(...)` constructs it, `destroy_object()`
    destroys it, and the block's destructor deliberately leaves it alone.

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:make_shared"
```

The control block starts with `strong_ = 1`, so `make_shared` uses a private constructor
tagged `detail::adopt`, which means "take this reference without counting it again".

| | `shared_ptr<widget>(new widget)` | `make_shared<widget>()` |
| :--- | :--- | :--- |
| Heap allocations | 2 | **1** |
| Locality | Counts and object may be far apart | Counts sit next to the object |
| Custom deleter | ✔ | ✘ (always destroys with `~widget()`) |
| Memory of a dead object | Freed when the last `shared_ptr` dies | Held until the last **`weak_ptr`** dies too ([why](weak_ptr.md#the-make_shared-trade-off)) |

---

## Step 6. Conversions and Aliasing

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:sp_convert"
```

**Derived → base conversion** shares the same control block and only converts the stored pointer.
This is why `ptr_` and the control block are separate pointers: different `shared_ptr`s to
one object can store **different addresses** (a base subobject, say).

The **aliasing constructor** takes that idea to its limit. It shares ownership of one object
but points at something *inside* it:

```cpp
struct config { std::string path; int retries; };

mini::shared_ptr<config> cfg = mini::make_shared<config>("app.toml", 3);
mini::shared_ptr<std::string> path(cfg, &cfg->path);   // owns the config, points at .path
cfg.reset();
// *path is still valid: path keeps the whole config alive
```

**`unique_ptr` → `shared_ptr`** lets you start with the cheap, unique owner and upgrade only
if sharing turns out to be necessary:

```cpp
mini::unique_ptr<widget> u = mini::make_unique<widget>(1);
mini::shared_ptr<widget> s = std::move(u);   // u is now empty
```

---

## The Complete Implementation

`shared_ptr.hpp` also contains `weak_ptr` and `enable_shared_from_this`, which you'll build
in the [next guide](weak_ptr.md).

??? example "shared_ptr.hpp (complete, click to expand)"

    ```cpp
    --8<-- "snippets/smart_pointers/shared_ptr.hpp"
    ```

### What `std::shared_ptr` Has That Ours Doesn't

| Feature | What it's for |
| :--- | :--- |
| `shared_ptr<T[]>`, `make_shared<T[]>(n)` (C++17/20) | Shared arrays |
| `allocate_shared(alloc, args...)` | Custom allocators for the combined block |
| `static_pointer_cast`, `dynamic_pointer_cast`, `const_pointer_cast` | Casts that keep sharing the control block (built on the aliasing constructor) |
| `std::atomic<std::shared_ptr<T>>` (C++20) | One `shared_ptr` variable read and written by several threads |
| `owner_before`, `owner_less`, `owner_hash` (C++26) | Ordering by control block rather than by stored pointer |
| `get_deleter<D>(p)`, `<=>`, `std::hash`, `operator<<` | Querying the deleter, comparisons, use as a map key, printing |

---

## Key Takeaways

- [x] The count must live outside the `shared_ptr` objects, in a heap-allocated **control block** shared by every copy.
- [x] A `shared_ptr` is two pointers: one to the object, one to the control block.
- [x] Copy adds 1, destroy subtracts 1, move changes nothing. The last owner destroys the object.
- [x] Counts are atomic: `relaxed` increments, `acq_rel` decrements.
- [x] A virtual `destroy_object()` in the control block erases the deleter's type, so it isn't part of `shared_ptr<T>`.
- [x] `make_shared` puts the object inside the control block: one allocation, better locality.
