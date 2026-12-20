# Shared Data: Mutexes and Locks

Threads become useful when they cooperate on shared data, and dangerous for exactly the same
reason. This page covers how to protect shared data with **mutexes**, how to manage them safely
with **locks**, and how to avoid the classic failure mode of locking: **deadlock**.

---

## 1. Data Races

A **data race** happens when:

1. two threads access the **same memory location**,
2. at least one access is a **write**, and
3. nothing orders the two accesses (no mutex, no atomic, no other synchronization).

A data race is **undefined behavior**. The symptoms range from lost updates and torn reads
to the compiler optimizing your loop into something you never wrote.

<div class="cpp-widget" data-widget="race-simulator"></div>

The fix is to make the read-modify-write sequence a **critical section** that only one
thread can be inside at a time.

---

## 2. `std::mutex`

A mutex (*mut*ual *ex*clusion) has two states, locked and unlocked. `lock()` waits until
the mutex is free and takes it; `unlock()` releases it.

--8<-- "snippets/threads/critical_section.svg"

```cpp
#include <mutex>
#include <thread>

int counter = 0;
std::mutex counter_mutex;

void increment_many() {
    for (int i = 0; i < 100'000; ++i) {
        std::lock_guard<std::mutex> lock(counter_mutex);   // lock() here...
        ++counter;
    }                                                      // ...unlock() here, always
}

int main() {
    std::thread a{increment_many}, b{increment_many};
    a.join();
    b.join();
    // counter == 200'000, every time
}
```

!!! danger "Never call `lock()` / `unlock()` by hand"
    If the code between them throws or returns early, the mutex stays locked forever and
    every other thread blocks. Always let an RAII lock object do the unlocking.

### Mutex types

| Mutex | `lock` / `try_lock` | Timed (`try_lock_for/until`) | Recursive | Shared (reader) locking |
| :--- | :---: | :---: | :---: | :---: |
| `std::mutex` | ✔ | | | |
| `std::timed_mutex` | ✔ | ✔ | | |
| `std::recursive_mutex` | ✔ | | ✔ | |
| `std::recursive_timed_mutex` | ✔ | ✔ | ✔ | |
| `std::shared_mutex` (C++17) | ✔ | | | ✔ |
| `std::shared_timed_mutex` (C++14) | ✔ | ✔ | | ✔ |

A **recursive** mutex may be locked again by the thread that already owns it, and must be
unlocked the same number of times. Reaching for one is usually a sign that the locking
design needs rethinking.

---

## 3. Lock Types (RAII Wrappers)

| Lock | Since | Owns | Key abilities |
| :--- | :--- | :--- | :--- |
| `std::lock_guard` | C++11 | one mutex | Simplest possible scope lock. No unlocking early, not movable |
| `std::scoped_lock` | C++17 | zero or more mutexes | Locks several mutexes **without deadlock**. The default choice |
| `std::unique_lock` | C++11 | one mutex | Deferred / timed / try locking, unlock early, movable. Required by condition variables |
| `std::shared_lock` | C++14 | one shared mutex | Takes **shared** (reader) ownership of a `shared_mutex` |

```mermaid
flowchart TD
    Q1(["Lock more than one mutex at once?"]) -- yes --> SL["<b>std::scoped_lock</b>"]
    Q1 -- no --> Q2(["Waiting on a condition variable?"])
    Q2 -- yes --> UL["<b>std::unique_lock</b>"]
    Q2 -- no --> Q3(["Unlock early, try / timed locking,<br/>or move the lock?"])
    Q3 -- yes --> UL
    Q3 -- no --> Q4(["Read-only access to a shared_mutex?"])
    Q4 -- yes --> SH["<b>std::shared_lock</b>"]
    Q4 -- no --> SC["<b>std::scoped_lock</b><br/>(or lock_guard)"]

    classDef pick fill:#c5cae9,stroke:#3949ab,color:#1a237e
    class SL,UL,SH,SC pick
```

=== "scoped_lock"

    ```cpp
    #include <mutex>

    struct Account {
        std::mutex m;
        long balance = 0;
    };

    void transfer(Account& from, Account& to, long amount) {
        std::scoped_lock lock(from.m, to.m);   // locks both, deadlock-free, in any order
        from.balance -= amount;
        to.balance += amount;
    }
    ```

