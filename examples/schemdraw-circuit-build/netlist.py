"""Reads a circuit back out of an SVG file. Standard library only; no Schemdraw import and no layout knowledge."""
import math
import re
from xml.etree import ElementTree as ET

SVG = "{http://www.w3.org/2000/svg}"
TOUCH = 0.01  # SVG units. Coordinates are written to 3 decimals.


def near(a, b, tolerance=TOUCH):
    return math.dist(a, b) <= tolerance


def subpaths(d):
    found = []
    for command, x, y in re.findall(r"([ML])\s*(-?[\d.e+-]+),(-?[\d.e+-]+)", d):
        if command == "M":
            found.append([])
        found[-1].append((float(x), float(y)))
    assert len(re.findall(r"[A-Za-z]", re.sub(r"\de[+-]?\d", "", d))) == sum(map(len, found)), f"unread path command in {d}"
    return [[p for i, p in enumerate(points) if i == 0 or not near(p, points[i - 1], 1e-9)] for points in found]


def straight(points):
    (x0, y0), (x1, y1) = points[0], points[-1]
    return len(points) > 1 and not near(points[0], points[-1]) and all(abs((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) < 0.01 * math.dist(points[0], points[-1]) for x, y in points)


def on_segment(p, a, b):
    length = math.dist(a, b)
    return length > 0 and abs(math.dist(p, a) + math.dist(p, b) - length) < 1e-3


def classify(root):
    """Sort drawn shapes into components (kind, pins), wires (two ends), dots and leftover marks."""
    circles = [((float(c.get("cx")), float(c.get("cy"))), float(c.get("r"))) for c in root.iter(SVG + "circle")]
    bodies = [c for c in circles if c[1] > 10]
    paths = [[s for s in subpaths(p.get("d")) if len(s) > 1] for p in root.iter(SVG + "path")]
    parts, wires, marks, triangles = [], [], [], []
    for path in paths:
        whole = [p for s in path for p in s]
        inside = next((c for c in bodies if all(math.dist(p, c[0]) < c[1] - 1 for p in whole)), None)
        if inside:
            marks.append(whole)
        elif len(path) == 1 and near(whole[0], whole[-1]) and len(whole) >= 4:
            triangles.append(whole)
        elif len(path) == 1 and straight(whole):
            wires.append((whole[0], whole[-1]))
        elif len(path) == 1 and len(whole) >= 8:
            parts.append(("resistor", {"a": whole[0], "b": whole[-1]}))
        elif len(path) == 2 and any(all(abs(math.dist(s[i], c[0]) - c[1]) < 0.01 for s, i in ((path[0], -1), (path[1], 0))) for c in bodies):
            parts.append(("source", {"a": path[0][0], "b": path[1][-1]}))
        elif len(path) == 4 and all(straight(s) for s in path) and abs(math.dist(*path[1]) - math.dist(*path[2])) < 0.01:
            parts.append(("capacitor", {"a": path[0][0], "b": path[3][-1]}))
        elif len(path) == 3:
            parts.append(("ground", {"a": path[0][0]}))
        else:
            raise AssertionError(f"unrecognised shape {path}")
    for triangle in triangles:
        xs, ys = [p[0] for p in triangle], [p[1] for p in triangle]
        signs = [w for w in wires if min(xs) < min(w[0][0], w[1][0]) and max(w[0][0], w[1][0]) < max(xs) and min(ys) < w[0][1] < max(ys)]
        wires = [w for w in wires if w not in signs]
        plus_y = next((a[1] + b[1]) / 2 for a, b in signs if abs(a[0] - b[0]) < 0.01)
        minus_y = next(a[1] for a, b in signs if abs(a[1] - b[1]) < 0.01 and abs(a[1] - plus_y) > 1)
        apex = max(triangle)
        edges = list(zip(triangle, triangle[1:]))
        touching = [p for w in wires for p in w if any(on_segment(p, *e) for e in edges)]
        back = sorted((p for p in touching if not near(p, apex)), key=lambda p: abs(p[1] - plus_y))
        parts.append(("opamp", {"+": back[0], "-": next(p for p in back if abs(p[1] - minus_y) < 1), "out": apex}))
    return parts, wires, [c for c in circles if c[1] <= 10], marks


def nets(parts, wires):
    """Group pins joined by wires whose endpoints coincide. Returns sorted lists such as ['capacitor.a', 'resistor.b']."""
    groups = [[a, b] for a, b in wires] + [[p] for _, pins in parts for p in pins.values()]
    merged = True
    while merged:
        merged = False
        for i, group in enumerate(groups):
            for other in groups[i + 1:]:
                if any(near(p, q) for p in group for q in other):
                    group.extend(other)
                    groups.remove(other)
                    merged = True
                    break
            if merged:
                break
    named = []
    for group in groups:
        pins = sorted(f"{kind}.{pin}" for kind, all_pins in parts for pin, at in all_pins.items() if any(near(at, p) for p in group))
        named.append(pins)
    return sorted(named)


def read(svg):
    root = ET.fromstring(svg)
    parts, wires, dots, _ = classify(root)
    texts = sorted("\n".join("".join(line.itertext()) for line in text) for text in root.iter(SVG + "text"))
    return {"parts": parts, "wires": wires, "dots": dots, "nets": nets(parts, wires), "texts": texts}


def loop_without(kind, circuit):
    """Are the pins of `kind` still joined when it is taken away? Two-pin parts conduct; the op-amp and ground do not."""
    joined = {}
    for i, net in enumerate(circuit["nets"]):
        for pin in net:
            joined[pin] = i
    links = [(joined[f"{k}.a"], joined[f"{k}.b"]) for k, pins in circuit["parts"] if k != kind and set(pins) == {"a", "b"}]
    reached, start = set(), {joined[f"{kind}.a"]}
    while start - reached:
        reached |= start
        start = {b if a in reached else a for a, b in links if a in reached or b in reached}
    return joined[f"{kind}.a"] != joined[f"{kind}.b"] and joined[f"{kind}.b"] in reached
