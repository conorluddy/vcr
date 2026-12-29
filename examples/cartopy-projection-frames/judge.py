"""Check the pixels with separate geometry. Never imports Cartopy."""
import json
import math
import struct
from pathlib import Path

import numpy as np
import pyproj
from PIL import Image, ImageDraw

import plan
from plan import H, R, W

E2 = 2 / 298.257223563 - (1 / 298.257223563) ** 2  # WGS84 eccentricity squared
ECC = math.sqrt(E2)
PHYSICAL = Path("output/data/cartopy/shapefiles/natural_earth/physical")
rad, deg = np.radians, np.degrees


# --- source data: a small shapefile reader and an even-odd test ---
def read_parts(path):
    data, at, parts = path.read_bytes(), 100, []
    while at < len(data):
        size = struct.unpack(">i", data[at + 4:at + 8])[0] * 2
        rec = data[at + 8:at + 8 + size]
        at += 8 + size
        n_parts, n_points = struct.unpack("<ii", rec[36:44])
        starts = [*struct.unpack(f"<{n_parts}i", rec[44:44 + 4 * n_parts]), n_points]
        xy = np.frombuffer(rec, "<f8", 2 * n_points, 44 + 4 * n_parts).reshape(-1, 2)
        parts += [xy[a:b] for a, b in zip(starts, starts[1:])]
    return parts


RINGS, LINES = read_parts(PHYSICAL / "ne_110m_land.shp"), read_parts(PHYSICAL / "ne_110m_coastline.shp")


def on_land(lon, lat):
    order = np.argsort(lat)  # sorted, so each edge only touches the points in its own latitude band
    x, y, inside = lon[order], lat[order], np.zeros(len(lat), bool)
    for ring in RINGS:
        for (x0, y0), (x1, y1) in zip(ring, ring[1:]):
            if y0 != y1:
                a, b = np.searchsorted(y, sorted((y0, y1)))
                inside[a:b] ^= x[a:b] < (x1 - x0) * (y[a:b] - y0) / (y1 - y0) + x0
    out = np.empty_like(inside)
    out[order] = inside
    return out


def densify(parts, step=0.1):
    out = []
    for p in parts:
        t = np.arange(len(p))
        n = np.maximum(1, np.ceil(np.abs(np.diff(p, axis=0)).max(1) / step)).astype(int)
        at = np.concatenate([i + np.arange(k) / k for i, k in enumerate(n)] + [[len(p) - 1]])
        out.append(np.c_[np.interp(at, t, p[:, 0]), np.interp(at, t, p[:, 1])])
    return np.concatenate(out).T


# --- projections, written out ---
def forward(kind, centre, lon, lat):
    """Projected x, y, and whether the point is visible."""
    lam, phi = rad((np.asarray(lon, float) - centre[0] + 180) % 360 - 180), rad(np.asarray(lat, float))
    seen = np.ones(lam.shape, bool)
    if kind == "ortho":
        p0 = math.radians(centre[1])
        seen = math.sin(p0) * np.sin(phi) + math.cos(p0) * np.cos(phi) * np.cos(lam) > 0
        x = R * np.cos(phi) * np.sin(lam)
        y = R * (math.cos(p0) * np.sin(phi) - math.sin(p0) * np.cos(phi) * np.cos(lam))
    elif kind == "eqc":
        x, y = deg(lam), deg(phi)
    elif kind == "merc":
        s = np.clip(np.sin(phi), -1 + 1e-15, 1 - 1e-15)
        x, y = R * lam, R * (np.arctanh(s) - ECC * np.arctanh(ECC * s))
    else:
        theta = phi.copy()
        for _ in range(60):
            slope = 2 + 2 * np.cos(2 * theta)
            theta -= np.where(slope > 1e-9, (2 * theta + np.sin(2 * theta) - np.pi * np.sin(phi)) / np.maximum(slope, 1e-9), 0)
        x, y = R * 2 * math.sqrt(2) / np.pi * lam * np.cos(theta), R * math.sqrt(2) * np.sin(theta)
    return x, y, seen


