# Smart Pointers

A **smart pointer** is a small class that holds a pointer and **deletes the object for you**
when it's no longer needed. You get pointer syntax (`*p`, `p->x`) without having to remember
`delete`.

In this section you'll **build `unique_ptr`, `shared_ptr` and `weak_ptr` yourself**, one
small step at a time. After that, the standard versions hold no surprises.

---

## 1. The Problem with Raw Owning Pointers

```cpp
void render() {
    widget* w = new widget;
    if (!w->ready()) return;   // oops: leaked
    w->draw();                 // if draw() throws: leaked
    delete w;
}
```

Each `new` needs exactly one `delete` on **every** path out of the function, including early
returns and exceptions. Get it wrong and you have one of these bugs:

--8<-- "snippets/smart_pointers/raw_problems.svg"

---

## 2. The One Idea Behind Every Smart Pointer: RAII

C++ guarantees that **a local object's destructor runs when it goes out of scope**, however
the scope is left: normal exit, `return`, `break` or an exception. *Resource Acquisition Is
Initialization* (RAII) puts that guarantee to work. Acquire the resource in a constructor,
release it in the destructor:

```cpp
struct widget_holder {
    widget* ptr;
    explicit widget_holder(widget* p) : ptr(p) {}
    ~widget_holder() { delete ptr; }   // runs on EVERY way out of the scope
};

void render() {
    widget_holder w{new widget};
    if (!w.ptr->ready()) return;      // fine: ~widget_holder deletes it
    w.ptr->draw();                    // throws? fine: ~widget_holder still runs
}
```

That's a smart pointer in its simplest form. The rest of this section is about doing it
*correctly*: what happens when you copy it, move it, share it, or point back at an owner.

---

## 3. Three Kinds of Ownership

--8<-- "snippets/smart_pointers/ownership_models.svg"

| | `unique_ptr<T>` | `shared_ptr<T>` | `weak_ptr<T>` |
| :--- | :--- | :--- | :--- |
| Owners | Exactly one | Any number | None: it only observes |
| Copy | ✘ (compile error) | ✔ adds an owner | ✔ adds an observer |
| Move | ✔ transfers ownership | ✔ transfers ownership | ✔ |
| Size | 1 pointer | 2 pointers | 2 pointers |
| Extra cost | None | Control block + atomic counting | Same control block |
| Deletes the object when | It is destroyed or reset | The **last** owner goes away | Never |

---

## 4. The Learning Path

```mermaid
flowchart LR
    U["<b>unique_ptr</b><br/>RAII · deleted copy ·<br/>move · custom deleters"] --> S["<b>shared_ptr</b><br/>control block · ref count ·<br/>atomics · make_shared"]
    S --> W["<b>weak_ptr</b><br/>weak count · lock() ·<br/>cycles · shared_from_this"]

    click U href "unique_ptr/"
    click S href "shared_ptr/"
    click W href "weak_ptr/"
```

| Guide | You will build | Try it |
| :--- | :--- | :--- |
| [Build unique_ptr](unique_ptr.md) | RAII wrapper → no copies → `release`/`reset` → move → pointer syntax → zero-cost custom deleters → `make_unique` | Ownership playground |
| [Build shared_ptr](shared_ptr.md) | Control block → copy/move/destroy → thread-safe atomic counts → type-erased deleters → `make_shared` | Reference count lab |
| [Build weak_ptr](weak_ptr.md) | Weak count → `lock()` → breaking cycles → `enable_shared_from_this` | weak_ptr lab |

!!! info "Everything here compiles and is tested"
    The code lives in `namespace mini`, so you can compare it side by side with `std`. The
    final headers are
    [`unique_ptr.hpp`](https://github.com/naveenhooda2000/cpp-concepts/blob/main/snippets/smart_pointers/unique_ptr.hpp)
    and
    [`shared_ptr.hpp`](https://github.com/naveenhooda2000/cpp-concepts/blob/main/snippets/smart_pointers/shared_ptr.hpp),
    and the finished code on these pages is pulled straight from them. (Early steps show
    simpler versions that the later steps grow into the final code.)
    [`tests/smart_pointers_test.cpp`](https://github.com/naveenhooda2000/cpp-concepts/blob/main/tests/smart_pointers_test.cpp)
    runs them under AddressSanitizer, UndefinedBehaviorSanitizer and ThreadSanitizer.

!!! tip "Prerequisites"
    You'll use **move semantics** throughout. If `std::move`, rvalue references or `= delete`
    feel shaky, read [Move Semantics](../value_semantics/move_semantics_and_perfect_forwarding.md)
    and [Special Member Functions](../value_semantics/special_member_functions.md) first.

---

## 5. Which One Should I Use?

```mermaid
flowchart TD
    Q1(["Does this code own the object<br/>(is it responsible for deleting it)?"]) -- no --> R["raw pointer <b>T*</b> or reference <b>T&</b><br/>(non-owning, just looking)"]
    Q1 -- yes --> Q2(["Can exactly one owner be named<br/>at any moment?"])
    Q2 -- yes --> U["<b>unique_ptr</b><br/>(the default choice)"]
    Q2 -- "no: lifetime is truly shared" --> S["<b>shared_ptr</b>"]
    S --> Q3(["Does someone need to observe it<br/>without keeping it alive,<br/>or point back at an owner?"])
    Q3 -- yes --> W["<b>weak_ptr</b> for that link"]

    classDef pick fill:#c5cae9,stroke:#3949ab,color:#1a237e
    class U,S,W,R pick
```

Start with `unique_ptr`. It costs nothing, and you can always convert it to a `shared_ptr`
later (`shared_ptr<T> s = std::move(u);`). The reverse isn't possible.
