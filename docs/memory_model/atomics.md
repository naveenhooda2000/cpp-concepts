# Atomics

An **atomic operation** is indivisible: no other thread can ever observe it half-done.
`std::atomic<T>` (in `<atomic>`) wraps a value so that every access to it is atomic and
never a data race. Atomics are the building block for everything else in concurrency:
mutexes, condition variables and lock-free data structures are all built on them.

---

## 1. `std::atomic<T>` Basics

```cpp
#include <atomic>
#include <thread>
#include <vector>

std::atomic<int> hits{0};

int main() {
    std::vector<std::jthread> threads;
    for (int t = 0; t < 4; ++t)
        threads.emplace_back([] {
            for (int i = 0; i < 100'000; ++i) ++hits;   // atomic read-modify-write
        });
}   // hits == 400'000 once all threads have joined
```

* `std::atomic<T>` is **not copyable or movable**. Copying would read and write two
  objects, which can't be one atomic step.
* Every operation takes an optional `std::memory_order`; the default is the strongest,
  `memory_order_seq_cst` (see [Memory Orders](memory_orders.md)).
* `x++` / `x += n` on an atomic are single atomic read-modify-writes. `x = x + 1` is
  **two** atomic operations with a gap in between.

---

## 2. Kinds of Atomic Operations

Every atomic operation is a **read**, a **write**, or a **read-modify-write (RMW)**.
The kind decides which memory orders make sense:

| Operation | Read | Write | Read-modify-write |
| :--- | :---: | :---: | :---: |
| `load`, implicit conversion | ✔ | | |
| `store`, assignment `=` | | ✔ | |
| `exchange` | | | ✔ |
| `compare_exchange_weak` / `_strong` | | | ✔ |
| `fetch_add` / `fetch_sub`, `+=` / `-=`, `++` / `--` | | | ✔ |
| `fetch_and` / `fetch_or` / `fetch_xor`, `&=` / `\|=` / `^=` | | | ✔ |
| `atomic_flag::test_and_set` | | | ✔ |
| `atomic_flag::test` (C++20) | ✔ | | |
| `atomic_flag::clear` | | ✔ | |

| Memory order | Valid on reads | Valid on writes | Valid on RMW |
| :--- | :---: | :---: | :---: |
| `relaxed` | ✔ | ✔ | ✔ |
| `consume` | ✔ | ✘ | ✔ |
| `acquire` | ✔ | ✘ | ✔ |
| `release` | ✘ | ✔ | ✔ |
| `acq_rel` | ✘ | ✘ | ✔ |
| `seq_cst` | ✔ | ✔ | ✔ |

!!! danger "Invalid combinations are undefined behavior, not \"just weaker\""
    `x.load(std::memory_order_release)` or `x.store(v, std::memory_order_acquire)` violate the
    function's precondition, so the behavior is undefined. Some library implementations assert,
    and compilers may warn (`-Winvalid-memory-model`). They are **not** silently downgraded to
    `relaxed`.

---

## 3. `std::atomic_flag` and a Spinlock

`std::atomic_flag` is the simplest atomic type: a boolean with no load or store, only
`test_and_set` and `clear`. It is the **only type guaranteed to be lock-free** on every
platform. Since C++20 it starts out clear and also offers `test()`, `wait()` and `notify_one()`.

```cpp
#include <atomic>

class Spinlock {
public:
    void lock() noexcept {
        while (flag_.test_and_set(std::memory_order_acquire)) {   // returns the OLD value
            flag_.wait(true, std::memory_order_relaxed);          // C++20: sleep, don't burn CPU
        }
    }
    void unlock() noexcept {
        flag_.clear(std::memory_order_release);
        flag_.notify_one();
    }
private:
    std::atomic_flag flag_;   // C++20: initialized to clear
};
```

`acquire` on lock and `release` on unlock are exactly the orders a lock needs: everything
written inside the critical section is visible to the next thread that takes the lock.

| | Spinlock | `std::mutex` |
| :--- | :--- | :--- |
| Waiting thread | Spins (or atomic-waits) in user space | Sleeps in the kernel |
| Best for | Critical sections of a few instructions, never blocking inside | Anything else |
| Risk | Burns CPU; terrible if the holder is descheduled | Context-switch cost |

In practice `std::mutex` implementations already spin briefly before sleeping, so a
hand-written spinlock rarely wins. Measure before you use one.

