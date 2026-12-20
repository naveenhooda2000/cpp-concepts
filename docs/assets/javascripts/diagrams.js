/*
 * Interactive Mermaid diagrams.
 *
 * Every ```mermaid fence is emitted by pymdownx.superfences as
 * <div class="cpp-diagram">source</div>. This script renders each one with
 * Mermaid and wraps it in a frame that supports:
 *   - drag to pan, Ctrl/Cmd + scroll (or the toolbar) to zoom
 *   - fullscreen view
 *   - "show source" to see the Mermaid definition
 *   - clickable nodes (Mermaid `click` directives)
 *   - automatic re-render when the light/dark palette changes
 */
(function () {
  "use strict";

  var counter = 0;
  var instances = [];

  function isDark() {
    return document.body.getAttribute("data-md-color-scheme") === "slate";
  }

  function configureMermaid() {
    var dark = isDark();
    window.mermaid.initialize({
      startOnLoad: false,
      securityLevel: "loose",
      theme: "base",
      fontFamily: "Inter, system-ui, sans-serif",
      themeVariables: dark
        ? {
            darkMode: true,
            background: "#1e2129",
            primaryColor: "#2b3150",
            primaryTextColor: "#e6e8f0",
            primaryBorderColor: "#7c8ce0",
            secondaryColor: "#3a2f55",
            tertiaryColor: "#23262f",
            lineColor: "#9aa3c7",
            textColor: "#e6e8f0",
            mainBkg: "#2b3150",
            clusterBkg: "#23262f",
            clusterBorder: "#4a5175",
            edgeLabelBackground: "#1e2129",
            nodeBorder: "#7c8ce0",
          }
        : {
            primaryColor: "#eef0fb",
            primaryTextColor: "#1f2340",
            primaryBorderColor: "#5c6bc0",
            secondaryColor: "#f3ecfb",
            tertiaryColor: "#fafafe",
            lineColor: "#5c6bc0",
            textColor: "#1f2340",
            mainBkg: "#eef0fb",
            clusterBkg: "#f7f8fd",
            clusterBorder: "#c5cae9",
            edgeLabelBackground: "#ffffff",
            nodeBorder: "#5c6bc0",
          },
      flowchart: { htmlLabels: true, curve: "basis", useMaxWidth: false },
      sequence: { useMaxWidth: false },
      class: { useMaxWidth: false },
      mindmap: { useMaxWidth: false },
    });
  }

  function button(label, title, onClick) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "diagram-btn";
    b.title = title;
    b.setAttribute("aria-label", title);
    b.innerHTML = label;
    b.addEventListener("click", onClick);
    return b;
  }

  var ICONS = {
    zoomIn:
      '<svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14m.5-7H9v2H7v1h2v2h1v-2h2V9h-2z"/></svg>',
    zoomOut:
      '<svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14M7 9h5v1H7z"/></svg>',
    reset:
      '<svg viewBox="0 0 24 24"><path d="M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8"/></svg>',
    fullscreen:
      '<svg viewBox="0 0 24 24"><path d="M7 14H5v5h5v-2H7zm-2-4h2V7h3V5H5zm12 7h-3v2h5v-5h-2zM14 5v2h3v3h2V5z"/></svg>',
    code:
      '<svg viewBox="0 0 24 24"><path d="M9.4 16.6 4.8 12l4.6-4.6L8 6l-6 6 6 6zm5.2 0 4.6-4.6-4.6-4.6L16 6l6 6-6 6z"/></svg>',
  };

  function sizeSvg(svg, canvas) {
    var vb = svg.viewBox && svg.viewBox.baseVal;
    svg.removeAttribute("style");
    svg.setAttribute("width", "100%");
    var w = vb && vb.width ? vb.width : 600;
    var h = vb && vb.height ? vb.height : 300;
    var available = canvas.clientWidth || 700;
    var natural = h * Math.min(1, available / w);
    var height = Math.max(160, Math.min(natural + 24, 620));
    svg.setAttribute("height", height + "px");
  }

  async function renderOne(el) {
    var source = el.dataset.source;
    if (source === undefined) {
      source = el.textContent.trim();
      el.dataset.source = source;
    }
    var id = "cpp-diagram-" + ++counter;

    var result;
    try {
      result = await window.mermaid.render(id, source);
    } catch (err) {
      el.innerHTML = "";
      var pre = document.createElement("pre");
      pre.className = "diagram-error";
      pre.textContent = "Diagram failed to render:\n" + (err && err.message ? err.message : err);
      el.appendChild(pre);
      var stray = document.getElementById("d" + id);
      if (stray) stray.remove();
      return;
    }

    el.innerHTML = "";
    el.classList.add("diagram-frame");

    var toolbar = document.createElement("div");
    toolbar.className = "diagram-toolbar";

    var hint = document.createElement("span");
    hint.className = "diagram-hint";
    hint.textContent = "Drag to pan · Ctrl/⌘ + scroll to zoom";

    var canvas = document.createElement("div");
    canvas.className = "diagram-canvas";
    canvas.innerHTML = result.svg;

    var sourceBox = document.createElement("pre");
    sourceBox.className = "diagram-source";
    sourceBox.hidden = true;
    sourceBox.textContent = source;

    el.appendChild(toolbar);
    el.appendChild(canvas);
    el.appendChild(sourceBox);

    var svg = canvas.querySelector("svg");
    if (!svg) return;
    if (result.bindFunctions) result.bindFunctions(canvas);
    sizeSvg(svg, canvas);

    var pz = null;
    if (window.svgPanZoom) {
      pz = window.svgPanZoom(svg, {
        zoomEnabled: true,
        panEnabled: true,
        controlIconsEnabled: false,
        mouseWheelZoomEnabled: false,
        dblClickZoomEnabled: true,
        fit: true,
        center: true,
        minZoom: 0.3,
        maxZoom: 12,
        zoomScaleSensitivity: 0.3,
      });
      // Only zoom on Ctrl/Cmd + wheel so normal page scrolling is never hijacked.
      canvas.addEventListener(
        "wheel",
        function (e) {
          if (!(e.ctrlKey || e.metaKey) && !document.fullscreenElement) return;
          e.preventDefault();
          var rect = svg.getBoundingClientRect();
          var factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
          pz.zoomAtPointBy(factor, { x: e.clientX - rect.left, y: e.clientY - rect.top });
        },
        { passive: false }
      );
      instances.push({ el: el, pz: pz });
    }

    // svg-pan-zoom's own fit() can overshoot on Mermaid output, so compute a
    // "contain" scale explicitly from the viewBox and the visible area.
    function refit() {
      if (!pz) return;
      pz.resize();
      var sz = pz.getSizes();
      if (!sz.viewBox.width || !sz.viewBox.height) return;
      var target = Math.min(sz.width / sz.viewBox.width, sz.height / sz.viewBox.height, 1.25) * 0.96;
      var initialScale = sz.realZoom / pz.getZoom();
      pz.zoom(target / initialScale);
      pz.center();
    }
    refit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);

    toolbar.appendChild(hint);
    toolbar.appendChild(button(ICONS.zoomIn, "Zoom in", function () { pz && pz.zoomIn(); }));
    toolbar.appendChild(button(ICONS.zoomOut, "Zoom out", function () { pz && pz.zoomOut(); }));
    toolbar.appendChild(button(ICONS.reset, "Reset view", refit));
    toolbar.appendChild(
      button(ICONS.code, "Show Mermaid source", function () {
        sourceBox.hidden = !sourceBox.hidden;
      })
    );
    toolbar.appendChild(
      button(ICONS.fullscreen, "Fullscreen", function () {
        if (document.fullscreenElement === el) {
          document.exitFullscreen();
        } else if (el.requestFullscreen) {
          el.requestFullscreen();
        }
      })
    );

    el.addEventListener("fullscreenchange", function () {
      if (document.fullscreenElement === el) {
        svg.setAttribute("height", "100%");
      } else {
        sizeSvg(svg, canvas);
      }
      setTimeout(refit, 50);
    });
  }

  async function renderAll(force) {
    if (!window.mermaid) return;
    // Mermaid sizes nodes by measuring text; measuring before the web font arrives
    // produces boxes too small for their labels.
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (e) { /* render with fallback metrics */ }
    }
    configureMermaid();
    var nodes = document.querySelectorAll("div.cpp-diagram");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.dataset.rendered && !force) continue;
      el.dataset.rendered = "1";
      await renderOne(el);
    }
  }

  function rerenderAll() {
    instances.forEach(function (inst) {
      try { inst.pz.destroy(); } catch (e) { /* already detached */ }
    });
    instances = [];
    renderAll(true);
  }

  // Re-render when the user flips the light/dark palette toggle.
  new MutationObserver(function (mutations) {
    for (var i = 0; i < mutations.length; i++) {
      if (mutations[i].attributeName === "data-md-color-scheme") {
        rerenderAll();
        return;
      }
    }
  }).observe(document.body, { attributes: true, attributeFilter: ["data-md-color-scheme"] });

  // Material's instant navigation swaps page content without a full reload;
  // document$ emits on every page view.
  if (window.document$ && window.document$.subscribe) {
    window.document$.subscribe(function () {
      instances = [];
      renderAll(false);
    });
  } else {
    document.addEventListener("DOMContentLoaded", function () { renderAll(false); });
  }
})();