def inverse(kind, centre, x, y):
    ok = np.ones(x.shape, bool)
    if kind == "ortho":
        p0, X, Y = math.radians(centre[1]), x / R, y / R
        ok = np.hypot(X, Y) < 1
        Z = np.sqrt(np.maximum(0, 1 - X**2 - Y**2))
        phi = np.arcsin(np.clip(Y * math.cos(p0) + Z * math.sin(p0), -1, 1))
        lam = np.arctan2(X, Z * math.cos(p0) - Y * math.sin(p0))
    elif kind == "eqc":
        lam, phi, ok = rad(x), rad(y), (abs(x) < 180) & (abs(y) < 90)
    elif kind == "merc":
        lam, s = x / R, np.tanh(y / R)
        for _ in range(20):
            s = np.tanh(y / R + ECC * np.arctanh(ECC * s))
        phi = np.arcsin(s)
    else:
        s = y / (R * math.sqrt(2))
        ok = abs(s) < 1
        theta = np.arcsin(np.clip(s, -1, 1))
        phi = np.arcsin(np.clip((2 * theta + np.sin(2 * theta)) / np.pi, -1, 1))
        lam = np.pi * x / (R * 2 * math.sqrt(2) * np.maximum(np.cos(theta), 1e-9))
        ok &= abs(lam) < np.pi
    return (deg(lam) + centre[0] + 180) % 360 - 180, deg(phi), ok


def great_circle(a, b, n=6000):
    def unit(p):
        lon, lat = map(math.radians, p)
        return np.array([math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat)])
    a, b = unit(a), unit(b)
    w, t = math.acos(a @ b), np.linspace(0, 1, n)[:, None]
    v = (np.sin((1 - t) * w) * a + np.sin(t * w) * b) / math.sin(w)
    return deg(np.arctan2(v[:, 1], v[:, 0])), deg(np.arcsin(v[:, 2]))


# --- pixels ---
def rgb(hexa):
    return np.array([int(hexa[i:i + 2], 16) for i in (1, 3, 5)])


def load(path):
    return np.asarray(Image.open(path).convert("RGB")).astype(int)


def close_to(a, colour, limit=110):
    return np.abs(a - rgb(colour)).sum(-1) < limit


def nearer(a, colour, *others):
    """Pixels closer to one colour than to any other: at least half covered by it."""
    def off(c):
        return np.abs(a - rgb(c)).sum(-1)
    return np.all([off(colour) < off(o) for o in others], axis=0)


def to_pixels(name, lon, lat, centre=None):
    kind, own, half = plan.FRAMES[name]
    x, y, seen = forward(kind, centre or own, lon, lat)
    px, py = W / 2 + x / half * W / 2, H / 2 - y / half * W / 2
    keep = seen & (px >= 0) & (px < W) & (py >= 0) & (py < H)
    return np.c_[px[keep], py[keep]]


def paint(points, grow):
    mask = np.zeros((H, W), bool)
    if len(points):
        mask[points[:, 1].astype(int), points[:, 0].astype(int)] = True
    out = mask.copy()
    for dy in range(-grow, grow + 1):
        for dx in range(-grow, grow + 1):
            if dx * dx + dy * dy <= grow * grow:
                out |= np.roll(mask, (dy, dx), (0, 1))
    return out


EDGE = 1.0  # pixels left out along a curved map edge


def gap(name, mask, truth, covered=None, edge=EDGE):
    """Farthest drawn pixel from the true line, and farthest true point from a drawn pixel."""
    ys, xs = np.nonzero(mask)
    drawn, truth = np.c_[xs + 0.5, ys + 0.5], np.unique((truth * 4).round() / 4, axis=0)
    if not len(drawn) or not len(truth):
        return (0.0, 0.0) if len(drawn) == len(truth) else (FAR, FAR)

    def judged(p):
        p = p[off_limb(name, p, edge)] if edge else p
        q = np.minimum(p.astype(int), (W - 1, H - 1))
        return p if covered is None else p[~covered[q[:, 1], q[:, 0]]]
    return nearest(judged(drawn), truth), nearest(judged(truth), drawn)


FAR = 16.0  # distances are searched up to here; anything farther is reported as 16


