"""Generates the hand-drawn smart pointer figures as theme-aware inline SVG snippets.

Usage: python3 tools/smart_pointer_figures.py snippets/smart_pointers

Colors: blue (t1) = pointers on the stack, teal (t2) = the owned object,
amber (sh) = control block, purple (t3) = weak_ptr, red/green = wrong/right.
"""
import pathlib
import sys

from figlib import Fig, lane

OUT = pathlib.Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)


def var(f, x, y, name, cell, cls="t1", w=90, h=30):
    """A pointer variable: its name on the left, one cell to the right. Returns the cell's right-middle."""
    f.text(x, y + h / 2 + 4, name, "mono bold", "start")
    cx = x + 8 + 8 * len(name)
    f.rect(cx, y, w, h, cls, rx=6)
    f.text(cx + w / 2, y + h / 2 + 4, cell, "mono small" if cell == "nullptr" else "mono", "middle")
    return cx + w, y + h / 2


def var2(f, x, y, name, cells=("ptr_", "cb_"), cls="t1", w=70, h=26):
    """A two-member pointer (shared_ptr / weak_ptr) drawn as stacked cells. Returns each cell's right-middle."""
    f.text(x + w / 2, y - 7, name, "mono bold", "middle")
    out = []
    for i, c in enumerate(cells):
        f.rect(x, y + i * h, w, h, cls, rx=5)
        f.text(x + w / 2, y + i * h + h / 2 + 4, c, "mono small", "middle")
        out.append((x + w, y + i * h + h / 2))
    return out


def obj(f, x, y, w, h, title, sub=None, cls="t2"):
    f.rect(x, y, w, h, cls, rx=10)
    if sub:
        f.text(x + w / 2, y + h / 2 - 3, title, "bold", "middle")
        f.text(x + w / 2, y + h / 2 + 13, sub, "small", "middle")
    else:
        f.text(x + w / 2, y + h / 2 + 5, title, "bold", "middle")


def lines(f, x, y, rows, cls="small", anchor="middle", step=17):
    for i, r in enumerate(rows):
        f.text(x, y + i * step, r, cls, anchor)


# ---------------------------------------------------------- raw pointer bugs
f = Fig("rp", 760, 250, "Four ways raw owning pointers go wrong")
titles = ["Leak", "Double delete", "Dangling pointer", "Unclear ownership"]
captions = [
    ["return or throw before delete:", "the object is never freed"],
    ["two pointers, both delete:", "undefined behavior"],
    ["delete p; … p->draw();", "reads freed memory"],
    ["a raw pointer can't say:", "must the caller delete it?"],
]
for i in range(4):
    px = 10 + i * 187
    f.rect(px, 10, 177, 230, "box", rx=12)
    f.text(px + 88, 36, titles[i], "txt-bad", "middle")
    lines(f, px + 88, 202, captions[i])
for i, px in enumerate([10 + k * 187 for k in range(4)]):
    if i == 0:
        f.rect(px + 14, 92, 46, 28, "frame", rx=6)
        f.text(px + 37, 111, "p", "mono small", "middle")
        f.text(px + 37, 136, "gone", "small", "middle")
        obj(f, px + 92, 84, 72, 44, "widget", None, "bad")
        f.text(px + 128, 150, "no pointer left", "small txt-bad", "middle")
    elif i == 1:
        for n, (y, name) in enumerate([(68, "p"), (124, "q")]):
            f.rect(px + 14, y, 46, 28, "t1", rx=6)
            f.text(px + 37, y + 18, name, "mono", "middle")
            f.line(px + 60, y + 14, px + 96, 106 + (n * 2 - 1) * 8, "line-bad", "ab")
        obj(f, px + 96, 84, 70, 44, "widget")
        f.text(px + 131, 160, "delete × 2", "small txt-bad", "middle")
    elif i == 2:
        f.rect(px + 14, 92, 46, 28, "t1", rx=6)
        f.text(px + 37, 111, "p", "mono", "middle")
        f.line(px + 60, 106, px + 94, 106, "line-bad dashed", "ab")
        f.rect(px + 96, 84, 70, 44, "frame", rx=10)
        f.text(px + 131, 104, "freed", "small", "middle")
        f.text(px + 131, 119, "memory", "small", "middle")
    else:
        f.text(px + 88, 96, "widget* p = make();", "mono small", "middle")
        f.text(px + 88, 150, "?", "title txt-bad", "middle")
