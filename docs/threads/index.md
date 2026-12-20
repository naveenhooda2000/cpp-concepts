# Concurrency

Modern machines have many cores. These guides show how to use them from standard C++:
how to start threads, share data between them safely, make them wait for each other, and
hand results back.

```mermaid
flowchart LR
    T["<b>Threads</b><br/>std::thread · std::jthread"] --> S["<b>Shared data</b><br/>mutexes · locks · deadlocks"]
    S --> I["<b>Safe initialization</b><br/>call_once · statics · thread_local"]
    S --> C["<b>Condition variables</b><br/>wait · notify · producer/consumer"]
    C --> K["<b>Tasks</b><br/>async · future · promise"]
    I --> K

    click T href "threads/"
    click S href "shared_data/"
    click I href "thread_safe_init/"
    click C href "condition_variables/"
    click K href "tasks/"
```

| Guide | You will learn | Try it |
| :--- | :--- | :--- |
| [Threads](threads.md) | Launching threads five ways, `join` vs `detach`, passing arguments, `std::jthread` and `stop_token` | Thread lifetime state machine |
| [Mutexes & Locks](shared_data.md) | Data races, mutex and lock types, reader/writer locks, deadlocks and how to avoid them | Data race simulator · deadlock simulator |
| [Thread-Safe Initialization](thread_safe_init.md) | `constexpr`/`constinit`, `std::call_once`, magic statics, `thread_local` | |
| [Condition Variables](condition_variables.md) | The wait/notify protocol, spurious and lost wakeups, bounded queues, C++20 latches and semaphores | Producer/consumer simulator |
| [Tasks](tasks.md) | `std::async` launch policies, promises and futures, `packaged_task`, `shared_future` | |
