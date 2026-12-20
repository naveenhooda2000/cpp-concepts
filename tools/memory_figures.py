"""Generates the hand-drawn memory model figures as theme-aware inline SVG snippets.

Usage: python3 tools/memory_figures.py snippets/memory_model
"""
import pathlib
import sys

from figlib import Fig

OUT = pathlib.Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)


def op(f, x, y, w, label, cls, h=34):
    """A code operation drawn as a rounded box centered at (x, y)."""
    f.rect(x - w / 2, y - h / 2, w, h, cls, rx=7)
    f.text(x, y + 4, label, "mono", "middle")


def column(f, x, title, tcls):
    f.text(x, 30, title, f"title {tcls}", "middle")


# ------------------------------------------------------- reordering pipeline
f = Fig("mp", 760, 250, "Stages that may reorder memory operations")
stages = [
    ("Your source", "the order you wrote", "t1"),
    ("Compiler", "reorders, merges,\nhoists out of loops", "sh"),
    ("CPU core", "out-of-order exec,\nstore buffer", "sh"),
    ("Caches", "stores reach cores\nat different times", "sh"),
    ("Other cores", "the order they\nactually observe", "t2"),
]
for i, (title, sub, cls) in enumerate(stages):
    x = 20 + i * 150
    f.rect(x, 40, 124, 96, cls, rx=12)
    f.text(x + 62, 68, title, "bold", "middle")
    for n, line in enumerate(sub.split("\n")):
        f.text(x + 62, 94 + n * 16, line, "small", "middle")
    if i < 4:
        f.line(x + 128, 88, x + 146, 88, "line", "a")
f.text(380, 172, "Each stage may change the order in which memory operations become visible —", "small bold", "middle")
f.text(380, 190, "as long as a single-threaded program can't tell the difference.", "small", "middle")
f.text(380, 222, "The memory model defines which reorderings other threads are allowed to observe.", "txt-t1", "middle")
f.save(OUT, "reordering", "Code passes through several layers that are free to reorder memory accesses. None of them can be observed by a single thread, but other threads can see the effects.")

# --------------------------------------------------------------- store buffer
f = Fig("sb", 760, 330, "Store buffers let a load overtake an earlier store")
for i, (x, cls, tcls, prog, var, other) in enumerate([
    (40, "t1", "txt-t1", ["x = 1;", "r1 = y;"], "x", "y"),
    (420, "t2", "txt-t2", ["y = 1;", "r2 = x;"], "y", "x"),
]):
    f.rect(x, 20, 300, 110, cls, rx=12)
    f.text(x + 20, 44, f"Core {i + 1}", tcls)
    for n, line in enumerate(prog):
        f.text(x + 20, 72 + n * 22, f"{n + 1}  {line}", "mono")
    f.rect(x + 170, 56, 112, 56, "box", rx=8)
    f.text(x + 226, 74, "store buffer", "small", "middle")
    f.rect(x + 192, 82, 68, 22, "sh", rx=5)
    f.text(x + 226, 98, f"{var} = 1", "mono bold", "middle")
    f.line(x + 226, 116, x + 226, 214, "line dashed", "a")
    f.text(x + 232, 170, "drains later…", "small")
    f.path(f"M {x + 60} 212 C {x + 50} 180, {x + 40} 150, {x + 60} 118", f"line-{'t1' if i == 0 else 't2'}", "a1" if i == 0 else "a2")
    f.text(x + 66, 166, f"reads {other} = 0", f"small {tcls}")
f.rect(40, 218, 680, 70, "box", rx=12)
f.text(380, 242, "shared memory (caches)", "small bold", "middle")
f.text(300, 272, "x = 0", "mono bold", "middle")
f.text(460, 272, "y = 0", "mono bold", "middle")
f.text(380, 318, "Both loads run before either buffered store reaches memory → r1 == 0 and r2 == 0", "txt-bad", "middle")
f.save(OUT, "store_buffer", "Each core writes into a private store buffer and keeps going. Its next load can read memory before the buffered store is visible to anyone else — even on x86.")

# ------------------------------------------------------------ happens-before
f = Fig("hb", 760, 330, "Release and acquire create a happens-before edge")
column(f, 190, "Thread 1 (producer)", "txt-t1")
column(f, 570, "Thread 2 (consumer)", "txt-t2")
f.rect(70, 46, 240, 150, "ok", rx=10, extra='style="stroke-width:0;opacity:0.7"')
f.text(190, 64, "everything written before the release…", "small txt-ok", "middle")
op(f, 190, 96, 210, "data = 42;", "t1")
op(f, 190, 166, 230, "ready.store(true, release);", "t1")
f.line(190, 114, 190, 146, "line-t1", "a1")
f.text(198, 134, "sequenced before", "small")
f.rect(450, 196, 240, 124, "ok", rx=10, extra='style="stroke-width:0;opacity:0.7"')
f.text(570, 310, "…is visible after the acquire", "small txt-ok", "middle")
op(f, 570, 226, 230, "ready.load(acquire) == true", "t2")
op(f, 570, 280, 210, "assert(data == 42);", "t2")
f.line(570, 244, 570, 260, "line-t2", "a2")
f.path("M 306 170 C 380 175, 420 200, 452 222", "line-ok flow", "ao")
f.text(392, 150, "synchronizes-with", "small txt-ok bold", "middle")
f.text(392, 164, "(the load reads true)", "small", "middle")
f.path("M 296 98 C 520 90, 690 180, 676 270", "line dashed", "a")
f.text(560, 104, "happens-before ⇒ no data race on data", "small bold", "middle")
f.save(OUT, "happens_before", "When an acquire load reads the value written by a release store, the two synchronize. Everything sequenced before the release then happens-before everything sequenced after the acquire.")