f.save(OUT, "raw_problems", "Owning raw pointers make you remember every <code>delete</code> on every path. Smart pointers move that job into a destructor, which the compiler always runs.")

# ---------------------------------------------------------- ownership models
f = Fig("om", 760, 290, "The three standard smart pointers")
cols = [
    ("unique_ptr", "txt-t1", ["exactly one owner", "moves, never copies", "deletes in its destructor"]),
    ("shared_ptr", "txt-sh", ["many owners share a count", "the last owner deletes", "costs a control block"]),
    ("weak_ptr", "txt-t3", ["observes, doesn't own", "lock() → shared_ptr or empty", "breaks reference cycles"]),
]
for i, (title, tcls, caption) in enumerate(cols):
    x0 = 20 + i * 250
    f.rect(x0 - 10, 10, 240, 270, "box", rx=12)
    f.text(x0 + 110, 38, title, f"title mono {tcls}", "middle")
    lines(f, x0 + 110, 222, caption)
x0 = 20
f.rect(x0 + 10, 108, 54, 30, "t1", rx=6)
f.text(x0 + 37, 128, "p", "mono", "middle")
f.line(x0 + 64, 123, x0 + 126, 123, "line-t1", "a1")
obj(f, x0 + 128, 100, 84, 46, "widget")
x0 = 270
for n, name in enumerate(["a", "b", "c"]):
    y = 66 + n * 46
    f.rect(x0 - 2, y, 44, 28, "t1", rx=6)
    f.text(x0 + 20, y + 18, name, "mono", "middle")
    f.line(x0 + 42, y + 14, x0 + 82, 123, "line", "a")
f.rect(x0 + 84, 96, 66, 54, "sh", rx=8)
f.text(x0 + 117, 117, "count", "small", "middle")
f.text(x0 + 117, 138, "3", "title", "middle")
f.line(x0 + 150, 123, x0 + 164, 123, "line", "a")
obj(f, x0 + 166, 102, 60, 42, "widget")
x0 = 520
f.rect(x0 - 2, 76, 44, 28, "t1", rx=6)
f.text(x0 + 20, 94, "s", "mono", "middle")
f.line(x0 + 42, 90, x0 + 82, 112, "line", "a")
f.rect(x0 - 2, 146, 44, 28, "t3", rx=6)
f.text(x0 + 20, 164, "w", "mono", "middle")
f.line(x0 + 42, 160, x0 + 82, 136, "line dashed", "a")
f.rect(x0 + 84, 96, 66, 54, "sh", rx=8)
f.text(x0 + 117, 117, "count", "small", "middle")
f.text(x0 + 117, 138, "1", "title", "middle")
f.line(x0 + 150, 123, x0 + 164, 123, "line", "a")
obj(f, x0 + 166, 102, 60, 42, "widget")
f.text(x0 + 20, 192, "doesn't count", "small", "middle")
f.save(OUT, "ownership_models", "<code>unique_ptr</code> is sole ownership, <code>shared_ptr</code> is shared ownership through a reference count, and <code>weak_ptr</code> watches a shared object without keeping it alive.")

