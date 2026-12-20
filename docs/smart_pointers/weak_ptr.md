# Build `weak_ptr` from Scratch

A `weak_ptr<T>` **refers to an object owned by `shared_ptr`s without owning it**. It never
keeps the object alive. It can always tell you whether the object still exists, and if it
does, give you a `shared_ptr` to use it safely.

You need it for two jobs:

* **Breaking reference cycles**, which reference counting alone can never free.
* **Observing without owning**: caches, observers and back-pointers that must not extend
  an object's life, but must not dangle either.

## 0. The Goal

```cpp
#include "shared_ptr.hpp"

mini::weak_ptr<widget> w;
{
    auto owner = mini::make_shared<widget>(1);
    w = owner;                         // observe: the count stays 1
    if (auto p = w.lock()) p->draw();  // alive: lock() returns a real owner
}                                      // last owner gone: ~widget() runs
if (w.expired()) { /* true */ }        // w knows, and doesn't dangle
auto p = w.lock();                     // empty shared_ptr, not a dangling pointer
```

---

## 1. The Problem: Cycles Never Reach Zero

```cpp
struct child_node;
struct parent_node { mini::shared_ptr<child_node> child; };
struct child_node  { mini::shared_ptr<parent_node> parent; };   // back-pointer: the bug

void leak() {
    auto p = mini::make_shared<parent_node>();
    p->child = mini::make_shared<child_node>();
    p->child->parent = p;              // parent_node's count is now 2
}                                      // p is destroyed: parent_node's count drops to 1, not 0
```

When `p` goes away, the parent still has one owner, its own child. The child is owned by
the parent. Neither count can ever reach zero:

--8<-- "snippets/smart_pointers/cycle.svg"

The back-pointer has to **refer** to the parent without **owning** it. A raw pointer could
do that, but it can't tell you whether the parent is still alive. `weak_ptr` can.

---

## Step 1. A Second Count

To answer "is the object still alive?", a `weak_ptr` needs something that outlives the
object. That's the **control block**. So the control block gets a second count:

* **strong**: how many `shared_ptr`s own the object. At **0** the **object** is destroyed.
* **weak**: how many `weak_ptr`s still need the control block. At **0** (with strong also 0)
  the **control block** is freed.

--8<-- "snippets/smart_pointers/two_counts.svg"

This is the same control block from the previous guide. The weak count was there all along:

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:control_block"
--8<-- "snippets/smart_pointers/shared_ptr.hpp:control_block_virtuals"
```

### Why does `weak_` start at 1?

You might expect `weak_` to count only `weak_ptr`s and start at 0. Then "free the block when
both counts are 0" would need two checks in two places:

* the last `shared_ptr`: "strong hit 0, and weak is 0? Then free the block."
* the last `weak_ptr`: "weak hit 0, and strong is 0? Then free the block."

With two threads, those checks can interleave so that **both** see 0 and free the block
twice, or **neither** does and it leaks. The fix is to make **all the `shared_ptr`s together
hold one weak reference**:

```text
weak_  =  (number of weak_ptrs)  +  (1 while strong_ > 0)
```

Now "free the block" happens in exactly one place, when `weak_` reaches 0, and only one
thread can perform the `fetch_sub` that takes it from 1 to 0. The last `shared_ptr` destroys
the object, then gives up the owners' shared weak reference (`release_weak()` inside
`release_strong()`). libstdc++ and libc++ both use this design.

---

## Step 2. The `weak_ptr` Class

A `weak_ptr` has the same two pointers as a `shared_ptr`, but it touches only the **weak**
count:

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:weak_ptr"
```

Note what's missing: **no `operator*`, no `operator->`, no `get()`**. A `weak_ptr` can never
be dereferenced directly, because the object might die at any moment. You must turn it into
a `shared_ptr` first.

---

## Step 3. `lock()`: Turning a Weak Reference into an Owner

The obvious implementation has a race:

```cpp
shared_ptr<T> lock() const {
    if (!expired())                      // 1. the count is 1, so alive...
        return shared_ptr<T>(*this);     // 2. ...but another thread's reset() got here first
}
```

