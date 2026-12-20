---
hide:
  - navigation
  - toc
---

<div class="cpp-hero" markdown>

# C++ Concepts

Deep-dive guides to modern C++ (C++11 → C++23): value semantics, the type system,
comparisons, containers, standard library customization points, concurrency and smart pointers. Every topic has
**interactive diagrams** and hands-on widgets you can play with.

[Start learning :material-arrow-right:](value_semantics/value_categories_and_guaranteed_copy_elision.md){ .md-button .md-button--primary }
[View on GitHub :fontawesome-brands-github:](https://github.com/naveenhooda2000/cpp-concepts){ .md-button }

</div>

## Learning path

Click any node to jump to that guide. Drag to pan, use the toolbar to zoom or go fullscreen.

```mermaid
flowchart LR
    VC["Value Categories<br/>& Copy Elision"] --> MS["Move Semantics<br/>& Perfect Forwarding"]
    MS --> SMF["Special Member<br/>Functions"]
    TS["The C++<br/>Type System"] --> DE["Implementing<br/>std::decay"]
    TS --> VC
    DE --> MS
    SMF --> SP["Spaceship<br/>Operator &lt;=&gt;"]
    SP --> CT["map vs<br/>unordered_map"]
    CT --> IF["Standard Library<br/>Interfaces"]
    SMF --> IF
    SMF --> SPT["Smart Pointers<br/>from Scratch"]
    IF --> TH["Concurrency:<br/>Threads &amp; Sync"]
    TH --> MM["Memory Model<br/>&amp; Barriers"]

    click VC href "value_semantics/value_categories_and_guaranteed_copy_elision/"
    click MS href "value_semantics/move_semantics_and_perfect_forwarding/"
    click SMF href "value_semantics/special_member_functions/"
    click TS href "type_traits/types/"
    click DE href "type_traits/type_decay/"
    click SP href "spaceship/spaceship/"
    click CT href "containers/map_vs_unordered_map/"
    click IF href "interfaces/interfaces/"
    click TH href "threads/"
    click MM href "memory_model/"
    click SPT href "smart_pointers/"
```

## Topics

<div class="grid cards" markdown>

-   :material-swap-horizontal-bold:{ .lg .middle } **Value Semantics**

    ---

    lvalues, xvalues and prvalues, guaranteed copy elision, `std::move` vs
    `std::forward`, and when the compiler writes your constructors for you.

    [:octicons-arrow-right-24: Value categories](value_semantics/value_categories_and_guaranteed_copy_elision.md) ·
    [Move & forward](value_semantics/move_semantics_and_perfect_forwarding.md) ·
    [Special members](value_semantics/special_member_functions.md)

-   :material-family-tree:{ .lg .middle } **Type System**

    ---

    How C++ types are organized, type traits, cv-qualifiers, deduction with
    `auto` / `decltype`, and building `std::decay` from scratch.

    [:octicons-arrow-right-24: The type system](type_traits/types.md) ·
    [Implementing std::decay](type_traits/type_decay.md)

-   :material-scale-balance:{ .lg .middle } **Comparisons**

    ---

    The three-way comparison operator `<=>`, comparison categories and the
    helpers in `<compare>`.

    [:octicons-arrow-right-24: Spaceship operator](spaceship/spaceship.md)

-   :material-database-search:{ .lg .middle } **Containers**

    ---

    Red-black trees vs hash tables: APIs, iterator guarantees and complexity of
    `std::map` and `std::unordered_map`.

    [:octicons-arrow-right-24: map vs unordered_map](containers/map_vs_unordered_map.md)

-   :material-puzzle:{ .lg .middle } **Interfaces**

    ---

    Extending the standard library: `std::exception`, `pmr::memory_resource`,
    `streambuf`, facets, `view_interface`, `std::hash` and allocators.

    [:octicons-arrow-right-24: Standard library interfaces](interfaces/interfaces.md)

-   :material-lan-connect:{ .lg .middle } **Concurrency**

    ---

    Threads, mutexes and locks, deadlocks, thread-safe initialization,
    condition variables, and tasks with futures and promises.

    [:octicons-arrow-right-24: Threads](threads/threads.md) ·
    [Mutexes & locks](threads/shared_data.md) ·
    [Condition variables](threads/condition_variables.md) ·
    [Tasks](threads/tasks.md)

-   :material-memory:{ .lg .middle } **Memory Model**

    ---

    Reordering and store buffers, happens-before, atomics, the six memory
    orders, and fences (memory barriers), with real x86 and ARM assembly.

    [:octicons-arrow-right-24: The contract](memory_model/contract.md) ·
    [Atomics](memory_model/atomics.md) ·
    [Memory orders](memory_model/memory_orders.md) ·
    [Fences](memory_model/fences.md)

-   :material-arrow-decision:{ .lg .middle } **Smart Pointers**

    ---

    Build `unique_ptr`, `shared_ptr` and `weak_ptr` from scratch: RAII, move-only
    ownership, control blocks, atomic reference counts and breaking cycles.

    [:octicons-arrow-right-24: Overview](smart_pointers/index.md) ·
    [unique_ptr](smart_pointers/unique_ptr.md) ·
    [shared_ptr](smart_pointers/shared_ptr.md) ·
    [weak_ptr](smart_pointers/weak_ptr.md)

-   :material-gesture-tap:{ .lg .middle } **Interactive widgets**

    ---

    Generate special member functions, quiz yourself on value categories,
    provoke data races and deadlocks, break sequential consistency, watch reference counts
    rise and fall, and watch a red-black tree rebalance live.

    [:octicons-arrow-right-24: Try the SMF generator](value_semantics/special_member_functions.md#interactive-generator)

</div>