# ------------------------------------------------------------- unique layout
f = Fig("ul", 760, 270, "Memory layout of a unique_ptr")
f.rect(20, 20, 330, 200, "box", rx=14)
f.text(40, 46, "stack", "small bold")
f.rect(410, 20, 330, 200, "box", rx=14)
f.text(430, 46, "heap", "small bold")
f.text(215, 90, "unique_ptr<widget> p", "mono bold", "middle")
f.rect(150, 100, 130, 44, "t1", rx=7)
f.text(215, 119, "ptr_", "mono bold", "middle")
f.text(215, 136, "8 bytes", "small", "middle")
f.rect(150, 144, 130, 34, "frame", rx=7)
f.text(215, 165, "del_  (0 bytes)", "mono small", "middle")
f.text(40, 200, "default_delete has no data, and", "small")
f.text(40, 214, "[[no_unique_address]] lets it take no space", "small")
f.line(280, 122, 488, 122, "line-t1", "a1")
obj(f, 490, 92, 190, 72, "widget", "the object p owns")
f.text(380, 246, "sizeof(p) == sizeof(widget*): a unique_ptr costs exactly what a raw pointer costs.", "small bold", "middle")
f.save(OUT, "unique_layout", "A <code>unique_ptr</code> is one pointer plus an empty deleter. When <code>p</code> goes out of scope, its destructor calls <code>del_(ptr_)</code>, which is <code>delete ptr_</code>.")

# --------------------------------------------------------------- copy problem
f = Fig("cp", 760, 250, "Copying a unique_ptr would delete twice")
f.rect(10, 10, 360, 230, "box", rx=12)
f.text(190, 36, "If copying were allowed…", "txt-bad", "middle")
ra = var(f, 30, 66, "a", "ptr_")
rb = var(f, 30, 130, "b", "ptr_")
f.text(40, 186 - 8, "auto b = a;  // copies the pointer", "mono small")
obj(f, 234, 86, 110, 50, "widget")
f.line(*ra, 232, 104, "line", "a")
f.line(*rb, 232, 120, "line", "a")
f.text(30, 205, "} → ~b deletes the widget", "small")
f.text(30, 223, "  → ~a deletes it again: double free ✘", "small txt-bad")
f.rect(390, 10, 360, 230, "box", rx=12)
f.text(570, 36, "…so unique_ptr deletes its copy operations", "txt-ok", "middle")
lines(f, 410, 72, [
    "unique_ptr(const unique_ptr&)",
    "    = delete;",
    "unique_ptr& operator=(const unique_ptr&)",
    "    = delete;",
], "mono", "start", 19)
f.rect(410, 160, 320, 34, "ok", rx=7)
f.text(422, 182, "auto b = a;   // ✘ compile error", "mono")
f.text(570, 220, "the bug can't even compile", "small bold", "middle")
f.save(OUT, "copy_problem", "A copied pointer means two owners, and two owners means two deletes. Deleting the copy operations turns that runtime crash into a compile error.")

# -------------------------------------------------------------- move transfer
f = Fig("mt", 760, 230, "Moving transfers ownership")
f.rect(10, 10, 300, 180, "box", rx=12)
f.text(160, 36, "before", "title", "middle")
ra = var(f, 28, 66, "a", "ptr_")
var(f, 28, 130, "b", "nullptr")
obj(f, 196, 80, 100, 46, "widget")
f.line(*ra, 194, 98, "line-t1", "a1")
f.text(380, 92, "b = std::move(a);", "mono bold", "middle")
f.line(330, 106, 430, 106, "line", "a")
f.text(380, 128, "2 pointer writes", "small", "middle")
f.rect(450, 10, 300, 180, "box", rx=12)
f.text(600, 36, "after", "title", "middle")
var(f, 468, 66, "a", "nullptr")
rb = var(f, 468, 130, "b", "ptr_")
obj(f, 636, 100, 100, 46, "widget")
f.line(*rb, 634, 128, "line-t1", "a1")
f.text(380, 216, "The widget itself never moves or gets copied: only who points at it changes.", "small bold", "middle")
f.save(OUT, "move_transfer", "The move constructor steals the pointer and leaves the source empty (<code>nullptr</code>), so exactly one <code>unique_ptr</code> still owns the object.")