Between steps 1 and 2, the last owner on another thread can drop the count to 0 and destroy
the object. Step 2 would then resurrect a dead object (0 → 1). The check and the increment
must be **one atomic step**: *increment only if the count isn't zero.* That's a
compare-and-swap loop:

```mermaid
flowchart TD
    A["n = strong_.load()"] --> B{"n == 0 ?"}
    B -- "yes: the object<br/>is already dead" --> F(["return false<br/>lock() gives an<br/>empty shared_ptr"])
    B -- no --> C["try strong_.compare_exchange_weak(n, n + 1)"]
    C -- "succeeded: count was<br/>still n, now n + 1" --> T(["return true<br/>lock() gives<br/>a new owner"])
    C -- "failed: another thread changed it<br/>(n now holds the fresh value)" --> B
```

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:try_add_strong"
```

If the CAS succeeds, we've **become an owner** while the object was provably alive. If the
count reached 0 first, we never touch the object. (For more on CAS loops, see
[Atomics](../memory_model/atomics.md#4-compare-and-swap).)

The `shared_ptr` constructor that takes a `weak_ptr` uses the same primitive, but throws
instead of returning empty:

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:sp_from_weak"
```

Find the moment when the object is dead but the control block is still alive:

<div class="cpp-widget" data-widget="refcount-lab" data-mode="weak"></div>

---

## Step 4. Breaking Cycles (and Other Uses)

Make the back-pointer weak, and the cycle is gone:

```cpp
struct child_node;
struct parent_node {
    mini::shared_ptr<child_node> child;     // the parent owns the child
};
struct child_node {
    mini::weak_ptr<parent_node> parent;     // the child only refers to its parent

    void notify_parent() {
        if (auto p = parent.lock()) {  // still alive? then p keeps it alive while we use it
            // ... use *p ...
        }
    }
};
```

The rule of thumb: **ownership should form a tree (or a DAG). Every edge that points "back
up" or "sideways" should be a `weak_ptr`** (or a plain reference, if lifetimes are guaranteed
some other way).

**A cache that doesn't keep things alive.** It hands out shared objects while anyone uses
them, and lets them die when nobody does:

```cpp
#include <map>
#include <mutex>
#include <string>

class texture_cache {
public:
    mini::shared_ptr<texture> get(const std::string& name) {
        std::lock_guard lock(m_);
        if (auto tex = cache_[name].lock()) return tex;   // still in use somewhere: share it
        auto tex = mini::make_shared<texture>(name);      // dead or never loaded: load it
        cache_[name] = tex;
        return tex;
    }

private:
    std::mutex m_;
    std::map<std::string, mini::weak_ptr<texture>> cache_;
};
```

---

## Step 5. `enable_shared_from_this`

Sometimes an object owned by a `shared_ptr` needs to hand out a `shared_ptr` **to itself**,
for example to keep itself alive during an asynchronous callback. The obvious attempt is a
disaster:

```cpp
struct session {
    void start() {
        register_callback(mini::shared_ptr<session>(this));   // ✘ a SECOND control block
    }
};
```

`shared_ptr<session>(this)` knows nothing about the existing owners. It creates a fresh
control block with count 1, and the session will be deleted twice:

--8<-- "snippets/smart_pointers/shared_from_this.svg"

The fix: the object carries a `weak_ptr` to its own control block. When the **first**
`shared_ptr` takes ownership, it fills that `weak_ptr` in. Later, `shared_from_this()` just
`lock`s it.

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:esft"
```

How does a `shared_ptr` constructor know whether the object has a `weak_this_` to fill in?
Overload resolution decides. Template argument deduction can match an
`enable_shared_from_this<Y>*` parameter against a pointer to any class **derived** from it,
and every other type falls through to the `(...)` overload, which does nothing:

```cpp
--8<-- "snippets/smart_pointers/shared_ptr.hpp:sp_hook"
```

Using it:

```cpp
struct session : mini::enable_shared_from_this<session> {
    void start() {
        register_callback(shared_from_this());   // ✔ joins the existing owners
    }
};

