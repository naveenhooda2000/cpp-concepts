# Memory Orders: Synchronization and Ordering Constraints

You cannot configure *whether* an atomic operation is atomic, but you can tune how strongly
it **orders the memory operations around it**. C++ offers six memory orders. That
flexibility is unusual: Java's and C#'s memory models don't expose it.

```cpp
enum class memory_order : /* unspecified */ {
    relaxed, consume, acquire, release, acq_rel, seq_cst
};
inline constexpr memory_order memory_order_relaxed = memory_order::relaxed;
// ... and so on for the others (C++20 spelling; C++11 used a plain enum)
```

--8<-- "snippets/memory_model/strength.svg"

---

## 1. Three Models in Six Names

The six enumerators describe three distinct models:

| Model | Memory orders | What you get |
| :--- | :--- | :--- |
| **Sequential consistency** | `seq_cst` (the default) | One global order of all `seq_cst` operations, observed identically by every thread, plus acquire/release |
| **Acquire-release** | `acquire`, `release`, `acq_rel` (and `consume`) | Synchronization between *pairs* of threads through one atomic variable |
| **Relaxed** | `relaxed` | Atomicity and per-variable coherence only, no ordering with other memory |

And by operation kind:

| Operation kind | Orders that make sense |
| :--- | :--- |
| Read (`load`) | `relaxed`, `consume`, `acquire`, `seq_cst` |
| Write (`store`) | `relaxed`, `release`, `seq_cst` |
| Read-modify-write | all six, typically `acq_rel` or `seq_cst` |