# ------------------------------------------------------------ where's the count
f = Fig("cw", 760, 270, "Where should the reference count live?")
f.rect(10, 10, 360, 250, "box", rx=12)
f.text(190, 36, "A count inside each shared_ptr ✘", "txt-bad", "middle")
for n, (name, cnt) in enumerate([("a", "2"), ("b", "3"), ("c", "3")]):
    y = 58 + n * 52
    f.text(30, y + 20, name, "mono bold")
    f.rect(48, y, 64, 30, "t1", rx=5)
    f.text(80, y + 19, "ptr_", "mono small", "middle")
    f.rect(112, y, 84, 30, "bad" if name == "a" else "t1", rx=5)
    f.text(154, y + 19, f"count {cnt}", "mono small", "middle")
    f.line(196, y + 15, 254, 112, "line", "a")
obj(f, 256, 90, 98, 46, "widget")
lines(f, 30, 222, ["c = b updated b and c, but a never heard about it:", "now the copies disagree on how many owners exist"], "small", "start")
f.rect(390, 10, 360, 250, "box", rx=12)
f.text(570, 36, "One count, shared by all copies ✔", "txt-ok", "middle")
for n, name in enumerate(["a", "b", "c"]):
    y = 58 + n * 52
    f.text(410, y + 20, name, "mono bold")
    f.rect(428, y, 56, 30, "t1", rx=5)
    f.text(456, y + 19, "cb_", "mono small", "middle")
    f.line(484, y + 15, 534, 112, "line", "a")
f.rect(536, 84, 86, 58, "sh", rx=8)
f.text(579, 106, "count", "small", "middle")
f.text(579, 129, "3", "title", "middle")
f.line(622, 113, 640, 113, "line", "a")
obj(f, 642, 90, 94, 46, "widget")
lines(f, 410, 222, ["the count lives on the heap, next to the object;", "every copy updates the same number"], "small", "start")
f.save(OUT, "count_where", "Copies are separate objects, so a count stored inside each one gets out of sync. The fix is to put the count in a separately allocated <b>control block</b> that every copy points to.")

# -------------------------------------------------------------- control block
f = Fig("cb", 760, 300, "A shared_ptr is two pointers")
pa = var2(f, 60, 60, "a")
pb = var2(f, 60, 196, "b")
obj(f, 470, 30, 190, 56, "widget", "the owned object")
f.rect(430, 140, 310, 140, "sh", rx=12)
f.text(585, 164, "control block", "bold", "middle")
lines(f, 450, 190, [
    "strong_ = 2   // shared_ptrs",
    "weak_   = 1   // weak_ptr page",
    "destroy_object()   // virtual",
    "deleter / widget* (how to delete)",
], "mono small", "start", 21)
f.line(*pa[0], 468, 54, "line-t2", "a2")
f.line(*pb[0], 468, 66, "line-t2", "a2")
f.line(*pa[1], 428, 196, "line", "a")
f.line(*pb[1], 428, 236, "line", "a")
f.text(190, 140, "ptr_ → object", "small txt-t2", "middle")
f.text(250, 260, "cb_ → counts", "small", "middle")
f.save(OUT, "control_block", "Each <code>shared_ptr</code> holds a pointer to the object (for <code>get()</code>, <code>*</code>, <code>-&gt;</code>) and a pointer to the control block that every copy shares. The control block owns the counts and knows how to destroy the object.")

