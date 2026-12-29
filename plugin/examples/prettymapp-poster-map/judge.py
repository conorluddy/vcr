"""Judge the pictures against own.py. prettymapp, osmnx, Shapely, pyproj and matplotlib are never imported here."""

import copy
import hashlib
import io
import json
import math
import sys
from importlib.util import find_spec
from pathlib import Path
from xml.etree import ElementTree

import numpy as np
import resvg_py
from PIL import Image, ImageFont

from own import WIDTH, Town, centroid, distance, inside

out = Path(sys.argv[1])
A = out / "a"
given = json.loads((A / "given.json").read_text())
# prettymapp cuts its circle in UTM 27N, 1 degree from the central meridian, where 500 m on the grid is a little more on the ground.
RADIUS = 500 / (0.9996 * (1 + (math.cos(math.radians(60)) * math.radians(1)) ** 2 / 2))
MARGIN = 7


def rgb(text):
    return np.array([int(text[i:i + 2], 16) for i in (1, 3, 5)], float)


class Picture:
    """An image, the scale it should have, and the style it was given."""

    def __init__(self, image, style, ground, shape, half, buffer, dpi, bare=False):
        self.pixels = np.asarray(image.convert("RGB"), float)
        self.h, self.w = self.pixels.shape[:2]
        self.style, self.ground, self.shape, self.half, self.dpi = style, ground, shape, half, dpi
        pad = 0 if bare else dpi / 24  # matplotlib's constrained layout keeps 1/24 inch free on each side
        self.scale = (self.w - 2 * pad) / (2 * half[0] * (1 + 2 * buffer))

    def to_px(self, points):
        return np.asarray(points) * [self.scale, -self.scale] + [self.w / 2, self.h / 2]

    def to_m(self, px):
        return (np.asarray(px) - [self.w / 2, self.h / 2]) / [self.scale, -self.scale]

    def at(self, px):
        """Colour at a point in pixel units, bilinear; pixel i covers i to i + 1."""
        x, y = np.asarray(px, float).T - 0.5
        x, y = np.clip(x, 0, self.w - 1.001), np.clip(y, 0, self.h - 1.001)
        i, j = x.astype(int), y.astype(int)
        fx, fy = (x - i)[:, None], (y - j)[:, None]
        p = self.pixels
        return (p[j, i] * (1 - fx) + p[j, i + 1] * fx) * (1 - fy) + (p[j + 1, i] * (1 - fx) + p[j + 1, i + 1] * fx) * fy

    def edge(self, points):
        """Metres inside the map edge; negative outside."""
        if self.shape == "circle":
            return self.half[0] - np.hypot(*points.T)
        return np.minimum(self.half[0] - abs(points[:, 0]), self.half[1] - abs(points[:, 1]))


