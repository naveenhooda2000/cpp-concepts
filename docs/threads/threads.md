# Threads: `std::thread` and `std::jthread`

A **thread** is an independent flow of execution inside a process. All threads of a process
run the same program and see the same memory, but each one has its own call stack and
CPU registers, so they can be doing different things at the same time.

Since C++11 the standard library gives you portable threads in `<thread>`. C++20 adds
`std::jthread`, a safer version that joins automatically and supports cooperative
cancellation.

--8<-- "snippets/threads/process.svg"

---

## 1. What Threads Share and What They Own

| | Shared by all threads | Private to each thread |
| :--- | :--- | :--- |
| **Memory** | Globals, `static` variables, the heap | The stack (local variables, function arguments) |
| **Execution** | The program's code | Registers, program counter, stack pointer |
| **Storage** | Objects reached through pointers or references | `thread_local` variables |
| **OS** | Open files, sockets, the process ID | Thread ID, scheduling priority, signal mask |

Everything in the left column can be touched by several threads at once. Unless those
accesses are **synchronized** (see [Mutexes & Locks](shared_data.md)), two threads touching the
same object while at least one writes is a **data race**, and a data race is undefined behavior.

---

## 2. Launching a Thread

A `std::thread` starts running as soon as it is constructed. You give it any **callable**
plus the arguments to call it with.

=== "Function pointer"

    ```cpp
    #include <iostream>
    #include <thread>

    void greet(int id) {
        std::cout << "hello from thread " << id << '\n';
    }

    int main() {
        std::thread t{greet, 1};   // runs greet(1) on a new thread
        t.join();
    }
    ```

=== "Lambda"

    ```cpp
    #include <iostream>
    #include <thread>

    int main() {
        int id = 2;
        std::thread t{[id] {       // capture by value: safest default
            std::cout << "hello from thread " << id << '\n';
        }};
        t.join();
    }
    ```

=== "Function object"

    ```cpp
    #include <iostream>
    #include <thread>

    struct Greeter {
        void operator()(int id) const {
            std::cout << "hello from thread " << id << '\n';
        }
    };

    int main() {
        // Braces avoid the "most vexing parse":
        // std::thread t(Greeter()); would declare a function!
        std::thread t{Greeter{}, 3};
        t.join();
    }
    ```

=== "Member function"

    ```cpp
    #include <iostream>
    #include <thread>

    class Worker {
    public:
        void run(int id) { std::cout << "worker " << id << '\n'; }
    };

    int main() {
        Worker w;
        // pointer-to-member, then the object (pointer or std::ref), then the arguments
        std::thread t{&Worker::run, &w, 4};
        t.join();
    }
    ```

=== "Static member function"

    ```cpp
    #include <iostream>
    #include <thread>

    class Worker {
    public:
        static void run(int id) { std::cout << "static worker " << id << '\n'; }
    };

    int main() {
        std::thread t{&Worker::run, 5};   // no object needed
        t.join();
    }
    ```

All five forms go through the same machinery as `std::invoke`: the callable and its arguments
are copied into the new thread, then invoked there.

---

## 3. Managing a Thread's Lifetime: `join` or `detach`

Every `std::thread` that represents a running thread is **joinable**. Before its destructor
runs you must decide what happens to it:

* **`join()`**: wait until the thread finishes.
* **`detach()`**: let it run on its own; you can never wait for it again.

If a `std::thread` is still joinable when it is destroyed, its destructor calls
**`std::terminate()`** and your program dies.

```mermaid
flowchart LR
    C(["std::thread t(f)"]) --> J["<b>joinable</b><br/>owns a running thread"]
    J -- "join() · detach() · move" --> E["<b>not joinable</b><br/>empty"]
    E -- "destructor" --> OK(["fine ✔"])
    J -- "destructor" --> X(["std::terminate() ✘"])
    E -. "t = std::thread(g)" .-> J

    classDef bad fill:#ffcdd2,stroke:#c62828,color:#7f0000
    classDef good fill:#c8e6c9,stroke:#2e7d32,color:#1b5e20
    class X bad
    class OK good
```

--8<-- "snippets/threads/join_detach.svg"

```cpp
#include <thread>

void work() { /* ... */ }

int main() {
    std::thread t{work};
    // ... do other things in parallel ...
    t.join();          // forget this line and the program calls std::terminate()
}
```

!!! warning "Exceptions skip your `join()`"
    If anything between creating the thread and calling `join()` throws, `join()` never runs
    and the destructor terminates the program. Use an RAII wrapper. In C++20 that wrapper is
    `std::jthread`.

### `std::jthread`: joins for you (C++20)

```cpp
#include <thread>

void work() { /* ... */ }

int main() {
    std::jthread t{work};
    // ... even if this code throws ...
}   // ~jthread() calls request_stop() and then join()
```