# ---------------------------------------------------------- make_shared layout
f = Fig("ms", 760, 280, "make_shared uses one allocation instead of two")
f.rect(10, 10, 360, 260, "box", rx=12)
f.text(190, 38, "shared_ptr<widget> p(new widget);", "mono bold", "middle")
p1 = var2(f, 40, 108, "p")
f.text(270, 70, "allocation #1", "small", "middle")
obj(f, 210, 78, 120, 44, "widget")
f.text(270, 160, "allocation #2", "small", "middle")
f.rect(210, 168, 120, 54, "sh", rx=8)
f.text(270, 191, "counts", "small bold", "middle")
f.text(270, 208, "widget* + deleter", "small", "middle")
f.line(*p1[0], 208, 100, "line-t2", "a2")
f.line(*p1[1], 208, 192, "line", "a")
f.text(190, 252, "2 allocations · object and counts live apart", "small bold", "middle")
f.rect(390, 10, 360, 260, "box", rx=12)
f.text(570, 38, "auto p = make_shared<widget>();", "mono bold", "middle")
p2 = var2(f, 420, 108, "p")
f.text(640, 66, "ONE allocation", "small bold", "middle")
f.rect(570, 74, 140, 156, "frame", rx=10)
f.rect(582, 86, 116, 58, "sh", rx=8)
f.text(640, 110, "counts", "small bold", "middle")
f.text(640, 127, "(no widget* needed)", "small", "middle")
obj(f, 582, 156, 116, 62, "widget", "lives inside")
f.line(*p2[0], 580, 186, "line-t2", "a2")
f.line(*p2[1], 580, 116, "line", "a")
f.text(570, 252, "1 allocation · counts sit right next to the object", "small bold", "middle")
f.save(OUT, "make_shared_layout", "<code>make_shared</code> allocates the control block and the object together: one call to the allocator instead of two, and better cache locality.")

# ----------------------------------------------------------------- cycle leak
f = Fig("cy", 760, 280, "A shared_ptr cycle leaks; a weak_ptr breaks it")
for side, (x0, title, tcls, back_cls, back_label, counts, verdict) in enumerate([
    (10, "shared_ptr both ways ✘", "txt-bad", "line-t1", "shared_ptr", ["strong 1", "strong 1"],
     ["main's pointers are gone, but each object keeps", "the other's count at 1: never destroyed (a leak)"]),
    (390, "weak_ptr back to the parent ✔", "txt-ok", "line dashed", "weak_ptr", ["strong 0", "strong 0"],
     ["parent's count drops to 0 → ~parent releases child", "→ child's count drops to 0 → both destroyed"]),
]):
    f.rect(x0, 10, 360, 260, "box", rx=12)
    f.text(x0 + 180, 36, title, tcls, "middle")
    f.rect(x0 + 30, 52, 70, 26, "frame", rx=6)
    f.text(x0 + 65, 70, "p (gone)", "mono small", "middle")
    f.line(x0 + 65, 78, x0 + 70, 102, "line dashed", "a")
    pcls = "bad" if side == 0 else "box"
    obj(f, x0 + 30, 104, 110, 58, "parent", counts[0], pcls)
    obj(f, x0 + 220, 104, 110, 58, "child", counts[1], pcls)
    f.path(f"M {x0 + 140} 118 C {x0 + 170} 100, {x0 + 190} 100, {x0 + 218} 118", "line-t1", "a1")
    f.text(x0 + 180, 96, "shared_ptr", "small txt-t1", "middle")
    f.path(f"M {x0 + 220} 150 C {x0 + 190} 170, {x0 + 170} 170, {x0 + 142} 150", back_cls, "a1" if side == 0 else "a")
    f.text(x0 + 180, 184, back_label, "small txt-t1" if side == 0 else "small", "middle")
    lines(f, x0 + 180, 226, verdict)
f.save(OUT, "cycle", "Reference counting can't free a cycle: each object keeps the other alive. Making the back-pointer a <code>weak_ptr</code> removes one count from the loop.")

# ------------------------------------------------------- two counts timeline
f = Fig("tc", 760, 300, "The strong count decides the object, the weak count decides the control block")
xs = [130, 230, 330, 430, 530, 630, 740]
events = ["a = make_shared", "b = a", "w = a", "a.reset()", "b.reset()", "w.reset()"]
for i, (x, e) in enumerate(zip(xs, events)):
    f.badge(x, 26, i + 1)
    f.text(x, 54, e, "mono small", "middle")
    f.line(x, 66, x, 264, "lane")
