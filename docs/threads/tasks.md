# Tasks: `std::async`, Futures and Promises

Threads are about **who executes** code. Tasks are about **what result you want**. A task
is a unit of work whose result (a value or an exception) is delivered through a
**future**. The library decides how to run it and handles the plumbing that you would
otherwise write with threads, mutexes and condition variables.

---

## 1. Threads vs Tasks

| | Thread (`std::thread`) | Task (`std::async`) |
| :--- | :--- | :--- |
| Header | `<thread>` | `<future>` |
| Returning a value | Through a shared variable you synchronize yourself | `f.get()` |
| Exceptions | Escaping the thread function calls `std::terminate()` | Rethrown by `f.get()` in the caller |
| Synchronization | Manual: `join()`, mutexes, condition variables | Implicit: `get()` blocks until ready |
| Who creates the thread | You, always | The implementation (it may run lazily) |
| Communication | Any direction, any number of times | One value, once |

```cpp
#include <future>
#include <iostream>
#include <thread>

int compute() { return 42; }

int main() {
    // Thread: you need a shared variable plus join() to get the result
    int result = 0;
    std::thread t{[&result] { result = compute(); }};
    t.join();

    // Task: the result travels through the future
    std::future<int> f = std::async(compute);
    std::cout << result << ' ' << f.get() << '\n';
}
```

---

## 2. The Promise / Future Channel

Every task is built from the same pair: a **promise** (the writing end) and a
**future** (the reading end), connected through a shared state.

--8<-- "snippets/threads/promise_future.svg"

```cpp
#include <future>
#include <iostream>
#include <stdexcept>
#include <thread>

void divide(std::promise<double> result, double a, double b) {
    try {
        if (b == 0) throw std::invalid_argument("division by zero");
        result.set_value(a / b);
    } catch (...) {
        result.set_exception(std::current_exception());   // ships the exception across
    }
}

int main() {
    std::promise<double> p;
    std::future<double> f = p.get_future();
    std::thread t{divide, std::move(p), 10.0, 0.0};   // promises are move-only

    try {
        std::cout << f.get() << '\n';
    } catch (const std::exception& e) {
        std::cout << "error: " << e.what() << '\n';   // "error: division by zero"
    }
    t.join();
}
```

| Promise / future rule | Consequence |
| :--- | :--- |
| A value can be set **once** | A second `set_value` throws `std::future_error` |
| `get()` can be called **once** on a `std::future` | It moves the value out; afterwards `valid()` is `false` |
| Promise destroyed without a value | `get()` throws `std::future_error` (`broken_promise`) |
| `std::promise<void>` | A pure one-shot notification; cheaper to reason about than a condition variable |

---

## 3. `std::async` and Launch Policies

`std::async(policy, f, args...)` runs `f(args...)` and returns a `std::future` for its result.

```mermaid
flowchart LR
    A(["std::async(policy, f)"]) --> P{"policy"}
    P -- "std::launch::async" --> T["runs on a new thread<br/>immediately (eager)"]
    P -- "std::launch::deferred" --> D["runs on the thread that<br/>calls get() / wait() (lazy)"]
    P -- "default: async | deferred" --> I["implementation chooses —<br/>it might never run in parallel"]
```

```cpp
#include <future>
#include <iostream>
#include <thread>

int main() {
    auto eager = std::async(std::launch::async, [] {
        return std::this_thread::get_id();       // a different thread
    });
    auto lazy = std::async(std::launch::deferred, [] {
        return std::this_thread::get_id();       // runs inside get(), on main's thread
    });

    std::cout << "main:     " << std::this_thread::get_id() << '\n'
              << "async:    " << eager.get() << '\n'
              << "deferred: " << lazy.get() << '\n';
}
```

!!! warning "Specify `std::launch::async` when you need parallelism"
    With the default policy the task may be deferred, and then it never runs at all if
    nobody calls `get()` or `wait()`. Code that waits with `wait_for` in a loop can then
    spin forever.

### Fire and forget is not what it seems

The future returned by `std::async` **blocks in its destructor** until the task finishes.
Discarding it makes the call synchronous:

```cpp
#include <future>

void slow_job() {}

int main() {
    std::async(std::launch::async, slow_job);   // temporary future destroyed here → waits!
    std::async(std::launch::async, slow_job);   // so this starts only after the first ends

    // (compilers even warn here: the returned future is marked [[nodiscard]])
    auto f1 = std::async(std::launch::async, slow_job);   // keep the futures alive
    auto f2 = std::async(std::launch::async, slow_job);   // to really run both at once
}
```

### Concurrent calculation

```cpp
#include <cstddef>
#include <future>
#include <numeric>
#include <vector>

long long parallel_sum(const std::vector<int>& v) {
    const std::size_t mid = v.size() / 2;
    auto first_half = std::async(std::launch::async, [&] {
        return std::accumulate(v.begin(), v.begin() + mid, 0LL);
    });
    long long second_half = std::accumulate(v.begin() + mid, v.end(), 0LL);   // this thread works too
    return first_half.get() + second_half;
}
```

---

## 4. `std::packaged_task`

A `packaged_task` wraps a callable together with a promise. Calling the task stores the
return value (or exception) in the shared state. Unlike `std::async`, *you* decide where
and when it runs, which makes it the building block of thread pools and work queues.

```cpp
#include <future>
#include <iostream>
#include <thread>
#include <utility>

int square(int x) { return x * x; }

int main() {
    std::packaged_task<int(int)> task{square};
    std::future<int> f = task.get_future();

    std::thread worker{std::move(task), 7};   // run it wherever you like
    std::cout << f.get() << '\n';             // 49
    worker.join();
}
```

| Producer of the result | Who runs the work | Typical use |
| :--- | :--- | :--- |
| `std::async` | The library (new thread or deferred) | Quick parallel calls |
| `std::packaged_task` | You: any thread, queue or pool | Thread pools, task queues |
| `std::promise` | You set the value by hand, from anywhere | Results produced by callbacks or event loops |

---

## 5. `std::shared_future`: One Result, Many Readers

`std::future::get()` can be called once by one consumer. Call `share()` to get a
`std::shared_future`, which can be **copied** to several threads, and each can call `get()`.

```cpp
#include <future>
#include <iostream>
#include <mutex>
#include <thread>
#include <vector>

std::mutex cout_mutex;

int main() {
    std::promise<void> start;
    std::shared_future<void> go = start.get_future().share();

    std::vector<std::thread> runners;
    for (int i = 0; i < 3; ++i) {
        runners.emplace_back([go, i] {     // each thread holds its own copy
            go.wait();                     // all block on the same signal
            std::lock_guard lock(cout_mutex);   // std::cout is shared too
            std::cout << "runner " << i << " started\n";
        });
    }
    start.set_value();                     // release all runners at once
    for (auto& r : runners) r.join();
}
```

```mermaid
flowchart LR
    P["std::promise&lt;void&gt; start"] --> S[("shared state")]
    S --> F1["shared_future (runner 0)"]
    S --> F2["shared_future (runner 1)"]
    S --> F3["shared_future (runner 2)"]
```

---

## Best Practices

- [x] Prefer tasks over raw threads when you want a result back: exceptions propagate and there is no manual synchronization.
- [x] Pass `std::launch::async` explicitly when the work must run concurrently.
- [x] Keep the futures returned by `std::async` alive, or the call silently becomes synchronous.
- [x] Use `std::promise<void>` + `shared_future` for one-shot "start" signals to many threads.
- [x] Use `std::packaged_task` to build queues and pools where you control the threads.
