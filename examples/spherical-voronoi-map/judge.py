"""Judge the library's cells, triangles, find() answers and drawings. No d3 here."""
import json
import math
from pathlib import Path

import numpy as np
from scipy.spatial import ConvexHull, SphericalVoronoi

OUT = Path("output")
data = json.loads((OUT / "build.json").read_text())
TIE = 1e-9


def vec(lonlat):
    a = np.radians(np.asarray(lonlat, dtype=float).reshape(-1, 2))
    return np.stack([np.cos(a[:, 1]) * np.cos(a[:, 0]), np.cos(a[:, 1]) * np.sin(a[:, 0]), np.sin(a[:, 1])], axis=1)


def angle(a, b):
    """Angle between unit vectors, accurate when small."""
    return 2 * np.arcsin(np.clip(np.linalg.norm(a - b, axis=-1) / 2, 0, 1))


def nearest(points, sites):
    """Index of the nearest site for each point, and how much further the second one is."""
    dots = points @ sites.T
    best = np.argpartition(-dots, min(1, len(sites) - 1), axis=1)[:, :2]
    if len(sites) == 1:
        return np.zeros(len(points), int), np.full(len(points), np.inf)
    d = np.stack([angle(points, sites[best[:, k]]) for k in (0, 1)], axis=1)
    first = np.argmin(d, axis=1)
    return best[np.arange(len(points)), first], np.abs(d[:, 1] - d[:, 0])


def ring_vectors(ring):
    v = vec(ring[:-1])
    keep = angle(v, np.roll(v, 1, axis=0)) > 1e-12
    return v[keep]


def inside(ring, points):
    """In a convex cell whose ring runs clockwise seen from outside, as d3-geo expects: right of every edge."""
    v = ring_vectors(ring)
    n = np.cross(v, np.roll(v, -1, axis=0))
    n /= np.linalg.norm(n, axis=1, keepdims=True)
    return np.all(points @ n.T < 0, axis=1)


def area(ring):
    """Fan of signed triangles (Van Oosterom and Strackee); positive for a clockwise ring."""
    v = ring_vectors(ring)[::-1]
    a, b, c = v[0], v[1:-1], v[2:]
    num = np.einsum("ij,ij->i", np.cross(b, c), np.broadcast_to(a, b.shape))
    den = 1 + b @ a + c @ a + np.einsum("ij,ij->i", b, c)
    return float(np.sum(2 * np.arctan2(num, den)))


SAMPLES = {"cities": vec(data["samples"])}
FEWER, FILLS = vec(data["fewer"]), vec(data["fills"])


def score_cells(cells, samples, truth, use):
    wrong = np.zeros(len(samples), bool)
    count = np.zeros(len(samples), int)
    for cell in cells:
        if not cell["ring"] and cell["type"] != "Sphere":
            continue
        hit = inside(cell["ring"], samples) if cell["ring"] else np.ones(len(samples), bool)
        count += hit
        wrong |= hit & (truth != cell["site"])
    return int(np.sum((wrong | (count != 1)) & use))


def corner_error(cell_rings, sv):
    """Largest distance from any corner of a cell to the other library's nearest corner of it."""
    worst = 0.0
    for site, ring in cell_rings.items():
        ours, theirs = ring_vectors(ring), sv.vertices[sv.regions[site]]
        # SciPy may list a corner twice where four sites tie, so compare the two sets both ways.
        d = np.linalg.norm(ours[:, None] - theirs[None], axis=2)
        worst = max(worst, float(d.min(axis=1).max()), float(d.min(axis=0).max()))
    return worst


def judge(name, truth_sites=None):
    samples = SAMPLES.get(name, FEWER)
    s = data["sets"][name]
    sites = vec(truth_sites or s["sites"])
    if "error" in s:
        return {"error": s["error"]}
    truth, margin = nearest(samples, sites)
    use = margin > TIE
    found = np.array([-1 if f is None else f for f in s["found"]])
    out = {
        "sites": len(sites), "cells": len(s["cells"]), "selfCheck": s["selfCheck"], "samples": int(use.sum()), "ties": int((~use).sum()),
        "cellWrong": score_cells(s["cells"], samples, truth, use), "findWrong": int(np.sum((found != truth) & use)),
    }
    if s["d3Cells"]:
        t, m = nearest(FILLS, sites)
        out["d3FillWrong"] = sum(bool(m[i] > TIE and hit != [int(t[i])]) for i, hit in enumerate(s["d3Cells"]))
    rings = {c["site"]: c["ring"] for c in s["cells"] if c["ring"]}
    out["areaSumError"] = abs(sum(area(r) for r in rings.values()) - 4 * math.pi)
    out["d3AreaSumError"] = abs(sum(c["d3Area"] or 0 for c in s["cells"]) - 4 * math.pi)
    try:
        sv = SphericalVoronoi(sites)
        sv.sort_vertices_of_regions()
        areas = sv.calculate_areas()
        out["scipyAreaSumError"] = abs(float(areas.sum()) - 4 * math.pi)
        out["areaError"] = max(abs(area(r) - areas[i]) for i, r in rings.items())
        out["cornerError"] = corner_error(rings, sv)
    except (ValueError, IndexError) as e:
        out["scipy"] = f"{type(e).__name__}: {e}"
    return out