rows = [(96, "strong", "txt-t1"), (140, "weak", "txt-t3"), (190, "object", "txt-t2"), (240, "control block", "txt-sh")]
for y, name, cls in rows:
    lane(f, y, name, cls, 120, 740)
strong = [1, 2, 2, 1, 0, 0]
weak = [0, 0, 1, 1, 1, 0]
for i in range(6):
    if strong[i]:
        f.bar(xs[i] + 3, xs[i + 1] - 3, 96, "bar-t1", str(strong[i]))
    else:
        f.text((xs[i] + xs[i + 1]) / 2, 100, "0", "small halo", "middle")
    if weak[i]:
        f.bar(xs[i] + 3, xs[i + 1] - 3, 140, "bar-t3", str(weak[i]))
    else:
        f.text((xs[i] + xs[i + 1]) / 2, 144, "0", "small halo", "middle")
f.bar(133, 527, 190, "bar-t2", "alive")
f.text(535, 194, "~widget() runs", "small txt-bad")
f.bar(133, 627, 240, "bar-sh", "allocated")
f.text(635, 244, "freed", "small txt-bad")
f.text(380, 290, "strong → 0 destroys the object · strong and weak both 0 frees the control block", "small bold", "middle")
f.save(OUT, "two_counts", "After step 5 the widget is gone, but <code>w</code> still needs the control block to answer <code>expired()</code>, so the block lives until the last <code>weak_ptr</code> goes away.")

# ------------------------------------------------------- enable_shared_from_this
f = Fig("ef", 760, 270, "Why shared_ptr(this) is wrong and shared_from_this() is right")
f.rect(10, 10, 360, 250, "box", rx=12)
f.text(190, 36, "shared_ptr<session>(this) ✘", "txt-bad", "middle")
ra = var(f, 24, 62, "s", "cb_", w=50)
rb = var(f, 24, 150, "t", "cb_", w=50)
for (rx, ry), y in [(ra, 58), (rb, 146)]:
    f.rect(120, y, 86, 40, "sh", rx=8)
    f.text(163, y + 25, "count 1", "small bold", "middle")
    f.line(rx, ry, 118, y + 20, "line", "a")
    f.line(206, y + 20, 246, 120 + (y - 100) / 6, "line-bad", "ab")
obj(f, 248, 96, 100, 50, "session")
lines(f, 190, 222, ["two control blocks, each sure it is the only owner:", "the session gets deleted twice"])
f.rect(390, 10, 360, 250, "box", rx=12)
f.text(570, 36, "shared_from_this() ✔", "txt-ok", "middle")
ra = var(f, 404, 62, "s", "cb_", w=50)
rb = var(f, 404, 150, "t", "cb_", w=50)
f.rect(500, 100, 86, 44, "sh", rx=8)
f.text(543, 127, "count 2", "small bold", "middle")
f.line(*ra, 498, 114, "line", "a")
f.line(*rb, 498, 132, "line", "a")
f.line(586, 122, 616, 122, "line", "a")
f.rect(618, 82, 120, 84, "t2", rx=10)
f.text(678, 104, "session", "bold", "middle")
f.rect(630, 116, 96, 34, "t3", rx=6)
f.text(678, 137, "weak_this_", "mono small", "middle")
f.path("M 660 150 C 640 196, 560 196, 548 146", "line dashed", "a")
lines(f, 570, 222, ["the object remembers its own control block", "in a weak_ptr, so new owners join it"])
f.save(OUT, "shared_from_this", "Building a <code>shared_ptr</code> from a raw <code>this</code> creates a second control block. <code>enable_shared_from_this</code> stores a <code>weak_ptr</code> to the real one inside the object.")

print("wrote", len(list(OUT.glob("*.svg"))), "figures to", OUT)