auto s = mini::make_shared<session>();
s->start();                                       // use_count() is now 2
```

!!! warning "Rules for `shared_from_this()`"
    * The object must **already be owned by a `shared_ptr`**. On a stack object, or inside
      the constructor (no owner exists yet), `weak_this_` is empty and you get
      `bad_weak_ptr`.
    * Inherit **publicly**, or the `shared_ptr` constructor can't see the base.
    * Copying the object doesn't copy `weak_this_`. A copy is a new object, with no owners yet.

---

## The `make_shared` Trade-off

With `make_shared`, the object lives **inside** the control block. The object is destroyed
when the strong count reaches 0, but its *memory* can only be returned together with the
control block, when the **weak** count reaches 0 too.

```cpp
mini::weak_ptr<image> w;
{
    auto img = mini::make_shared<image>(4096, 4096);   // a 64 MB image, one allocation
    w = img;
}   // ~image() runs here, but those 64 MB stay allocated...
w.reset();   // ...until the last weak_ptr lets go
```

For small objects this doesn't matter. For **large objects with long-lived `weak_ptr`s**,
prefer `shared_ptr<image>(new image(...))`: then the object's memory is freed as soon as the
last owner goes, and only the small control block waits for the `weak_ptr`s. Try it in the
lab above with the `shared_ptr<widget>(new widget)` chip selected.

---

## Using Smart Pointers Well

### Passing them to functions

| Signature | Means | Use when |
| :--- | :--- | :--- |
| `void f(widget&)` / `void f(widget*)` | "I just use it" | **Most functions.** They don't care how the object is owned |
| `void f(unique_ptr<widget>)` | "I take ownership" | The function keeps or destroys it. The caller writes `f(std::move(p))` |
| `void f(unique_ptr<widget>&)` | "I may replace your pointer" | Rare: the function reseats the caller's pointer |
| `void f(shared_ptr<widget>)` | "I become a co-owner" | The function stores a copy. Callers can move in to avoid a count update |
| `void f(const shared_ptr<widget>&)` | "I might take a copy" | Only sometimes keeps a copy |

Passing a `shared_ptr` by value to a function that only *uses* the object costs two atomic
operations for nothing. Pass `widget&` instead.

### Common mistakes

| Mistake | What goes wrong | Instead |
| :--- | :--- | :--- |
| `shared_ptr<widget> a(raw); shared_ptr<widget> b(raw);` | Two control blocks, so a double delete | Create the object with `make_shared`, then copy the `shared_ptr` |
| `shared_ptr<widget>(this)` | Same: a second control block | `enable_shared_from_this` |
| A `shared_ptr` cycle | A silent leak | `weak_ptr` for back-pointers |
| `delete p.get();` | Double delete when `p` dies | Never delete what a smart pointer owns |
| Keeping `p.get()` after `p` dies | A dangling raw pointer | Keep the smart pointer, or a `weak_ptr` |
| `unique_ptr<base>` without a virtual `~base()` | `~derived()` never runs (undefined behavior) | Make the base destructor virtual |

---

## The Complete Implementation

`weak_ptr` and `enable_shared_from_this` live in `shared_ptr.hpp`, next to the code they're
tied to:

??? example "shared_ptr.hpp (complete, click to expand)"

    ```cpp
    --8<-- "snippets/smart_pointers/shared_ptr.hpp"
    ```

??? example "Tests: tests/smart_pointers_test.cpp"

    ```cpp
    --8<-- "tests/smart_pointers_test.cpp"
    ```

---

## Key Takeaways

- [x] `weak_ptr` refers to an object without owning it. It adds to the **weak** count, never the strong one.
- [x] Strong count 0 destroys the **object**. Strong and weak both 0 frees the **control block**.
- [x] The owners collectively hold one weak reference, so exactly one thread frees the block.
- [x] `lock()` is an atomic "increment unless zero" (a CAS loop): it never resurrects a dead object.
- [x] Use `weak_ptr` for back-pointers, observers and caches; ownership should form a tree.
- [x] `enable_shared_from_this` stores a `weak_ptr` to the object's own control block, so `shared_from_this()` joins the existing owners.