# ---------------------------------------------------------- seq_cst total order
f = Fig("sc", 760, 262, "Sequential consistency: one global order")
f.text(20, 30, "Thread 1", "txt-t1")
op(f, 110, 60, 150, "x.store(1)", "t1")
op(f, 110, 110, 150, "r1 = y.load()", "t1")
f.text(20, 160, "Thread 2", "txt-t2")
op(f, 110, 190, 150, "y.store(1)", "t2")
op(f, 110, 236, 150, "r2 = x.load()", "t2")
f.text(500, 30, "the single total order S that every thread observes", "small bold", "middle")
slots = [("x.store(1)", "t1"), ("y.store(1)", "t2"), ("r1 = y.load() → 1", "t1"), ("r2 = x.load() → 1", "t2")]
for i, (lbl, cls) in enumerate(slots):
    x = 260 + i * 124
    op(f, x + 56, 130, 116, lbl.split(" →")[0], cls)
    if "→" in lbl:
        f.text(x + 56, 166, "reads 1", "small bold", "middle")
    if i < 3:
        f.line(x + 116, 130, x + 128, 130, "line", "a")
f.line(186, 60, 262, 118, "line-t1 dashed", "a1")
f.line(186, 190, 386, 144, "line-t2 dashed", "a2")
f.text(500, 206, "Whichever store comes first in S, the other thread's later load sees it —", "small", "middle")
f.text(500, 222, "so r1 == 0 && r2 == 0 is impossible with seq_cst.", "small txt-ok bold", "middle")
f.save(OUT, "seq_cst", "With <code>memory_order_seq_cst</code>, all operations fit into one interleaving that every thread agrees on, exactly as if the threads took turns on a single core.")

# ----------------------------------------------------------------- strength
f = Fig("st", 760, 250, "Memory orders from strongest to weakest")
tiers = [
    ("seq_cst", "single total order + acquire/release", "x86: mov load, xchg store · ARM: ldar / stlr", "t3", 700),
    ("acquire / release", "pairwise synchronization through one atomic", "x86: mov · ARM: ldapr / stlr", "t1", 560),
    ("relaxed", "atomicity + per-variable modification order", "x86: mov · ARM: ldr / str", "t2", 420),
]
for i, (name, what, cost, cls, w) in enumerate(tiers):
    y = 24 + i * 72
    x = 380 - w / 2
    f.rect(x, y, w, 60, cls, rx=10)
    f.text(x + 18, y + 26, name, f"mono bold txt-{cls}")
    f.text(x + 18, y + 46, what, "small")
    f.text(x + w - 18, y + 26, cost, "small mono", "end")
f.text(30, 244, "↑ easier to reason about", "small bold")
f.text(730, 244, "cheaper, fewer guarantees ↓", "small bold", "end")
f.save(OUT, "strength", "Each weaker order drops a guarantee and may compile to cheaper instructions. The instructions shown are what clang 21 emits at <code>-O2</code> for x86-64 and Apple ARM64.")

# ---------------------------------------------------------------- transitivity
f = Fig("tr", 760, 330, "Happens-before is transitive across threads")
for x, t, cls in [(130, "Thread 1", "txt-t1"), (380, "Thread 2", "txt-t2"), (630, "Thread 3", "txt-t3")]:
    column(f, x, t, cls)
op(f, 130, 70, 200, "data = 42;", "t1")
op(f, 130, 130, 220, "f1.store(1, release);", "t1")
f.line(130, 88, 130, 112, "line-t1", "a1")
op(f, 380, 150, 220, "f1.load(acquire) == 1", "t2")
op(f, 380, 210, 220, "f2.store(1, release);", "t2")
f.line(380, 168, 380, 192, "line-t2", "a2")
op(f, 630, 230, 220, "f2.load(acquire) == 1", "t3")
op(f, 630, 290, 200, "use(data); // 42", "t3")
f.line(630, 248, 630, 272, "line", "a")
f.path("M 240 134 C 260 140, 260 146, 268 148", "line-ok flow", "ao")
f.text(262, 120, "sync", "small txt-ok bold")
f.path("M 490 214 C 510 220, 510 226, 518 228", "line-ok flow", "ao")
f.text(512, 200, "sync", "small txt-ok bold")
f.path("M 232 66 C 520 40, 760 160, 732 286", "line dashed", "a")
f.text(500, 56, "happens-before (by transitivity)", "small bold", "middle")
f.save(OUT, "transitivity", "Thread 3 never touches <code>f1</code>, yet it safely reads <code>data</code>: release/acquire edges chain together, so Thread 1's write happens-before Thread 3's read.")

