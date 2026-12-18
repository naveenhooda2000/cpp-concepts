# C++ Concepts

Deep-dive guides to modern C++ with interactive diagrams, published at
**https://naveenhooda2000.github.io/cpp-concepts/**.

| Section | Guides |
| :--- | :--- |
| Value Semantics | [Value categories & copy elision](docs/value_semantics/value_categories_and_guaranteed_copy_elision.md) · [Move semantics & perfect forwarding](docs/value_semantics/move_semantics_and_perfect_forwarding.md) · [Special member functions](docs/value_semantics/special_member_functions.md) |
| Type System | [The C++ type system](docs/type_traits/types.md) · [Implementing `std::decay`](docs/type_traits/type_decay.md) |
| Comparisons | [The spaceship operator](docs/spaceship/spaceship.md) |
| Containers | [`std::map` vs `std::unordered_map`](docs/containers/map_vs_unordered_map.md) |
| Interfaces | [Standard library interfaces](docs/interfaces/interfaces.md) |

## Running locally

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
mkdocs serve          # http://127.0.0.1:8000
```

Every push to `main` is built with `mkdocs build --strict` and deployed by
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

## Writing content

Pages are Markdown in `docs/`, rendered with [Material for MkDocs](https://squidfunk.github.io/mkdocs-material/).

**Diagrams.** Any ` ```mermaid ` block becomes an interactive diagram (drag to pan,
Ctrl/⌘ + scroll or toolbar to zoom, fullscreen, view source). Make nodes clickable with
Mermaid's `click` directive:

````markdown
```mermaid
flowchart LR
    A[lvalue] --> B[xvalue]
    click B href "#xvalues"
```
````

**Widgets.** Drop in an interactive widget with an empty `div`:

```html
<div class="cpp-widget" data-widget="smf-generator"></div>
```

Available widgets: `smf-generator`, `value-category`, `decay-pipeline`,
`forwarding-explorer`, `move-or-copy`, `map-vs-hash`, `spaceship-category`
(see `docs/assets/javascripts/widgets.js`).

**Math.** `$O(\log n)$` inline and `$$ … $$` blocks are rendered with MathJax.