Prefer `std::jthread` in new code. It behaves like `std::thread` but cannot accidentally
terminate your program, and it can be asked to stop (see [section 7](#7-cooperative-cancellation-with-stop_token)).

---

## 4. Passing Arguments to a Thread

The thread constructor **copies (or moves) every argument** into storage owned by the new
thread (a *decay-copy*), then calls your function with those copies. This happens even
if the function takes its parameter by reference.

--8<-- "snippets/threads/arguments.svg"

```cpp
#include <functional>
#include <string>
#include <thread>

void append(std::string& s) { s += " world"; }

int main() {
    std::string s = "hello";

    // std::thread t{append, s};       // ERROR: a copy (an rvalue) can't bind to std::string&
    std::thread t{append, std::ref(s)}; // OK: passes a reference to s
    t.join();                           // s == "hello world"
}
```

### The dangling reference trap

```cpp
#include <thread>

void process(const int& value);

void start() {
    int local = 42;
    std::thread t{process, std::ref(local)};
    t.detach();    // BUG: start() returns, local dies, the thread still reads it
}
```

| Argument style | What the thread sees | Safe with `detach()`? |
| :--- | :--- | :---: |
| `std::thread t{f, x}` | Its own copy of `x` | ✔ |
| `std::thread t{f, std::move(x)}` | `x`'s resources, moved in | ✔ |
| `std::thread t{f, std::ref(x)}` | A reference to the original `x` | Only if `x` outlives the thread |
| Lambda capturing `[&]` | References to the caller's locals | Only if they outlive the thread |
| `std::thread t{f, buffer}` with `char buffer[]` | A `char*` pointing to the caller's array | ✘ (convert to `std::string` first) |

---

## 5. Thread Operations

| Operation | Purpose |
| :--- | :--- |
| `t.join()` | Block until `t` finishes |
| `t.detach()` | Separate `t` from the `std::thread` object |
| `t.joinable()` | `true` if `t` still owns a thread of execution |
| `t.get_id()` | Unique `std::thread::id` of `t` |
| `t.native_handle()` | Underlying OS handle (for example a `pthread_t`) for platform-specific tuning |
| `std::thread::hardware_concurrency()` | Hint for how many threads can truly run in parallel (may be `0` if unknown) |
| `std::this_thread::get_id()` | ID of the calling thread |
| `std::this_thread::sleep_for(d)` / `sleep_until(tp)` | Pause the calling thread |
| `std::this_thread::yield()` | Let the scheduler run another thread |

### Threads are move-only

A `std::thread` owns a thread of execution, so it can be **moved but not copied**:

```cpp
#include <thread>
#include <utility>
#include <vector>

void work() {}

int main() {
    std::thread a{work};
    std::thread b = std::move(a);   // b now owns the thread; a is empty
    // a = std::thread{work};       // fine: a was empty
    // b = std::thread{work};       // std::terminate(): b was still joinable!

    std::vector<std::thread> pool;
    for (int i = 0; i < 4; ++i) pool.emplace_back(work);
    for (auto& t : pool) t.join();
    b.join();
}
```

---

## 6. Why Threads Need Synchronization

Even `counter++` is not one step. It is a **load**, an **add**, and a **store**. When two threads
interleave those steps, one increment can vanish:

```mermaid
sequenceDiagram
    participant T1 as Thread 1
    participant C as counter (in memory)
    participant T2 as Thread 2
    Note over C: counter = 0
    T1->>C: load → reg = 0
    T2->>C: load → reg = 0
    Note over T1,T2: both add 1 in their own registers
    T1->>C: store 1
    T2->>C: store 1
    Note over C: counter = 1 — one increment lost
```

Step through this yourself with the **data race simulator** in
[Mutexes & Locks](shared_data.md#1-data-races), and see how a mutex or an atomic prevents it.

---

## 7. Cooperative Cancellation with `stop_token`

C++ threads cannot be killed from outside. `std::jthread` gives you a standard way to
*ask* a thread to stop: if the thread function's first parameter is a `std::stop_token`,
`jthread` passes one in, and the thread checks it regularly.

```cpp
#include <chrono>
#include <iostream>
#include <stop_token>
#include <thread>

int main() {
    using namespace std::chrono_literals;

    std::jthread worker{[](std::stop_token st) {
        while (!st.stop_requested()) {
            std::cout << "working...\n";
            std::this_thread::sleep_for(100ms);
        }
        std::cout << "stop requested, cleaning up\n";
    }};

    std::this_thread::sleep_for(350ms);
    worker.request_stop();   // also done automatically by ~jthread()
}
```

```mermaid
sequenceDiagram
    participant M as main thread
    participant S as stop_source (inside jthread)
    participant W as worker
    M->>W: std::jthread worker{fn} starts fn(token)
    loop until stop requested
        W->>S: token.stop_requested()?
        S-->>W: false
        W->>W: do one unit of work
    end
    M->>S: worker.request_stop()
    W->>S: token.stop_requested()?
    S-->>W: true
    W->>W: clean up and return
    M->>W: ~jthread() joins
```

A `std::stop_callback` registers a function that runs when a stop is requested. Use it to
interrupt blocking calls such as a socket read, or (via `std::condition_variable_any`) a wait.

---

## Best Practices

- [x] Prefer `std::jthread` (C++20) over `std::thread`: no forgotten `join()`, built-in cancellation.
- [x] Pass arguments by value; use `std::ref` only when the referenced object clearly outlives the thread.
- [x] Avoid `detach()`. A detached thread that outlives the objects it uses is undefined behavior.
- [x] Do not create one thread per tiny task. Thread creation costs far more than a function call; use [tasks](tasks.md) or a thread pool.
- [x] Treat `hardware_concurrency()` as a hint, not a guarantee.
