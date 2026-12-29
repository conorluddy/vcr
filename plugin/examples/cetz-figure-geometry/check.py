#!/usr/bin/env python3
"""Compiles the CeTZ scenes and compares them with geometry calculated here. Usage: check.py <typst> <font folder>"""
import hashlib
import json
import math
import re
import struct
import subprocess
import sys
import time
import zlib
from pathlib import Path

from svgpaths import bezierPoint, curveBox, readSvg

TYPST, FONTS = sys.argv[1:3]
WORK = Path("output/work")
UNIT = 20.0
PAGE = (32, 18)
FRAMES = 24
CLOSE = 0.01 / UNIT
KNOWN_FAIL = ["two_circles_default_samples", "ortho_y_turns_like_rotate_y"]


def typst(source, target, *extra, vendored=True):
    inputs = [x for e in extra if "=" in e for x in ("--input", e)]
    flags = [e for e in extra if "=" not in e]
    where = ["--package-path", "output/packages"] if vendored else []
    return subprocess.run([TYPST, "compile", "--font-path", FONTS, "--ignore-system-fonts", *where, *flags, *inputs,
                           source, str(target)], capture_output=True, text=True, timeout=60)


def compileTo(source, name, *extra):
    done = typst(source, WORK / name, *extra)
    if done.returncode:
        sys.exit(f"typst failed on {source} {extra}:\n{done.stderr}")
    return WORK / name


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def dist(a, b):
    return math.dist(a, b)


def box(item):
    """Outline box in units, y up: left, bottom, right, top."""
    x0, y0, x1, y1 = curveBox(item["segments"])
    return x0/UNIT, PAGE[1]-y1/UNIT, x1/UNIT, PAGE[1]-y0/UNIT


def centre(item):
    b = box(item)
    return (b[0]+b[2])/2, (b[1]+b[3])/2


def points(item):
    return [(x/UNIT, PAGE[1]-y/UNIT) for _, p in item["segments"] for x, y in p]


def worst(found, wanted):
    """Largest distance after pairing in order; a wrong count is infinitely wrong."""
    return max(map(dist, found, wanted)) if len(found) == len(wanted) else math.inf