def is_layer(colours, style):
    """Whether each colour is what the style gives this layer inside: exact, or between fill and dots."""
    if "cmap" in style:
        return np.min([abs(colours - rgb(c)).max(1) for c in style["cmap"]], 0) == 0
    if "hatch" not in style:
        return abs(colours - rgb(style["fc"])).max(1) == 0
    a, b = rgb(style["fc"]), rgb(style["ec"])
    t = np.clip((colours - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    return abs(colours - a - t[:, None] * (b - a)).max(1) <= 3


def top(town, picture, points):
    """The topmost area at each point ('' for bare ground), and metres to the nearest outline."""
    level, name, gap = np.full(len(points), -9.0), np.full(len(points), "", object), np.full(len(points), np.inf)
    for layer, rings in town.areas:
        z = picture.style[layer]["zorder"]
        box = np.concatenate(rings)
        close = np.flatnonzero(((points > box.min(0) - 20) & (points < box.max(0) + 20)).all(1))  # farther than 20 m is far enough
        if not len(close):
            continue
        hit = close[inside(rings, points[close]) & (z > level[close])]
        level[hit], name[hit] = z, layer
        for ring in rings:
            gap[close] = np.minimum(gap[close], distance(ring, points[close]))
    return level, name, gap


def areas(town, picture, skip=None):
    rng = np.random.default_rng(3)
    px = np.stack([rng.integers(8, picture.w - 8, 20000), rng.integers(8, picture.h - 8, 20000)], 1) + 0.5
    points = picture.to_m(px)
    _, name, gap = top(town, picture, points)
    clear = (gap * picture.scale > MARGIN) & (abs(picture.edge(points)) * picture.scale > MARGIN + 7)
    for kind, line in town.streets:
        clear &= distance(line, points) * picture.scale > WIDTH[kind] * picture.dpi / 144 + MARGIN
    if skip:
        clear &= ~((px[:, 0] > skip[0]) & (px[:, 1] > skip[1]) & (px[:, 0] < skip[2]) & (px[:, 1] < skip[3]))
    beyond = picture.edge(points) < 0
    name[beyond] = ""
    rim = np.minimum(px, [picture.w, picture.h] - px).min(1) < picture.dpi / 24 + 8
    colours = picture.at(px)
    wrong, inner, seen = 0, 0, {}
    for layer in sorted(set(name[clear])):
        these = clear & (name == layer)
        style = {"fc": picture.ground} if layer == "" else picture.style[layer]
        bad = ~is_layer(colours[these], style)
        wrong += int(bad.sum())
        inner += int((bad & ~rim[these]).sum())
        seen[layer or "ground"] = int(these.sum())
    outside = clear & beyond
    return {"wrong": wrong, "wrong away from the rim": inner, "points": int(clear.sum()), "by": seen, "outside": int(outside.sum()),
            "outside wrong": int((~is_layer(colours[outside], {"fc": picture.ground})).sum())}


def walk(line, step):
    lengths = np.hypot(*np.diff(line, axis=0).T)
    along = np.concatenate([[0], np.cumsum(lengths)])
    s = np.arange(step / 2, along[-1], step)
    points = np.stack([np.interp(s, along, line[:, i]) for i in (0, 1)], 1)
    k = np.clip(np.searchsorted(along, s, side="right") - 1, 0, len(lengths) - 1)
    return points, (np.diff(line, axis=0) / lengths[:, None])[k]


def streets(town, picture):
    """Every 5 m: the street, or the area above it, within 3 px of where it should be."""
    street = picture.style["streets"]
    tally = {"seen": 0, "over water": 0, "under buildings": 0, "wrong": 0}
    for _, line in town.streets:
        points, along = walk(line, 5)
        level, name, gap = top(town, picture, points)
        sure = (gap * picture.scale > MARGIN) & (picture.edge(points) * picture.scale > MARGIN + 7)
        across = np.stack([along[:, 1], along[:, 0]], 1)
        px = picture.to_px(points)
        near = np.min([abs(picture.at(px + k * across) - rgb(street["fc"])).max(1) for k in np.arange(-3, 3.1, 0.5)], 0)
        limit = 90 if picture.dpi < 200 else 40  # the thinnest lines are under 2 px wide, so never pure
        for covered in (False, True):
            these = sure & ((level > street["zorder"]) == covered)
            if covered:
                bad = [not is_layer(picture.at(px[i:i + 1]), picture.style[name[i]])[0] for i in np.flatnonzero(these)]
                tally["under buildings"] += len(bad)
                tally["wrong"] += sum(bad)
            else:
                tally["seen"] += int(these.sum())
                tally["over water"] += int((these & (name == "water")).sum())
                tally["wrong"] += int((near[these] > limit).sum())
    return tally


def positions(town, picture):
    """Centroids of free-standing buildings, in pixels, beside the own projection."""
    colours = [rgb(c) for c in picture.style["urban"]["cmap"]]
    mine, theirs = [], []
    houses = [rings[0] for layer, rings in town.areas if layer == "urban" and len(rings) == 1]
    near = 2.5 / picture.scale * picture.dpi / 100
    for ring in houses:
        beside = [o for o in houses if o is not ring and abs(o[0] - ring[0]).max() < 80]
        if picture.edge(ring).min() < 3 * near or any(min(distance(o, ring).min(), distance(ring, o).min()) < 2 * near for o in beside):
            continue
        px = picture.to_px(ring)
        x0, y0 = np.floor(px.min(0) - near * picture.scale).astype(int)
        x1, y1 = np.ceil(px.max(0) + near * picture.scale).astype(int)
        part = picture.pixels[y0:y1, x0:x1]
        y, x = np.nonzero(np.min([abs(part - c).max(2) for c in colours], 0) < 1)
        spots = np.stack([x + x0 + 0.5, y + y0 + 0.5], 1)
        ours = inside([px], spots) | (distance(px, spots) < near * picture.scale)
        x, y = x[ours], y[ours]
        if len(x):
            mine.append(centroid(px - px.mean(0)) + px.mean(0))
            theirs.append([x.mean() + x0 + 0.5, y.mean() + y0 + 0.5])
    mine, theirs = np.array(mine), np.array(theirs)
    fit = [np.polyfit(mine[:, i], theirs[:, i], 1)[0] for i in (0, 1)]
    return {"houses": len(mine), "furthest px": float(np.hypot(*(mine - theirs).T).max()), "north / east": float(fit[1] / fit[0])}


def widths(town, picture):
    """Ink across each street, in pixels, where both sides are the same plain ground."""
    street, found = rgb(picture.style["streets"]["fc"]), {}
    for index, (kind, line) in enumerate(town.streets):
        points, along = walk(line, 7)
        want = WIDTH[kind] * picture.dpi / 72
        reach = want / 2 + 7
        _, _, gap = top(town, picture, points)
        clear = (gap * picture.scale > reach + 8) & (picture.edge(points) * picture.scale > reach + 20)
        for j, (_, other) in enumerate(town.streets):
            if j != index:
                clear &= distance(other, points) * picture.scale > reach + 14
        across = np.stack([along[:, 1], along[:, 0]], 1)[clear]
        px, steps = picture.to_px(points[clear]), np.arange(-reach, reach, 0.1)
        if not len(px):
            continue
        ground = picture.at(px + reach * across)
        profile = np.array([abs(picture.at(px + k * across) - ground).sum(1) for k in steps]) / abs(street - ground).sum(1)
        found.setdefault(str(kind), []).extend(profile.sum(0) * 0.1)
    return {k: {"given": WIDTH[None if k == "None" else k] * picture.dpi / 72, "seen": float(np.median(v)), "places": len(v)} for k, v in found.items()}


def contour(picture, colour, points):
    """Ink of the edge line along 72 rays (round) or across the four sides (square), at places where nothing else has its colour."""
    r = picture.half[0]
    if picture.shape == "circle":
        turn = np.radians(np.arange(0, 360, 5) + 2.5)
        way = np.stack([np.cos(turn), np.sin(turn)], 1)
        base = way * r
    else:
        t = np.linspace(-0.9, 0.9, 19) * r
        base = np.concatenate([np.stack([t, np.full(19, s * r)], 1) for s in (1, -1)] + [np.stack([np.full(19, s * r), t], 1) for s in (1, -1)])
        way = np.repeat([[0, 1], [0, -1], [1, 0], [-1, 0]], 19, 0)
    want = points * picture.dpi / 72
    steps = np.arange(-want / 2 - 5, want / 2 + 5, 0.1)
    px, out_px = picture.to_px(base), way * [1, -1]
    near = np.array([abs(picture.at(px + k * out_px) - rgb(colour)).max(1) < 60 for k in steps])
    ink = near.sum(0) * 0.1
    return {"given": want, "seen": float(np.median(ink)), "thinnest": float(ink.min())}


def title(picture, size, text, down, colour):
    font_file = Path(find_spec("prettymapp").origin).parent / "fonts/PermanentMarker-Regular.ttf"
    left, up, right, low = ImageFont.truetype(str(font_file), size * picture.dpi / 72).getbbox(text, anchor="ls")
    base = picture.to_px([[0, down / 100 * 2 * picture.half[1]]])[0]
    box = [base[0] - (right - left) / 2 - 20, base[1] + up - 20, base[0] + (right - left) / 2 + 20, base[1] + low + 20]
    x0, y0, x1, y1 = [round(v) for v in box]
    y, x = np.nonzero(abs(picture.pixels[y0:y1, x0:x1] - rgb(colour)).max(2) < 60)
    seen = {"width": int(np.ptp(x)) + 1, "own width": round(right - left), "centre off": float((x.min() + x.max() + 1) / 2 + x0 - base[0]),
            "baseline off": float(y.max() + 1 + y0 - low - base[1])}
    seen["ok"] = (abs(seen["width"] / seen["own width"] - 1) < 0.02 and abs(seen["centre off"]) < 0.02 * picture.half[0] * picture.scale and abs(seen["baseline off"]) < 4)
    return seen, box


def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def picture(name, image=None, **change):
    r = RADIUS
    image = image or Image.open(A / f"{name}.png")
    kind = {"round": (given["peach"], "#F2F4CB", "circle", (r, r), 0.14, 300), "rect": (given["night"], "#10243A", "rectangle", (r, r), 0.02, 300),
            "wide": (given["night"], "#10243A", "rectangle", (440, 247.5), 0, 150, True)}[name]
    made = Picture(image, *kind)
    for key, value in change.items():
        setattr(made, key, value)
    return made


town = Town(out / "town.osm")
pictures = {n: picture(n) for n in ("round", "rect", "wide")}
checks, seen = {}, {}
svg = ElementTree.parse(A / "round.svg").getroot()
sizes = {n: list(Image.open(A / f"{n}.png").size) for n in ("round", "rect", "wide", "clear")}
checks["size"] = sizes == {"round": [3600, 3600], "rect": [3600, 3600], "wide": [1920, 1080], "clear": [1200, 1200]} and svg.get("width") == svg.get("height") == "864pt"

seen["title"], title_box = title(pictures["round"], 70, "KALDVIK", -59, "#2F3737")
skip = {"round": title_box}
seen["areas"] = {n: areas(town, p, skip.get(n)) for n, p in pictures.items()}
layers = {"ground", "grassland", "other", "urban", "water", "woodland"}
checks["areas"] = all(a["wrong"] == 0 and set(a["by"]) == layers for a in seen["areas"].values())
seen["streets"] = {n: streets(town, p) for n, p in pictures.items()}
checks["streets"] = all(s["wrong"] == 0 and s["over water"] > 20 and s["under buildings"] > 0 for s in seen["streets"].values())
seen["positions"] = {n: positions(town, pictures[n]) for n in ("round", "rect")}
checks["positions"] = all(p["houses"] > 40 and p["furthest px"] < 3 for p in seen["positions"].values())
checks["aspect"] = all(abs(p["north / east"] - 1) < 0.005 for p in seen["positions"].values())
seen["widths"] = widths(town, pictures["rect"])
checks["widths"] = set(seen["widths"]) == {str(k) for k in WIDTH} and all(abs(w["seen"] - w["given"]) < 0.35 for w in seen["widths"].values())


def cut_at_edge(p):
    """Forest and streets that cross the edge show their colour 10 px inside it."""
    at_edge, bad = 0, 0
    for _, line in town.streets:
        points, _ = walk(line, 0.25)
        d = p.edge(points) * p.scale
        rim = points[(d > 13) & (d < 15)]
        if len(rim):
            level, _, gap = top(town, p, rim)
            rim = rim[(level < p.style["streets"]["zorder"]) & (gap * p.scale > MARGIN)]
        if len(rim):
            px = p.to_px(rim)
            near = np.min([abs(p.at(px + [i, j]) - rgb(p.style["streets"]["fc"])).max(1) for i in range(-3, 4) for j in range(-3, 4)], 0)
            at_edge, bad = at_edge + 1, bad + int(near.min() > 40)
    return at_edge, bad


seen["edge"] = {n: dict(zip(("streets cut", "missing"), cut_at_edge(pictures[n]))) for n in ("round", "rect")}
checks["edge"] = all(seen["edge"][n]["streets cut"] > 20 and seen["edge"][n]["missing"] == 0 and seen["areas"][n]["outside"] > 500 and seen["areas"][n]["outside wrong"] == 0 for n in ("round", "rect"))
seen["contour"] = {"round": contour(pictures["round"], "#2F3537", 3), "rect": contour(pictures["rect"], "#F06449", 3)}
checks["contour"] = all(abs(c["seen"] - c["given"]) < 1.5 and c["thinnest"] > c["given"] - 1.5 for c in seen["contour"].values())
checks["title"] = seen["title"]["ok"]

raster = Image.open(io.BytesIO(bytes(resvg_py.svg_to_bytes(svg_path=str(A / "round.svg"), dpi=300))))
raster.save(out / "round-svg.png")
drawn = picture("round", raster)
seen["svg"] = {"areas": areas(town, drawn, title_box), "streets": streets(town, drawn), "text elements": len(list(svg.iter("{http://www.w3.org/2000/svg}text")))}
checks["svg"] = raster.size == (3600, 3600) and seen["svg"]["areas"]["wrong"] == 0 and seen["svg"]["streets"]["wrong"] == 0

clear = Picture(Image.open(A / "clear.png"), given["night"], "#000000", "circle", (RADIUS, RADIUS), 0.02, 100)
alpha = np.asarray(Image.open(A / "clear.png"))[:, :, 3]
rng = np.random.default_rng(5)
px = rng.integers(3, 1197, (20000, 2)) + 0.5
points = clear.to_m(px)
_, name, gap = top(town, clear, points)
free = gap * clear.scale > 4
for _, line in town.streets:
    free &= distance(line, points) * clear.scale > 8
values = alpha[px[:, 1].astype(int), px[:, 0].astype(int)]
beyond = clear.edge(points) * clear.scale
bare = (beyond < -5) | (free & (name == "") & (beyond > 5))
solid = free & (name == "urban") & (beyond > 5)
seen["transparent"] = {"bare": int(bare.sum()), "bare not 0": int((values[bare] != 0).sum()), "buildings": int(solid.sum()), "buildings not 255": int((values[solid] != 255).sum())}
checks["transparent"] = seen["transparent"]["bare not 0"] == seen["transparent"]["buildings not 255"] == 0 and solid.sum() > 200

checks["geojson"] = digest(A / "clear.png") == digest(A / "clear-from-geojson.png")
names = ["round.png", "round.svg", "rect.png", "wide.png", "clear.png"]
checks["repeat"] = all(digest(A / n) == digest(out / "b" / n) for n in names)
checks["offline"] = (out / "cut-off.txt").read_text().strip() == "yes" and not (out / "left-behind.txt").read_text().strip()

# Wrong inputs: each must be caught by the check named.
caught = {}
moved = Town(out / "town.osm")
spot = next(i for i, (layer, rings) in enumerate(moved.areas) if layer == "urban" and len(rings) == 1)  # the island house
moved.areas[spot] = ("urban", [moved.areas[spot][1][0] + [10, 0]])
caught["one building moved 10 m"] = positions(moved, pictures["rect"])["furthest px"] > 3
squashed = Image.open(out / "no-correction.png")
wrong = Picture(squashed, given["night"], "#10243A", "rectangle", (RADIUS, RADIUS), 0.02, 100)
caught["no latitude correction"] = areas(town, wrong)["wrong"] > 100
off = copy.deepcopy(given["night"])
off["grassland"]["fc"] = "#3F7D5B"
caught["one colour off by one level"] = areas(town, picture("rect", style=off))["wrong"] > 0
swapped = copy.deepcopy(given["night"])
swapped["streets"]["zorder"] = 6
caught["streets expected above buildings"] = streets(town, picture("rect", style=swapped))["wrong"] > 0

traps = {n: json.loads((out / f"traps-{n}.json").read_text()) for n in ("plot", "online")}
rim = {n: seen["areas"][n]["wrong away from the rim"] for n in pictures} | {"svg": seen["svg"]["areas"]["wrong away from the rim"]}
failed = [k for k, v in checks.items() if not v]
summary = {"versions": given["versions"], "checks": {k: bool(v) for k, v in checks.items()}, "failed": failed, "caught": {k: bool(v) for k, v in caught.items()}, "sizes": sizes, "wrong points away from the outer rim": rim, "traps": traps}
(out / "summary.json").write_text(json.dumps(summary, indent=1, ensure_ascii=False) + "\n")
(out / "measured.json").write_text(json.dumps(seen, indent=1) + "\n")
sheet = Image.new("RGB", (1640, 1240), "#808080")
for name, x, y, w, h in (("round", 0, 0, 820, 820), ("rect", 820, 0, 820, 820), ("wide", 0, 830, 720, 405), ("clear", 1000, 830, 405, 405)):
    small = Image.open(A / f"{name}.png").convert("RGBA").resize((w, h), Image.LANCZOS)
    sheet.paste(small, (x, y), small)
sheet.save(out / "sheet.png")
if not all(caught.values()):
    sys.exit(f"a wrong input was not caught: {caught}")
