# Memory Model

Below threads and mutexes sits the **C++ memory model**: the rules that decide when a write
by one thread becomes visible to another, and which reorderings compilers and CPUs may
perform. These guides go from the contract itself, through atomics and the six memory
orders, down to raw memory barriers.

```mermaid
flowchart LR
    C["<b>The contract</b><br/>reordering · data races ·<br/>happens-before"] --> A["<b>Atomics</b><br/>std::atomic · atomic_flag ·<br/>compare-and-swap"]
    A --> O["<b>Memory orders</b><br/>seq_cst · acquire/release ·<br/>relaxed"]
    O --> F["<b>Fences</b><br/>memory barriers ·<br/>atomic_thread_fence"]

    click C href "contract/"
    click A href "atomics/"
    click O href "memory_orders/"
    click F href "fences/"
```

| Guide | You will learn | Try it |
| :--- | :--- | :--- |
| [The Contract](contract.md) | Why code is reordered, store buffers, the data-race-free guarantee, happens-before, strong vs weak hardware | Store buffer machine |
| [Atomics](atomics.md) | `std::atomic`, kinds of atomic operations, `atomic_flag` spinlocks, CAS loops, lock-freedom, `atomic_ref`, `wait`/`notify` | |
| [Memory Orders](memory_orders.md) | The six memory orders, sequential consistency, acquire-release, transitivity, relaxed, real x86/ARM assembly | Litmus test lab |
| [Fences](fences.md) | The four reorderings, acquire/release/seq_cst fences, fence-based synchronization, `atomic_signal_fence` | Fence explorer |

!!! tip "Prerequisite"
    Read [Concurrency → Threads](../threads/threads.md) and
    [Mutexes & Locks](../threads/shared_data.md) first. Most programs never need anything
    beyond mutexes; this section explains what they are built on.
