# Fences: Memory Barriers in C++

A **fence** (memory barrier) establishes ordering **without being attached to a particular
atomic variable**. In C++ it is `std::atomic_thread_fence(order)`. Fences are the
low-level tool behind every lock and lock-free algorithm, and the main way to amortize the
cost of ordering over many relaxed operations.

---

## 1. The Four Reorderings

Any pair of memory operations falls into one of four categories, depending on whether
each is a load or a store. A barrier is defined by which of these it prevents across it:

| Reordering | Example | Blocked by |
| :--- | :--- | :--- |
| **LoadLoad** | a later load is performed before an earlier load | acquire, acq_rel, seq_cst |
| **LoadStore** | a later store becomes visible before an earlier load completes | acquire, release, acq_rel, seq_cst |
| **StoreStore** | a later store becomes visible before an earlier store | release, acq_rel, seq_cst |
| **StoreLoad** | a later load is performed before an earlier store becomes visible | **seq_cst only** |

StoreLoad is the expensive one: preventing it means draining the store buffer (the
[store buffer machine](contract.md#the-store-buffer-reordering-you-cant-turn-off-by-accident)
shows why).

<div class="cpp-widget" data-widget="fence-explorer"></div>

---

## 2. The Three Fences

```cpp
std::atomic_thread_fence(std::memory_order_acquire);   // acquire fence
std::atomic_thread_fence(std::memory_order_release);   // release fence
std::atomic_thread_fence(std::memory_order_seq_cst);   // full fence
// memory_order_acq_rel is acquire + release
```

| Fence | Prevents | Typical hardware |
| :--- | :--- | :--- |
| `acquire` | Loads before it moving below it; anything after it moving above it | x86: nothing · ARM: `dmb ishld` |
| `release` | Anything before it moving below it; stores after it moving above it | x86: nothing · ARM: `dmb ish` |
| `acq_rel` | Both of the above (still not StoreLoad) | x86: nothing · ARM: `dmb ish` |
| `seq_cst` | All four reorderings, and joins the global `seq_cst` order | x86: `mfence` / `lock or` · ARM: `dmb ish` |

!!! note "Fences only work in pairs with atomics"
    A fence by itself does nothing observable. It creates synchronization only when combined
    with atomic operations on some variable that another thread reads: a release fence
    *before* an atomic store, an acquire fence *after* an atomic load.

---

## 3. Synchronizing with Fences

There are three ways to build the same synchronizes-with edge. They give the same
guarantee, so choose by where you want to pay for the ordering:

=== "Atomic → atomic"

    ```cpp
    #include <atomic>
    #include <cassert>

    int data = 0;
    std::atomic<bool> flag{false};

    void producer() {
        data = 42;
        flag.store(true, std::memory_order_release);
    }
    void consumer() {
        while (!flag.load(std::memory_order_acquire)) {}
        assert(data == 42);
    }
    ```

=== "Fence → fence"

    ```cpp
    #include <atomic>
    #include <cassert>

    int data = 0;
    std::atomic<bool> flag{false};

    void producer() {
        data = 42;
        std::atomic_thread_fence(std::memory_order_release);
        flag.store(true, std::memory_order_relaxed);
    }
    void consumer() {
        while (!flag.load(std::memory_order_relaxed)) {}
        std::atomic_thread_fence(std::memory_order_acquire);
        assert(data == 42);
    }
    ```

=== "Fence → atomic"

    ```cpp
    #include <atomic>
    #include <cassert>

    int data = 0;
    std::atomic<bool> flag{false};

    void producer() {
        data = 42;
        std::atomic_thread_fence(std::memory_order_release);
        flag.store(true, std::memory_order_relaxed);
    }
    void consumer() {
        while (!flag.load(std::memory_order_acquire)) {}
        assert(data == 42);
    }
    ```

--8<-- "snippets/memory_model/fence_sync.svg"

!!! warning "ThreadSanitizer doesn't understand fences"
    TSan models ordering through atomic operations only, so it reports **false data races**
    for the fence-based versions above, even though they are correct. (GCC warns about this
    with `-Wtsan`.) If you rely on TSan in CI, prefer ordered atomics, or suppress those
    reports deliberately.

The precise rule for the fence → fence case: **if a relaxed load after which there is an
acquire fence reads the value written by a relaxed store before which there is a release
fence, the release fence synchronizes-with the acquire fence.**


---

## 4. Why Use a Fence Instead of an Ordered Atomic?

**Paying once for many operations.** A consumer polling many flags only needs ordering for
the ones that turned out to be set:

```cpp
#include <array>
#include <atomic>
#include <cstddef>

constexpr std::size_t N = 64;
std::array<std::atomic<bool>, N> ready{};
std::array<int, N> results{};

int collect() {
    int sum = 0;
    bool any = false;
    for (std::size_t i = 0; i < N; ++i)
        any |= ready[i].load(std::memory_order_relaxed);         // cheap polling
    if (any) {
        std::atomic_thread_fence(std::memory_order_acquire);     // one barrier for all of them
        for (std::size_t i = 0; i < N; ++i)
            if (ready[i].load(std::memory_order_relaxed)) sum += results[i];
    }
    return sum;
}
```

Other uses:

* **Conditional synchronization**: do relaxed loads and only fence on the path that actually
  consumes data.
* **Preventing StoreLoad**: a `seq_cst` fence between a store and a load is the portable way
  to implement Dekker- or Peterson-style algorithms and hazard pointers.

---

## 5. `atomic_signal_fence`

`std::atomic_signal_fence(order)` orders memory operations **only between a thread and a
signal handler running on that same thread**. It emits no CPU instruction at all; it only
stops the compiler from reordering. Use it for communication between `main` code and a
signal handler (with lock-free atomics or `volatile std::sig_atomic_t`).

---

## Key Takeaways

- [x] Barriers are characterized by which of LoadLoad, LoadStore, StoreStore and StoreLoad they prevent.
- [x] Only a `seq_cst` fence prevents StoreLoad reordering, and it is the expensive one.
- [x] A fence synchronizes only together with atomic operations: a release fence before a store, an acquire fence after a load.
- [x] Use fences to pay for ordering once across many relaxed operations.
- [x] Prefer ordered atomics (`release` store / `acquire` load) when one variable carries the synchronization; they are easier to get right.