def nearest(a, b):
    """The largest distance from a point of a to its nearest point of b, looking in small cells, then larger ones."""
    worst = 0.0
    for size in (4.0, FAR):
        cells, missed = {}, []
        for i, key in enumerate(map(tuple, (b // size).astype(int).tolist())):
            cells.setdefault(key, []).append(i)
        groups = {}
        for i, key in enumerate(map(tuple, (a // size).astype(int).tolist())):
            groups.setdefault(key, []).append(i)
        for (kx, ky), members in groups.items():
            around = [i for dx in (-1, 0, 1) for dy in (-1, 0, 1) for i in cells.get((kx + dx, ky + dy), ())]
            if not around:
                missed += members
                continue
            some, near = a[members], b[around]
            d = np.sqrt((some[:, None, 0] - near[None, :, 0]) ** 2 + (some[:, None, 1] - near[None, :, 1]) ** 2).min(1)
            found = d <= size
            worst = max(worst, float(d[found].max(initial=0)))
            missed += [m for m, f in zip(members, found) if not f]
        if not missed:
            return worst
        a = a[missed]
    return FAR


coast_ll, land_ll = densify(LINES), densify(RINGS)
route_ll = great_circle(plan.TOKYO, plan.SAN_FRANCISCO)


def land_errors(path, name, shift=0.0):
    kind, centre, half = plan.FRAMES[name]
    a = load(path)
    px, py = np.meshgrid(np.arange(0, W, 2) + 0.5, np.arange(0, H, 2) + 0.5)
    lon, lat, ok = inverse(kind, centre, (px - W / 2) * 2 * half / W, (H / 2 - py) * 2 * half / W)
    skip = paint(to_pixels(name, *land_ll), 2) | paint(to_pixels(name, *coast_ll), 2) | paint(to_pixels(name, *route_ll), 4)
    marks = np.array(list(plan.MARKERS.values())).T
    skip |= paint(to_pixels(name, *marks), plan.MARK_RADIUS + 4)
    # Pixels beside the edge of the map: any neighbour 3 pixels away is off the map.
    for dx, dy in ((3, 0), (-3, 0), (0, 3), (0, -3), (2, 2), (-2, 2), (2, -2), (-2, -2)):
        ok &= inverse(kind, centre, (px + dx - W / 2) * 2 * half / W, (H / 2 - py - dy) * 2 * half / W)[2]
    # A coast just outside the frame can still colour the outermost pixels.
    ok &= (px > 2) & (px < W - 2) & (py > 2) & (py < H - 2)
    use = ok & ~skip[::2, ::2]
    truth = on_land(((lon[use] + shift + 180) % 360) - 180, lat[use])
    seen = a[::2, ::2][use]
    wrong = np.where(truth, ~close_to(seen, plan.LAND, 30), ~close_to(seen, plan.OCEAN, 30))
    return int(wrong.sum()), int(use.sum()), int(truth.sum())


def off_limb(name, pixels, margin):
    """Points at least `margin` pixels inside a curved map edge; everything on a rectangular map."""
    axes = {"ortho": (H / 2 / 1.1, H / 2 / 1.1), "moll": (W / 2 / 1.1, W / 4 / 1.1)}.get(plan.FRAMES[name][0])
    if not axes:
        return np.ones(len(pixels), bool)
    return np.hypot((pixels[:, 0] - W / 2) / (axes[0] - margin), (pixels[:, 1] - H / 2) / (axes[1] - margin)) < 1


def marker_offsets(path, name):
    """Coverage-weighted centroid minus true position, for each marker wholly on the map."""
    a, out = load(path), {}
    cover = np.clip((a[..., 1] - rgb(plan.OCEAN)[1]) / (rgb(plan.MARK)[1] - rgb(plan.OCEAN)[1]), 0, 1)
    for key, lonlat in plan.MARKERS.items():
        at = to_pixels(name, *np.array([lonlat]).T)
        if not len(at) or not off_limb(name, at, plan.MARK_RADIUS + 1)[0]:
            continue
        x, y = at[0]
        x0, y0 = max(0, int(x) - 11), max(0, int(y) - 11)
        cut = cover[y0:y0 + 23, x0:x0 + 23]
        ys, xs = np.mgrid[:cut.shape[0], :cut.shape[1]] + 0.5
        total = cut.sum()
        out[key] = (float((xs * cut).sum() / total + x0 - x), float((ys * cut).sum() / total + y0 - y)) if total > 1 else None
    return out, float(cover.sum())


def worst_offset(found):
    values = [math.inf if v is None else max(map(abs, v)) for v in found.values()]
    return max(values, default=0.0)


measured, checks = {}, {}
facts, points = json.loads(Path("output/facts.json").read_text()), json.loads(Path("output/points.json").read_text())

checks["data"] = (facts["cartopy_download_equals_pinned"]
                  and facts["offline_with_cache"] == {"error": None, "png_written": True}
                  and facts["offline_without_data"]["error"] is not None
                  and not facts["offline_without_data"]["png_written"])

# 2. formulae
PROJ = {"ortho": f"+proj=ortho +lon_0=-30 +lat_0=20 +R={R}", "eqc": f"+proj=eqc +R={R}",
        "merc": "+proj=merc +ellps=WGS84", "moll": f"+proj=moll +R={R}"}
lon, lat = map(np.array, points["lonlat"])
measured["formulae_worst_metres"] = {}
for kind, text in PROJ.items():
    centre = (-30, 20) if kind == "ortho" else (0, 0)
    x, y, seen = forward(kind, centre, lon, lat)
    scale = math.pi / 180 * R if kind == "eqc" else 1  # Cartopy's PlateCarree is in degrees
    ours = np.c_[x, y][seen] * scale
    tool = np.array(points[kind], float).T
    direct = np.c_[pyproj.Proj(text)(lon, lat)][seen]
    measured["formulae_worst_metres"][kind] = {
        "cartopy": float(np.abs(tool[seen] * scale - ours).max()), "pyproj": float(np.abs(direct - ours).max()),
        "far_side_not_finite": bool(np.isnan(tool[~seen]).all())}
checks["formulae"] = all(max(m["cartopy"], m["pyproj"]) < 0.01 and m["far_side_not_finite"]
                         for m in measured["formulae_worst_metres"].values())

# 3, 4, 6, 7. every frame
rows = {}
for name in plan.FRAMES:
    path, default = f"output/a/{name}.png", f"output/traps/default-{name}.png"
    wrong, used, on = land_errors(path, name)
    a, d = load(path), load(default)
    # The coast under the route or a marker is covered, and so is the route under a marker.
    marks = paint(to_pixels(name, *np.array(list(plan.MARKERS.values())).T), plan.MARK_RADIUS + 2)
    under = marks | paint(to_pixels(name, *route_ll), 5)
    coast, route = to_pixels(name, *coast_ll), to_pixels(name, *route_ll)
    white = nearer(a, plan.COAST, plan.LAND, plan.OCEAN, plan.OUTSIDE)
    found, area = marker_offsets(f"output/traps/marks-{name}.png", name)
    found_default, _ = marker_offsets(f"output/traps/default-marks-{name}.png", name)
    visible = len(to_pixels(name, *np.array(list(plan.MARKERS.values())).T))
    rows[name] = {
        "land_wrong": wrong, "land_pixels": used, "land_true": on,
        "coast": gap(name, white, coast, under), "coast_to_limb": gap(name, white, coast, under, 0),
        "route": gap(name, close_to(a, plan.ROUTE), route, marks),
        "route_to_limb": gap(name, close_to(a, plan.ROUTE), route, marks, 0),
        "route_default": gap(name, close_to(d, plan.ROUTE), route, marks),
        "marker": worst_offset(found), "marker_default": worst_offset(found_default),
        "markers_visible": visible, "marker_area": area, "markers_measured": len(found),
    }
measured["frames"] = rows
ok = lambda key, limit: all(max(r[key]) <= limit for r in rows.values())
checks["land"] = all(r["land_wrong"] == 0 and r["land_true"] > 500 for r in rows.values())
checks["coast"] = ok("coast", 1.5)
checks["route"] = ok("route", 1.5)
checks["route-default"] = ok("route_default", 1.5)
# A marker at the limb is cut by it, so it may add anything up to its full area; a hidden one adds nothing.
full = math.pi * plan.MARK_RADIUS**2
checks["marker"] = all(r["marker"] <= 0.1 and full * r["markers_measured"] - 3 < r["marker_area"] < full * r["markers_visible"] + 3
                       for r in rows.values())
checks["marker-default"] = all(r["marker_default"] <= 0.5 for r in rows.values())

# 5. sweep: expected area from 100,000 even points on the sphere
n = np.arange(100_000) + 0.5
s_lat, s_lon = deg(np.arcsin(1 - 2 * n / 1e5)), (n * 137.50776405) % 360 - 180
flags = on_land(s_lon, s_lat)
radius = 270 / 2 / 1.1
drift = []
for i, (vlon, vlat) in enumerate(points["views"]):
    p, l, q = rad(s_lat), rad(s_lon - vlon), math.radians(vlat)
    facing = math.sin(q) * np.sin(p) + math.cos(q) * np.cos(p) * np.cos(l)
    expected = 4 * (flags * np.maximum(facing, 0)).mean()
    drawn = nearer(load(f"output/traps/view-{i:02}.png"), plan.LAND, plan.OCEAN, plan.OUTSIDE).sum() / (math.pi * radius**2)
    drift.append(float(abs(drawn - expected)))
    flooded = abs(1 - expected)
measured["sweep_worst_share_of_disc"] = max(drift)
checks["sweep"] = max(drift) < 0.01

# 8. behind: 35 N from 140 E westwards to 118 W
arc = (np.linspace(140, -118, 6000), np.full(6000, 35.0))
measured["behind"] = {k: gap("globe-0", close_to(load(f"output/traps/{k}.png"), plan.ROUTE), to_pixels("globe-0", *arc, (180, 40)))
                      for k in ("behind", "behind-dense")}
checks["behind"] = max(measured["behind"]["behind"]) <= 1.5
checks["behind-dense"] = max(measured["behind"]["behind-dense"]) <= 1.5

# 9. repeat
files = [f"{name}.png" for name in plan.FRAMES] + ["label.svg"]
checks["repeat"] = (all(Path("output/a", f).read_bytes() == Path("output/b", f).read_bytes() for f in files)
                    and all(Image.open(f"output/a/{name}.png").size == (W, H) for name in plan.FRAMES))

# Wrong inputs
turned = land_errors("output/a/globe-3.png", "globe-3", shift=1.0)[0]
wrong_route = to_pixels("globe-3", *route_ll)
rejected = {
    "globe turned by 1 degree": turned > 0,
    "marker longitude and latitude swapped": worst_offset(marker_offsets("output/traps/wrong-marker.png", "globe-3")[0]) > 0.1,
    "route drawn as PlateCarree": max(gap("globe-3", close_to(load("output/traps/wrong-route.png"), plan.ROUTE), wrong_route)) > 1.5,
    "map flooded with land": flooded > 0.01,
}
measured["turned_by_1_degree_wrong_pixels"] = turned
measured["seconds_per_frame"] = json.loads(Path("output/a/seconds.json").read_text())
measured["versions"], measured["tight_size"] = points["versions"], points["tight_size"]
Path("output/measured.json").write_text(json.dumps(measured, indent=1))

for name, passed in checks.items():
    print(f"{name}: {'PASS' if passed else 'KNOWN FAIL'}")
result = {"checks": checks, "wrong_inputs_rejected": rejected, "land_rings": len(RINGS), "traps": facts}
Path("output/result.json").write_text(json.dumps(result, indent=2, default=bool) + "\n")

# Contact sheet
SHEET = [(f"output/a/globe-{i}.png", f"globe {i}") for i in range(8)] + [
    ("output/a/flat-equirectangular.png", "PlateCarree"), ("output/a/flat-mercator.png", "Mercator"),
    ("output/a/flat-mollweide.png", "Mollweide"), ("output/traps/default-globe-3.png", "globe 3, default threshold"),
    ("output/traps/behind.png", "FAIL: 35 N, middle behind globe"), ("output/traps/behind-dense.png", "same, point every 2 degrees"),
    ("output/traps/box_Geodetic_clockwise.png", "FAIL: clockwise Geodetic box"),
    ("output/traps/box_170_to_-170_PlateCarree.png", "FAIL: 170 to -170 PlateCarree"),
]
sheet = Image.new("RGB", (4 * 480, 4 * 290), "white")
for i, (path, label) in enumerate(SHEET):
    at = (i % 4 * 480, i // 4 * 290)
    sheet.paste(Image.open(path).convert("RGB").resize((480, 270), Image.Resampling.LANCZOS), (at[0], at[1] + 20))
    ImageDraw.Draw(sheet).text((at[0] + 4, at[1] + 4), label, fill="black")
sheet.save("output/contact.png")