---

## 4. Compare-and-Swap

`compare_exchange_weak(expected, desired)` is the universal lock-free primitive:
*if the current value equals `expected`, replace it with `desired`; otherwise copy the
current value into `expected`*. It returns `true` on success.

```mermaid
flowchart TD
    A(["old = x.load()"]) --> B["compute desired = f(old)"]
    B --> C{"x.compare_exchange_weak(old, desired)"}
    C -- "true: x was still old" --> D(["done ✔"])
    C -- "false: another thread changed x<br/>(old now holds the new value)" --> B
```

```cpp
#include <atomic>

std::atomic<int> maximum{0};

void update_max(int value) {
    int old = maximum.load(std::memory_order_relaxed);
    while (old < value &&
           !maximum.compare_exchange_weak(old, value,
                                          std::memory_order_release,
                                          std::memory_order_relaxed)) {
        // old was refreshed by the failed CAS; loop re-checks old < value
    }
}
```

| | `compare_exchange_weak` | `compare_exchange_strong` |
| :--- | :--- | :--- |
| May fail even if the value matches (spuriously) | Yes (on LL/SC hardware like older ARM) | No |
| Use when | Already inside a retry loop | A single attempt whose failure means something |

The two-order overload takes a **success** order and a **failure** order. The failure order
is just a load, so it can't be `release` or `acq_rel`.

---

## 5. Which Types Can Be Atomic?

`std::atomic<T>` accepts any `T` that is **trivially copyable** (plus copy- and
move-constructible and assignable). Small types map to hardware instructions; large ones
silently fall back to a hidden lock:

```cpp
#include <atomic>
#include <cstdint>

struct Point { int x, y; };          // 8 bytes, trivially copyable
struct Big   { char bytes[64]; };    // too large for a single instruction

static_assert(std::atomic<int>::is_always_lock_free);
static_assert(std::atomic<Point>::is_always_lock_free);   // on mainstream 64-bit targets
// std::atomic<Big>::is_always_lock_free is false: operations use an internal lock
```

| Specialization | Extra operations |
| :--- | :--- |
| Integral types | `fetch_add/sub/and/or/xor`, `++`, `--`, compound assignment |
| Pointers `T*` | `fetch_add/sub` in units of `T`, `++`, `--` |
| Floating point (C++20) | `fetch_add`, `fetch_sub` |
| `std::shared_ptr<T>`, `std::weak_ptr<T>` (C++20) | Atomic load/store/exchange/CAS of the pointer (not of the object) |
| Everything else | `load`, `store`, `exchange`, `compare_exchange_*` |

!!! note "Padding bits"
    CAS compares object representations. Since C++20, padding bits are ignored in
    `compare_exchange`, but structs with padding were a classic source of spurious CAS
    failures before that.

### `std::atomic_ref` (C++20)

`std::atomic_ref<T>` applies atomic operations to an **existing** non-atomic object, for
example the elements of a plain array during a parallel phase:

```cpp
#include <atomic>
#include <vector>

void count(std::vector<int>& histogram, int bucket) {
    std::atomic_ref<int> cell{histogram[bucket]};
    cell.fetch_add(1, std::memory_order_relaxed);
}
```

While any `atomic_ref` to an object exists, all accesses to that object must go through
`atomic_ref`.

---

## 6. Waiting on Atomics (C++20)

`wait(old)` blocks while the value equals `old`; `notify_one()` / `notify_all()` wake
waiters. It is a lightweight alternative to a mutex plus condition variable for simple
flags (on Linux it maps to a futex).

```cpp
#include <atomic>
#include <thread>

int main() {
    std::atomic<bool> ready{false};
    std::jthread consumer{[&] {
        ready.wait(false);     // sleeps until ready != false
        // ... ready is true here ...
    }};
    ready.store(true);
    ready.notify_one();
}
```

---

## Best Practices

- [x] Use `std::atomic` for any variable that's written by one thread while others access it.
- [x] Prefer single RMW operations (`fetch_add`, `exchange`) over load-then-store sequences.
- [x] Write CAS loops with `compare_exchange_weak`; reload is free because a failed CAS updates `expected`.
- [x] Check `is_always_lock_free` if you depend on lock-freedom (signal handlers, real-time code).
- [x] Keep the default `seq_cst` until profiling proves you need something weaker.
