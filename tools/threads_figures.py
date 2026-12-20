"""Generates the hand-drawn concurrency figures as theme-aware inline SVG snippets.

Usage: python3 tools/threads_figures.py snippets/threads
"""
import html
import pathlib
import sys

OUT = pathlib.Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)


def esc(s):
    return html.escape(s, quote=True)


class Fig:
    def __init__(self, pid, w, h, label):
        self.pid, self.w, self.h, self.label = pid, w, h, label
        self.parts = []

    def add(self, s):
        self.parts.append(s)

    def defs(self):
        p = self.pid
        marks = "".join(
            f'<marker id="{p}-{n}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" '
            f'orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" class="{c}"/></marker>'
            for n, c in [("a", "ah"), ("a1", "ah-t1"), ("a2", "ah-t2"), ("ab", "ah-bad"), ("ao", "ah-ok")]
        )
        hatch = (
            f'<pattern id="{p}-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
            f'<line x1="0" y1="0" x2="0" y2="7" class="hatch-line"/></pattern>'
        )
        return f"<defs>{marks}{hatch}</defs>"

    def rect(self, x, y, w, h, cls, rx=8, extra=""):
        self.add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" class="{cls}" {extra}/>')

    def text(self, x, y, s, cls="", anchor="start"):
        a = f' text-anchor="{anchor}"' if anchor != "start" else ""
        self.add(f'<text x="{x}" y="{y}" class="{cls}"{a}>{esc(s)}</text>')

    def line(self, x1, y1, x2, y2, cls="line", arrow=None, extra=""):
        m = f' marker-end="url(#{self.pid}-{arrow})"' if arrow else ""
        self.add(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" class="{cls}"{m} {extra}/>')

    def path(self, d, cls="line", arrow=None):
        m = f' marker-end="url(#{self.pid}-{arrow})"' if arrow else ""
        self.add(f'<path d="{d}" class="{cls}"{m}/>')

    def bar(self, x1, x2, y, cls, label=None, h=20):
        self.rect(x1, y - h / 2, x2 - x1, h, cls, rx=5)
        if label:
            self.text((x1 + x2) / 2, y + 4, label, "on-bar", "middle")

    def wait(self, x1, x2, y, label=None, h=20):
        self.add(
            f'<rect x="{x1}" y="{y - h / 2}" width="{x2 - x1}" height="{h}" rx="5" '
            f'style="fill:url(#{self.pid}-hatch)" class="box"/>'
        )
        if label:
            self.text((x1 + x2) / 2, y + 4, label, "small halo", "middle")

    def circle(self, x, y, r, cls):
        self.add(f'<circle cx="{x}" cy="{y}" r="{r}" class="{cls}"/>')

    def badge(self, x, y, n):
        self.circle(x, y, 10, "sh")
        self.text(x, y + 4, str(n), "bold small center", "middle")

    def save(self, name, caption):
        svg = (
            f'<svg class="fig" viewBox="0 0 {self.w} {self.h}" role="img" aria-label="{esc(self.label)}" '
            f'xmlns="http://www.w3.org/2000/svg">{self.defs()}' + "".join(self.parts) + "</svg>"
        )
        out = f'<figure class="cpp-figure">{svg}<figcaption>{caption}</figcaption></figure>\n'
        assert "\n\n" not in out
        (OUT / f"{name}.svg").write_text(out)


def axis(f, x1, x2, y, label="time →"):
    f.line(x1, y, x2, y, "axis", "a")
    f.text(x2, y + 16, label, "small", "end")


def lane(f, y, name, cls, x1=110, x2=740):
    f.text(20, y + 4, name, cls)
    f.line(x1, y, x2, y, "lane")


# ------------------------------------------------------------------ process
f = Fig("fp", 760, 372, "Memory layout of a process with three threads")
f.rect(10, 10, 740, 352, "box", rx=16)
f.text(30, 38, "Process — one address space", "title")
f.text(30, 62, "SHARED BY ALL THREADS", "small bold")
for i, (t, sub) in enumerate([
    ("Code", "machine instructions"),
    ("Globals & statics", "exactly one copy"),
    ("Heap", "new / malloc"),
    ("OS resources", "files · sockets · handles"),
]):
    x = 30 + i * 178
    f.rect(x, 72, 166, 62, "sh")
    f.text(x + 83, 98, t, "bold", "middle")
    f.text(x + 83, 118, sub, "small", "middle")
for x in (60, 700):
    f.line(x, 196, x, 140, "line dashed", "a")
    f.line(x, 140, x, 196, "line dashed", "a")
f.text(380, 172, "every thread can read and write the shared region", "small bold", "middle")
f.text(380, 188, "— this is where data races happen", "small", "middle")
f.text(30, 214, "PRIVATE TO EACH THREAD", "small bold")
for i, (name, cls, tcls) in enumerate([("main()", "t1", "txt-t1"), ("std::thread t1", "t2", "txt-t2"), ("std::thread t2", "t3", "txt-t3")]):
    x = 30 + i * 238
    f.rect(x, 224, 224, 126, cls, rx=10)
    f.text(x + 112, 246, name, f"mono {tcls}", "middle")
    f.rect(x + 12, 256, 200, 36, "box", rx=6)
    f.text(x + 112, 271, "Stack", "bold", "middle")
    f.text(x + 112, 286, "locals · call frames", "small", "middle")
    f.rect(x + 12, 298, 96, 40, "box", rx=6)
    f.text(x + 60, 316, "Registers", "small bold", "middle")
    f.text(x + 60, 331, "PC · SP", "small", "middle")
    f.rect(x + 116, 298, 96, 40, "box", rx=6)
    f.text(x + 164, 316, "thread_local", "small bold mono", "middle")
    f.text(x + 164, 331, "own copy", "small", "middle")
f.save("process", "Threads in one process share code, globals and the heap, but each has its own stack, registers and <code>thread_local</code> storage.")

# ------------------------------------------------------------- join/detach
f = Fig("fj", 760, 320, "Timelines for join and detach")
f.text(20, 26, "t.join()", "title mono")
lane(f, 62, "main", "txt-t1")
lane(f, 112, "worker", "txt-t2")
f.bar(110, 262, 62, "bar-t1", "main work")
f.line(150, 73, 150, 99, "line-t2", "a2")
f.text(156, 90, "std::thread t{work};", "small mono")
f.bar(150, 520, 112, "bar-t2", "worker runs")
f.wait(262, 520, 62, "blocked inside join()")
f.text(262, 44, "t.join()", "small mono", "middle")
f.line(520, 101, 520, 75, "line-ok dashed", "ao")
f.text(528, 92, "finished → join returns", "small")
f.bar(520, 740, 62, "bar-t1", "continues safely")
axis(f, 110, 740, 140)

off = 168
f.text(20, off + 18, "t.detach()", "title mono")
lane(f, off + 54, "main", "txt-t1")
lane(f, off + 104, "worker", "txt-t2")
f.bar(110, 380, off + 54, "bar-t1", "main work … then returns")
f.line(150, off + 65, 150, off + 91, "line-t2", "a2")
f.text(200, off + 36, "t.detach()", "small mono", "middle")
f.bar(150, 380, off + 104, "bar-t2", "worker in background")
f.rect(380, off + 94, 300, 20, "bad", rx=5, extra='stroke-dasharray="5 4"')
f.text(530, off + 108, "killed when the process exits", "small", "middle")
f.line(380, off + 40, 380, off + 120, "line-bad dashed")
f.text(388, off + 40, "main returns → exit()", "small txt-bad")
axis(f, 110, 740, off + 132)
f.save("join_detach", "<code>join()</code> waits for the worker. A detached thread runs unsupervised and is killed when the process exits — and it must never touch objects that have already been destroyed.")

# --------------------------------------------------------------- arguments
f = Fig("fa", 760, 236, "How arguments reach a thread")
f.rect(20, 30, 230, 180, "t1", rx=12)
f.text(135, 54, "caller's stack", "txt-t1", "middle")
f.rect(45, 96, 180, 40, "box", rx=6)
f.text(135, 121, "std::string s = \"hi\";", "mono", "middle")
f.rect(510, 30, 230, 180, "t2", rx=12)
f.text(625, 54, "new thread's own storage", "txt-t2", "middle")
f.rect(530, 72, 190, 40, "box", rx=6)
f.text(625, 97, "copy of s: \"hi\"", "mono", "middle")
f.rect(530, 140, 190, 40, "box", rx=6)
f.text(625, 165, "reference_wrapper", "mono", "middle")
f.line(228, 108, 524, 92, "line-t2", "a2")
f.text(376, 88, "std::thread t{f, s};", "mono", "middle")
f.text(376, 118, "decay-copied into the thread", "small", "middle")
f.path("M 528 160 C 420 175, 330 170, 230 128", "line-bad dashed", "ab")
f.text(380, 196, "std::thread t{f, std::ref(s)};", "mono", "middle")
f.text(380, 214, "refers back — s must outlive the thread!", "small txt-bad", "middle")
f.save("arguments", "Arguments are copied (or moved) into storage owned by the new thread. <code>std::ref</code> passes a reference instead, which is only safe while the original object is alive.")

# ------------------------------------------------------- critical section
f = Fig("fc", 760, 236, "Two threads taking turns on a mutex")
lane(f, 56, "Thread 1", "txt-t1")
lane(f, 112, "Thread 2", "txt-t2")
lane(f, 178, "m owner", "small bold")
f.bar(110, 200, 56, "bar-t1")
f.bar(200, 390, 56, "bar-t1", "critical section")
f.bar(390, 520, 56, "bar-t1")
f.bar(110, 250, 112, "bar-t2")
f.wait(250, 390, 112, "waiting for m")
f.bar(390, 560, 112, "bar-t2", "critical section")
f.bar(560, 720, 112, "bar-t2")
f.bar(200, 390, 178, "bar-t1", "T1", h=14)
f.bar(390, 560, 178, "bar-t2", "T2", h=14)
f.text(200, 36, "lock()", "small mono", "middle")
f.text(390, 36, "unlock()", "small mono", "middle")
f.text(250, 92, "lock() blocks", "small mono", "middle")
f.path("M 390 68 C 400 85, 400 90, 392 100", "line-ok", "ao")
f.text(405, 88, "handoff", "small txt-ok")
f.text(150, 200, "free", "small", "middle")
f.text(640, 200, "free", "small", "middle")
axis(f, 110, 740, 218)
f.save("critical_section", "A mutex lets only one thread at a time into the critical section. Thread 2 sleeps inside <code>lock()</code> until Thread 1 calls <code>unlock()</code>.")

# ---------------------------------------------------------------- deadlock
f = Fig("fd", 760, 290, "Deadlock wait-for cycle")
f.circle(190, 138, 56, "t1")
f.text(190, 134, "Thread 1", "txt-t1", "middle")
f.text(190, 152, "locks a, then b", "small", "middle")
f.circle(570, 138, 56, "t2")
f.text(570, 134, "Thread 2", "txt-t2", "middle")
f.text(570, 152, "locks b, then a", "small", "middle")
f.rect(340, 22, 80, 52, "sh", rx=10)
f.text(380, 53, "mutex a", "bold mono", "middle")
f.rect(340, 202, 80, 52, "sh", rx=10)
f.text(380, 233, "mutex b", "bold mono", "middle")
f.line(338, 58, 242, 104, "line-bad", "ab")
f.text(268, 66, "held by", "small txt-bad", "middle")
f.line(242, 172, 338, 218, "line-bad dashed flow", "ab")
f.text(268, 214, "waits for", "small txt-bad", "middle")
f.line(422, 218, 518, 172, "line-bad", "ab")
f.text(492, 214, "held by", "small txt-bad", "middle")
f.line(518, 104, 422, 58, "line-bad dashed flow", "ab")
f.text(492, 66, "waits for", "small txt-bad", "middle")
f.text(380, 134, "cycle", "title txt-bad", "middle")
f.text(380, 152, "nobody can move", "small", "middle")
f.text(380, 282, "Deadlock needs all four: mutual exclusion · hold and wait · no preemption · circular wait", "small", "middle")
f.save("deadlock", "Each thread holds one mutex and waits for the other. The wait-for graph contains a cycle, so both threads wait forever.")

# ----------------------------------------------------------- shared_mutex
f = Fig("fr", 760, 262, "Readers share, writers are exclusive")
f.rect(120, 14, 210, 196, "ok", rx=6, extra='style="stroke-width:0"')
f.rect(330, 14, 140, 196, "bad", rx=6, extra='style="stroke-width:0"')
f.text(225, 30, "readers in parallel", "small txt-ok", "middle")
f.text(400, 30, "writer alone", "small txt-bad", "middle")
lane(f, 56, "Reader 1", "txt-t1")
lane(f, 96, "Reader 2", "txt-t2")
lane(f, 136, "Reader 3", "txt-t3")
lane(f, 186, "Writer", "txt-bad")
f.bar(120, 330, 56, "bar-t1", "shared_lock")
f.bar(160, 300, 96, "bar-t2", "shared_lock")
f.bar(200, 330, 136, "bar-t3", "shared_lock")
f.wait(230, 330, 186, "waits for readers")
f.bar(330, 470, 186, "bar-bad", "unique_lock")
f.wait(400, 470, 96, "waits")
f.bar(470, 640, 56, "bar-t1", "shared_lock")
f.bar(470, 600, 96, "bar-t2", "shared_lock")
f.bar(520, 700, 136, "bar-t3", "shared_lock")
axis(f, 110, 740, 228)
f.save("shared_mutex", "With <code>std::shared_mutex</code>, any number of readers hold the lock together; a writer waits until it can hold it alone.")

# --------------------------------------------------------------- call_once
f = Fig("fo", 760, 236, "Three threads racing to initialize with call_once")
lane(f, 56, "Thread 1", "txt-t1")
lane(f, 106, "Thread 2", "txt-t2")
lane(f, 156, "Thread 3", "txt-t3")
f.bar(110, 150, 56, "bar-t1")
f.bar(150, 400, 56, "bar-sh", "init() runs exactly once")
f.bar(110, 200, 106, "bar-t2")
f.wait(200, 400, 106, "blocked in call_once")
f.bar(110, 260, 156, "bar-t3")
f.wait(260, 400, 156, "blocked in call_once")
f.line(400, 34, 400, 178, "line-ok")
f.text(400, 26, "flag set — everyone sees the result", "small txt-ok", "middle")
f.bar(400, 700, 56, "bar-t1", "uses resource")
f.bar(400, 660, 106, "bar-t2", "uses resource")
f.bar(400, 720, 156, "bar-t3", "uses resource")
f.text(150, 38, "call_once", "small mono", "middle")
axis(f, 110, 740, 200)
f.save("call_once", "<code>std::call_once</code> picks one caller to run the initializer; the others block until it completes, and every later call returns immediately.")

# ------------------------------------------------------------ thread_local
f = Fig("ft", 760, 250, "Global variable versus thread_local variable")
f.text(190, 26, "static int counter;", "mono bold", "middle")
f.rect(140, 52, 100, 44, "bad")
f.text(190, 79, "counter", "mono", "middle")
for i, (cls, tcls) in enumerate([("t1", "txt-t1"), ("t2", "txt-t2"), ("t3", "txt-t3")]):
    x = 70 + i * 120
    f.circle(x, 196, 26, cls)
    f.text(x, 201, f"T{i + 1}", tcls, "middle")
    f.line(x, 168, 160 + i * 30, 100, "line-bad", "ab")
f.text(190, 140, "one copy · contended", "small txt-bad", "middle")
f.line(380, 20, 380, 236, "lane")
f.text(570, 26, "thread_local int counter;", "mono bold", "middle")
for i, (cls, tcls) in enumerate([("t1", "txt-t1"), ("t2", "txt-t2"), ("t3", "txt-t3")]):
    x = 450 + i * 120
    f.rect(x - 44, 52, 88, 44, cls)
    f.text(x, 79, "counter", "mono", "middle")
    f.circle(x, 196, 26, cls)
    f.text(x, 201, f"T{i + 1}", tcls, "middle")
    f.line(x, 168, x, 100, "line-ok", "ao")
f.text(570, 140, "one copy per thread · no locking", "small txt-ok", "middle")
f.save("thread_local", "A global is one object shared by every thread. A <code>thread_local</code> variable is created once per thread, so each thread works on its own copy.")

# ------------------------------------------------------- condition variable
f = Fig("fv", 760, 286, "Condition variable wait and notify handshake")
lane(f, 70, "Consumer", "txt-t2")
lane(f, 190, "Producer", "txt-t1")
f.bar(110, 160, 70, "bar-t2")
f.badge(135, 40, 1)
f.text(135, 22, "lock m", "small", "middle")
f.wait(160, 470, 70)
f.text(315, 74, "wait(): unlock m + sleep   z z z", "small halo pulse", "middle")
f.badge(170, 102, 2)
f.text(186, 106, "q empty → wait()", "small")
f.bar(250, 380, 190, "bar-t1", "lock m · push(x)")
f.badge(250, 160, 3)
f.badge(380, 160, 4)
f.text(380, 222, "unlock m", "small", "middle")
f.badge(430, 220, 5)
f.path("M 430 178 C 440 130, 460 110, 468 84", "line-ok flow", "ao")
f.text(486, 136, "notify_one()", "small mono txt-ok")
f.bar(470, 520, 70, "bar-t2", "lock")
f.badge(495, 40, 6)
f.text(495, 22, "wakes, re-locks m", "small", "middle")
f.bar(520, 690, 70, "bar-t2", "predicate ✔ · pop()")
f.badge(605, 102, 7)
f.text(621, 106, "unlock", "small")
f.bar(110, 250, 190, "bar-t1", "produce item")
f.bar(380, 720, 190, "bar-t1", "produce next item")
axis(f, 110, 740, 252)
f.text(110, 278, "shared: std::mutex m · std::condition_variable cv · std::queue<int> q", "small mono")
f.save("condvar", "While waiting, the consumer holds no lock, so the producer can get in. <code>notify_one()</code> wakes the consumer, which re-acquires the mutex and re-checks its condition before using the data.")

# ---------------------------------------------------------- promise/future
f = Fig("ff", 760, 250, "Promise and future communication channel")
f.rect(20, 40, 200, 150, "t1", rx=12)
f.text(120, 64, "producer thread", "txt-t1", "middle")
f.rect(40, 84, 160, 40, "box", rx=6)
f.text(120, 109, "std::promise<int> p", "mono", "middle")
f.text(120, 154, "p.set_value(42);", "small mono", "middle")
f.text(120, 172, "or p.set_exception(e);", "small mono", "middle")
f.rect(290, 30, 180, 170, "sh", rx=12)
f.text(380, 54, "shared state", "txt-sh", "middle")
f.rect(306, 66, 148, 32, "box", rx=6)
f.text(380, 87, "value | exception", "small mono", "middle")
f.rect(306, 106, 148, 32, "box", rx=6)
f.text(380, 127, "ready ✔", "small mono", "middle")
f.rect(306, 146, 148, 32, "box", rx=6)
f.text(380, 167, "ref-count", "small mono", "middle")
f.rect(540, 40, 200, 150, "t2", rx=12)
f.text(640, 64, "consumer thread", "txt-t2", "middle")
f.rect(560, 84, 160, 40, "box", rx=6)
f.text(640, 109, "std::future<int> f", "mono", "middle")
f.text(640, 154, "int v = f.get();", "small mono", "middle")
f.text(640, 172, "blocks until ready", "small", "middle")
f.line(202, 104, 286, 104, "line-t1 flow", "a1")
f.text(244, 96, "writes", "small", "middle")
f.line(474, 104, 556, 104, "line-t2 flow", "a2")
f.text(515, 96, "reads", "small", "middle")
f.path("M 120 192 C 160 214, 600 214, 640 194", "line dashed", "a")
f.text(380, 242, "auto f = p.get_future();   // connects the two ends once", "small mono", "middle")
f.save("promise_future", "A promise and its future share one heap-allocated state. The producer fulfils it exactly once; the consumer's <code>get()</code> blocks until a value (or exception) is there.")

print("wrote", sorted(p.name for p in OUT.iterdir()))
