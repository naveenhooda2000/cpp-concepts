/*
 * Interactive concept widgets.
 *
 * Usage in Markdown:   <div class="cpp-widget" data-widget="smf-generator"></div>
 *
 * Each widget is a plain function that receives its mount element and builds
 * its own DOM. Widgets are mounted on every Material page view (instant
 * navigation included).
 */
(function () {
  "use strict";

  // ---------------------------------------------------------------- helpers

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "class") el.className = v;
        else if (k === "html") el.innerHTML = v;
        else if (k === "text") el.textContent = v;
        else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? "" : v);
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return el;
  }

  function code(text) {
    return h("code", { text: text });
  }

  function svgEl(tag, attrs) {
    var el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }

  function chips(options, selected, onPick, opts) {
    opts = opts || {};
    var wrap = h("div", { class: "w-chips" + (opts.mono === false ? "" : " w-mono") });
    var buttons = options.map(function (opt, i) {
      var b = h("button", {
        type: "button",
        class: "w-chip" + (i === selected ? " is-active" : ""),
        text: opt.label,
        title: opt.title || null,
        onclick: function () {
          buttons.forEach(function (x) { x.classList.remove("is-active"); });
          b.classList.add("is-active");
          onPick(i);
        },
      });
      return b;
    });
    buttons.forEach(function (b) { wrap.appendChild(b); });
    return wrap;
  }

  function frame(el, title, subtitle) {
    el.innerHTML = "";
    el.classList.add("w-frame");
    el.appendChild(
      h("div", { class: "w-head" }, [
        h("span", { class: "w-badge", text: "Interactive" }),
        h("span", { class: "w-title", text: title }),
      ])
    );
    if (subtitle) el.appendChild(h("p", { class: "w-sub", text: subtitle }));
    var body = h("div", { class: "w-body" });
    el.appendChild(body);
    return body;
  }

  // ------------------------------------------- special member function generator

  function smfGenerator(el) {
    var body = frame(
      el,
      "Special member function generator",
      "Tick what you declare yourself. The compiler's decisions update live."
    );

    var decls = [
      { key: "ctor", label: "T(int)", title: "Any other user-declared constructor" },
      { key: "dtor", label: "~T()" },
      { key: "cc", label: "T(const T&)" },
      { key: "ca", label: "T& operator=(const T&)" },
      { key: "mc", label: "T(T&&)" },
      { key: "ma", label: "T& operator=(T&&)" },
    ];
    var state = {};

    var form = h("div", { class: "w-toggles" });
    decls.forEach(function (d) {
      var input = h("input", {
        type: "checkbox",
        onchange: function () { state[d.key] = input.checked; update(); },
      });
      form.appendChild(h("label", { class: "w-toggle", title: d.title || null }, [input, code(d.label)]));
    });

    var grid = h("div", { class: "w-smf-grid" });
    var verdict = h("div", { class: "w-callout" });
    var snippet = h("pre", { class: "w-code" });

    body.appendChild(h("div", { class: "w-label", text: "You declare:" }));
    body.appendChild(form);
    body.appendChild(h("div", { class: "w-label", text: "Compiler provides:" }));
    body.appendChild(grid);
    body.appendChild(verdict);
    body.appendChild(snippet);

    var STATUS = {
      user: ["User-declared", "s-user"],
      gen: ["Implicitly generated", "s-gen"],
      dep: ["Generated (deprecated)", "s-dep"],
      deleted: ["Implicitly deleted", "s-del"],
      none: ["Not declared", "s-none"],
    };

    function compute(s) {
      var anyCtor = s.ctor || s.cc || s.mc;
      var anyMove = s.mc || s.ma;
      var r = {};
      r.def = anyCtor ? ["none", "A user-declared constructor suppresses the default constructor."] : ["gen", "No user-declared constructors."];
      r.dtor = s.dtor ? ["user", ""] : ["gen", "Always generated unless declared."];

      function copy(own, other) {
        if (s[own]) return ["user", ""];
        if (anyMove) return ["deleted", "A user-declared move operation deletes the implicit copy operations."];
        if (s.dtor || s[other]) return ["dep", "Still generated, but deprecated because a destructor or the other copy operation is user-declared."];
        return ["gen", "No user-declared move operations."];
      }
      r.cc = copy("cc", "ca");
      r.ca = copy("ca", "cc");

      function move(own) {
        if (s[own]) return ["user", ""];
        var blockers = [];
        if (s.cc) blockers.push("copy constructor");
        if (s.ca) blockers.push("copy assignment");
        if (s.dtor) blockers.push("destructor");
        if (own === "mc" && s.ma) blockers.push("move assignment");
        if (own === "ma" && s.mc) blockers.push("move constructor");
        if (blockers.length) return ["none", "Suppressed by the user-declared " + blockers.join(", ") + "."];
        return ["gen", "No user-declared copy, move or destructor."];
      }
      r.mc = move("mc");
      r.ma = move("ma");
      return r;
    }

    var names = [
      ["def", "Default ctor", "T()"],
      ["dtor", "Destructor", "~T()"],
      ["cc", "Copy ctor", "T(const T&)"],
      ["ca", "Copy assign", "operator=(const T&)"],
      ["mc", "Move ctor", "T(T&&)"],
      ["ma", "Move assign", "operator=(T&&)"],
    ];

    function update() {
      var r = compute(state);
      grid.innerHTML = "";
      names.forEach(function (n) {
        var st = STATUS[r[n[0]][0]];
        grid.appendChild(
          h("div", { class: "w-smf-card " + st[1] }, [
            h("div", { class: "w-smf-name", text: n[1] }),
            h("code", { text: n[2] }),
            h("div", { class: "w-smf-status", text: st[0] }),
            r[n[0]][1] ? h("div", { class: "w-smf-why", text: r[n[0]][1] }) : null,
          ])
        );
      });

      // What does `T b = std::move(a);` do?
      var mc = r.mc[0], cc = r.cc[0];
      var text, cls;
      if (mc === "user" || mc === "gen") {
        text = "T b = std::move(a);  →  calls the move constructor.";
        cls = "ok";
      } else if (cc === "deleted") {
        text = "T b = std::move(a);  →  compile error: no usable move or copy constructor.";
        cls = "bad";
      } else {
        text = "T b = std::move(a);  →  silently falls back to the COPY constructor (no move constructor is declared).";
        cls = "warn";
      }
      verdict.className = "w-callout is-" + cls;
      verdict.textContent = text;

      var lines = ["class T {", "public:"];
      if (state.ctor) lines.push("    T(int);");
      if (state.dtor) lines.push("    ~T();");
      if (state.cc) lines.push("    T(const T&);");
      if (state.ca) lines.push("    T& operator=(const T&);");
      if (state.mc) lines.push("    T(T&&);");
      if (state.ma) lines.push("    T& operator=(T&&);");
      var count = decls.filter(function (d) { return state[d.key] && d.key !== "ctor"; }).length;
      if (count === 0) lines.push("    // Rule of Zero: let the compiler generate everything");
      else if (count < 5) lines.push("    // Rule of Five: declare the rest explicitly (= default / = delete)");
      lines.push("};");
      snippet.textContent = lines.join("\n");
    }
    update();
  }

  // ---------------------------------------------------- value category explorer

  function valueCategory(el) {
    var body = frame(
      el,
      "Value category explorer",
      "Pick an expression to see where it lives in the taxonomy — or switch to quiz mode."
    );

    var EXPRS = [
      { e: "x", ctx: "int x = 0;", cat: "lvalue", why: "A named variable always has identity and is not implicitly movable." },
      { e: "std::move(x)", ctx: "int x = 0;", cat: "xvalue", why: "std::move casts to T&&; the result keeps identity but may be moved from." },
      { e: "42", ctx: "", cat: "prvalue", why: "Non-string literals compute a value; they have no identity." },
      { e: "a + b", ctx: "int a, b;", cat: "prvalue", why: "Built-in arithmetic produces a fresh value." },
      { e: "\"hello\"", ctx: "", cat: "lvalue", why: "String literals are arrays with static storage — they have an address." },
      { e: "v[0]", ctx: "std::vector<int> v;", cat: "lvalue", why: "operator[] returns int&; a function returning an lvalue reference is an lvalue." },
      { e: "std::string(\"hi\")", ctx: "", cat: "prvalue", why: "A functional cast to a non-reference type creates a prvalue." },
      { e: "std::move(p).first", ctx: "std::pair<int,int> p;", cat: "xvalue", why: "Member access on an xvalue is an xvalue." },
      { e: "++i", ctx: "int i;", cat: "lvalue", why: "Pre-increment returns the object itself." },
      { e: "i++", ctx: "int i;", cat: "prvalue", why: "Post-increment returns a copy of the old value." },
      { e: "make()", ctx: "Widget make();", cat: "prvalue", why: "Calling a function that returns by value yields a prvalue." },
      { e: "take()", ctx: "Widget&& take();", cat: "xvalue", why: "Calling a function returning an rvalue reference yields an xvalue." },
      { e: "[] {}", ctx: "", cat: "prvalue", why: "A lambda expression is a prvalue of a unique closure type." },
      { e: "this", ctx: "inside a member function", cat: "prvalue", why: "`this` is a prvalue pointer; you cannot take its address." },
      { e: "*ptr", ctx: "int* ptr;", cat: "lvalue", why: "Dereferencing a pointer designates an object — an lvalue." },
    ];

    var NODES = {
      expression: { x: 300, y: 34, label: "expression" },
      glvalue: { x: 170, y: 110, label: "glvalue", sub: "has identity" },
      rvalue: { x: 430, y: 110, label: "rvalue", sub: "can be moved from" },
      lvalue: { x: 80, y: 196, label: "lvalue", leaf: true },
      xvalue: { x: 300, y: 196, label: "xvalue", leaf: true },
      prvalue: { x: 520, y: 196, label: "prvalue", leaf: true },
    };
    var EDGES = [
      ["expression", "glvalue"], ["expression", "rvalue"],
      ["glvalue", "lvalue"], ["glvalue", "xvalue"],
      ["rvalue", "xvalue"], ["rvalue", "prvalue"],
    ];
    var PARENTS = { lvalue: ["glvalue"], xvalue: ["glvalue", "rvalue"], prvalue: ["rvalue"] };
    var PROPS = {
      lvalue: ["Identity ✔", "Movable ✘"],
      xvalue: ["Identity ✔", "Movable ✔"],
      prvalue: ["Identity ✘", "Movable ✔"],
    };

    var svg = svgEl("svg", { viewBox: "0 0 600 232", class: "w-vc-svg", role: "img" });
    var edgeEls = {}, nodeEls = {};
    EDGES.forEach(function (e) {
      var a = NODES[e[0]], b = NODES[e[1]];
      var line = svgEl("line", { x1: a.x, y1: a.y + 16, x2: b.x, y2: b.y - 18, class: "w-vc-edge" });
      svg.appendChild(line);
      edgeEls[e[0] + ">" + e[1]] = line;
    });
    Object.keys(NODES).forEach(function (k) {
      var n = NODES[k];
      var g = svgEl("g", { class: "w-vc-node" + (n.leaf ? " is-leaf" : ""), transform: "translate(" + n.x + "," + n.y + ")" });
      g.appendChild(svgEl("rect", { x: -62, y: -18, width: 124, height: n.sub ? 44 : 36, rx: 10 }));
      var t = svgEl("text", { y: n.sub ? -1 : 5, "text-anchor": "middle", class: "w-vc-label" });
      t.textContent = n.label;
      g.appendChild(t);
      if (n.sub) {
        var s = svgEl("text", { y: 17, "text-anchor": "middle", class: "w-vc-sublabel" });
        s.textContent = n.sub;
        g.appendChild(s);
      }
      if (n.leaf) g.addEventListener("click", function () { onLeafClick(k); });
      svg.appendChild(g);
      nodeEls[k] = g;
    });

    var info = h("div", { class: "w-callout" });
    var modeBar = h("div", { class: "w-row" });
    var exprBar = h("div");
    var score = { right: 0, total: 0 };
    var quiz = null;

    function highlight(cat) {
      Object.keys(nodeEls).forEach(function (k) { nodeEls[k].classList.remove("is-on", "is-path"); });
      Object.keys(edgeEls).forEach(function (k) { edgeEls[k].classList.remove("is-on"); });
      if (!cat) return;
      nodeEls[cat].classList.add("is-on");
      nodeEls.expression.classList.add("is-path");
      PARENTS[cat].forEach(function (p) {
        nodeEls[p].classList.add("is-path");
        edgeEls[p + ">" + cat].classList.add("is-on");
        edgeEls["expression>" + p].classList.add("is-on");
      });
    }

    function explain(item) {
      info.className = "w-callout";
      info.innerHTML = "";
      info.appendChild(h("div", { class: "w-vc-expr" }, [
        code(item.e),
        item.ctx ? h("span", { class: "w-muted", text: "  given  " }) : null,
        item.ctx ? code(item.ctx) : null,
      ]));
      info.appendChild(h("div", {}, [
        h("strong", { text: item.cat }),
        " · " + PROPS[item.cat].join(" · "),
      ]));
      info.appendChild(h("div", { class: "w-muted", text: item.why }));
    }

    function exploreMode() {
      quiz = null;
      exprBar.innerHTML = "";
      exprBar.appendChild(
        chips(EXPRS.map(function (x) { return { label: x.e, title: x.ctx }; }), 0, function (i) {
          highlight(EXPRS[i].cat);
          explain(EXPRS[i]);
        })
      );
      highlight(EXPRS[0].cat);
      explain(EXPRS[0]);
    }

    function nextQuestion() {
      quiz = EXPRS[Math.floor(Math.random() * EXPRS.length)];
      highlight(null);
      exprBar.innerHTML = "";
      exprBar.appendChild(h("div", { class: "w-quiz-q" }, [
        "What is the value category of ",
        code(quiz.e),
        quiz.ctx ? " given " : "",
        quiz.ctx ? code(quiz.ctx) : null,
        " ?",
      ]));
      info.className = "w-callout";
      info.textContent = "Click lvalue, xvalue or prvalue in the diagram.   Score: " + score.right + " / " + score.total;
    }

    function onLeafClick(cat) {
      if (!quiz) {
        var item = EXPRS.filter(function (x) { return x.cat === cat; })[0];
        highlight(cat);
        info.className = "w-callout";
        info.innerHTML = "";
        info.appendChild(h("div", {}, [h("strong", { text: cat }), " · " + PROPS[cat].join(" · ")]));
        info.appendChild(h("div", { class: "w-muted" }, ["Example: ", code(item.e)]));
        return;
      }
      score.total++;
      var ok = cat === quiz.cat;
      if (ok) score.right++;
      highlight(quiz.cat);
      explain(quiz);
      info.classList.add(ok ? "is-ok" : "is-bad");
      info.insertBefore(
        h("div", { text: (ok ? "✔ Correct!" : "✘ Not quite — it's a " + quiz.cat + ".") + "   Score: " + score.right + " / " + score.total }),
        info.firstChild
      );
      info.appendChild(h("button", { type: "button", class: "w-btn", text: "Next question →", onclick: nextQuestion }));
      quiz = null;
    }

    modeBar.appendChild(
      chips([{ label: "Explore" }, { label: "Quiz me" }], 0, function (i) {
        if (i === 0) exploreMode();
        else nextQuestion();
      }, { mono: false })
    );

    body.appendChild(modeBar);
    body.appendChild(exprBar);
    body.appendChild(h("div", { class: "w-svg-wrap" }, [svg]));
    body.appendChild(info);
    exploreMode();
  }

  // ------------------------------------------------------------ decay pipeline

  function decayPipeline(el) {
    var body = frame(el, "std::decay step by step", "Choose an input type and watch it flow through the pipeline.");

    var CASES = [
      ["int", "int", "other", "int"],
      ["const int", "const int", "other", "int"],
      ["const int&", "const int", "other", "int"],
      ["int&&", "int", "other", "int"],
      ["int* const", "int* const", "other", "int*"],
      ["const int*", "const int*", "other", "const int*"],
      ["int[5]", "int[5]", "array", "int*"],
      ["const int[5]", "const int[5]", "array", "const int*"],
      ["int(&)[5]", "int[5]", "array", "int*"],
      ["int[5][10]", "int[5][10]", "array", "int(*)[10]"],
      ["void(int, double)", "void(int, double)", "func", "void(*)(int, double)"],
      ["void(&)(int)", "void(int)", "func", "void(*)(int)"],
    ];
    var BRANCH_INFO = {
      array: ["Array?", "remove_extent_t<U>*"],
      func: ["Function?", "add_pointer_t<U>"],
      other: ["Anything else", "remove_cv_t<U>"],
    };

    var stage = h("div", { class: "w-decay" });
    var timers = [];

    function box(cls, title, value) {
      return h("div", { class: "w-decay-box " + cls }, [
        h("div", { class: "w-decay-title", text: title }),
        h("code", { text: value }),
      ]);
    }

    function show(i) {
      timers.forEach(clearTimeout);
      timers = [];
      var c = CASES[i];
      stage.innerHTML = "";
      var steps = [
        box("step", "Input T", c[0]),
        h("div", { class: "w-decay-arrow step", text: "remove_reference" }),
        box("step", "U", c[1]),
      ];
      var branches = h("div", { class: "w-decay-branches step" });
      ["array", "func", "other"].forEach(function (k) {
        branches.appendChild(
          h("div", { class: "w-decay-branch" + (k === c[2] ? " is-taken" : "") }, [
            h("div", { class: "w-decay-title", text: BRANCH_INFO[k][0] }),
            h("code", { text: BRANCH_INFO[k][1] }),
          ])
        );
      });
      steps.push(branches);
      steps.push(h("div", { class: "w-decay-arrow step", text: "result" }));
      steps.push(box("step is-result", "my_decay_t<T>", c[3]));
      steps.forEach(function (s, n) {
        stage.appendChild(s);
        timers.push(setTimeout(function () { s.classList.add("is-shown"); }, 120 * n));
      });
    }

    body.appendChild(chips(CASES.map(function (c) { return { label: c[0] }; }), 2, show));
    body.appendChild(stage);
    show(2);
  }

  // ------------------------------------------------------- forwarding explorer

  function forwardingExplorer(el) {
    var body = frame(
      el,
      "Perfect forwarding explorer",
      "Call wrapper(...) with different arguments and trace deduction, collapsing and the constructor chosen."
    );

    body.appendChild(h("pre", { class: "w-code", text:
      "Widget w;  const Widget cw;\n\n" +
      "template <typename T>\n" +
      "void wrapper(T&& arg) {\n" +
      "    Widget copy = std::forward<T>(arg);\n" +
      "}" }));

    var CASES = [
      { arg: "wrapper(w)", cat: "lvalue", T: "Widget&", raw: "Widget& &&", param: "Widget&", fwd: "lvalue (Widget&)", ctor: "copy constructor", moveAlt: ["warn", "std::move(arg) would MOVE from the caller's w, leaving it in a moved-from state!"] },
      { arg: "wrapper(cw)", cat: "const lvalue", T: "const Widget&", raw: "const Widget& &&", param: "const Widget&", fwd: "lvalue (const Widget&)", ctor: "copy constructor", moveAlt: ["ok", "std::move(arg) yields const Widget&& — binds only to the copy constructor, so it still copies."] },
      { arg: "wrapper(Widget{})", cat: "prvalue", T: "Widget", raw: "Widget&&", param: "Widget&&", fwd: "xvalue (Widget&&)", ctor: "move constructor", moveAlt: ["ok", "std::move(arg) is equivalent here — also moves."] },
      { arg: "wrapper(std::move(w))", cat: "xvalue", T: "Widget", raw: "Widget&&", param: "Widget&&", fwd: "xvalue (Widget&&)", ctor: "move constructor", moveAlt: ["ok", "std::move(arg) is equivalent here — also moves."] },
    ];

    var table = h("div", { class: "w-trace" });
    function row(label, value, note) {
      return h("div", { class: "w-trace-row" }, [
        h("div", { class: "w-trace-k", text: label }),
        h("div", { class: "w-trace-v" }, [code(value), note ? h("span", { class: "w-muted", text: "  " + note }) : null]),
      ]);
    }
    var alt = h("div", { class: "w-callout" });

    function show(i) {
      var c = CASES[i];
      table.innerHTML = "";
      table.appendChild(row("Argument category", c.cat));
      table.appendChild(row("T deduced as", c.T));
      table.appendChild(row("Parameter T&&", c.param, c.raw !== c.param ? "(" + c.raw + " collapses to " + c.param + ")" : "(no collapsing needed)"));
      table.appendChild(row("arg inside wrapper", "lvalue", "(it has a name!)"));
      table.appendChild(row("std::forward<T>(arg)", c.fwd));
      table.appendChild(row("Constructor chosen", c.ctor));
      alt.className = "w-callout is-" + c.moveAlt[0];
      alt.innerHTML = "";
      alt.appendChild(h("strong", { text: "If you wrote std::move(arg) instead: " }));
      alt.appendChild(document.createTextNode(c.moveAlt[1]));
    }

    body.appendChild(chips(CASES.map(function (c) { return { label: c.arg }; }), 0, show));
    body.appendChild(table);
    body.appendChild(alt);
    show(0);
  }

  // ---------------------------------------------------------- move or copy?

  function moveOrCopy(el) {
    var body = frame(el, "Will it move or copy?", "Combine the conditions and see what the compiler actually does.");
    var s = { cnst: 0, mc: 0, ctx: 0 };

    var CNST = [{ label: "Widget a" }, { label: "const Widget a" }];
    var MC = [
      { label: "Widget(Widget&&) noexcept" },
      { label: "Widget(Widget&&)  // may throw" },
      { label: "not declared (user copy ctor)" },
      { label: "Widget(Widget&&) = delete" },
    ];
    var CTX = [{ label: "Widget b = std::move(a);" }, { label: "std::vector<Widget> grows" }];

    var out = h("div", { class: "w-callout w-big" });

    function decide() {
      if (s.cnst === 1) {
        return ["copy", "warn", "std::move on a const object yields const Widget&&, which cannot bind to Widget&&. The copy constructor (const Widget&) is chosen."];
      }
      if (s.mc === 2) {
        return ["copy", "warn", "No move constructor exists (a user-declared copy constructor suppresses it), so const Widget& is the best match."];
      }
      if (s.mc === 3) {
        if (s.ctx === 0) return ["compile error", "bad", "A deleted move constructor still participates in overload resolution and wins — then the call is ill-formed."];
        return ["copy", "warn", "std::move_if_noexcept sees the type is not nothrow-move-constructible but is copyable, so the vector copies."];
      }
      if (s.mc === 1 && s.ctx === 1) {
        return ["copy", "warn", "The move constructor may throw. To keep the strong exception guarantee, std::vector copies elements during reallocation instead."];
      }
      return ["move", "ok", "A usable move constructor is selected."];
    }

    function update() {
      var d = decide();
      out.className = "w-callout w-big is-" + d[1];
      out.innerHTML = "";
      out.appendChild(h("div", { class: "w-verdict", text: d[0].toUpperCase() }));
      out.appendChild(h("div", { text: d[2] }));
    }

    body.appendChild(h("div", { class: "w-label", text: "Object" }));
    body.appendChild(chips(CNST, 0, function (i) { s.cnst = i; update(); }));
    body.appendChild(h("div", { class: "w-label", text: "Move constructor" }));
    body.appendChild(chips(MC, 0, function (i) { s.mc = i; update(); }));
    body.appendChild(h("div", { class: "w-label", text: "Context" }));
    body.appendChild(chips(CTX, 0, function (i) { s.ctx = i; update(); }));
    body.appendChild(out);
    update();
  }

  // ----------------------------------------- std::map vs std::unordered_map lab

  function mapVsHash(el) {
    var body = frame(
      el,
      "Container lab: red-black tree vs hash table",
      "Insert integer keys into both containers and compare their internal structure and iteration order."
    );

    var PRIMES = [5, 11, 23, 47, 97, 197];
    var tree, buckets, size, lastKey, banner;

    function reset() {
      tree = { root: null };
      buckets = new Array(PRIMES[0]).fill(0).map(function () { return []; });
      size = 0;
      lastKey = null;
      banner = null;
    }

    function rotL(t, x) {
      var y = x.right;
      x.right = y.left;
      if (y.left) y.left.parent = x;
      y.parent = x.parent;
      if (!x.parent) t.root = y;
      else if (x === x.parent.left) x.parent.left = y;
      else x.parent.right = y;
      y.left = x;
      x.parent = y;
    }
    function rotR(t, x) {
      var y = x.left;
      x.left = y.right;
      if (y.right) y.right.parent = x;
      y.parent = x.parent;
      if (!x.parent) t.root = y;
      else if (x === x.parent.right) x.parent.right = y;
      else x.parent.left = y;
      y.right = x;
      x.parent = y;
    }

    // Returns the number of key comparisons, or -1 if the key already exists.
    function treeInsert(key) {
      var y = null, x = tree.root, steps = 0;
      while (x) {
        steps++;
        y = x;
        if (key === x.key) return -1;
        x = key < x.key ? x.left : x.right;
      }
      var z = { key: key, left: null, right: null, parent: y, red: true };
      if (!y) tree.root = z;
      else if (key < y.key) y.left = z;
      else y.right = z;
      while (z.parent && z.parent.red) {
        var p = z.parent, g = p.parent, u;
        if (p === g.left) {
          u = g.right;
          if (u && u.red) { p.red = false; u.red = false; g.red = true; z = g; }
          else {
            if (z === p.right) { z = p; rotL(tree, z); p = z.parent; }
            p.red = false; g.red = true; rotR(tree, g);
          }
        } else {
          u = g.left;
          if (u && u.red) { p.red = false; u.red = false; g.red = true; z = g; }
          else {
            if (z === p.left) { z = p; rotR(tree, z); p = z.parent; }
            p.red = false; g.red = true; rotL(tree, g);
          }
        }
      }
      tree.root.red = false;
      return steps;
    }

    function hashInsert(key) {
      var n = buckets.length;
      var b = buckets[key % n];
      if (b.indexOf(key) !== -1) return -1;
      if ((size + 1) / n > 1.0) {
        var next = PRIMES.filter(function (p) { return p >= n * 2; })[0] || n * 2 + 1;
        var old = buckets;
        buckets = new Array(next).fill(0).map(function () { return []; });
        old.forEach(function (chain) {
          chain.slice().reverse().forEach(function (k) { buckets[k % next].unshift(k); });
        });
        banner = "Rehash! bucket_count " + n + " → " + next + ". Every existing iterator is now invalidated.";
        n = next;
      } else {
        banner = null;
      }
      buckets[key % n].unshift(key);
      size++;
      return buckets[key % n].length;
    }

    function inorder(node, out) {
      if (!node) return out;
      inorder(node.left, out);
      out.push(node.key);
      inorder(node.right, out);
      return out;
    }

    var input = h("input", { type: "number", min: "0", max: "999", value: "42", class: "w-input", "aria-label": "Key" });
    var msg = h("div", { class: "w-callout" });
    var treeBox = h("div", { class: "w-svg-wrap w-tree" });
    var hashBox = h("div", { class: "w-buckets" });
    var mapOrder = h("div", { class: "w-order" });
    var hashOrder = h("div", { class: "w-order" });

    function insert(key) {
      if (!(key >= 0 && key <= 999)) { msg.className = "w-callout is-bad"; msg.textContent = "Use keys from 0 to 999."; return; }
      var ts = treeInsert(key);
      if (ts === -1) { msg.className = "w-callout is-warn"; msg.textContent = "Key " + key + " already exists — both containers keep keys unique; insert() is a no-op."; return; }
      var hs = hashInsert(key);
      lastKey = key;
      msg.className = "w-callout" + (banner ? " is-warn" : "");
      msg.textContent =
        "Inserted " + key + ".  std::map: " + ts + " comparison" + (ts === 1 ? "" : "s") + " walking the tree.  " +
        "std::unordered_map: hash(" + key + ") % " + buckets.length + " = bucket " + (key % buckets.length) + "." +
        (banner ? "   " + banner : "");
      render();
    }

    function renderTree() {
      treeBox.innerHTML = "";
      var keys = inorder(tree.root, []);
      if (!keys.length) { treeBox.appendChild(h("div", { class: "w-muted w-empty", text: "Empty tree" })); return; }
      var pos = {}, depth = 0;
      keys.forEach(function (k, i) { pos[k] = { i: i }; });
      (function walk(n, d) {
        if (!n) return;
        pos[n.key].d = d;
        depth = Math.max(depth, d);
        walk(n.left, d + 1);
        walk(n.right, d + 1);
      })(tree.root, 0);
      var dx = 44, dy = 56, w = Math.max(keys.length * dx, 200), hgt = (depth + 1) * dy + 10;
      var svg = svgEl("svg", { viewBox: "0 0 " + w + " " + hgt, width: w, height: hgt, class: "w-tree-svg" });
      function X(k) { return pos[k].i * dx + dx / 2 + (w - keys.length * dx) / 2; }
      function Y(k) { return pos[k].d * dy + 26; }
      (function edges(n) {
        if (!n) return;
        [n.left, n.right].forEach(function (c) {
          if (!c) return;
          svg.appendChild(svgEl("line", { x1: X(n.key), y1: Y(n.key), x2: X(c.key), y2: Y(c.key), class: "w-tree-edge" }));
          edges(c);
        });
      })(tree.root);
      (function nodes(n) {
        if (!n) return;
        var g = svgEl("g", { class: "w-tree-node " + (n.red ? "is-red" : "is-black") + (n.key === lastKey ? " is-new" : "") });
        g.appendChild(svgEl("circle", { cx: X(n.key), cy: Y(n.key), r: 17 }));
        var t = svgEl("text", { x: X(n.key), y: Y(n.key) + 4, "text-anchor": "middle" });
        t.textContent = n.key;
        g.appendChild(t);
        svg.appendChild(g);
        nodes(n.left);
        nodes(n.right);
      })(tree.root);
      treeBox.appendChild(svg);
    }

    function renderBuckets() {
      hashBox.innerHTML = "";
      buckets.forEach(function (chain, i) {
        var rowEl = h("div", { class: "w-bucket" + (banner ? " is-rehashed" : "") }, [h("span", { class: "w-bucket-idx", text: "[" + i + "]" })]);
        chain.forEach(function (k) {
          rowEl.appendChild(h("span", { class: "w-bucket-arrow", text: "→" }));
          rowEl.appendChild(h("span", { class: "w-bucket-key" + (k === lastKey ? " is-new" : ""), text: String(k) }));
        });
        hashBox.appendChild(rowEl);
      });
    }

    function render() {
      renderTree();
      renderBuckets();
      var lf = (size / buckets.length).toFixed(2);
      mapOrder.innerHTML = "";
      mapOrder.appendChild(h("span", { class: "w-muted", text: "for (auto& [k, v] : map)  →  " }));
      mapOrder.appendChild(code(inorder(tree.root, []).join(", ") || "∅"));
      hashOrder.innerHTML = "";
      hashOrder.appendChild(h("span", { class: "w-muted", text: "load_factor() = " + lf + " · for (auto& [k, v] : umap)  →  " }));
      var order = [];
      buckets.forEach(function (c) { order = order.concat(c); });
      hashOrder.appendChild(code(order.join(", ") || "∅"));
    }

    var controls = h("div", { class: "w-row" }, [
      input,
      h("button", { type: "button", class: "w-btn w-btn-primary", text: "Insert", onclick: function () { insert(parseInt(input.value, 10)); } }),
      h("button", { type: "button", class: "w-btn", text: "Insert random", onclick: function () { insert(Math.floor(Math.random() * 100)); } }),
      h("button", { type: "button", class: "w-btn", text: "Insert 1…10 in order", onclick: function () { for (var k = 1; k <= 10; k++) insert(k); } }),
      h("button", { type: "button", class: "w-btn", text: "Reset", onclick: function () { reset(); msg.className = "w-callout"; msg.textContent = "Cleared."; render(); } }),
    ]);
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") insert(parseInt(input.value, 10)); });

    body.appendChild(controls);
    body.appendChild(msg);
    body.appendChild(h("div", { class: "w-two" }, [
      h("div", { class: "w-panel" }, [
        h("div", { class: "w-panel-title", html: "<code>std::map</code> — red-black tree" }),
        treeBox,
        mapOrder,
      ]),
      h("div", { class: "w-panel" }, [
        h("div", { class: "w-panel-title", html: "<code>std::unordered_map</code> — buckets (max_load_factor = 1.0)" }),
        hashBox,
        hashOrder,
      ]),
    ]));
    body.appendChild(h("p", { class: "w-muted w-small", text:
      "Simplified model: std::hash<int> is the identity function in libstdc++ and libc++; real implementations start with a larger bucket count." }));

    reset();
    [17, 8, 42, 29, 63].forEach(function (k) { treeInsert(k); hashInsert(k); });
    banner = null;
    msg.textContent = "Pre-filled with 17, 8, 42, 29, 63 — the load factor is exactly 1.0, so the next insert triggers a rehash. Try “Insert 1…10 in order” to watch the tree rebalance.";
    render();
  }

  // ------------------------------------------------ spaceship category deducer

  function spaceshipCategory(el) {
    var body = frame(
      el,
      "What does = default return?",
      "Pick the member types of a struct. A defaulted operator<=> returns the weakest category among its members."
    );

    var MEMBERS = [
      { t: "int", name: "id", cat: 0 },
      { t: "std::string", name: "name", cat: 0 },
      { t: "Widget*", name: "ptr", cat: 0 },
      { t: "CaseInsensitiveString", name: "tag", cat: 1 },
      { t: "double", name: "score", cat: 2 },
      { t: "std::vector<float>", name: "samples", cat: 2 },
    ];
    var CATS = ["std::strong_ordering", "std::weak_ordering", "std::partial_ordering"];
    var picked = { 0: true, 1: true };

    var toggles = h("div", { class: "w-toggles" });
    MEMBERS.forEach(function (m, i) {
      var input = h("input", { type: "checkbox", onchange: function () { picked[i] = input.checked; update(); } });
      input.checked = !!picked[i];
      toggles.appendChild(h("label", { class: "w-toggle" }, [input, code(m.t)]));
    });

    var ladder = h("div", { class: "w-ladder" });
    var snippet = h("pre", { class: "w-code" });

    function update() {
      var chosen = MEMBERS.filter(function (m, i) { return picked[i]; });
      var cat = chosen.reduce(function (acc, m) { return Math.max(acc, m.cat); }, 0);
      ladder.innerHTML = "";
      CATS.forEach(function (c, i) {
        if (i) ladder.appendChild(h("span", { class: "w-ladder-arrow", text: "→" }));
        ladder.appendChild(h("span", { class: "w-ladder-step" + (i === cat ? " is-on" : ""), text: c.replace("std::", "") }));
      });
      var lines = ["struct Record {"];
      chosen.forEach(function (m) { lines.push("    " + m.t + " " + m.name + ";"); });
      lines.push("");
      lines.push("    auto operator<=>(const Record&) const = default;");
      lines.push("    // deduced return type: " + CATS[cat]);
      lines.push("};");
      snippet.textContent = lines.join("\n");
    }

    body.appendChild(toggles);
    body.appendChild(ladder);
    body.appendChild(snippet);
    update();
  }

  // ------------------------------------------------------- data race simulator

  function threadColumn(name, cls) {
    var state = h("span", { class: "w-state" });
    var list = h("div");
    var reg = h("div", { class: "w-reg" });
    var btn = h("button", { type: "button", class: "w-btn", text: "Step " + name });
    var col = h("div", { class: "w-thread " + cls }, [
      h("div", { class: "w-thread-head" }, [h("span", { text: name }), state]),
      list,
      reg,
      btn,
    ]);
    return { col: col, state: state, list: list, reg: reg, btn: btn };
  }

  function setState(badge, kind, text) {
    badge.className = "w-state is-" + kind;
    badge.textContent = text;
  }

  function raceSimulator(el) {
    var body = frame(
      el,
      "Data race simulator",
      "Two threads each execute counter++ once. Step them in any order you like — can you make an increment disappear?"
    );

    var MODES = [
      { label: "int counter", prog: [["load", "reg = counter;"], ["add", "reg = reg + 1;"], ["store", "counter = reg;"]] },
      { label: "std::mutex", prog: [["lock", "m.lock();"], ["load", "reg = counter;"], ["add", "reg = reg + 1;"], ["store", "counter = reg;"], ["unlock", "m.unlock();"]] },
      { label: "std::atomic<int>", prog: [["fetch_add", "counter.fetch_add(1);"]] },
    ];
    var mode = 0, s, timers = [];

    function fresh() {
      return { counter: 0, owner: null, th: [{ pc: 0, reg: null, blocked: false }, { pc: 0, reg: null, blocked: false }] };
    }

    // Executes one instruction of thread i. Returns the executed source line,
    // "blocked" if the thread cannot make progress, or null when finished.
    function exec(state, i) {
      var prog = MODES[mode].prog, t = state.th[i];
      if (t.pc >= prog.length) return null;
      var op = prog[t.pc][0];
      if (op === "lock") {
        if (state.owner !== null && state.owner !== i) { t.blocked = true; return "blocked"; }
        state.owner = i;
      } else if (op === "unlock") {
        state.owner = null;
        state.th[1 - i].blocked = false;
      } else if (op === "load") t.reg = state.counter;
      else if (op === "add") t.reg = t.reg + 1;
      else if (op === "store") state.counter = t.reg;
      else if (op === "fetch_add") state.counter += 1;
      t.blocked = false;
      t.pc++;
      return prog[t.pc - 1][1];
    }

    var cols = [threadColumn("Thread 1", "is-t1"), threadColumn("Thread 2", "is-t2")];
    var memValue = h("div", { class: "w-mem-value", text: "0" });
    var mutexLine = h("div", { class: "w-mutex" });
    var mem = h("div", { class: "w-mem" }, [
      h("div", { class: "w-mem-label", text: "shared memory" }),
      h("div", { class: "w-mono", text: "counter" }),
      memValue,
      mutexLine,
    ]);
    var log = h("div", { class: "w-log" });
    var verdict = h("div", { class: "w-callout" });
    var hist = h("div", { class: "w-hist" });

    function addLog(i, text) {
      var line = h("div", { class: i === null ? "is-bad" : i === 0 ? "is-t1" : "is-t2", text: text });
      log.insertBefore(line, log.firstChild);
    }

    function render() {
      var prog = MODES[mode].prog;
      cols.forEach(function (c, i) {
        var t = s.th[i];
        c.list.innerHTML = "";
        prog.forEach(function (p, n) {
          c.list.appendChild(h("div", { class: "w-instr" + (n < t.pc ? " is-done" : n === t.pc ? " is-pc" : ""), text: p[1] }));
        });
        c.reg.textContent = mode === 2 ? "(no local copy — one indivisible step)" : "register reg = " + (t.reg === null ? "?" : t.reg);
        if (t.pc >= prog.length) setState(c.state, "done", "finished");
        else if (t.blocked) setState(c.state, "block", "blocked on m");
        else setState(c.state, "run", "runnable");
        c.btn.disabled = t.pc >= prog.length;
      });
      if (memValue.textContent !== String(s.counter)) {
        memValue.classList.add("is-bump");
        setTimeout(function () { memValue.classList.remove("is-bump"); }, 200);
      }
      memValue.textContent = String(s.counter);
      mutexLine.textContent = mode === 1 ? "m: " + (s.owner === null ? "unlocked" : "owned by Thread " + (s.owner + 1)) : "";
      var done = s.th.every(function (t) { return t.pc >= prog.length; });
      if (!done) {
        verdict.className = "w-callout";
        verdict.textContent = "Expected final value: 2. Interleave the steps to explore.";
      } else if (s.counter === 2) {
        verdict.className = "w-callout is-ok";
        verdict.textContent = "counter == 2 ✔ Both increments survived" + (mode === 0 ? " — this time. Try loading in both threads before either stores." : ".");
      } else {
        verdict.className = "w-callout is-bad";
        verdict.textContent = "counter == " + s.counter + " ✘ Lost update! Both threads read the same old value, so one store overwrote the other. In C++ this is a data race: undefined behavior.";
      }
    }

    function step(i) {
      var r = exec(s, i);
      if (r === "blocked") addLog(i, "T" + (i + 1) + ": m.lock() blocks — Thread " + (2 - i) + " owns the mutex");
      else if (r) addLog(i, "T" + (i + 1) + ": " + r + (MODES[mode].prog[s.th[i].pc - 1][0] === "load" ? "   // reg = " + s.th[i].reg : ""));
      render();
    }

    function reset() {
      timers.forEach(clearTimeout);
      timers = [];
      s = fresh();
      log.innerHTML = "";
      render();
    }

    function playSchedule() {
      reset();
      var order = [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1];
      order.forEach(function (i, n) {
        timers.push(setTimeout(function () {
          var t = s.th[i];
          if (t.pc < MODES[mode].prog.length) step(i);
        }, 420 * (n + 1)));
      });
    }

    function runMany() {
      var N = 1000, counts = {};
      for (var k = 0; k < N; k++) {
        var st = fresh(), guard = 0;
        while (guard++ < 100) {
          var live = [0, 1].filter(function (i) { return st.th[i].pc < MODES[mode].prog.length; });
          if (!live.length) break;
          var pick = live[Math.floor(Math.random() * live.length)];
          if (exec(st, pick) === "blocked" && live.length > 1) exec(st, 1 - pick);
        }
        counts[st.counter] = (counts[st.counter] || 0) + 1;
      }
      hist.innerHTML = "";
      hist.appendChild(h("div", { class: "w-label", text: "Final value" }));
      hist.appendChild(h("div", { class: "w-label", text: N + " random interleavings" }));
      hist.appendChild(h("div"));
      [1, 2].forEach(function (v) {
        var c = counts[v] || 0;
        hist.appendChild(h("code", { text: "counter == " + v }));
        var bar = h("div", { class: "w-hist-bar" + (v !== 2 ? " is-wrong" : ""), style: "width:0%" });
        hist.appendChild(h("div", {}, [bar]));
        hist.appendChild(h("span", { text: (100 * c / N).toFixed(1) + "%" }));
        requestAnimationFrame(function () { bar.style.width = Math.max(1, 100 * c / N) + "%"; });
      });
    }

    cols.forEach(function (c, i) { c.btn.addEventListener("click", function () { step(i); }); });

    body.appendChild(chips(MODES.map(function (m) { return { label: m.label }; }), 0, function (i) {
      mode = i;
      hist.innerHTML = "";
      reset();
    }));
    body.appendChild(h("div", { class: "w-sim" }, [cols[0].col, mem, cols[1].col]));
    body.appendChild(h("div", { class: "w-row" }, [
      h("button", { type: "button", class: "w-btn w-btn-primary", text: "▶ Play unlucky schedule", onclick: playSchedule }),
      h("button", { type: "button", class: "w-btn", text: "Run 1000 random schedules", onclick: runMany }),
      h("button", { type: "button", class: "w-btn", text: "Reset", onclick: reset }),
    ]));
    body.appendChild(verdict);
    body.appendChild(hist);
    body.appendChild(log);
    reset();
  }

  // ------------------------------------------------------- deadlock simulator

  var wfgCounter = 0;

  function deadlockSimulator(el) {
    var body = frame(
      el,
      "Deadlock simulator",
      "Each thread needs both mutexes. Step the threads and watch the wait-for graph — a cycle means deadlock."
    );

    var MODES = [
      {
        label: "Opposite lock order",
        progs: [
          [["lock", "A", "a.lock();"], ["lock", "B", "b.lock();"], ["work", "", "transfer();"], ["unlock", "", "b.unlock(); a.unlock();"]],
          [["lock", "B", "b.lock();"], ["lock", "A", "a.lock();"], ["work", "", "transfer();"], ["unlock", "", "a.unlock(); b.unlock();"]],
        ],
      },
      {
        label: "Same lock order",
        progs: [
          [["lock", "A", "a.lock();"], ["lock", "B", "b.lock();"], ["work", "", "transfer();"], ["unlock", "", "b.unlock(); a.unlock();"]],
          [["lock", "A", "a.lock();"], ["lock", "B", "b.lock();"], ["work", "", "transfer();"], ["unlock", "", "b.unlock(); a.unlock();"]],
        ],
      },
      {
        label: "std::scoped_lock(a, b)",
        progs: [
          [["both", "", "std::scoped_lock lk(a, b);"], ["work", "", "transfer();"], ["unlock", "", "} // both released"]],
          [["both", "", "std::scoped_lock lk(b, a);"], ["work", "", "transfer();"], ["unlock", "", "} // both released"]],
        ],
      },
    ];
    var mode = 0, s, timers = [];

    function fresh() {
      return { owner: { A: null, B: null }, th: [{ pc: 0, wait: null }, { pc: 0, wait: null }] };
    }

    function isDeadlocked() {
      var a = s.th[0].wait, b = s.th[1].wait;
      return a && b && a !== "AB" && b !== "AB" && s.owner[a] === 1 && s.owner[b] === 0;
    }

    function exec(i) {
      var prog = MODES[mode].progs[i], t = s.th[i];
      if (t.pc >= prog.length) return null;
      var ins = prog[t.pc];
      if (ins[0] === "lock") {
        var m = ins[1];
        if (s.owner[m] !== null && s.owner[m] !== i) { t.wait = m; return "waits for " + m + " (held by T" + (s.owner[m] + 1) + ")"; }
        s.owner[m] = i;
      } else if (ins[0] === "both") {
        if ((s.owner.A !== null && s.owner.A !== i) || (s.owner.B !== null && s.owner.B !== i)) {
          t.wait = "AB";
          return "std::lock can't get both — holds neither, retries later";
        }
        s.owner.A = i;
        s.owner.B = i;
      } else if (ins[0] === "unlock") {
        ["A", "B"].forEach(function (k) { if (s.owner[k] === i) s.owner[k] = null; });
      }
      t.wait = null;
      t.pc++;
      return ins[2];
    }

    var cols = [threadColumn("Thread 1", "is-t1"), threadColumn("Thread 2", "is-t2")];
    var id = "wfg" + ++wfgCounter;
    var svg = svgEl("svg", { viewBox: "0 0 340 230", class: "w-wfg", role: "img", "aria-label": "Wait-for graph" });
    var defs = svgEl("defs");
    [["n", "var(--fig-line)"], ["r", "var(--fig-bad)"]].forEach(function (m) {
      var mk = svgEl("marker", { id: id + m[0], viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" });
      var p = svgEl("path", { d: "M0,0 L10,5 L0,10 z" });
      p.style.fill = m[1];
      mk.appendChild(p);
      defs.appendChild(mk);
    });
    svg.appendChild(defs);
    var edgeLayer = svgEl("g");
    svg.appendChild(edgeLayer);
    var POS = { T1: [70, 46], T2: [270, 46], A: [70, 184], B: [270, 184] };
    Object.keys(POS).forEach(function (k) {
      var p = POS[k], g = svgEl("g");
      var shape = k[0] === "T"
        ? svgEl("circle", { cx: p[0], cy: p[1], r: 26 })
        : svgEl("rect", { x: p[0] - 26, y: p[1] - 22, width: 52, height: 44, rx: 8 });
      shape.style.fill = k === "T1" ? "var(--fig-t1-bg)" : k === "T2" ? "var(--fig-t2-bg)" : "var(--fig-sh-bg)";
      shape.style.stroke = k === "T1" ? "var(--fig-t1)" : k === "T2" ? "var(--fig-t2)" : "var(--fig-sh)";
      shape.style.strokeWidth = "2";
      g.appendChild(shape);
      var t = svgEl("text", { x: p[0], y: p[1] + 5, "text-anchor": "middle" });
      t.textContent = k[0] === "T" ? k : "🔒" + k;
      g.appendChild(t);
      svg.appendChild(g);
    });

    function edge(from, to, kind, red) {
      var a = POS[from], b = POS[to];
      var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.sqrt(dx * dx + dy * dy);
      var r = 30, ux = dx / len, uy = dy / len;
      var line = svgEl("line", { x1: a[0] + ux * r, y1: a[1] + uy * r, x2: b[0] - ux * r, y2: b[1] - uy * r, "marker-end": "url(#" + id + (red ? "r" : "n") + ")" });
      line.style.stroke = red ? "var(--fig-bad)" : kind === "holds" ? "var(--fig-line)" : "var(--fig-sh)";
      line.style.strokeWidth = red ? "3" : "2";
      if (kind === "waits") line.style.strokeDasharray = "6 4";
      edgeLayer.appendChild(line);
      var lbl = svgEl("text", { x: (a[0] + b[0]) / 2 + (dx === 0 ? 8 : 0), y: (a[1] + b[1]) / 2 - (dy === 0 ? 6 : 0), "text-anchor": dx === 0 ? "start" : "middle" });
      lbl.textContent = kind === "holds" ? "held by" : "waits for";
      lbl.style.fontSize = "10px";
      lbl.style.fontWeight = "400";
      lbl.style.fill = red ? "var(--fig-bad)" : "var(--md-default-fg-color--light)";
      edgeLayer.appendChild(lbl);
    }

    var log = h("div", { class: "w-log" });
    var verdict = h("div", { class: "w-callout" });
    var codeBox = h("pre", { class: "w-code" });

    function render() {
      var dead = isDeadlocked();
      cols.forEach(function (c, i) {
        var prog = MODES[mode].progs[i], t = s.th[i];
        c.list.innerHTML = "";
        prog.forEach(function (p, n) {
          c.list.appendChild(h("div", { class: "w-instr" + (n < t.pc ? " is-done" : n === t.pc ? " is-pc" : ""), text: p[2] }));
        });
        var held = ["A", "B"].filter(function (k) { return s.owner[k] === i; });
        c.reg.textContent = "holds: " + (held.length ? held.join(", ") : "nothing");
        if (t.pc >= prog.length) setState(c.state, "done", "finished");
        else if (dead) setState(c.state, "block", "deadlocked");
        else if (t.wait) setState(c.state, "wait", t.wait === "AB" ? "retrying" : "waiting");
        else setState(c.state, "run", "runnable");
        c.btn.disabled = t.pc >= prog.length || dead;
      });

      edgeLayer.innerHTML = "";
      ["A", "B"].forEach(function (k) {
        if (s.owner[k] !== null) edge(k, "T" + (s.owner[k] + 1), "holds", dead);
      });
      s.th.forEach(function (t, i) {
        if (t.wait && t.wait !== "AB") edge("T" + (i + 1), t.wait, "waits", dead);
      });

      var finished = s.th.every(function (t, i) { return t.pc >= MODES[mode].progs[i].length; });
      if (dead) {
        verdict.className = "w-callout is-bad";
        verdict.textContent = "💀 Deadlock! T1 holds A and waits for B; T2 holds B and waits for A. The wait-for graph has a cycle, so neither thread can ever proceed.";
      } else if (finished) {
        verdict.className = "w-callout is-ok";
        verdict.textContent = "✔ Both threads finished. " + (mode === 0 ? "You avoided the bad interleaving this time — try “Play unlucky schedule”." : "No interleaving can deadlock in this mode.");
      } else {
        verdict.className = "w-callout";
        verdict.textContent = mode === 0 ? "Hint: let each thread take its first lock before either takes its second." : "Try any interleaving you like.";
      }
      codeBox.textContent = MODES[mode].progs.map(function (p, i) {
        return "void thread" + (i + 1) + "() {\n" + p.map(function (x) { return "    " + x[2]; }).join("\n") + "\n}";
      }).join("\n\n");
    }

    function step(i) {
      var r = exec(i);
      if (r) {
        var line = h("div", { class: i === 0 ? "is-t1" : "is-t2", text: "T" + (i + 1) + ": " + r });
        log.insertBefore(line, log.firstChild);
      }
      if (isDeadlocked()) log.insertBefore(h("div", { class: "is-bad", text: "cycle detected: T1 → B → T2 → A → T1" }), log.firstChild);
      render();
    }

    function reset() {
      timers.forEach(clearTimeout);
      timers = [];
      s = fresh();
      log.innerHTML = "";
      render();
    }

    function playSchedule() {
      reset();
      [0, 1, 0, 1, 0, 1, 0, 1, 0, 1].forEach(function (i, n) {
        timers.push(setTimeout(function () {
          if (isDeadlocked()) return;
          if (s.th[i].pc < MODES[mode].progs[i].length) step(i);
        }, 500 * (n + 1)));
      });
    }

    cols.forEach(function (c, i) { c.btn.addEventListener("click", function () { step(i); }); });

    body.appendChild(chips(MODES.map(function (m) { return { label: m.label }; }), 0, function (i) { mode = i; reset(); }));
    body.appendChild(h("div", { class: "w-two" }, [cols[0].col, cols[1].col]));
    body.appendChild(h("div", { class: "w-label", text: "Wait-for graph" }));
    body.appendChild(h("div", {}, [svg]));
    body.appendChild(h("div", { class: "w-row" }, [
      h("button", { type: "button", class: "w-btn w-btn-primary", text: "▶ Play unlucky schedule", onclick: playSchedule }),
      h("button", { type: "button", class: "w-btn", text: "Reset", onclick: reset }),
    ]));
    body.appendChild(verdict);
    body.appendChild(log);
    body.appendChild(codeBox);
    reset();
  }

  // ------------------------------------------- condition variable pipeline

  function cvPipeline(el) {
    var body = frame(
      el,
      "Producer / consumer with condition variables",
      "A bounded queue of 4 slots. Adjust the speeds and watch each thread wait() and get notify()'d. Then try the classic bug."
    );

    var CAP = 4;
    var s, timer = null, playing = false;
    var rates = { p: 1.2, c: 2.0 };
    var useIf = false;

    function fresh() {
      return { q: [], next: 1, p: { acc: 0, wait: false }, c: { acc: 0, wait: false }, produced: 0, consumed: 0, waits: 0, crashed: false };
    }

    var pCol = threadColumn("Producer", "is-t1");
    var cCol = threadColumn("Consumer", "is-t2");
    pCol.btn.remove();
    cCol.btn.remove();
    var slots = h("div", { class: "w-slots" });
    var stats = h("div", { class: "w-small w-muted", style: "text-align:center;margin-top:0.4rem" });
    var mid = h("div", { class: "w-mem" }, [h("div", { class: "w-mem-label", text: "std::queue<int> (capacity 4)" }), slots, stats]);
    var log = h("div", { class: "w-log" });
    var verdict = h("div", { class: "w-callout" });
    var playBtn = h("button", { type: "button", class: "w-btn w-btn-primary", text: "▶ Play" });

    function addLog(cls, text) {
      log.insertBefore(h("div", { class: cls, text: text }), log.firstChild);
      while (log.childNodes.length > 40) log.removeChild(log.lastChild);
    }

    function slider(label, key) {
      var out = h("span", { class: "w-mono", text: rates[key].toFixed(1) + "/s" });
      var input = h("input", { type: "range", min: "0.3", max: "5", step: "0.1", value: String(rates[key]), "aria-label": label });
      input.addEventListener("input", function () { rates[key] = parseFloat(input.value); out.textContent = rates[key].toFixed(1) + "/s"; });
      return h("label", { class: "w-slider" }, [h("span", { text: label }), input, out]);
    }

    function codeLines(lines, target) {
      target.innerHTML = "";
      lines.forEach(function (l) { target.appendChild(h("div", { class: "w-instr", text: l })); });
    }

    function render() {
      codeLines(["std::unique_lock lk(m);", "not_full.wait(lk, [&]{ return q.size() < 4; });", "q.push(item);", "lk.unlock(); not_empty.notify_one();"], pCol.list);
      codeLines([
        "std::unique_lock lk(m);",
        useIf ? "if (q.empty()) not_empty.wait(lk);   // BUG" : "not_empty.wait(lk, [&]{ return !q.empty(); });",
        "item = q.front(); q.pop();",
        "lk.unlock(); not_full.notify_one();",
      ], cCol.list);
      pCol.list.childNodes[s.p.wait ? 1 : 2].classList.add("is-pc");
      cCol.list.childNodes[s.c.wait ? 1 : 2].classList.add("is-pc");
      if (s.p.wait) setState(pCol.state, "wait", "waiting: not_full");
      else setState(pCol.state, "run", "producing");
      if (s.crashed) setState(cCol.state, "block", "crashed");
      else if (s.c.wait) setState(cCol.state, "wait", "waiting: not_empty");
      else setState(cCol.state, "run", "consuming");
      pCol.reg.textContent = "next item: " + s.next;
      cCol.reg.textContent = "consumed: " + s.consumed;
      slots.innerHTML = "";
      for (var i = 0; i < CAP; i++) {
        slots.appendChild(h("div", { class: "w-slot" + (i < s.q.length ? " is-full" : ""), text: i < s.q.length ? String(s.q[i]) : "" }));
      }
      stats.textContent = "produced " + s.produced + " · consumed " + s.consumed + " · waits " + s.waits;
      if (s.crashed) {
        verdict.className = "w-callout is-bad";
        verdict.textContent = "💥 The consumer woke up spuriously, never re-checked the condition, and called front()/pop() on an empty queue — undefined behavior. Always wait with a predicate (or a while loop).";
      } else {
        verdict.className = "w-callout";
        verdict.textContent = rates.p > rates.c
          ? "Producer is faster: the queue fills up and the producer blocks on not_full until the consumer makes room."
          : "Consumer is faster: the queue drains and the consumer blocks on not_empty until the producer notifies it.";
      }
    }

    function spurious() {
      if (!s.c.wait || s.crashed) {
        addLog("", "(a spurious wakeup can only hit a waiting thread — make the consumer wait first)");
        return;
      }
      if (useIf) {
        s.crashed = true;
        addLog("is-bad", "consumer: SPURIOUS wakeup → skips the check → pop() on EMPTY queue 💥");
        pause();
      } else {
        addLog("is-t2", "consumer: spurious wakeup → predicate !q.empty() is false → back to sleep");
      }
      render();
    }

    function tick() {
      if (!el.isConnected) { pause(); return; }
      var dt = 0.1;
      // Producer
      if (!s.p.wait) s.p.acc += rates.p * dt;
      if (!s.p.wait && s.p.acc >= 1) {
        if (s.q.length >= CAP) {
          s.p.wait = true;
          s.waits++;
          addLog("is-t1", "producer: queue full → not_full.wait() releases the lock and sleeps");
        } else {
          s.p.acc -= 1;
          s.q.push(s.next);
          addLog("is-t1", "producer: push(" + s.next + ") → not_empty.notify_one()");
          s.next++;
          s.produced++;
          if (s.c.wait) { s.c.wait = false; addLog("is-t2", "consumer: woken → re-locks m → predicate true"); }
        }
      }
      // Consumer
      if (!s.c.wait) s.c.acc += rates.c * dt;
      if (!s.c.wait && s.c.acc >= 1) {
        if (!s.q.length) {
          s.c.wait = true;
          s.waits++;
          addLog("is-t2", "consumer: queue empty → not_empty.wait() releases the lock and sleeps");
        } else {
          s.c.acc -= 1;
          var item = s.q.shift();
          s.consumed++;
          addLog("is-t2", "consumer: pop() → " + item + " → not_full.notify_one()");
          if (s.p.wait) { s.p.wait = false; addLog("is-t1", "producer: woken → re-locks m → predicate true"); }
        }
      }
      if (s.c.wait && Math.random() < 0.01) spurious();
      render();
    }

    function play() {
      if (s.crashed) reset();
      playing = true;
      playBtn.textContent = "⏸ Pause";
      if (!timer) timer = setInterval(tick, 100);
    }
    function pause() {
      playing = false;
      playBtn.textContent = "▶ Play";
      if (timer) { clearInterval(timer); timer = null; }
    }
    function reset() {
      s = fresh();
      log.innerHTML = "";
      render();
    }
    playBtn.addEventListener("click", function () { if (playing) pause(); else play(); });

    body.appendChild(h("div", { class: "w-two" }, [slider("Producer speed", "p"), slider("Consumer speed", "c")]));
    body.appendChild(h("div", { class: "w-sim" }, [pCol.col, mid, cCol.col]));
    var bugToggle = h("input", { type: "checkbox", onchange: function () { useIf = bugToggle.checked; reset(); render(); } });
    body.appendChild(h("div", { class: "w-row" }, [
      playBtn,
      h("button", { type: "button", class: "w-btn", text: "Step", onclick: function () { pause(); tick(); } }),
      h("button", { type: "button", class: "w-btn", text: "⚡ Spurious wakeup", onclick: spurious }),
      h("button", { type: "button", class: "w-btn", text: "Reset", onclick: function () { pause(); reset(); } }),
      h("label", { class: "w-toggle" }, [bugToggle, h("span", { text: "Use if instead of a predicate (bug)" })]),
    ]));
    body.appendChild(verdict);
    body.appendChild(log);
    reset();
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduce) play();
  }

  // ------------------------------------------------- store buffer machine (TSO)

  function storeBufferSim(el) {
    var body = frame(
      el,
      "Store buffer machine",
      "Each core parks its writes in a private store buffer before they reach memory. Execute instructions and flush buffers in any order — can both loads read 0?"
    );

    var MODES = [
      { label: "relaxed / acquire-release", fence: false },
      { label: "seq_cst (fence after the store)", fence: true },
    ];
    var mode = 0, s, timers = [];
    var PROGS = [
      [["store", "x"], ["load", "y", "r1"]],
      [["store", "y"], ["load", "x", "r2"]],
    ];

    function prog(i) {
      var p = PROGS[i];
      return MODES[mode].fence ? [p[0], ["fence"], p[1]] : p;
    }
    function fresh() {
      return { mem: { x: 0, y: 0 }, buf: [[], []], pc: [0, 0], reg: { r1: null, r2: null }, fwd: {} };
    }
    function text(ins) {
      if (ins[0] === "store") return ins[1] + ".store(1);";
      if (ins[0] === "fence") return "atomic_thread_fence(seq_cst);  // drain buffer";
      return ins[2] + " = " + ins[1] + ".load();";
    }
    function canExec(st, i) {
      var p = prog(i);
      if (st.pc[i] >= p.length) return false;
      return p[st.pc[i]][0] !== "fence" || st.buf[i].length === 0;
    }
    function exec(st, i) {
      var ins = prog(i)[st.pc[i]];
      var msg;
      if (ins[0] === "store") {
        st.buf[i].push({ v: ins[1], val: 1 });
        msg = "Core " + (i + 1) + ": " + ins[1] + " = 1 goes into its store buffer (memory still has 0)";
      } else if (ins[0] === "fence") {
        msg = "Core " + (i + 1) + ": fence passes — its buffer is empty";
      } else {
        var mine = st.buf[i].filter(function (e) { return e.v === ins[1]; });
        var val = mine.length ? mine[mine.length - 1].val : st.mem[ins[1]];
        st.reg[ins[2]] = val;
        msg = "Core " + (i + 1) + ": " + ins[2] + " = " + ins[1] + " reads " + val + (mine.length ? " (forwarded from own buffer)" : " from memory");
      }
      st.pc[i]++;
      return msg;
    }
    function flush(st, i) {
      var e = st.buf[i].shift();
      st.mem[e.v] = e.val;
      return "Core " + (i + 1) + ": buffer drains " + e.v + " = 1 to memory";
    }
    function done(st) {
      return st.pc[0] >= prog(0).length && st.pc[1] >= prog(1).length;
    }

    var cols = [threadColumn("Core 1", "is-t1"), threadColumn("Core 2", "is-t2")];
    var bufs = [h("div", { class: "w-slots" }), h("div", { class: "w-slots" })];
    var flushBtns = [0, 1].map(function (i) {
      return h("button", { type: "button", class: "w-btn", text: "Flush buffer", onclick: function () { act("flush", i); } });
    });
    cols.forEach(function (c, i) {
      c.btn.textContent = "Execute next";
      c.btn.addEventListener("click", function () { act("exec", i); });
      c.col.insertBefore(h("div", { class: "w-label", text: "store buffer" }), c.reg);
      c.col.insertBefore(bufs[i], c.reg);
      c.col.appendChild(flushBtns[i]);
    });
    var memX = h("div", { class: "w-mem-value" }), memY = h("div", { class: "w-mem-value" });
    var mem = h("div", { class: "w-mem" }, [
      h("div", { class: "w-mem-label", text: "shared memory" }),
      h("div", { class: "w-two" }, [
        h("div", {}, [h("div", { class: "w-mono", text: "x" }), memX]),
        h("div", {}, [h("div", { class: "w-mono", text: "y" }), memY]),
      ]),
    ]);
    var verdict = h("div", { class: "w-callout" });
    var hist = h("div", { class: "w-hist" });
    var log = h("div", { class: "w-log" });

    function render() {
      cols.forEach(function (c, i) {
        var p = prog(i);
        c.list.innerHTML = "";
        p.forEach(function (ins, n) {
          c.list.appendChild(h("div", { class: "w-instr" + (n < s.pc[i] ? " is-done" : n === s.pc[i] ? " is-pc" : ""), text: text(ins) }));
        });
        var rn = i === 0 ? "r1" : "r2";
        c.reg.textContent = rn + " = " + (s.reg[rn] === null ? "?" : s.reg[rn]);
        bufs[i].innerHTML = "";
        if (!s.buf[i].length) bufs[i].appendChild(h("span", { class: "w-small w-muted", text: "empty" }));
        s.buf[i].forEach(function (e) {
          bufs[i].appendChild(h("div", { class: "w-slot is-full", text: e.v + "=" + e.val }));
        });
        var blocked = s.pc[i] < p.length && !canExec(s, i);
        if (s.pc[i] >= p.length) setState(c.state, "done", "finished");
        else if (blocked) setState(c.state, "block", "fence: drain first");
        else setState(c.state, "run", "ready");
        c.btn.disabled = !canExec(s, i);
        flushBtns[i].disabled = !s.buf[i].length;
      });
      memX.textContent = String(s.mem.x);
      memY.textContent = String(s.mem.y);
      if (s.reg.r1 !== null && s.reg.r2 !== null) {
        if (s.reg.r1 === 0 && s.reg.r2 === 0) {
          verdict.className = "w-callout is-bad";
          verdict.textContent = "r1 == 0 && r2 == 0 — both cores missed the other's store! No interleaving of the source code produces this, yet x86 and ARM CPUs do: each load overtook its own core's buffered store.";
        } else {
          verdict.className = "w-callout is-ok";
          verdict.textContent = "r1 == " + s.reg.r1 + ", r2 == " + s.reg.r2 + " — an outcome that some interleaving of the source code explains.";
        }
      } else {
        verdict.className = "w-callout";
        verdict.textContent = MODES[mode].fence
          ? "The fence won't let a core load until its own store has reached memory."
          : "Hint: execute both stores, then both loads, before flushing anything.";
      }
    }

    function act(kind, i) {
      var msg = kind === "exec" ? exec(s, i) : flush(s, i);
      log.insertBefore(h("div", { class: i === 0 ? "is-t1" : "is-t2", text: msg }), log.firstChild);
      render();
    }
    function reset() {
      timers.forEach(clearTimeout);
      timers = [];
      s = fresh();
      log.innerHTML = "";
      render();
    }
    function play() {
      reset();
      var steps = MODES[mode].fence
        ? [["exec", 0], ["exec", 1], ["flush", 0], ["exec", 0], ["exec", 0], ["flush", 1], ["exec", 1], ["exec", 1]]
        : [["exec", 0], ["exec", 1], ["exec", 0], ["exec", 1], ["flush", 0], ["flush", 1]];
      steps.forEach(function (st, n) {
        timers.push(setTimeout(function () {
          if (st[0] === "exec" ? canExec(s, st[1]) : s.buf[st[1]].length) act(st[0], st[1]);
        }, 600 * (n + 1)));
      });
    }
    function runMany() {
      var N = 2000, counts = {};
      for (var k = 0; k < N; k++) {
        var st = fresh(), guard = 0;
        while (guard++ < 50 && !(done(st) && !st.buf[0].length && !st.buf[1].length)) {
          var acts = [];
          [0, 1].forEach(function (i) {
            if (canExec(st, i)) acts.push(["exec", i]);
            if (st.buf[i].length) acts.push(["flush", i]);
          });
          var a = acts[Math.floor(Math.random() * acts.length)];
          if (a[0] === "exec") exec(st, a[1]); else flush(st, a[1]);
        }
        var key = "(" + st.reg.r1 + ", " + st.reg.r2 + ")";
        counts[key] = (counts[key] || 0) + 1;
      }
      hist.innerHTML = "";
      hist.appendChild(h("div", { class: "w-label", text: "(r1, r2)" }));
      hist.appendChild(h("div", { class: "w-label", text: N + " random executions" }));
      hist.appendChild(h("div"));
      ["(0, 0)", "(0, 1)", "(1, 0)", "(1, 1)"].forEach(function (k) {
        var c = counts[k] || 0;
        hist.appendChild(h("code", { text: k }));
        var bar = h("div", { class: "w-hist-bar" + (k === "(0, 0)" ? " is-wrong" : ""), style: "width:0%" });
        hist.appendChild(h("div", {}, [bar]));
        hist.appendChild(h("span", { text: (100 * c / N).toFixed(1) + "%" }));
        requestAnimationFrame(function () { bar.style.width = Math.max(c ? 1 : 0, 100 * c / N) + "%"; });
      });
    }

    body.appendChild(chips(MODES.map(function (m) { return { label: m.label }; }), 0, function (i) { mode = i; hist.innerHTML = ""; reset(); }));
    body.appendChild(h("div", { class: "w-sim" }, [cols[0].col, mem, cols[1].col]));
    body.appendChild(h("div", { class: "w-row" }, [
      h("button", { type: "button", class: "w-btn w-btn-primary", text: "▶ Play reordering schedule", onclick: play }),
      h("button", { type: "button", class: "w-btn", text: "Run 2000 random executions", onclick: runMany }),
      h("button", { type: "button", class: "w-btn", text: "Reset", onclick: reset }),
    ]));
    body.appendChild(verdict);
    body.appendChild(hist);
    body.appendChild(log);
    reset();
  }

  // ------------------------------------------------------------- litmus lab

  function litmusLab(el) {
    var body = frame(
      el,
      "Litmus test lab",
      "Classic two- and four-thread tests. Pick a test and a memory order to see whether the surprising outcome is allowed."
    );

    var ORDERS = [
      { label: "relaxed", w: "relaxed", r: "relaxed" },
      { label: "acquire / release", w: "release", r: "acquire" },
      { label: "seq_cst", w: "seq_cst", r: "seq_cst" },
    ];
    var TESTS = [
      {
        label: "Message passing (MP)",
        threads: [
          ["data.store(42, relaxed);", "flag.store(1, W);"],
          ["r1 = flag.load(R);", "r2 = data.load(relaxed);"],
        ],
        outcome: "r1 == 1 && r2 == 0",
        meaning: "The reader saw the flag but not the data it was supposed to publish.",
        allowed: [true, false, false],
        why: [
          "Nothing orders the two stores or the two loads. ARM and POWER really do this; x86 happens not to.",
          "The acquire load reads the value written by the release store, so they synchronize: everything before the release is visible after the acquire.",
          "seq_cst includes acquire/release, so the same guarantee holds.",
        ],
        hw: "Observed on ARM and POWER with relaxed; never on x86 (TSO keeps store→store and load→load order).",
      },
      {
        label: "Store buffering (SB)",
        threads: [
          ["x.store(1, W);", "r1 = y.load(R);"],
          ["y.store(1, W);", "r2 = x.load(R);"],
        ],
        outcome: "r1 == 0 && r2 == 0",
        meaning: "Each thread missed the other's store, as if both loads ran first.",
        allowed: [true, true, false],
        why: [
          "No ordering at all.",
          "Acquire/release only orders a load after a store when the load reads that store's value. Here each load reads a different variable, so a later load may still overtake an earlier store (StoreLoad reordering).",
          "All seq_cst operations form one total order that every thread agrees on. Whichever store is first in that order is seen by the other thread's load.",
        ],
        hw: "Observed on every mainstream CPU, x86 included — this is what store buffers do. Only seq_cst (or a seq_cst fence) forbids it.",
      },
      {
        label: "Load buffering (LB)",
        threads: [
          ["r1 = x.load(R);", "y.store(1, W);"],
          ["r2 = y.load(R);", "x.store(1, W);"],
        ],
        outcome: "r1 == 1 && r2 == 1",
        meaning: "Each load saw a store that comes after the other load in program order.",
        allowed: [true, false, false],
        why: [
          "The standard permits it for relaxed atomics (each store could move ahead of its load).",
          "If r1 == 1 the acquire load synchronized with thread 2's release store, so r2 = y.load happened before y.store(1) — it can't have read 1.",
          "Forbidden, as with acquire/release.",
        ],
        hw: "Allowed by the ARM and POWER architectures for relaxed accesses, but rarely if ever observed in practice; impossible on x86.",
      },
      {
        label: "Independent reads of independent writes (IRIW)",
        threads: [
          ["x.store(1, W);"],
          ["y.store(1, W);"],
          ["r1 = x.load(R);", "r2 = y.load(R);"],
          ["r3 = y.load(R);", "r4 = x.load(R);"],
        ],
        outcome: "r1 == 1 && r2 == 0 && r3 == 1 && r4 == 0",
        meaning: "Readers 3 and 4 disagree about which write happened first.",
        allowed: [true, true, false],
        why: [
          "No ordering between different variables.",
          "Acquire/release gives no single global order of independent writes, so two readers may observe them in opposite orders.",
          "seq_cst guarantees a single total order observed identically by all threads.",
        ],
        hw: "Observed on POWER. x86 and ARMv8 are multi-copy atomic and never show it, but portable C++ must not rely on that.",
      },
      {
        label: "Coherence (CoRR)",
        threads: [
          ["x.store(1, W);", "x.store(2, W);"],
          ["r1 = x.load(R);", "r2 = x.load(R);"],
        ],
        outcome: "r1 == 2 && r2 == 1",
        meaning: "The reader saw x go backwards in time.",
        allowed: [false, false, false],
        why: [
          "Even relaxed atomics respect a single modification order per variable, and reads by one thread can't go backwards in it.",
          "Forbidden — coherence holds for every memory order.",
          "Forbidden — coherence holds for every memory order.",
        ],
        hw: "Never observed on any coherent CPU.",
      },
    ];
    var ti = 0, oi = 0;

    var codeWrap = h("div", { class: "w-litmus-code" });
    var verdict = h("div", { class: "w-callout w-big" });
    var matrix = h("div", { class: "w-trace" });

    function render() {
      var t = TESTS[ti], o = ORDERS[oi];
      codeWrap.innerHTML = "";
      codeWrap.style.gridTemplateColumns = "repeat(" + t.threads.length + ", minmax(0, 1fr))";
      t.threads.forEach(function (lines, i) {
        var txt = lines.map(function (l) { return l.replace(/\bW\)/, o.w + ")").replace(/\bR\)/, o.r + ")"); }).join("\n");
        codeWrap.appendChild(h("div", { class: "w-thread " + (i % 2 ? "is-t2" : "is-t1") }, [
          h("div", { class: "w-thread-head" }, [h("span", { text: "Thread " + (i + 1) })]),
          h("pre", { class: "w-code", text: txt }),
        ]));
      });
      var ok = t.allowed[oi];
      verdict.className = "w-callout w-big " + (ok ? "is-bad" : "is-ok");
      verdict.innerHTML = "";
      verdict.appendChild(h("div", { class: "w-verdict", text: ok ? "ALLOWED" : "FORBIDDEN" }));
      verdict.appendChild(h("div", {}, ["Outcome ", code(t.outcome), " — " + t.meaning]));
      verdict.appendChild(h("div", { text: t.why[oi] }));
      matrix.innerHTML = "";
      ORDERS.forEach(function (ord, i) {
        matrix.appendChild(h("div", { class: "w-trace-row" + (i === oi ? " is-current" : "") }, [
          h("div", { class: "w-trace-k", text: ord.label }),
          h("div", { class: "w-trace-v", text: t.allowed[i] ? "✘ surprising outcome allowed" : "✔ forbidden" }),
        ]));
      });
      matrix.appendChild(h("div", { class: "w-trace-row" }, [
        h("div", { class: "w-trace-k", text: "On real hardware" }),
        h("div", { class: "w-trace-v", text: t.hw }),
      ]));
    }

    body.appendChild(h("div", { class: "w-label", text: "Test" }));
    body.appendChild(chips(TESTS.map(function (t) { return { label: t.label }; }), 0, function (i) { ti = i; render(); }, { mono: false }));
    body.appendChild(h("div", { class: "w-label", text: "Memory order (W = stores, R = loads)" }));
    body.appendChild(chips(ORDERS.map(function (o) { return { label: o.label }; }), 0, function (i) { oi = i; render(); }));
    body.appendChild(codeWrap);
    body.appendChild(verdict);
    body.appendChild(matrix);
    render();
  }

  // ---------------------------------------------------------- fence explorer

  function fenceExplorer(el) {
    var body = frame(
      el,
      "What does each fence order?",
      "Two operations before the fence, two after. Pick a fence to see which pairs may still be reordered across it."
    );

    // Pairs: [before, after]; each fence lists which pairs it keeps in order.
    var PAIRS = [
      ["LoadLoad", "r1 = a.load()", "r2 = c.load()"],
      ["LoadStore", "r1 = a.load()", "d.store(1)"],
      ["StoreLoad", "b.store(1)", "r2 = c.load()"],
      ["StoreStore", "b.store(1)", "d.store(1)"],
    ];
    var FENCES = [
      { label: "no fence", code: "// nothing", keeps: [] , note: "All four reorderings are possible — for the compiler and, depending on the CPU, for the hardware." },
      { label: "acquire", code: "std::atomic_thread_fence(std::memory_order_acquire);", keeps: ["LoadLoad", "LoadStore"], note: "Loads before the fence stay before everything after it. Pair it with an earlier load that reads a released value." },
      { label: "release", code: "std::atomic_thread_fence(std::memory_order_release);", keeps: ["LoadStore", "StoreStore"], note: "Everything before the fence stays before stores after it. Pair it with a later store that an acquiring thread reads." },
      { label: "acq_rel", code: "std::atomic_thread_fence(std::memory_order_acq_rel);", keeps: ["LoadLoad", "LoadStore", "StoreStore"], note: "Acquire + release. StoreLoad is still allowed: a store before the fence may become visible after a later load." },
      { label: "seq_cst", code: "std::atomic_thread_fence(std::memory_order_seq_cst);", keeps: ["LoadLoad", "LoadStore", "StoreLoad", "StoreStore"], note: "The only fence that blocks StoreLoad reordering — the expensive one (mfence / lock or on x86, dmb ish on ARM)." },
    ];
    var fi = 1;

    var codeBox = h("pre", { class: "w-code" });
    var grid = h("div", { class: "w-smf-grid", style: "grid-template-columns: repeat(2, minmax(0, 1fr))" });
    var note = h("div", { class: "w-callout" });

    function render() {
      var f = FENCES[fi];
      codeBox.textContent = "r1 = a.load(relaxed);\nb.store(1, relaxed);\n" + f.code + "\nr2 = c.load(relaxed);\nd.store(1, relaxed);";
      grid.innerHTML = "";
      PAIRS.forEach(function (p) {
        var kept = f.keeps.indexOf(p[0]) !== -1;
        grid.appendChild(h("div", { class: "w-smf-card " + (kept ? "s-gen" : "s-del") }, [
          h("div", { class: "w-smf-name", text: p[0] }),
          h("code", { text: p[1] + " → " + p[2] }),
          h("div", { class: "w-smf-status", text: kept ? "kept in order ✔" : "may be reordered" }),
        ]));
      });
      note.textContent = f.note;
    }

    body.appendChild(chips(FENCES.map(function (f) { return { label: f.label }; }), fi, function (i) { fi = i; render(); }));
    body.appendChild(codeBox);
    body.appendChild(grid);
    body.appendChild(note);
    body.appendChild(h("p", { class: "w-muted w-small", text:
      "A hardware-oriented mental model. Formally, C++ fences don't “block reorderings”: they create synchronizes-with edges when paired with atomic operations. The table describes the effect those rules have." }));
    render();
  }

  // ------------------------------------------------ smart pointer playgrounds

  // A theme-aware SVG canvas that reuses the .fig figure styles.
  var figCounter = 0;
  function figCanvas(w, label) {
    var id = "wfig" + ++figCounter;
    var svg = svgEl("svg", { class: "fig w-sp-svg", role: "img", "aria-label": label });
    var defs = svgEl("defs");
    [["a", "ah"], ["a1", "ah-t1"], ["a3", "ah-t3"]].forEach(function (m) {
      var mk = svgEl("marker", {
        id: id + "-" + m[0], viewBox: "0 0 10 10", refX: 9, refY: 5,
        markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse",
      });
      mk.appendChild(svgEl("path", { d: "M0,0 L10,5 L0,10 z", class: m[1] }));
      defs.appendChild(mk);
    });
    var layer = svgEl("g");
    svg.appendChild(defs);
    svg.appendChild(layer);
    var c = {
      svg: svg,
      clear: function (hgt) {
        layer.innerHTML = "";
        svg.setAttribute("viewBox", "0 0 " + w + " " + hgt);
      },
      group: function (cls) {
        var g = svgEl("g", cls ? { class: cls } : {});
        layer.appendChild(g);
        return g;
      },
      rect: function (g, x, y, rw, rh, cls) {
        g.appendChild(svgEl("rect", { x: x, y: y, width: rw, height: rh, rx: 7, class: cls }));
      },
      text: function (g, x, y, s, cls, anchor) {
        var t = svgEl("text", { x: x, y: y, class: cls || "", "text-anchor": anchor || "start" });
        t.textContent = s;
        g.appendChild(t);
      },
      arrow: function (g, x1, y1, x2, y2, cls, marker) {
        var mx = (x1 + x2) / 2;
        g.appendChild(svgEl("path", {
          d: "M" + x1 + "," + y1 + " C" + mx + "," + y1 + " " + mx + "," + y2 + " " + x2 + "," + y2,
          class: cls, "marker-end": "url(#" + id + "-" + marker + ")",
        }));
      },
    };
    return c;
  }

  function actionButton(label, onclick) {
    return h("button", { type: "button", class: "w-btn", onclick: onclick }, [code(label)]);
  }

  function uniqueOwnership(el) {
    var body = frame(
      el,
      "unique_ptr ownership playground",
      "Run the statements in any order. Watch who owns each widget, when ~widget() runs, and what the compiler refuses to build."
    );
    var SLOTS = ["a", "b", "c"];
    var cv = figCanvas(600, "Which unique_ptr owns which widget");
    var verdict = h("div", { class: "w-callout" });
    var log = h("div", { class: "w-log" });
    var s, buttons = [];

    function fresh() {
      return { slot: { a: null, b: null, c: null }, raw: { kind: "null" }, objs: [], next: 1, ended: false };
    }
    function find(id) {
      for (var i = 0; i < s.objs.length; i++) if (s.objs[i].id === id) return s.objs[i];
      return null;
    }
    function owner(id) {
      for (var i = 0; i < SLOTS.length; i++) if (s.slot[SLOTS[i]] === id) return SLOTS[i];
      return null;
    }
    function destroy(id, out) {
      var o = find(id);
      o.state = "dead";
      out.push(["~widget() runs for widget #" + id, "is-t2"]);
    }
    function assign(dst, id, out) {
      var old = s.slot[dst];
      s.slot[dst] = id;              // install the new pointer first, like reset()
      if (old !== null) destroy(old, out);
    }
    function leakCheck(out) {
      s.objs.forEach(function (o) {
        var rawHolds = s.raw.kind === "own" && s.raw.id === o.id;
        if (o.state === "alive" && owner(o.id) === null && !rawHolds) {
          o.state = "leaked";
          out.push(["widget #" + o.id + " has no owner and no pointer left: LEAKED", "is-bad"]);
        }
      });
    }

    var ACTIONS = [
      { label: "a = make_unique<widget>();", run: function (out) {
        var id = s.next++;
        s.objs.push({ id: id, state: "alive" });
        out.push(["new widget #" + id, ""]);
        var had = s.slot.a;
        assign("a", id, out);
        return had !== null
          ? "a already owned widget #" + had + ", so assigning a new object destroys the old one first. No leak."
          : "a now owns widget #" + id + ". Nobody has to remember to delete it.";
      } },
      { label: "b = std::move(a);", run: function (out) { return move("a", "b", out); } },
      { label: "c = std::move(b);", run: function (out) { return move("b", "c", out); } },
      { label: "b = a;", run: function (out) {
        out.push(["error: call to deleted copy assignment operator", "is-bad"]);
        return "Compile error: unique_ptr's copy assignment is deleted. Two owners would mean two deletes, so the compiler refuses. Use std::move to transfer ownership instead.";
      }, bad: true },
      { label: "c.reset();", run: function (out) {
        if (s.slot.c === null) return "c is already empty: reset() does nothing.";
        var id = s.slot.c;
        assign("c", null, out);
        return "reset() deleted widget #" + id + " right now, instead of waiting for c to go out of scope.";
      } },
      { label: "widget* raw = c.release();", run: function (out) {
        var id = s.slot.c;
        s.slot.c = null;
        var prev = s.raw;
        s.raw = id === null ? { kind: "null" } : { kind: "own", id: id };
        leakCheck(out);
        if (id === null) return "c was empty, so release() returns nullptr." + (prev.kind === "own" ? " raw's old widget lost its last pointer." : "");
        return "c lets go WITHOUT deleting. widget #" + id + " is now your problem: only a manual delete raw frees it.";
      } },
      { label: "delete raw;", run: function (out) {
        if (s.raw.kind === "null") return "delete on a null pointer is a harmless no-op.";
        if (s.raw.kind === "dangling") {
          out.push(["double delete of widget #" + s.raw.id + ": undefined behavior", "is-bad"]);
          return "Undefined behavior: widget #" + s.raw.id + " was already deleted. raw still holds its old address (it dangles). Exactly the bug unique_ptr prevents.";
        }
        var id = s.raw.id;
        destroy(id, out);
        s.raw = { kind: "dangling", id: id };
        return "widget #" + id + " is freed, but raw still holds its address: it now dangles. Deleting it again would be undefined behavior.";
      } },
      { label: "}  // end of scope", run: function (out) {
        ["c", "b", "a"].forEach(function (n) {
          if (s.slot[n] !== null) {
            out.push(["~unique_ptr() for " + n, ""]);
            assign(n, null, out);
          }
        });
        s.ended = true;
        var leaked = s.objs.filter(function (o) { return o.state === "alive"; });
        leaked.forEach(function (o) {
          o.state = "leaked";
          out.push(["widget #" + o.id + " was never deleted: LEAKED", "is-bad"]);
        });
        return leaked.length
          ? "c, b and a were destroyed in reverse order and deleted what they owned. But raw is a plain pointer: its destructor does nothing, so widget #" + leaked[0].id + " leaked."
          : "c, b and a were destroyed in reverse order, and each deleted what it owned. Every widget is gone, with no delete in sight. Press Reset to start again.";
      } },
    ];

    function move(src, dst, out) {
      var id = s.slot[src];
      var old = s.slot[dst];
      s.slot[src] = null;
      assign(dst, id, out);
      if (id === null) {
        return src + " was empty, so " + dst + " becomes empty too" + (old !== null ? " and its old widget #" + old + " is destroyed." : ".");
      }
      return "Ownership of widget #" + id + " moved from " + src + " to " + dst + ". Two pointer writes: the widget itself didn't move." +
        (old !== null ? " " + dst + "'s old widget #" + old + " was destroyed." : "");
    }

    function act(a) {
      // objects destroyed by the previous statement were shown faded once; drop them now
      s.objs = s.objs.filter(function (o) { return o.state !== "dead"; });
      var out = [["> " + a.label, a.bad ? "is-bad" : "is-t1"]];
      var explain = a.run(out);
      verdict.className = "w-callout" + (out.some(function (m) { return m[1] === "is-bad"; }) ? " is-bad" : " is-ok");
      verdict.textContent = explain;
      out.reverse().forEach(function (m) {
        log.insertBefore(h("div", { class: m[1], text: m[0] }), log.firstChild);
      });
      render();
    }

    function render() {
      var shown = s.objs;
      var hgt = Math.max(250, 24 + shown.length * 62);
      cv.clear(hgt);
      var g = cv.group();
      var slotY = {};
      SLOTS.concat(["raw"]).forEach(function (n, i) {
        var y = 24 + i * 56;
        slotY[n] = y;
        var isRaw = n === "raw";
        cv.text(g, 14, y + 22, isRaw ? "widget* raw" : "unique_ptr " + n, "mono small bold");
        var val, cls = isRaw ? "box" : "t1";
        if (isRaw) {
          if (s.raw.kind === "null") val = "nullptr";
          else if (s.raw.kind === "own") val = "→ #" + s.raw.id;
          else { val = "dangling ✘"; cls = "bad"; }
        } else {
          val = s.slot[n] === null ? "nullptr" : "→ widget #" + s.slot[n];
        }
        cv.rect(g, 130, y, 120, 34, cls);
        cv.text(g, 190, y + 22, val, "mono small", "middle");
      });
      cv.text(g, 400, 14, "heap", "small bold", "middle");
      shown.forEach(function (o, k) {
        var y = 24 + k * 62;
        var own = owner(o.id);
        var rawHolds = s.raw.kind === "own" && s.raw.id === o.id;
        var cls = "t2", sub = "owned by " + own;
        if (o.state === "dead") { cls = "frame"; sub = "~widget() ran"; }
        else if (o.state === "leaked") { cls = "bad"; sub = "LEAKED: never deleted"; }
        else if (!own) { cls = "sh"; sub = "owned by nobody: delete raw!"; }
        var og = cv.group(o.state === "dead" ? "gone" : "");
        cv.rect(og, 330, y, 230, 46, cls);
        cv.text(og, 445, y + 20, "widget #" + o.id, "bold", "middle");
        cv.text(og, 445, y + 36, sub, o.state === "leaked" ? "small txt-bad" : "small", "middle");
        if (own) cv.arrow(g, 250, slotY[own] + 17, 328, y + 23, "line-t1", "a1");
        if (rawHolds) cv.arrow(g, 250, slotY.raw + 17, 328, y + 23, "line dashed", "a");
      });
      buttons.forEach(function (b) { b.disabled = s.ended; });
    }

    function reset() {
      s = fresh();
      log.innerHTML = "";
      verdict.className = "w-callout";
      verdict.textContent = "Start with a = make_unique<widget>(), then move it around. Try b = a too.";
      render();
    }

    buttons = ACTIONS.map(function (a) { return actionButton(a.label, function () { act(a); }); });
    body.appendChild(h("div", { class: "w-sp-actions" }, buttons));
    body.appendChild(h("div", { class: "w-svg-wrap" }, [cv.svg]));
    body.appendChild(verdict);
    body.appendChild(h("div", { class: "w-row" }, [
      h("button", { type: "button", class: "w-btn w-btn-primary", text: "Reset", onclick: reset }),
    ]));
    body.appendChild(log);
    reset();
  }

  function refcountLab(el) {
    var weakMode = el.dataset.mode === "weak";
    var body = frame(
      el,
      weakMode ? "weak_ptr lab" : "shared_ptr reference count lab",
      weakMode
        ? "A weak_ptr watches the control block without owning the object. Find the moment the object dies while the control block lives on."
        : "Copy, move and reset shared_ptrs and watch the count in the control block. The object dies when the count reaches 0."
    );
    var SH = weakMode ? ["p1", "p2", "q"] : ["p1", "p2", "p3"];
    var WK = weakMode ? ["w"] : [];
    var inplace = true;
    var cv = figCanvas(600, "shared_ptrs, weak_ptrs and their control blocks");
    var verdict = h("div", { class: "w-callout" });
    var log = h("div", { class: "w-log" });
    var s, makeBtn;

    function fresh() {
      var slot = {};
      SH.concat(WK).forEach(function (n) { slot[n] = null; });
      return { slot: slot, blocks: [], next: 1 };
    }
    function blk(id) {
      for (var i = 0; i < s.blocks.length; i++) if (s.blocks[i].id === id) return s.blocks[i];
      return null;
    }
    function maybeFree(b, out) {
      if (b.strong === 0 && b.weak === 0) {
        b.freed = true;
        out.push(["control block #" + b.id + " freed" + (b.inplace ? " (with the object's memory)" : ""), "is-t2"]);
      }
    }
    function releaseStrong(id, out) {
      var b = blk(id);
      b.strong--;
      if (b.strong === 0) {
        b.obj = false;
        out.push(["strong count hit 0: ~widget() runs for object #" + id, "is-t2"]);
        maybeFree(b, out);
      }
    }
    function releaseWeak(id, out) {
      var b = blk(id);
      b.weak--;
      maybeFree(b, out);
    }
    function setShared(dst, id, out) {   // copy semantics: count the new one, then release the old
      if (id !== null) blk(id).strong++;
      var old = s.slot[dst];
      s.slot[dst] = id;
      if (old !== null) releaseStrong(old, out);
    }
    function count(n) {
      var id = s.slot[n];
      return id === null ? 0 : blk(id).strong;
    }

    function makeLabel() {
      return inplace ? "p1 = make_shared<widget>();" : "p1 = shared_ptr<widget>(new widget);";
    }
    var ACTIONS = [
      { make: true, run: function (out) {
        var id = s.next++;
        s.blocks.push({ id: id, strong: 0, weak: 0, obj: true, freed: false, inplace: inplace });
        out.push([inplace ? "one allocation: control block + object #" + id : "two allocations: object #" + id + ", then its control block", ""]);
        var old = s.slot.p1;
        setShared("p1", id, out);
        return "p1 owns object #" + id + " with strong count 1." + (old !== null ? " p1's old object lost one owner." : "");
      } },
      { label: "p2 = p1;", run: function (out) {
        setShared("p2", s.slot.p1, out);
        return s.slot.p1 === null ? "p1 is empty, so p2 becomes empty." : "Copying adds an owner: the shared count is now " + count("p1") + ". Both point at the same control block.";
      } },
    ];
    if (!weakMode) {
      ACTIONS.push(
        { label: "p3 = p2;", run: function (out) {
          setShared("p3", s.slot.p2, out);
          return s.slot.p2 === null ? "p2 is empty, so p3 becomes empty." : "Another copy, another owner: count = " + count("p3") + ".";
        } },
        { label: "p3 = std::move(p1);", run: function (out) {
          var id = s.slot.p1;
          var old = s.slot.p3;
          s.slot.p1 = null;
          s.slot.p3 = id;
          if (old !== null) releaseStrong(old, out);
          if (id === null) return "p1 was empty, so p3 is now empty too.";
          if (old === id) return "p3 takes over p1's ownership (p1 is now empty) and releases its own old reference to the same object: count = " + count("p3") + ".";
          return "A move steals p1's pointers, so the count doesn't change: the owner just changed names (p1 is now empty)." + (old !== null ? " p3's previous object lost an owner." : "");
        } }
      );
    } else {
      ACTIONS.push(
        { label: "w = p1;", run: function (out) {
          var id = s.slot.p1;
          if (id !== null) blk(id).weak++;
          var old = s.slot.w;
          s.slot.w = id;
          if (old !== null) releaseWeak(old, out);
          return id === null ? "p1 is empty, so w watches nothing." : "w watches object #" + id + ". The strong count is unchanged: a weak_ptr is not an owner.";
        } },
        { label: "q = w.lock();", run: function (out) {
          var id = s.slot.w;
          if (id !== null && blk(id).strong > 0) {
            setShared("q", id, out);
            return "lock() found the object alive and made q a new owner (count " + count("q") + "). While q exists, the object can't die.";
          }
          setShared("q", null, out);
          out.push(["lock() returned an empty shared_ptr", ""]);
          return id === null ? "w is empty, so lock() returns an empty shared_ptr." : "The object is already gone (expired), so lock() returns an empty shared_ptr. No dangling pointer.";
        } }
      );
    }
    SH.forEach(function (n) {
      ACTIONS.push({ label: n + ".reset();", run: function (out) {
        if (s.slot[n] === null) return n + " is already empty.";
        var id = s.slot[n];
        setShared(n, null, out);
        var b = blk(id);
        if (b.obj) return n + " gave up ownership. The count is now " + b.strong + ", so the object stays alive.";
        if (!b.freed) return "That was the last owner: the object is destroyed. The control block survives because weak_ptr w still needs to answer expired()." +
          (b.inplace ? " With make_shared the object's memory is part of that block, so it isn't returned yet." : "");
        return "That was the last owner and no weak_ptrs remain: the object and its control block are both gone.";
      } });
    });
    WK.forEach(function (n) {
      ACTIONS.push({ label: n + ".reset();", run: function (out) {
        if (s.slot[n] === null) return n + " is already empty.";
        var id = s.slot[n];
        s.slot[n] = null;
        releaseWeak(id, out);
        return blk(id).freed ? "The last reference of any kind is gone, so the control block is freed." : "w stopped watching. The owners are unaffected.";
      } });
      ACTIONS.push({ label: n + ".expired();", run: function (out) {
        var id = s.slot[n];
        var e = id === null || blk(id).strong === 0;
        out.push(["w.expired() == " + e, ""]);
        return "expired() reads the strong count from the control block: " + (id === null ? "w is empty" : "use_count() = " + blk(id).strong) + ", so it returns " + e + ".";
      } });
    });

    function act(a) {
      // blocks freed by the previous statement were shown faded once; drop them now
      s.blocks = s.blocks.filter(function (b) { return !b.freed; });
      var out = [["> " + (a.make ? makeLabel() : a.label), "is-t1"]];
      var explain = a.run(out);
      verdict.className = "w-callout is-ok";
      verdict.textContent = explain;
      out.reverse().forEach(function (m) {
        log.insertBefore(h("div", { class: m[1], text: m[0] }), log.firstChild);
      });
      render();
    }

    function render() {
      var names = SH.concat(WK);
      var shown = s.blocks;
      var hgt = Math.max(30 + names.length * 56, 30 + shown.length * 118, 200);
      cv.clear(hgt);
      var g = cv.group();
      var blockY = {};
      shown.forEach(function (b, k) {
        var y = 20 + k * 118;
        blockY[b.id] = y;
        var bg = cv.group(b.freed ? "gone" : "");
        if (b.inplace) {
          cv.rect(bg, 318, y, 268, 100, "frame");
          cv.text(bg, 452, y + 15, b.freed ? "allocation freed" : "one allocation", "small bold", "middle");
        } else {
          cv.text(bg, 388, y + 15, b.freed ? "freed" : "allocation 1", "small", "middle");
          cv.text(bg, 516, y + 15, b.obj ? "allocation 2" : "freed", "small", "middle");
        }
        cv.rect(bg, 330, y + 24, 116, 66, "sh");
        cv.text(bg, 388, y + 41, "control block", "small bold", "middle");
        cv.text(bg, 388, y + 60, "strong " + b.strong, "mono", "middle");
        cv.text(bg, 388, y + 79, "weak " + b.weak, "mono", "middle");
        if (b.obj) {
          cv.rect(bg, 460, y + 24, 112, 66, "t2");
          cv.text(bg, 516, y + 52, "widget #" + b.id, "bold", "middle");
          cv.text(bg, 516, y + 70, "alive", "small", "middle");
        } else {
          cv.rect(bg, 460, y + 24, 112, 66, "frame");
          cv.text(bg, 516, y + 52, "~widget() ran", "small bold", "middle");
          cv.text(bg, 516, y + 70, b.inplace && !b.freed ? "memory still held" : "memory freed", b.inplace && !b.freed ? "small txt-bad" : "small", "middle");
        }
      });
      names.forEach(function (n, i) {
        var y = 24 + i * 56;
        var isWeak = WK.indexOf(n) !== -1;
        var id = s.slot[n];
        cv.text(g, 14, y + 22, (isWeak ? "weak_ptr " : "shared_ptr ") + n, "mono small bold");
        cv.rect(g, 140, y, 120, 34, isWeak ? "t3" : "t1");
        var val;
        if (id === null) val = "empty";
        else if (isWeak) val = blk(id).strong ? "watching" : "expired";
        else val = "use_count " + blk(id).strong;
        cv.text(g, 200, y + 22, val, "mono small", "middle");
        if (id !== null && blockY[id] !== undefined) {
          cv.arrow(g, 260, y + 17, 328, blockY[id] + 57, isWeak ? "line-t3 dashed" : "line-t1", isWeak ? "a3" : "a1");
        }
      });
    }

    function reset() {
      s = fresh();
      log.innerHTML = "";
      verdict.className = "w-callout";
      verdict.textContent = weakMode
        ? "Try: make the object, w = p1, then reset both owners. Is w.lock() still able to give you the object?"
        : "Start with " + makeLabel() + " then copy it around.";
      render();
    }

    body.appendChild(chips([
      { label: "make_shared<widget>()", title: "object and control block in one allocation" },
      { label: "shared_ptr<widget>(new widget)", title: "separate allocations" },
    ], 0, function (i) {
      inplace = i === 0;
      makeBtn.firstChild.textContent = makeLabel();
    }));
    var buttons = ACTIONS.map(function (a) {
      var b = actionButton(a.make ? makeLabel() : a.label, function () { act(a); });
      if (a.make) makeBtn = b;
      return b;
    });
    body.appendChild(h("div", { class: "w-sp-actions" }, buttons));
    body.appendChild(h("div", { class: "w-svg-wrap" }, [cv.svg]));
    body.appendChild(verdict);
    body.appendChild(h("div", { class: "w-row" }, [
      h("button", { type: "button", class: "w-btn w-btn-primary", text: "Reset", onclick: reset }),
      weakMode ? h("span", { class: "w-small w-muted", text: "“weak” counts weak_ptrs. The real weak_ counter is one higher while any owner exists." }) : null,
    ]));
    body.appendChild(log);
    reset();
  }

  // ------------------------------------------------------------------ mount

  var WIDGETS = {
    "smf-generator": smfGenerator,
    "value-category": valueCategory,
    "decay-pipeline": decayPipeline,
    "forwarding-explorer": forwardingExplorer,
    "move-or-copy": moveOrCopy,
    "map-vs-hash": mapVsHash,
    "spaceship-category": spaceshipCategory,
    "race-simulator": raceSimulator,
    "deadlock-simulator": deadlockSimulator,
    "cv-pipeline": cvPipeline,
    "store-buffer-sim": storeBufferSim,
    "litmus-lab": litmusLab,
    "fence-explorer": fenceExplorer,
    "unique-ownership": uniqueOwnership,
    "refcount-lab": refcountLab,
  };

  function mountAll() {
    document.querySelectorAll(".cpp-widget[data-widget]").forEach(function (el) {
      if (el.dataset.mounted) return;
      var fn = WIDGETS[el.dataset.widget];
      if (!fn) return;
      el.dataset.mounted = "1";
      try {
        fn(el);
      } catch (err) {
        el.textContent = "Widget failed to load: " + err.message;
      }
    });
  }

  if (window.document$ && window.document$.subscribe) {
    window.document$.subscribe(mountAll);
  } else {
    document.addEventListener("DOMContentLoaded", mountAll);
  }
})();