def good(r, corners=True):
    return ("error" not in r and r["cellWrong"] == 0 and r["findWrong"] == 0 and r["cells"] == r["sites"]
            and r["areaSumError"] < 1e-9 and (not corners or (r.get("areaError", 1) < 1e-9 and r.get("cornerError", 1) < 1e-9)))


measured = {name: judge(name) for name in data["sets"]}
measured["swapped"] = judge("swapped", data["sets"]["cities"]["sites"])
cities = data["sets"]["cities"]
samples = SAMPLES["cities"]
city_vec = vec(cities["sites"])
truth, margin = nearest(samples, city_vec)
use = margin > TIE
checks = {}
c = measured["cities"]
checks["cell-nearest"] = c["cellWrong"] == 0
checks["find-nearest"] = c["findWrong"] == 0
checks["areas"] = c["areaError"] < 1e-9 and c["areaSumError"] < 1e-9
checks["vertices"] = c["cornerError"] < 1e-9

# Delaunay: the convex hull of points on a sphere is their spherical Delaunay triangulation.
tri = np.array(cities["triangles"])
hull = ConvexHull(city_vec)
same = {frozenset(map(int, t)) for t in tri} == {frozenset(map(int, t)) for t in hull.simplices}
a, b, d = city_vec[tri[:, 0]], city_vec[tri[:, 1]], city_vec[tri[:, 2]]
normal = np.cross(b - a, d - a)
normal /= np.linalg.norm(normal, axis=1, keepdims=True)
normal *= np.sign(np.einsum("ij,ij->i", normal, a - city_vec.mean(axis=0)))[:, None]
offset = np.einsum("ij,ij->i", normal, a)
intruders = int(np.sum(normal @ city_vec.T > offset[:, None] + 1e-12))
measured["delaunay"] = {"triangles": len(tri), "sameAsHull": same, "sitesInsideCircles": intruders}
checks["delaunay"] = same and intruders == 0 and len(tri) == 2 * len(city_vec) - 4

# Drawings: read each pixel back to a direction with our own inverse projection.
def pixel_directions(view):
    y, x = np.mgrid[0:view["height"], 0:view["width"]] + 0.5
    if view["name"].startswith("flat"):
        lonlat = np.stack([x / view["width"] * 360 - 180, 90 - y / view["height"] * 180], axis=-1).reshape(-1, 2)
        return vec(lonlat), np.ones(x.size, bool), np.full(x.size, 2 * math.pi / view["width"])
    r = view["scale"]
    u, v = (x - view["width"] / 2) / r, (view["height"] / 2 - y) / r
    rr = u * u + v * v
    ok = rr < 0.96
    w = np.sqrt(np.clip(1 - rr, 0.01, None))
    # Centre of the view, and east and north there. d3 rotates the globe by minus the centre.
    lon, lat = math.radians(-view["rotate"][0]), math.radians(-view["rotate"][1])
    centre = np.array([math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat)])
    east = np.array([-math.sin(lon), math.cos(lon), 0])
    north = np.cross(centre, east)
    p = w[..., None] * centre + u[..., None] * east + v[..., None] * north
    return p.reshape(-1, 3), ok.ravel(), (1 / (r * w)).ravel()


def score_drawing(view):
    rgb = np.fromfile(view["file"], np.uint8).reshape(-1, 3).astype(int)
    p, ok, size = pixel_directions(view)
    t, m = nearest(p, city_vec)
    # Walking two pixels changes the difference between two distances by at most four pixels.
    ok &= m > 4 * size
    expected = np.stack([t + 1, np.zeros_like(t), np.full_like(t, 200)], axis=1)
    return {"pixels": int(ok.sum()), "share": round(float(ok.mean()), 3), "wrong": int(np.sum(np.any(rgb != expected, axis=1) & ok))}