=== "unique_lock"

    ```cpp
    #include <chrono>
    #include <mutex>

    std::timed_mutex m;

    bool try_update() {
        using namespace std::chrono_literals;
        std::unique_lock<std::timed_mutex> lock(m, std::defer_lock);   // not locked yet
        if (!lock.try_lock_for(10ms)) return false;                    // give up after 10 ms
        // ... critical section ...
        lock.unlock();                // release early
        // ... slow work that needs no lock ...
        return true;
    }
    ```

=== "shared_lock"

    ```cpp
    #include <map>
    #include <mutex>
    #include <optional>
    #include <shared_mutex>
    #include <string>

    class PhoneBook {
    public:
        std::optional<std::string> find(const std::string& name) const {
            std::shared_lock lock(m_);                 // many readers at once
            auto it = entries_.find(name);
            if (it == entries_.end()) return std::nullopt;
            return it->second;
        }

        void add(const std::string& name, std::string number) {
            std::unique_lock lock(m_);                 // writers are exclusive
            entries_[name] = std::move(number);
        }

    private:
        mutable std::shared_mutex m_;
        std::map<std::string, std::string> entries_;
    };
    ```

### Readers and writers

--8<-- "snippets/threads/shared_mutex.svg"

A `shared_mutex` pays off only when reads clearly outnumber writes **and** the critical
sections are long enough to amortize its higher bookkeeping cost. For short critical
sections a plain `std::mutex` is often faster.

---

## 4. Deadlocks

A **deadlock** occurs when threads wait for each other in a cycle, so none of them can ever
proceed. The classic case is two threads locking the same two mutexes in opposite orders.

--8<-- "snippets/threads/deadlock.svg"

```cpp
#include <mutex>

std::mutex a, b;

void thread1() {
    std::lock_guard la(a);
    std::lock_guard lb(b);   // waits for b...
}

void thread2() {
    std::lock_guard lb(b);
    std::lock_guard la(a);   // ...while this waits for a → deadlock
}
```

Step through it yourself and watch the wait-for graph close into a cycle:

<div class="cpp-widget" data-widget="deadlock-simulator"></div>

### How to avoid deadlocks

| Technique | How it breaks the cycle |
| :--- | :--- |
| **`std::scoped_lock(a, b)`** | Acquires all mutexes with a deadlock-avoidance algorithm (lock one, *try* the rest, back off and retry) |
| **Global lock order** | If every thread locks `a` before `b`, no cycle can form |
| **Lock hierarchy** | Give each mutex a level; only allow locking lower levels while holding a higher one |
| **Don't hold a lock while calling unknown code** | Callbacks and virtual functions may try to take locks you already hold |
| **`try_lock` with back-off** | If the second lock fails, release the first and retry later |
| **Keep critical sections short** | Fewer and shorter holds mean fewer chances to interleave badly |

---

## 5. Other Pitfalls

### Leaking protected data

A mutex protects data only if **every** access goes through it. Returning a pointer or
reference to the guarded data leaks it past the lock:

```cpp
#include <mutex>
#include <vector>

class Registry {
public:
    std::vector<int>& items() {          // BUG: caller uses items_ with no lock held
        std::lock_guard lock(m_);
        return items_;
    }
    std::vector<int> snapshot() const {   // OK: return a copy made under the lock
        std::lock_guard lock(m_);
        return items_;
    }
private:
    mutable std::mutex m_;
    std::vector<int> items_;
};
```

### Interface races

Even if each member function locks correctly, a *sequence* of calls can race:

```cpp
#include <stack>

void consume(std::stack<int>& s) {
    // Each call may be individually thread-safe, yet:
    if (!s.empty()) {      // another thread may pop the last element right here...
        int v = s.top();   // ...so this reads an empty stack
        s.pop();
        (void)v;
    }
}
```

Combine the check and the action into **one** locked operation, for example
`std::optional<int> try_pop()`.

---

## Best Practices

- [x] Protect every shared, mutable object with exactly one mutex, and keep them close together (same class).
- [x] Use RAII locks only: `std::scoped_lock` by default, `std::unique_lock` when you need its flexibility.
- [x] Lock multiple mutexes with a single `std::scoped_lock`.
- [x] Hold locks for as short as possible; never do I/O or call unknown code while holding one.
- [x] Never hand out references or pointers to guarded data.
- [x] Consider immutable data or per-thread data ([`thread_local`](thread_safe_init.md#4-thread-local-data)) to avoid sharing altogether.
