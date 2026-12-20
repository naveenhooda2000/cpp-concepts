# Condition Variables

A mutex keeps threads from stepping on each other. A **condition variable** lets one thread
**sleep until another thread tells it that something has changed**: "the queue is no
longer empty", "the job is done", "shutdown was requested". Without it, the waiting thread
would have to spin in a loop checking a flag, burning CPU.

---

## 1. The Wait / Notify Protocol

A condition variable is always used together with:

1. a **mutex** that protects
2. some **shared state** (the *condition*, e.g. `!queue.empty()`).

--8<-- "snippets/threads/condvar.svg"

```cpp
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <thread>

std::mutex m;
std::condition_variable cv;
bool data_ready = false;

void waiter() {
    std::unique_lock lock(m);
    cv.wait(lock, [] { return data_ready; });   // sleeps until data_ready == true
    std::cout << "got the data\n";
}

void notifier() {
    {
        std::lock_guard lock(m);
        data_ready = true;     // 1. change the state UNDER the mutex
    }
    cv.notify_one();           // 2. then notify (no need to hold the lock)
}

int main() {
    std::thread a{waiter}, b{notifier};
    a.join();
    b.join();
}
```

### What `wait(lock, predicate)` does

```mermaid
flowchart TD
    A(["cv.wait(lock, pred)"]) --> B{"pred() ?"}
    B -- true --> R(["return — lock is held"])
    B -- false --> C["atomically: unlock the mutex<br/>and go to sleep"]
    C --> D["woken by notify — or spuriously"]
    D --> E["re-lock the mutex"]
    E --> B
```

The predicate version is exactly equivalent to:

```cpp
while (!pred()) {
    cv.wait(lock);
}
```

That loop is what protects you from the two caveats below.

---

## 2. The Two Caveats

### Spurious wakeups

A waiting thread may wake up **even though nobody called notify**. The standard allows it
because some platforms implement waiting that way. If you don't re-check the condition
after waking, you act on state that isn't there.

### Lost wakeups

If the notifier calls `notify_one()` **before** the waiter has started waiting, the
notification is lost. Condition variables have no memory. A waiter that checks no
predicate then sleeps forever.

```mermaid
sequenceDiagram
    participant N as notifier
    participant CV as condition_variable
    participant W as waiter (no predicate)
    N->>CV: notify_one()
    Note over CV: nobody is waiting — the signal is dropped
    W->>CV: wait(lock)
    Note over W: sleeps forever 😴
```

The predicate fixes both: the waiter checks the **shared state** (which *does* remember
that the data is ready) before sleeping and after every wakeup.

!!! tip "Rule of thumb"
    Always call `wait` **with a predicate**, and always modify the predicate's state
    **while holding the mutex**, even if that state is an `std::atomic`.

---

## 3. Producer–Consumer Queue

The canonical use: a bounded, thread-safe queue. Producers wait while it is full,
consumers wait while it is empty.

```cpp
#include <condition_variable>
#include <cstddef>
#include <mutex>
#include <queue>

template <typename T>
class BoundedQueue {
public:
    explicit BoundedQueue(std::size_t capacity) : capacity_(capacity) {}

    void push(T item) {
        std::unique_lock lock(m_);
        not_full_.wait(lock, [&] { return q_.size() < capacity_; });
        q_.push(std::move(item));
        lock.unlock();
        not_empty_.notify_one();
    }

    T pop() {
        std::unique_lock lock(m_);
        not_empty_.wait(lock, [&] { return !q_.empty(); });
        T item = std::move(q_.front());
        q_.pop();
        lock.unlock();
        not_full_.notify_one();
        return item;
    }

private:
    std::mutex m_;
    std::condition_variable not_full_, not_empty_;
    std::queue<T> q_;
    std::size_t capacity_;
};
```

Run the queue below. Change the speeds to make either side wait, then enable the bug and
trigger a spurious wakeup:

<div class="cpp-widget" data-widget="cv-pipeline"></div>

---

## 4. `notify_one` vs `notify_all`

| | `notify_one()` | `notify_all()` |
| :--- | :--- | :--- |
| Wakes | One waiting thread (unspecified which) | Every waiting thread |
| Use when | Any single waiter can handle the event (one item was added) | The state change matters to all waiters (shutdown, a "go" signal, many items) |
| Cost | Cheapest | All waiters wake and contend for the mutex (*thundering herd*) |

`std::condition_variable` works only with `std::unique_lock<std::mutex>`.
`std::condition_variable_any` works with any lockable type, and in C++20 it accepts a
`std::stop_token`, so a `std::jthread` can interrupt the wait.

---

## 5. Lighter Alternatives (C++20)

Condition variables are general but easy to misuse. For common patterns C++20 offers
simpler primitives:

| Need | Primitive | Example |
| :--- | :--- | :--- |
| Wait until N events happened, once | `std::latch` | Main waits until all workers finished setup |
| Rendezvous of N threads, repeatedly | `std::barrier` | Each simulation step starts only when all threads finished the previous step |
| Limit concurrent access to N | `std::counting_semaphore<N>` | At most 4 threads may download at once |
| One-shot signal between two threads | `std::binary_semaphore` or `std::promise<void>` | "Configuration loaded" |
| Wait for an atomic's value to change | `std::atomic<T>::wait` / `notify_one` | A lightweight flag without a mutex |

```cpp
#include <latch>
#include <thread>
#include <vector>

int main() {
    constexpr int n = 4;
    std::latch ready{n};
    std::vector<std::jthread> workers;
    for (int i = 0; i < n; ++i) {
        workers.emplace_back([&ready] {
            // ... per-thread setup ...
            ready.count_down();
        });
    }
    ready.wait();   // continues once all 4 workers have counted down
}
```

---

## Best Practices

- [x] Pair every condition variable with one mutex and one clearly defined condition.
- [x] Always wait with a predicate (or an explicit `while` loop).
- [x] Change the condition's state while holding the mutex; notify after releasing it.
- [x] Prefer `std::latch`, `std::barrier`, semaphores or futures when they fit. They are harder to misuse.