measured["drawn"] = {v["name"]: score_drawing(v) for v in json.loads((OUT / "coded.json").read_text())}
checks["drawn"] = all(v["wrong"] == 0 for n, v in measured["drawn"].items() if n != "flat-reversed")
checks["dense"] = good(measured["dense"])
checks["regional"] = all(good(measured[n]) and measured[n]["d3FillWrong"] == 0 for n in ("europe", "ireland"))

s = data["sets"]["shuffled"]
order = np.array(data["order"])
by_site = {int(order[k["site"]]): k["ring"] for k in s["cells"]}
drift = max(
    float(np.linalg.norm(ring_vectors(by_site[k["site"]])[:, None] - ring_vectors(k["ring"])[None], axis=2).min(axis=1).max())
    for k in cities["cells"])
moved = int(np.sum((order[np.array(s["found"])] != np.array(cities["found"])[data["picked"]]) & use[data["picked"]]))
bytes_equal = (OUT / "build.json").read_bytes() == (OUT / "build-2.json").read_bytes()
measured["repeat"] = {"sameBytes": bytes_equal, "shuffledCornerDrift": drift, "shuffledFindChanged": moved}
checks["repeat"] = bytes_equal and drift < 1e-9 and moved == 0

cap = 2 * math.pi * (1 - 0.8)
measured["contour"] = {k["name"]: k["d3Area"] / cap for k in data["contours"]}
checks["contour"] = all(abs(r - 1) < 0.01 for r in measured["contour"].values())

# Wrong inputs: each named check must reject them.
reversed_cells = [{**k, "ring": k["ring"][::-1]} for k in cities["cells"]]
bent = json.loads(json.dumps(cities["cells"]))
bent[0]["ring"][1][1] += 0.5
sv = SphericalVoronoi(city_vec)
bent_area = abs(area(bent[0]["ring"]) - float(sv.calculate_areas()[bent[0]["site"]]))
bent_corner = corner_error({bent[0]["site"]: bent[0]["ring"]}, sv)
lonlat, flat_sites = np.array(data["samples"]), np.array(cities["sites"], dtype=float)
planar = np.argmin(((lonlat[:, None] - flat_sites[None]) ** 2).sum(axis=2), axis=1)
measured["wrong"] = {
    "swappedCells": measured["swapped"]["cellWrong"], "swappedFind": measured["swapped"]["findWrong"],
    "reversedCells": score_cells(reversed_cells, samples, truth, use), "reversedPixels": measured["drawn"]["flat-reversed"]["wrong"],
    "bentCells": score_cells(bent, samples, truth, use), "bentAreaError": bent_area, "bentCornerError": bent_corner,
    "planarWrongShare": round(float(np.mean((planar != truth)[:100_000])), 4),
}
w = measured["wrong"]
rejected = {
    "swapped": w["swappedCells"] > 0 and w["swappedFind"] > 0, "reversed": w["reversedCells"] > 0 and w["reversedPixels"] > 0,
    "bent": w["bentCells"] > 0 and bent_area > 1e-9 and bent_corner > 1e-9,
}

TRAPS = [n for n in data["sets"] if n not in ("cities", "dense", "europe", "ireland", "shuffled", "swapped")]
def trap(r):
    return {"error": r["error"]} if "error" in r else {
        "sites": r["sites"], "cells": r["cells"], "cellsRight": r["cellWrong"] == 0, "d3FillsRight": r["d3FillWrong"] == 0, "findRight": r["findWrong"] == 0, "selfCheckPasses": r["selfCheck"]}


facts = {
    "checks": {k: bool(v) for k, v in checks.items()}, "wrongInputsRejected": {k: bool(v) for k, v in rejected.items()},
    "cities": {k: c[k] for k in ("sites", "cells", "cellWrong", "findWrong", "selfCheck")} | {"triangles": len(tri)},
    "awkwardSets": {n: trap(measured[n]) for n in TRAPS}, "traps": json.loads((OUT / "traps.json").read_text()),
}
(OUT / "measured.json").write_text(json.dumps(measured, indent=2) + "\n")
(OUT / "facts.json").write_text(json.dumps(facts, indent=2) + "\n")
for name, ok in facts["checks"].items():
    print(("pass " if ok else "KNOWN FAIL ") + name)
if not all(rejected.values()):
    raise SystemExit(f"a wrong input was accepted: {rejected}")
