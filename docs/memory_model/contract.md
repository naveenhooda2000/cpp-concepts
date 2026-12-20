# The Memory Model: The Contract

The C++ memory model is a **contract between you and the implementation** (the compiler
plus the hardware). You promise to synchronize access to shared data. In return, the
implementation promises that your program behaves as if its operations ran in an order you
can reason about, while staying free to optimize everything in between.

Before C++11 the language did not know threads existed, so there was no such contract and
portable lock-free code was impossible. C++11 introduced the memory model together with
`std::thread` and `std::atomic`.

---

## 1. Why Your Code Is Not What Runs

--8<-- "snippets/memory_model/reordering.svg"

Every layer between your source code and the memory chips is allowed to change the order of
memory operations, as long as **a single thread cannot tell the difference**:

| Layer | Typical reordering |
| :--- | :--- |
| Compiler | Moves loads earlier, sinks stores later, keeps values in registers, merges or removes redundant accesses, hoists loads out of loops |
| CPU core | Executes instructions out of order and speculatively; queues stores in a **store buffer** |
| Cache hierarchy | A store becomes visible to different cores at different times |

These optimizations are invisible to the thread doing them. Another thread watching the same
memory can see the effects.

### The store buffer: reordering you can't turn off by accident

--8<-- "snippets/memory_model/store_buffer.svg"

```cpp
#include <atomic>
#include <thread>

std::atomic<int> x{0}, y{0};
int r1, r2;

int main() {
    std::thread t1{[] {
        x.store(1, std::memory_order_relaxed);
        r1 = y.load(std::memory_order_relaxed);
    }};
    std::thread t2{[] {
        y.store(1, std::memory_order_relaxed);
        r2 = x.load(std::memory_order_relaxed);
    }};
    t1.join();
    t2.join();
    // r1 == 0 && r2 == 0 is possible — even on x86
}
```

No interleaving of these four lines produces `r1 == 0 && r2 == 0`, yet real CPUs produce it.
Drive the machine yourself:

<div class="cpp-widget" data-widget="store-buffer-sim"></div>

---

## 2. The Deal: Data-Race-Free Means Sequentially Consistent

The heart of the contract is one sentence:

!!! tip "SC for DRF"
    **If your program has no data races, and it uses only sequentially consistent atomics
    (the default), it behaves as if all threads' operations were interleaved in one
    global order.**

A **data race** is two conflicting accesses (same memory location, at least one write, at
least one non-atomic) that are not ordered by **happens-before**. A data race is
undefined behavior, not just a wrong value:

```cpp
bool done = false;     // plain bool: BUG

void worker() {
    while (!done) {}   // the compiler may read done once and loop forever
}
void stop() { done = true; }
```

```cpp
#include <atomic>

std::atomic<bool> done{false};   // OK

void worker() {
    while (!done.load()) {}
}
void stop() { done.store(true); }
```

!!! warning "`volatile` is not for threads"
    `volatile` stops the compiler from removing or merging accesses (meant for memory-mapped
    I/O), but it gives **no atomicity and no ordering between threads**. A data race on a
    `volatile` variable is still undefined behavior. Use `std::atomic`.

---

## 3. The Vocabulary of Ordering

The standard defines ordering with a few relations. You need four of them:

| Relation | Between | Meaning |
| :--- | :--- | :--- |
| **sequenced-before** | Two evaluations in **one** thread | Program order, from the language's evaluation rules |
| **synchronizes-with** | A release and an acquire in **different** threads | Created when an acquire operation reads the value written by a release operation (or by a fence pair) |
| **happens-before** | Any two operations | sequenced-before and synchronizes-with chained together (transitively) |
| **modification order** | All writes to **one** atomic object | A single total order of that object's values that every thread agrees on |

--8<-- "snippets/memory_model/happens_before.svg"

The rule that matters: **if a write happens-before a read of the same location, the read
sees that write (or a later one).** Synchronization is how you build happens-before edges
between threads. Mutexes build them too: an `unlock()` synchronizes-with the next `lock()`
of the same mutex.

```mermaid
flowchart LR
    SB["sequenced-before<br/><i>within a thread</i>"] --> HB["<b>happens-before</b>"]
    SW["synchronizes-with<br/><i>release → acquire</i>"] --> HB
    HB --> V["visibility guarantee:<br/>reads see the write<br/>(or a later one)"]
    HB --> NR["no data race"]
```

---

## 4. Strong and Weak Memory Models

The contract is defined for the **C++ abstract machine**, so it is the same on every
platform. Hardware memory models differ, and they decide how expensive each C++ guarantee
is to implement:

| | x86-64 (TSO) | ARMv8 / Apple silicon | POWER |
| :--- | :--- | :--- | :--- |
| Store → Store reordering | ✘ | ✔ | ✔ |
| Load → Load reordering | ✘ | ✔ | ✔ |
| Load → Store reordering | ✘ | ✔ | ✔ |
| Store → Load reordering | **✔** (store buffer) | ✔ | ✔ |
| Single global order of stores (multi-copy atomic) | ✔ | ✔ | ✘ |
| Cost of acquire / release | Free (plain `mov`) | Special instructions (`ldapr`, `stlr`) | Fences (`lwsync`) |

!!! danger "Test on x86, ship on ARM"
    Because x86 is strong, code with missing synchronization often *happens* to work there and
    then fails on ARM phones, Apple silicon or cloud ARM servers. The compiler can also break it
    on x86. Always reason with the C++ model, never with your CPU's.

---

## Key Takeaways

- [x] Compilers and CPUs reorder memory operations; only other threads can notice.
- [x] Write data-race-free programs and you get sequential consistency for free.
- [x] Synchronization (atomics, mutexes) creates happens-before edges; those edges are what make writes visible.
- [x] Reason with the C++ memory model, not with the CPU you are testing on.
