"""Shared helpers for the hand-drawn, theme-aware SVG figures in snippets/."""
import html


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
        if "  " in s:  # keep code alignment: SVG collapses runs of spaces by default
            a += ' xml:space="preserve"'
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

    def save(self, out_dir, name, caption):
        svg = (
            f'<svg class="fig" viewBox="0 0 {self.w} {self.h}" role="img" aria-label="{esc(self.label)}" '
            f'xmlns="http://www.w3.org/2000/svg">{self.defs()}' + "".join(self.parts) + "</svg>"
        )
        out = f'<figure class="cpp-figure">{svg}<figcaption>{caption}</figcaption></figure>\n'
        assert "\n\n" not in out
        (out_dir / f"{name}.svg").write_text(out)


def axis(f, x1, x2, y, label="time →"):
    f.line(x1, y, x2, y, "axis", "a")
    f.text(x2, y + 16, label, "small", "end")


def lane(f, y, name, cls, x1=110, x2=740):
    f.text(20, y + 4, name, cls)
    f.line(x1, y, x2, y, "lane")
