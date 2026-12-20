# Thread-Safe Initialization & Thread-Local Data

Some shared data only needs protection **while it is being created**. After initialization
it is read-only, and read-only data can be shared freely. C++ gives you three ways to
initialize data safely without paying for a lock on every access, plus `thread_local` for
data that should not be shared at all.

```mermaid
flowchart TD
    Q1{"Known at<br/>compile time?"} -- yes --> CE["<b>constexpr / constinit</b><br/>initialized before any thread exists"]
    Q1 -- no --> Q2{"Can it live in a<br/>function-local static?"}
    Q2 -- yes --> MS["<b>block-scope static</b><br/>(“magic statics”)"]
    Q2 -- no --> CO["<b>std::call_once</b> + <b>std::once_flag</b>"]
    Q0{"Does each thread need<br/>its own copy?"} -- yes --> TL["<b>thread_local</b>"]

    classDef pick fill:#c5cae9,stroke:#3949ab,color:#1a237e
    class CE,MS,CO,TL pick
```

---

## 1. Constant Initialization: `constexpr` and `constinit`

Data initialized at **compile time** is already in place when the program starts, before
any thread exists, so it cannot race.

```cpp
#include <array>

struct Config {
    int max_connections;
    double timeout_seconds;
};

constexpr Config default_config{64, 2.5};               // immutable, compile-time
constexpr std::array<int, 4> primes{2, 3, 5, 7};

constinit int request_count = 0;   // C++20: guaranteed static init, still mutable
                                   // (mutating it from threads still needs synchronization)
```

`constinit` fixes the *static initialization order fiasco* at compile time: if the
initializer cannot be evaluated at compile time, the program fails to compile.

---

## 2. `std::call_once` and `std::once_flag`

`std::call_once(flag, f)` runs `f` **exactly once**, no matter how many threads call it at
the same time. Every caller returns only after the initialization has completed.

--8<-- "snippets/threads/call_once.svg"

```cpp
#include <memory>
#include <mutex>
#include <string>

class Database {
public:
    explicit Database(std::string url) : url_(std::move(url)) {}
    void query(const std::string&) const {}
private:
    std::string url_;
};

std::unique_ptr<Database> db;
std::once_flag db_flag;

const Database& get_db() {
    std::call_once(db_flag, [] {
        db = std::make_unique<Database>("postgres://localhost");
    });
    return *db;   // safe: every caller sees the fully constructed object
}
```

If the function passed to `call_once` **throws**, the flag is not set. The exception
propagates to that caller, and the next caller runs the initialization again.

---

## 3. Block-Scope Statics (“Magic Statics”)

Since C++11, initializing a `static` local variable is guaranteed to be thread-safe. The
compiler inserts the equivalent of `call_once` for you. This makes the **Meyers singleton**
the simplest correct lazy singleton:

```cpp
class Logger {
public:
    static Logger& instance() {
        static Logger logger;   // constructed once, on first call, thread-safely
        return logger;
    }
    Logger(const Logger&) = delete;
    Logger& operator=(const Logger&) = delete;

private:
    Logger() = default;
};
```

??? warning "Why not double-checked locking by hand?"
    The classic double-checked locking pattern looks clever but is broken without atomics:

    ```cpp
    #include <mutex>

    struct Widget {};
    Widget* instance = nullptr;
    std::mutex m;

    Widget* get() {
        if (!instance) {                    // unsynchronized read: data race!
            std::lock_guard lock(m);
            if (!instance) instance = new Widget;
        }
        return instance;
    }
    ```

    Another thread may observe a non-null `instance` before the `Widget` constructor's writes
    are visible to it. Prefer a block-scope static or `std::call_once`. If you must hand-roll
    it, make `instance` a `std::atomic<Widget*>` with acquire/release ordering.

| Technique | Lazy? | Cost after initialization | Notes |
| :--- | :---: | :--- | :--- |
| `constexpr` / `constinit` | No | Zero | Value must be computable at compile time |
| Block-scope `static` | Yes | One cheap “already initialized?” check | Simplest and usually fastest |
| `std::call_once` | Yes | Similar to a static | Works for members and data that isn't function-local |
| Mutex on every access | Yes | A lock per access | Slowest; only needed if the data stays mutable |

---

## 4. Thread-Local Data

A variable declared `thread_local` has **one instance per thread**. Each thread's copy is
created when the thread first uses it (or at thread start for namespace-scope variables)
and destroyed when the thread exits. No sharing means no synchronization.

--8<-- "snippets/threads/thread_local.svg"

```cpp
#include <iostream>
#include <mutex>
#include <string>
#include <thread>

thread_local std::string thread_name = "unnamed";
std::mutex cout_mutex;

void worker(const std::string& name) {
    thread_name = name;   // modifies only this thread's copy
    std::lock_guard lock(cout_mutex);
    std::cout << "I am " << thread_name << '\n';
}

int main() {
    std::thread a{worker, "alpha"}, b{worker, "beta"};
    a.join();
    b.join();
    std::cout << "main is still " << thread_name << '\n';   // "unnamed"
}
```

### Pattern: accumulate locally, combine once

Updating a shared counter from many threads makes them contend on one cache line. Let
each thread accumulate privately and publish its result once at the end:

```cpp
#include <atomic>
#include <cstddef>
#include <thread>
#include <vector>

long long parallel_sum(const std::vector<int>& data, unsigned n_threads) {
    std::atomic<long long> total{0};
    std::vector<std::thread> threads;
    const std::size_t chunk = data.size() / n_threads;

    for (unsigned t = 0; t < n_threads; ++t) {
        std::size_t begin = t * chunk;
        std::size_t end = (t + 1 == n_threads) ? data.size() : begin + chunk;
        threads.emplace_back([&, begin, end] {
            long long local = 0;                  // private: no contention
            for (std::size_t i = begin; i < end; ++i) local += data[i];
            total.fetch_add(local, std::memory_order_relaxed);   // one shared write per thread
        });
    }
    for (auto& th : threads) th.join();
    return total.load();
}
```

Typical uses of `thread_local`: per-thread caches and allocators, random number generators,
error state (like C's `errno`), and scratch buffers.

---

## Best Practices

- [x] Prefer compile-time initialization (`constexpr`, `constinit`) whenever possible.
- [x] For lazy singletons use a block-scope `static`, not hand-written double-checked locking.
- [x] Use `std::call_once` when the initialized object can't be a function-local static.
- [x] Reach for `thread_local` when each thread can work on its own copy; combine results once at the end.