def turn(axis, degrees):
    c, s = math.cos(math.radians(degrees)), math.sin(math.radians(degrees))
    return {"x": [[1, 0, 0], [0, c, -s], [0, s, c]], "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]],
            "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis]


def apply(m, v):
    return tuple(sum(row[i]*v[i] for i in range(3)) for row in m)


def halfwayAlong(ctrl, steps=20000):
    pts = [bezierPoint(ctrl, i/steps) for i in range(steps+1)]
    lengths = [dist(a, b) for a, b in zip(pts, pts[1:])]
    target, run = sum(lengths)/2, 0
    for p, step in zip(pts, lengths):
        run += step
        if run >= target:
            return p


# Where things should be, all from plain geometry in the figure's own units.
def lineCircle():
    (cx, cy), r, (ax, ay), (bx, by) = (11, 13), 2.5, (7.5, 11), (14.5, 15)
    dx, dy = bx-ax, by-ay
    a, b, c = dx*dx+dy*dy, 2*(dx*(ax-cx)+dy*(ay-cy)), (ax-cx)**2+(ay-cy)**2-r*r
    root = math.sqrt(b*b-4*a*c)
    return [(ax+t*dx, ay+t*dy) for t in ((-b-root)/(2*a), (-b+root)/(2*a))]


def twoCircles():
    (x0, y0), r0, (x1, y1), r1 = (18, 13), 2.5, (21, 14), 2
    d = math.hypot(x1-x0, y1-y0)
    a = (r0*r0-r1*r1+d*d)/(2*d)
    h = math.sqrt(r0*r0-a*a)
    ux, uy = (x1-x0)/d, (y1-y0)/d
    return sorted((x0+a*ux+s*h*uy, y0+a*uy-s*h*ux) for s in (1, -1))


ARC_CENTRE = (28-2*math.cos(math.radians(20)), 15-1.5*math.sin(math.radians(20)))
ARC_END = tuple(c+r*f(math.radians(200)) for c, r, f in zip(ARC_CENTRE, (2, 1.5), (math.cos, math.sin)))
BEZIER = [(24.5, 11), (25, 17), (29, 9), (30.5, 11)]
DOTS = {
    "01": [(5, 16)], "02": [(3, 12)], "03": [(3, 14)], "04": [(6, 17)],
    "05": [(5, 14+2*math.tan(math.radians(30)))],
    "06": [(3+1.5*math.cos(math.radians(60)), 14+1.5*math.sin(math.radians(60)))],
    "07": lineCircle(), "08": twoCircles(), "0a": [halfwayAlong(BEZIER)], "0b": [ARC_CENTRE], "0c": [ARC_END],
}


def geometry(svg):
    """Checks on one figure. Returns name -> (pass, observed)."""
    size, items = readSvg(svg)
    out = {}

    def pick(n, hot=False, glyph=False):
        colour = ("#d948" if hot else "#1d2a") + n
        return [i for i in items if colour in (i["fill"], i["stroke"]) and i["glyph"] == glyph]

    def one(n, **kw):
        return points(pick(n, **kw)[0])

    def dots(*names):
        return max(worst(sorted(map(centre, pick(n, hot=True))), sorted(DOTS[n])) for n in names)

    def error(name, value, limit=CLOSE):
        out[name] = (value <= limit, round(value*UNIT, 4))

    out["page_640x360"] = (size == [640, 360], size)
    error("coordinates_and_anchors", max(
        max(map(abs, (a-b for a, b in zip(box(pick("01")[0]), (1, 12, 5, 16))))),
        worst(one("02"), [(1, 10.2), (5, 11.2)]), dots("01", "02", "03", "04", "05", "06")))
    error("line_meets_circle", dots("07"))
    error("two_circles_200_samples", dots("08"))
    error("two_circles_default_samples", worst(sorted(map(centre, pick("09", hot=True))), DOTS["08"]))
    error("bezier_ends_and_controls", worst(one("07"), BEZIER))
    error("bezier_50_percent_is_by_length", dots("0a"), 0.05/UNIT)
    error("arc_centre_and_end", max(dots("0b", "0c"), dist(one("08")[0], (28, 15)), dist(one("08")[-1], ARC_END)))
    arc, pen, off = pick("08")[0]["segments"], None, 0
    for kind, p in arc:
        p = [(x/UNIT, PAGE[1]-y/UNIT) for x, y in p]
        if kind == "C":
            for i in range(21):
                x, y = bezierPoint([pen, *p], i/20)
                off = max(off, abs(math.hypot((x-ARC_CENTRE[0])/2, (y-ARC_CENTRE[1])/1.5)-1)*1.5)
        pen = p[-1]
    error("arc_follows_ellipse", off, 0.05/UNIT)

    c, s = math.cos(math.radians(30)), math.sin(math.radians(30))
    error("translate_rotate_scale", worst(one("09"), [(3, 2), (3+2*c-s, 2+2*s+c)]))
    error("scale_rotate_translate", worst(one("0a"), [(2*(x*c-y*s), x*s+y*c) for x, y in ((3, 2), (4, 3))]))
    letter = box(pick("0c", glyph=True)[0])
    out["stroke_and_text_ignore_scale"] = (
        dist(*one("0b")) > 4.2 and abs(pick("0b")[0]["width"]-1.5) < 1e-6
        and abs((letter[3]-letter[1])-LETTER_HEIGHT) < 1e-3,
        {"stroke": pick("0b")[0]["width"], "letter_height_pt": round((letter[3]-letter[1])*UNIT, 3)})

    # A mitred tip reaches half the stroke width over sin(half the tip angle) past the point of the outline.
    tips = []
    for n in ("0d", "0e", "0f"):
        head = pick(n, hot=True)[1]
        corners = points(head)
        tip = max(corners)
        wing = min((q for q in corners if abs(q[1]-tip[1]) > 1e-3), key=lambda q: q[0])
        half = math.atan2(abs(wing[1]-tip[1]), tip[0]-wing[0])
        tips.append(abs(tip[0]+head["width"]/2/math.sin(half)/UNIT-12))
    error("arrow_ink_stops_at_line_end", max(tips))
    behind = 10-min(p[0] for i in pick("10", hot=True) for p in points(i))
    out["short_line_head_starts_behind_line"] = (behind > 0.4, round(behind*UNIT, 2))

    nodes = sorted(map(centre, pick("0e")), key=lambda p: (-p[1], p[0]))
    rows = [[p for p in nodes if abs(p[1]-y) < 0.01] for y in sorted({round(p[1], 2) for p in nodes}, reverse=True)]
    if [len(r) for r in rows] == [1, 3, 3]:
        root, mid, leaves = rows
        gaps = [abs(rows[0][0][1]-rows[1][0][1]-2.4), abs(rows[1][0][1]-rows[2][0][1]-2.4),
                abs(mid[1][0]-mid[0][0]-1.6), abs(mid[2][0]-mid[1][0]-1.6), abs(leaves[1][0]-leaves[0][0]-1.6),
                abs(root[0][0]-mid[1][0]), abs(mid[0][0]-(leaves[0][0]+leaves[1][0])/2), abs(mid[2][0]-leaves[2][0])]
        error("tree_even_and_centred", max(gaps))
        out["tree_origin_is_leftmost_node"] = (
            abs(leaves[0][0]-14) < CLOSE and root[0][0]-14 > 1, round((root[0][0]-14)*UNIT, 2))
    else:
        out["tree_even_and_centred"] = out["tree_origin_is_leftmost_node"] = (False, [len(r) for r in rows])

    ends = [tuple(b-a for a, b in zip(*one(n))) for n in ("11", "12", "13")]
    angles = sorted(math.degrees(math.atan2(y, x)) % 360 for x, y in ends)
    spread = max(abs((b-a) % 360-120) for a, b in zip(angles, angles[1:]+angles[:1]))
    lengths = max(abs(math.hypot(*e)-2*math.sqrt(2/3)) for e in ends)
    out["ortho_default_is_isometric"] = (spread < 0.01 and lengths < CLOSE, {"degrees": round(spread, 4)})
    axes = {"14": (1.5, 0, 0), "15": (0, 1.5, 0), "16": (0, 0, 1.5)}

    def project(sign):
        return max(dist(one(n)[1], tuple(o+q for o, q in zip((22, 2.5), apply(
            turn("x", 25), apply(turn("y", sign*40), apply(turn("z", 15), v)))))) for n, v in axes.items())
    error("ortho_is_Rx_Ry_Rz_with_y_reversed", project(-1))
    error("ortho_y_turns_like_rotate_y", max(project(1), dist(one("17")[1], one("18")[1])))
    error("rotate_y_is_right_handed", dist(one("17")[1], (22+1.5*math.sin(math.radians(40)), 2.5)))

    def ink(n):
        boxes = [box(g) for g in pick(n, glyph=True)]
        return boxes, (min(b[0] for b in boxes)+max(b[2] for b in boxes))/2
    south, north, middle = (ink(n)[0][0] for n in ("20", "21", "22"))
    error("text_sits_on_anchor", max(abs(south[1]-7), abs(north[3]-7), abs((middle[1]+middle[3])/2-7),
                                      abs(ink("20")[1]-27), abs(ink("21")[1]-29), abs(ink("22")[1]-31)))
    lift = {name: ink(b)[0][0][1]-ink(a)[0][0][1] for name, a, b in (("center", "23", "24"), ("mid", "25", "26"))}
    out["comma_lifts_digits_with_center"] = (lift["center"] > 0.05, round(lift["center"]*UNIT, 3))
    error("comma_leaves_digits_with_mid", abs(lift["mid"]))
    return out


def readPng(path):
    data, at, body = Path(path).read_bytes(), 8, b""
    while at < len(data):
        n, kind = struct.unpack(">I4s", data[at:at+8])
        if kind == b"IHDR":
            w, h, depth, colour = struct.unpack(">IIBB", data[at+8:at+18])
        if kind == b"IDAT":
            body += data[at+8:at+8+n]
        at += n+12
    assert (depth, colour) == (8, 6), "expected 8-bit RGBA"
    raw, stride, rows, last = zlib.decompress(body), w*4, [], bytearray(w*4)
    for y in range(h):
        kind, row = raw[y*(stride+1)], bytearray(raw[y*(stride+1)+1:(y+1)*(stride+1)])
        if kind == 1:
            for i in range(4, stride):
                row[i] = (row[i]+row[i-4]) & 255
        elif kind == 2:
            row = bytearray((a+b) & 255 for a, b in zip(row, last))
        elif kind == 3:
            for i in range(stride):
                row[i] = (row[i]+((row[i-4] if i > 3 else 0)+last[i])//2) & 255
        elif kind == 4:
            for i in range(stride):
                a, b, c = (row[i-4], last[i], last[i-4]) if i > 3 else (0, last[i], 0)
                pa, pb, pc = abs(b-c), abs(a-c), abs(a+b-2*c)
                row[i] = (row[i]+(a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append(bytes(row))
        last = row
    return w, h, rows


def pngChecks(path):
    w, h, rows = readPng(path)
    scale, off = 2*UNIT, 0
    for n, wanted in DOTS.items():
        rgb = bytes.fromhex("d948"+n+"ff")
        hits = []
        for y, row in enumerate(rows):
            at = row.find(rgb)
            while at >= 0:
                if at % 4 == 0:
                    hits.append((at//4+0.5, y+0.5))
                at = row.find(rgb, at+1)
        for x, y in wanted:
            px, py = x*scale, h-y*scale
            near = [p for p in hits if dist(p, (px, py)) < 12]
            got = tuple(sum(v)/len(near) for v in zip(*near)) if near else (math.inf, 0)
            off = max(off, dist(got, (px, py)))
    tips = []
    for y in (7.4, 5.8, 4.2):
        row = rows[round(h-y*scale)]
        inked = [x for x in range(300, 520) if row[x*4+2] < 247]
        tips.append(max(inked)+1-12*scale)
    return {"png_is_1280x720": ((w, h) == (1280, 720), [w, h]), "png_dots_on_points": (off <= 0.25, round(off, 3)),
            "png_arrow_tip_at_line_end": (max(map(abs, tips)) <= 1.5, tips)}


def sequence():
    """The still box over 24 frames for each way of holding the canvas, then page-by-page against frame-by-frame."""
    out, seconds = {}, {}
    for fix in ("none", "guard", "floating"):
        compileTo("sequence.typ", f"{fix}-{{0p}}.svg", f"fix={fix}", f"frames={FRAMES}")
        seen = []
        for path in sorted(WORK.glob(f"{fix}-*.svg")):
            _, items = readSvg(path)
            seen.append(centre(next(i for i in items if i["stroke"] == "#1d2a01")))
        moved = max(dist(p, (16, 9)) for p in seen)*UNIT
        out[f"box_with_fix_{fix}"] = {"frames": len(seen), "places": len({(round(x, 3), round(y, 3)) for x, y in seen}),
                                      "frames_off_place": sum(dist(p, (16, 9)) > CLOSE for p in seen),
                                      "largest_shift_pt": round(moved, 1)}
    began = time.perf_counter()
    compileTo("sequence.typ", "page-{0p}.png", "--ppi", "144", f"frames={FRAMES}")
    seconds["24_pages_one_compile"] = round(time.perf_counter()-began, 2)
    began = time.perf_counter()
    for i in reversed(range(FRAMES)):
        compileTo("sequence.typ", f"single-{i+1:02}.png", "--ppi", "144", f"t={i/FRAMES}")
    seconds["24_single_compiles"] = round(time.perf_counter()-began, 2)
    pages = [sha(p) for p in sorted(WORK.glob("page-*.png"))]
    singles = [sha(p) for p in sorted(WORK.glob("single-*.png"))]
    out["pages_equal_single_frames"] = len(pages) == FRAMES and pages == singles
    out["distinct_frames"] = len(set(pages))
    return out, seconds


compileTo("figure.typ", "figure.svg")
size, items = readSvg(WORK / "figure.svg")
ordinary = next(i for i in items if i["fill"] == "#1d2a22" and i["glyph"])
LETTER_HEIGHT = box(ordinary)[3]-box(ordinary)[1]

results = geometry(WORK / "figure.svg")
began = time.perf_counter()
compileTo("figure.typ", "figure.png", "--ppi", "144")
figureSeconds = round(time.perf_counter()-began, 2)
results.update(pngChecks(WORK / "figure.png"))
for kind, extra in (("svg", ()), ("png", ("--ppi", "144"))):
    again = compileTo("figure.typ", f"again.{kind}", *extra)
    results[f"{kind}_same_bytes_twice"] = (sha(again) == sha(WORK / f"figure.{kind}"), sha(again)[:16])

caught = {}
for wrong, name in (("unit", "coordinates_and_anchors"), ("y-down", "coordinates_and_anchors"), ("radius", "line_meets_circle"),
                    ("order", "translate_rotate_scale"), ("tip", "arrow_ink_stops_at_line_end"),
                    ("ortho", "ortho_is_Rx_Ry_Rz_with_y_reversed"), ("anchor", "text_sits_on_anchor")):
    bad = geometry(compileTo("figure.typ", f"wrong-{wrong}.svg", f"wrong={wrong}"))
    failed = [k for k, (ok, _) in bad.items() if not ok and results[k][0]]
    # A wrong unit or a flipped axis moves everything; the other five must trip their own check and no other.
    caught[wrong] = name in failed and (wrong in ("unit", "y-down") or failed == [name])
    results.setdefault("_wrong", {})[wrong] = failed
wrongLists = results.pop("_wrong")

probes = {}
for case in ("unit", "stroke", "stroke-padded", "empty"):
    size, items = readSvg(compileTo("probe.typ", f"{case}.svg", f"case={case}"))
    square = [i for i in items if i["stroke"] == "#1d2a01"]
    margin = min(curveBox(square[0]["segments"])[:2]) if square else None
    probes[case] = {"page_pt": [round(v, 2) for v in size],
                    "stroke_cut_off_pt": round(max(0, 2-margin), 2) if square else None}

_, items = readSvg(compileTo("probe.typ", "tree-root.svg", "case=tree-root"))
nodes = [((b[0]+b[2])/2/UNIT, 6-(b[1]+b[3])/2/UNIT) for b in (curveBox(i["segments"]) for i in items if i["stroke"] == "#1d2a01")]
probes["tree_anchor_0_puts_root_on_origin"] = len(nodes) == 7 and dist(max(nodes, key=lambda p: p[1]), (4, 5)) < CLOSE

vendored = typst("probe.typ", WORK / "offline.svg", "case=stroke").returncode == 0
missing = typst("probe.typ", WORK / "missing.svg", "case=stroke", vendored=False)
frames, seconds = sequence()

manifest = Path("output/packages/preview/cetz/0.5.3/typst.toml").read_text()
unexpected = [k for k, (ok, _) in results.items() if not ok and k not in KNOWN_FAIL]
mended = [k for k in KNOWN_FAIL if results[k][0]]
facts = {
    "typst": subprocess.run([TYPST, "--version"], capture_output=True, text=True).stdout.split()[1],
    "cetz": re.search(r'^version = "(.*)"', manifest, re.M)[1],
    "cetz_licence_field": re.search(r'^license = "(.*)"', manifest, re.M)[1],
    "package_files": len(Path("packages.sha256").read_text().splitlines()),
    "checks": {k: ok for k, (ok, _) in results.items()},
    "planted_mistakes_caught": caught,
    "probes": probes,
    "sequence": frames,
    "offline": {"vendored_copy_compiles": vendored, "without_it": "fails" if missing.returncode else "compiles"},
}
Path("output/facts.json").write_text(json.dumps(facts, indent=2)+"\n")
Path("output/measurements.json").write_text(json.dumps({
    "observed": {k: v for k, (_, v) in results.items()}, "mistakes_trip": wrongLists,
    "missing_package_error": missing.stderr.strip().splitlines()[:1],
    "seconds": {"figure_png": figureSeconds, **seconds}}, indent=2)+"\n")

for name, (ok, value) in results.items():
    print(f"{'ok        ' if ok else 'KNOWN FAIL' if name in KNOWN_FAIL else 'FAIL      '} {name}: {value}")
print("planted mistakes caught:", sum(caught.values()), "of", len(caught))
print("seconds:", {"figure_png": figureSeconds, **seconds})
if unexpected or mended or not all(caught.values()):
    sys.exit(f"cetz-figure-geometry: unexpected {unexpected}, known failures that now pass {mended}, {caught}")