# ------------------------------------------------------- modification order
f = Fig("mo", 760, 190, "Modification order of a relaxed counter")
f.text(20, 32, "counter.fetch_add(1, std::memory_order_relaxed) from three threads:", "small bold")
vals = [("0", None), ("1", "t1"), ("2", "t2"), ("3", "t1"), ("4", "t3"), ("5", "t2"), ("6", "t3")]
for i, (v, cls) in enumerate(vals):
    x = 50 + i * 104
    f.circle(x, 96, 24, cls or "box")
    f.text(x, 101, v, "mono bold", "middle")
    if cls:
        f.text(x - 52, 76, f"T{cls[1]}", f"small txt-{cls}", "middle")
    if i < len(vals) - 1:
        f.line(x + 26, 96, x + 76, 96, "line", "a")
f.text(380, 146, "Every atomic object has one modification order that all threads agree on, and each", "small", "middle")
f.text(380, 164, "read-modify-write reads the latest value in it, so no increment is ever lost —", "small", "middle")
f.text(380, 182, "even with relaxed. What relaxed does not give: any ordering relative to OTHER variables.", "small bold", "middle")
f.save(OUT, "modification_order", "Relaxed operations are still atomic and still coherent per variable. That makes them perfect for counters, statistics and reference counts.")

# ------------------------------------------------------------- one-way fences
f = Fig("ow", 760, 280, "Acquire and release as one-way barriers")
for px, title, kind in [(30, "acquire", "acq"), (400, "release", "rel")]:
    f.rect(px, 20, 330, 250, "box", rx=12)
    f.text(px + 165, 44, f"memory_order_{title}", "mono bold", "middle")
    op(f, px + 165, 84, 200, "earlier load / store", "t1")
    f.rect(px + 20, 130, 290, 20, "bar-sh" if kind == "acq" else "bar-t3", rx=4)
    f.text(px + 165, 144, f"{title} operation", "on-bar", "middle")
    op(f, px + 165, 196, 200, "later load / store", "t2")
    if kind == "acq":
        f.line(px + 290, 102, px + 290, 178, "line-ok", "ao")
        f.text(px + 296, 166, "✔", "txt-ok")
        f.line(px + 40, 178, px + 40, 102, "line-bad", "ab")
        f.text(px + 26, 116, "✘", "txt-bad")
        f.text(px + 165, 236, "later operations can't move above it;", "small", "middle")
        f.text(px + 165, 252, "earlier ones may sink below it", "small", "middle")
    else:
        f.line(px + 40, 102, px + 40, 178, "line-bad", "ab")
        f.text(px + 26, 172, "✘", "txt-bad")
        f.line(px + 290, 178, px + 290, 102, "line-ok", "ao")
        f.text(px + 296, 116, "✔", "txt-ok")
        f.text(px + 165, 236, "earlier operations can't move below it;", "small", "middle")
        f.text(px + 165, 252, "later ones may float above it", "small", "middle")
f.save(OUT, "one_way", "Acquire and release are one-way barriers (the “roach motel”): operations may move into the critical region, never out of it. That is exactly what a lock needs.")

# -------------------------------------------------------- fence-fence sync
f = Fig("ff", 760, 330, "Fence to fence synchronization")
column(f, 190, "Thread 1", "txt-t1")
column(f, 570, "Thread 2", "txt-t2")
op(f, 190, 74, 210, "data = 42;", "t1")
f.rect(70, 112, 240, 26, "bar-t3", rx=5)
f.text(190, 130, "fence(release)", "on-bar mono", "middle")
op(f, 190, 178, 250, "flag.store(1, relaxed);", "t1")
f.line(190, 92, 190, 110, "line-t1", "a1")
f.line(190, 140, 190, 160, "line-t1", "a1")
op(f, 570, 160, 250, "flag.load(relaxed) == 1", "t2")
f.rect(450, 196, 240, 26, "bar-sh", rx=5)
f.text(570, 214, "fence(acquire)", "on-bar mono", "middle")
op(f, 570, 262, 210, "assert(data == 42);", "t2")
f.line(570, 178, 570, 194, "line-t2", "a2")
f.line(570, 224, 570, 244, "line-t2", "a2")
f.path("M 316 178 C 380 178, 400 166, 444 162", "line flow", "a")
f.text(380, 160, "reads 1", "small", "middle")
f.path("M 312 124 C 400 120, 430 180, 448 206", "line-ok", "ao")
f.text(470, 100, "release fence synchronizes-with acquire fence", "small txt-ok bold", "middle")
f.text(380, 310, "The atomics themselves can be relaxed: the fences supply the ordering.", "small", "middle")
f.save(OUT, "fence_sync", "A release fence followed by a relaxed store synchronizes with a relaxed load followed by an acquire fence — provided the load reads the value that store wrote.")

print("wrote", sorted(p.name for p in OUT.iterdir()))
