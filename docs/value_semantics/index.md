# Value Semantics

C++ is a language of **values**: objects are copied, moved and destroyed according to
precise rules. These guides build up the model from the ground up.

```mermaid
flowchart TD
    A["<b>Value categories</b><br/>lvalue · xvalue · prvalue"] --> B["<b>std::move / std::forward</b><br/>casts that change the category"]
    B --> C["<b>Overload resolution</b><br/>T(const T&amp;) vs T(T&amp;&amp;)"]
    C --> D["<b>Special member functions</b><br/>which ones the compiler generates"]
    A --> E["<b>C++17 copy elision</b><br/>prvalues as initialization recipes"]

    click A href "value_categories_and_guaranteed_copy_elision/"
    click E href "value_categories_and_guaranteed_copy_elision/#3-c17-guaranteed-copy-elision-and-prvalues"
    click B href "move_semantics_and_perfect_forwarding/"
    click C href "move_semantics_and_perfect_forwarding/#3-conditions-under-which-move-falls-back-to-copy"
    click D href "special_member_functions/"
```

| Guide | You will learn |
| :--- | :--- |
| [Value Categories & Copy Elision](value_categories_and_guaranteed_copy_elision.md) | The lvalue / xvalue / prvalue taxonomy and why C++17 can return non-movable types by value |
| [Move Semantics & Perfect Forwarding](move_semantics_and_perfect_forwarding.md) | What `std::move` and `std::forward` really compile to, and when a move silently becomes a copy |
| [Special Member Functions](special_member_functions.md) | The Rule of 0 / 3 / 5 and exactly which constructors the compiler generates |