Using a write order on a load (or vice versa) is undefined behavior; see
[Kinds of Atomic Operations](atomics.md#2-kinds-of-atomic-operations).

---

## 2. Sequential Consistency (`seq_cst`)

All `seq_cst` operations, across all threads and all variables, fit into **a single total
order** that respects each thread's program order. Every thread observes that same order.
It is the model of threads taking turns on one core.

--8<-- "snippets/memory_model/seq_cst.svg"

```cpp
#include <atomic>
#include <cassert>
#include <thread>

std::atomic<bool> x{false}, y{false};
std::atomic<int> z{0};

void write_x() { x.store(true); }                    // seq_cst by default
void write_y() { y.store(true); }
void read_x_then_y() { while (!x.load()) {} if (y.load()) ++z; }
void read_y_then_x() { while (!y.load()) {} if (x.load()) ++z; }

int main() {
    std::thread a{write_x}, b{write_y}, c{read_x_then_y}, d{read_y_then_x};
    a.join(); b.join(); c.join(); d.join();
    // Guaranteed with seq_cst; may fail with acquire/release:
    assert(z.load() != 0);
}
```

Whichever of `x` or `y` is stored first in the global order, the other reader must see it,
so at least one increment happens. **seq_cst is the only model that guarantees this.**

**Cost:** on x86 a `seq_cst` store needs an `xchg` (a full barrier) instead of a plain `mov`;
loads stay plain `mov`. On ARM, loads and stores use `ldar` / `stlr`.

---

## 3. Acquire-Release

Acquire-release has no global order. It synchronizes **pairs of threads** through one
atomic variable:

* A **release** store publishes: no memory operation before it may be moved after it.
* An **acquire** load subscribes: no memory operation after it may be moved before it.
* When an acquire load **reads the value written by** a release store, the two
  **synchronize-with** each other, and everything before the release *happens-before*
  everything after the acquire.

--8<-- "snippets/memory_model/happens_before.svg"

```cpp
#include <atomic>
#include <cassert>
#include <string>
#include <thread>

std::string payload;                 // ordinary, non-atomic data
std::atomic<bool> ready{false};

void producer() {
    payload = "hello";                                 // 1. write the data
    ready.store(true, std::memory_order_release);      // 2. publish it
}

void consumer() {
    while (!ready.load(std::memory_order_acquire)) {}  // 3. wait for the flag
    assert(payload == "hello");                        // 4. guaranteed
}

int main() {
    std::thread a{producer}, b{consumer};
    a.join();
    b.join();
}
```

This is exactly how a mutex works: `lock()` is an acquire, `unlock()` is a release.
Operations may move *into* a critical section but never *out of* it:

--8<-- "snippets/memory_model/one_way.svg"

`memory_order_acq_rel` is for read-modify-writes that do both, such as a `fetch_add` that
consumes what earlier threads published and publishes for later ones.

### Acquire-release is transitive

Happens-before chains across threads, even through threads that never touch the original
variable:

--8<-- "snippets/memory_model/transitivity.svg"

```cpp
#include <atomic>
#include <cassert>
#include <thread>

int data = 0;
std::atomic<bool> f1{false}, f2{false};

int main() {
    std::thread t1{[] { data = 42; f1.store(true, std::memory_order_release); }};
    std::thread t2{[] {
        while (!f1.load(std::memory_order_acquire)) {}
        f2.store(true, std::memory_order_release);
    }};
    std::thread t3{[] {
        while (!f2.load(std::memory_order_acquire)) {}
        assert(data == 42);   // OK: t1 → t2 → t3 happens-before chain
    }};
    t1.join(); t2.join(); t3.join();
}
```

### The typical misunderstanding

Acquire-release synchronizes **only if the acquire actually reads the released value**.
Checking once and moving on synchronizes nothing:

```cpp
#include <atomic>

int data = 0;
std::atomic<bool> ready{false};

void consumer_wrong() {
    if (ready.load(std::memory_order_acquire)) {
        // fine: we synchronized
    }
    int v = data;   // BUG: if ready was false we did NOT synchronize → data race
    (void)v;
}
```

The fix is to read `data` only on the path where the acquire saw `true` (typically by
spinning or waiting until it does).

### `memory_order_consume`

`consume` was designed to be a cheaper acquire that orders only operations that **depend on
the loaded value** (like dereferencing a loaded pointer). No major compiler implements it
as specified: they all promote it to `acquire`, and it is deprecated in C++26. **Use
`acquire` instead.**

---

## 4. Relaxed

Relaxed operations are atomic and respect each variable's **modification order**, but impose
**no ordering on any other memory**. Use them when you need a value to be correct, not to
publish other data.

--8<-- "snippets/memory_model/modification_order.svg"

```cpp
#include <atomic>
#include <thread>
#include <vector>

std::atomic<long> requests{0};

void handle_request() {
    requests.fetch_add(1, std::memory_order_relaxed);   // just counting
}

int main() {
    std::vector<std::jthread> pool;
    for (int i = 0; i < 8; ++i)
        pool.emplace_back([] { for (int n = 0; n < 1000; ++n) handle_request(); });
}   // after the joins (which do synchronize), requests == 8000
```

Classic relaxed uses: counters and statistics, unique ID generators, and **incrementing**
reference counts. `std::shared_ptr` increments its count relaxed, but decrements with
`acq_rel` so the thread that destroys the object sees every other thread's writes to it.

---

## 5. Test Your Intuition

Each classic litmus test asks: *can this surprising outcome happen?* Switch between memory
orders and see what the C++ model allows:

<div class="cpp-widget" data-widget="litmus-lab"></div>

---

## 6. What the Hardware Actually Does

Assembly emitted by clang 21 at `-O2` for `std::atomic<int>`:

| Operation | x86-64 | ARM64 (Apple M-series) |
| :--- | :--- | :--- |
| `load(relaxed)` | `mov` | `ldr` |
| `load(acquire)` | `mov` | `ldapr` |
| `load(seq_cst)` | `mov` | `ldar` |
| `store(relaxed)` | `mov` | `str` |
| `store(release)` | `mov` | `stlr` |
| `store(seq_cst)` | `xchg` | `stlr` |
| `fetch_add(relaxed)` | `lock xadd` | `ldadd` |
| `fetch_add(acq_rel / seq_cst)` | `lock xadd` | `ldaddal` |
| `atomic_thread_fence(acquire)` | *(nothing: compiler barrier only)* | `dmb ishld` |
| `atomic_thread_fence(release)` | *(nothing: compiler barrier only)* | `dmb ish` |
| `atomic_thread_fence(seq_cst)` | `lock or` (a full barrier, like `mfence`) | `dmb ish` |

On x86, acquire/release cost nothing at the instruction level; the weaker orders still
matter there because they free the **compiler** to reorder. On ARM every step down saves real
instructions.

---

## 7. Choosing a Memory Order

```mermaid
flowchart TD
    Q1(["Is the atomic just a counter or statistic<br/>that doesn't guard other data?"]) -- yes --> R["<b>relaxed</b>"]
    Q1 -- no --> Q2(["Does it publish / consume other data<br/>between a pair of threads (flags, locks, queues)?"])
    Q2 -- yes --> AR["<b>release</b> on the write ·<br/><b>acquire</b> on the read ·<br/><b>acq_rel</b> on RMW"]
    Q2 -- no / not sure --> SC["<b>seq_cst</b> (the default)"]
    Q3(["Do several threads need to agree on the order<br/>of writes to DIFFERENT variables?"]) -- yes --> SC

    classDef pick fill:#c5cae9,stroke:#3949ab,color:#1a237e
    class R,AR,SC pick
```

## Key Takeaways

- [x] `seq_cst` (the default) gives one global order. Start there.
- [x] Release/acquire pairs publish data from one thread to another, but only when the acquire reads the released value.
- [x] Relaxed is for values that don't guard other memory: counters, IDs, statistics.
- [x] Don't use `consume`; compilers treat it as `acquire` anyway.
- [x] Weaker orders are an optimization: prove them correct, then measure the gain.
