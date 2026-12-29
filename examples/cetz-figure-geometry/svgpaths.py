"""Reads the paths out of a Typst SVG: every point in page points, y down, with all transforms applied."""
import re
import xml.etree.ElementTree as ET

NUM = r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?"
SVG = "{http://www.w3.org/2000/svg}"
XLINK = "{http://www.w3.org/1999/xlink}href"


def multiply(a, b):
    return (a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3],
            a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5])


def parseTransform(text):
    m = (1, 0, 0, 1, 0, 0)
    for name, args in re.findall(r"(\w+)\(([^)]*)\)", text or ""):
        v = [float(x) for x in re.findall(NUM, args)]
        if name == "matrix":
            step = tuple(v)
        elif name == "translate":
            step = (1, 0, 0, 1, v[0], v[1] if len(v) > 1 else 0)
        elif name == "scale":
            step = (v[0], 0, 0, v[-1], 0, 0)
        else:
            raise ValueError(f"unhandled transform {name}")
        m = multiply(m, step)
    return m


def parsePath(d):
    """Subpaths as lists of (kind, points); points are absolute, kind is M, L, C, Q or Z."""
    tokens = re.findall(r"[A-Za-z]|" + NUM, d)
    out, i, cmd = [], 0, None
    x = y = sx = sy = 0.0
    while i < len(tokens):
        if tokens[i].isalpha():
            cmd = tokens[i]
            i += 1
        if cmd in "Zz":
            out.append(("Z", []))
            x, y = sx, sy
            continue
        n = {"M": 2, "L": 2, "H": 1, "V": 1, "C": 6, "Q": 4}[cmd.upper()]
        v = [float(t) for t in tokens[i:i+n]]
        i += n
        rel = cmd.islower()
        if cmd in "Hh":
            pts = [(v[0] + (x if rel else 0), y)]
        elif cmd in "Vv":
            pts = [(x, v[0] + (y if rel else 0))]
        else:
            pts = [(v[k] + (x if rel else 0), v[k+1] + (y if rel else 0)) for k in range(0, n, 2)]
        x, y = pts[-1]
        kind = "L" if cmd in "HhVv" else cmd.upper()
        if kind == "M":
            sx, sy = x, y
            cmd = "l" if rel else "L"
            while out and out[-1][0] == "M":
                out.pop()
        out.append((kind, pts))
    return out


def curveBox(segments):
    """Tight box: line ends plus the turning points of each curve."""
    pts, pen = [], None
    for kind, p in segments:
        if kind in "ML":
            pts += p
        elif kind in "CQ":
            ctrl = [pen, *p]
            if kind == "Q":
                a, b, c = ctrl
                ctrl = [a, tuple(a[k]+2/3*(b[k]-a[k]) for k in (0, 1)), tuple(c[k]+2/3*(b[k]-c[k]) for k in (0, 1)), c]
            ts = [0, 1]
            for k in (0, 1):
                p0, p1, p2, p3 = (q[k] for q in ctrl)
                a, b, c = -p0+3*p1-3*p2+p3, 2*(p0-2*p1+p2), p1-p0
                if abs(a) < 1e-12:
                    roots = [-c/b] if abs(b) > 1e-12 else []
                else:
                    disc = b*b-4*a*c
                    roots = [] if disc < 0 else [(-b+s*disc**.5)/(2*a) for s in (1, -1)]
                ts += [t for t in roots if 0 < t < 1]
            pts += [bezierPoint(ctrl, t) for t in ts]
        if p:
            pen = p[-1]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def bezierPoint(c, t):
    w = ((1-t)**3, 3*(1-t)**2*t, 3*(1-t)*t*t, t**3)
    return tuple(sum(w[i]*c[i][k] for i in range(4)) for k in (0, 1))


def readSvg(path):
    root = ET.parse(path).getroot()
    symbols = {e.get("id"): e for e in root.iter() if e.get("id")}
    items = []

    def walk(el, m, inherited):
        tag = el.tag.replace(SVG, "")
        if tag == "defs":
            return
        m = multiply(m, parseTransform(el.get("transform")))
        look = {**inherited, **{k: el.get(k) for k in ("fill", "stroke", "stroke-width") if el.get(k)}}
        if tag == "use":
            m = multiply(m, (1, 0, 0, 1, float(el.get("x", 0)), float(el.get("y", 0))))
            for child in symbols[el.get(XLINK, el.get("href"))[1:]]:
                walk(child, m, {**look, "glyph": True})
        elif tag == "path":
            segs = [(k, [(m[0]*x+m[2]*y+m[4], m[1]*x+m[3]*y+m[5]) for x, y in p]) for k, p in parsePath(el.get("d"))]
            items.append({"segments": segs, "fill": look.get("fill"), "stroke": look.get("stroke"),
                          "width": float(look.get("stroke-width", 1)), "glyph": look.get("glyph", False)})
        else:
            for child in el:
                walk(child, m, look)

    walk(root, (1, 0, 0, 1, 0, 0), {})
    size = [float(v) for v in root.get("viewBox").split()][2:]
    return size, items
