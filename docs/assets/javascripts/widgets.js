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

  // ------------------------------------------------------------------ mount

  var WIDGETS = {
    "smf-generator": smfGenerator,
    "value-category": valueCategory,
    "decay-pipeline": decayPipeline,
    "forwarding-explorer": forwardingExplorer,
    "move-or-copy": moveOrCopy,
    "map-vs-hash": mapVsHash,
    "spaceship-category": spaceshipCategory,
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
