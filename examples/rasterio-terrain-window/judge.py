"""Decide, without Rasterio: formulas, numpy, tifffile, pyproj and Pillow."""

import json
import sys
from pathlib import Path

import numpy as np
import tifffile
from PIL import Image
from pyproj import Transformer

import field

root = Path(sys.argv[1])
D = np.load(root / "a" / "arrays.npz")
report = json.loads((root / "a" / "facts.json").read_text())
facts, traps = report["facts"], report["traps"]
G, F = field.GRID, field.FRAME
SHAPE = (G["height"], G["width"])
to_utm = Transformer.from_crs(4326, 32629, always_xy=True)
to_lonlat = Transformer.from_crs(32629, 4326, always_xy=True)
checks, seen, local = {}, {}, {}


def same(a, b):
    return a.shape == b.shape and a.dtype == b.dtype and np.array_equal(a, b, equal_nan=a.dtype.kind == "f")


def near(a, b, limit):
    return bool(np.shape(a) == np.shape(b) and np.nanmax(np.abs(np.asarray(a) - np.asarray(b))) <= limit)


def bilinear(grid, row, col):
    """Row and column are cell centres; positions past the outer centres use the outer cells."""
    row, col = np.clip(row, 0, grid.shape[0] - 1), np.clip(col, 0, grid.shape[1] - 1)
    r, c = np.minimum(row.astype(int), grid.shape[0] - 2), np.minimum(col.astype(int), grid.shape[1] - 2)
    dr, dc = row - r, col - c
    top = grid[r, c] * (1 - dc) + grid[r, c + 1] * dc
    return top * (1 - dr) + (grid[r + 1, c] * (1 - dc) + grid[r + 1, c + 1] * dc) * dr


def blocks(grid, size):
    h, w = grid.shape
    return grid.reshape(h // size, size, w // size, size).swapaxes(1, 2).reshape(h // size, w // size, size * size)


# 1. bands
wrong = {}
for key in D.files:
    if not key.startswith("read/"):
        continue
    name = key.split("/")[1]
    if name.startswith("three"):
        want = np.stack([field.cells(*SHAPE, band=b, dtype="uint16") for b in (1, 2, 3)])
    else:
        kind = name.removeprefix("band-")
        want = field.cells(*SHAPE, dtype=kind if kind[-1].isdigit() else "float32" if "float" in kind else "int16")[None]
    wrong[name] = int((D[key] != want).sum()) if D[key].shape == want.shape and D[key].dtype == want.dtype else -1
control_sample = wrong.pop("control-sample")
checks["bands"] = len(wrong) == 11 and not any(wrong.values())
seen["bandFiles"] = len(wrong)

# 2. windows
base = field.cells(*SHAPE)
ok = same(D["window/blocks"], base) and facts["blocks"] == 6 and near(facts["fromBounds"], [20, 10, 20, 20], 1e-9)
for i, (col, row, w, h) in enumerate(report["windows"]):
    ok &= same(D[f"window/{i}"], base[row : row + h, col : col + w])
    ok &= near(facts[f"window/{i}/origin"], [G["left"] + col * G["cell"], G["top"] - row * G["cell"]], 1e-9)
checks["windows"] = bool(ok)

# 3. placement: column 33, row 7
corner = [G["left"] + 33 * G["cell"], G["top"] - 7 * G["cell"]]
centre = [corner[0] + G["cell"] / 2, corner[1] - G["cell"] / 2]
checks["placement"] = all(
    near(p["corner"], corner, 1e-9) and near(p["centre"], centre, 1e-9) and p["index"] == [7, 33] and p["sample"] == base[7, 33]
    and near(p["bounds"], [G["left"], G["top"] - G["height"] * G["cell"], G["left"] + G["width"] * G["cell"], G["top"]], 1e-9)
    for p in (facts[f"place/{n}"] for n in ("band-int16", "place-tiepoint", "place-point"))
)

# 4. nodata
gone = field.hole(*SHAPE)
checks["nodata"] = all(np.array_equal(D[f"hidden/nodata-{n}"], gone) for n in ("int16", "nan", "fraction"))
seen["nodataCells"] = int(gone.sum())

# 5. decimated and enlarged
flat = field.cells(*SHAPE, dtype="float32").astype(float)
holed = blocks(np.where(gone, np.nan, flat), 3)
some = ~np.isnan(holed).all(-1)
means = np.full(some.shape, np.nan)
means[some] = np.nanmean(holed[some], axis=-1)
lon = G["left"] + (np.arange(G["width"]) + 0.5) * G["cell"]
lat = G["top"] - (np.arange(G["height"]) + 0.5) * G["cell"]
lon, lat = np.meshgrid(lon, lat)
curve = field.curved(lon, lat)
row, col = np.meshgrid((np.arange(189) + 0.5) / 3 - 0.5, (np.arange(297) + 0.5) / 3 - 0.5, indexing="ij")
parts = {
    "average": near(D["average"], blocks(flat, 3).mean(-1), 1e-3),
    "averageSkipsNodata": np.array_equal(np.isnan(D["averageNodata"]), ~some) and near(D["averageNodata"], means, 1e-3),
    "bilinear": near(D["bilinearCurved"], bilinear(curve, row, col), 1e-6) and near(D["bilinear"], bilinear(lon, row, col), 1e-6),
}
checks["decimated"], seen["decimated"] = all(parts.values()), parts


# 6. reproject
def kruger(x, y):
    """UTM 29N to degrees by Kruger's series, so that pyproj is not the only witness."""
    f = 1 / 298.257223563
    n = f / (2 - f)
    radius = 6378137 / (1 + n) * (1 + n**2 / 4 + n**4 / 64) * 0.9996
    beta = (n / 2 - 2 * n**2 / 3 + 37 * n**3 / 96, n**2 / 48 + n**3 / 15, 17 * n**3 / 480)
    delta = (2 * n - 2 * n**2 / 3 - 2 * n**3, 7 * n**2 / 3 - 8 * n**3 / 5, 56 * n**3 / 15)
    xi, eta = y / radius, (x - 500_000) / radius
    a = xi - sum(b * np.sin(2 * j * xi) * np.cosh(2 * j * eta) for j, b in enumerate(beta, 1))
    b = eta - sum(b * np.cos(2 * j * xi) * np.sinh(2 * j * eta) for j, b in enumerate(beta, 1))
    chi = np.arcsin(np.sin(a) / np.cosh(b))
    phi = chi + sum(d * np.sin(2 * j * chi) for j, d in enumerate(delta, 1))
    return -9 + np.degrees(np.arctan2(np.sinh(b), np.cos(a))), np.degrees(phi)


x, y = np.meshgrid(480_000 + (np.arange(200) + 0.5) * 1100, 5_960_000 - (np.arange(170) + 0.5) * 1100)
true_lon, true_lat = to_lonlat.transform(x, y)
own_lon, own_lat = kruger(x, y)
local["pyprojMinusKrugerDegrees"] = float(max(np.abs(true_lon - own_lon).max(), np.abs(true_lat - own_lat).max()))
src_col, src_row = (true_lon - G["left"]) / G["cell"] - 0.5, (G["top"] - true_lat) / G["cell"] - 0.5


def misplaced(warped):
    """Largest distance, in source cells, between where a cell came from and where it should have."""
    return float(np.hypot((warped[0] - true_lon) / G["cell"], (warped[1] - true_lat) / G["cell"]).max())


local["misplacedCells"] = {k: misplaced(D[f"warp/{k}"]) for k in ("default", "exact", "control-shift")}
pick_r, pick_c = np.rint(src_row).astype(int), np.rint(src_col).astype(int)
clear = (np.abs(np.abs(src_row - pick_r) - 0.5) > 1e-6) & (np.abs(np.abs(src_col - pick_c) - 0.5) > 1e-6)
parts = {
    "twoWitnessesAgree": local["pyprojMinusKrugerDegrees"] < 1e-8,
    "defaultWithinTolerance": local["misplacedCells"]["default"] <= 0.125,
    "exactWithinThousandth": local["misplacedCells"]["exact"] <= 0.001,
    "nearestPicksTheSameCell": bool((D["warp/nearest"][2] == curve[pick_r, pick_c])[clear].all()),
    "bilinearCurve": near(D["warp/exact"][2], bilinear(curve, src_row, src_col), 0.01),
}
local["bilinearCurveError"] = float(np.abs(D["warp/exact"][2] - bilinear(curve, src_row, src_col)).max())
checks["reproject"], seen["reproject"] = all(parts.values()), parts

# 7. coordinates
want = to_utm.transform([-9.0, -8.2, -6.4], [53.0, 52.1, 53.9])
bounds = to_utm.transform_bounds(-9.5, 52.0, -6.0, 54.0, densify_pts=21)
checks["coordinates"] = near(facts["transform"], want, 1e-3) and near(facts["transformBounds"], bounds, 1e-3)

# 8. mask by a shape
corners = [((px - G["left"]) / G["cell"], (G["top"] - py) / G["cell"]) for px, py in field.SHAPE]
edges = list(zip(corners, corners[1:] + corners[:1], strict=True))


def inside(px, py):
    hit = np.zeros(np.shape(px), bool)
    for (x0, y0), (x1, y1) in edges:
        hit ^= ((y0 > py) != (y1 > py)) & (px < (x1 - x0) * (py - y0) / (y1 - y0) + x0)
    return hit


def crosses(px, py):
    """Does any edge pass through the cell whose top-left corner is px, py?"""
    for (x0, y0), (x1, y1) in edges:
        enter, leave = 0.0, 1.0
        for start, step, low in ((x0, x1 - x0, px), (y0, y1 - y0, py)):
            a, b = (low - start) / step, (low + 1 - start) / step
            enter, leave = max(enter, min(a, b)), min(leave, max(a, b))
        if enter < leave:
            return True
    return False


r, c = np.mgrid[0 : SHAPE[0], 0 : SHAPE[1]]
within = inside(c + 0.5, r + 0.5)
overlaps = within | np.array([[crosses(j, i) for j in range(SHAPE[1])] for i in range(SHAPE[0])])
top, left = (int(np.nonzero(overlaps.any(a))[0][0]) for a in (1, 0))
bottom, right = (int(np.nonzero(overlaps.any(a))[0][-1]) + 1 for a in (1, 0))
masked = np.where(within, base, -32768).astype("int16")
parts = {
    "centreRule": same(D["mask/centre"], masked),
    "touchedRule": same(D["mask/touched"], np.where(overlaps, base, -32768).astype("int16")),
    "crop": same(D["mask/crop"], masked[top:bottom, left:right]) and near(facts["cropOrigin"], [G["left"] + left * G["cell"], G["top"] - top * G["cell"]], 1e-9),
}
checks["shapeMask"] = all(parts.values())
seen["shapeMask"] = {**parts, "cellsByCentre": int(within.sum()), "cellsTouched": int(overlaps.sum()), "touchedDiffers": int(((D["mask/touched"] != -32768) != overlaps).sum())}

# 9. write
parts = {}
for dtype, nodata in (("uint8", 255), ("int16", -9999), ("int32", -2147483648), ("float32", np.float32(-9999.9)), ("float64", np.nan)):
    with tifffile.TiffFile(root / "a" / f"written-{dtype}.tif") as tif:
        page = tif.pages[0]
        samples = tif.asarray()
        samples = samples if samples.shape[0] == 2 else np.moveaxis(samples, -1, 0)
        geo, text = tif.geotiff_metadata, page.tags[42112].value
        parts[dtype] = bool(
            same(samples, np.stack([field.cells(*SHAPE, band=b, dtype=dtype) for b in (1, 2)]))
            and np.array_equal(np.dtype(dtype).type(float(page.tags[42113].value)), np.dtype(dtype).type(nodata), equal_nan=dtype == "float64")
            and int(geo["ProjectedCSTypeGeoKey"]) == 32629
            and near(geo["ModelTiepoint"], [0, 0, 0, 500_000, 5_900_000, 0], 0)
            and near(geo["ModelPixelScale"][:2], [30, 30], 0)
            and all(word in text for word in ('name="PROJECT">terrain test<', 'role="description">height<', 'role="description">slope<'))
        )
checks["write"], seen["write"] = all(parts.values()), parts

# 10. overviews
tall = field.cells(64, 96, dtype="float32").astype(float)
checks["overviews"] = near(D["overview/0"], blocks(tall, 2).mean(-1), 1e-3) and near(D["overview/1"], blocks(tall, 4).mean(-1), 1e-3)

# 11. repeat
B = np.load(root / "b" / "arrays.npz")
parts = {
    "secondOfflineProcessSame": sorted(D.files) == sorted(B.files) and all(same(D[k], B[k]) for k in D.files),
    "fourThreadsSame": same(D["warp/exact"], D["warp/threads"]),
}
checks["repeat"], seen["repeat"] = all(parts.values()), parts


# 12. still
def caps(path):
    """Distance in pixels from each peak to the centre of the white patch around it."""
    white = (np.asarray(Image.open(path).convert("RGB")) == 255).all(-1)
    yy, xx = np.mgrid[0 : white.shape[0], 0 : white.shape[1]] + 0.5
    away = []
    for peak_lon, peak_lat, _ in field.PEAKS:
        px, py = to_utm.transform(peak_lon, peak_lat)
        px, py = (px - F["left"]) / F["cell"], (F["top"] - py) / F["cell"]
        patch = white & (np.hypot(xx - px, yy - py) < 90)
        away.append(float(np.hypot(xx[patch].mean() - px, yy[patch].mean() - py)) if patch.any() else None)
    return white.shape, away


size, away = caps(root / "stills" / "relief-plain.png")
_, flipped = caps(root / "stills" / "control-upside-down.png")
local["peakErrorPixels"] = away
seen["peaksInPlace"] = sum(d is not None and d <= 1.5 for d in away)
checks["still"] = size == (720, 1280) and seen["peaksInPlace"] == 5
px, py = np.meshgrid(F["left"] + (np.arange(1280) + 0.5) * F["cell"], F["top"] - (np.arange(720) + 0.5) * F["cell"])
truth = field.ground(*to_lonlat.transform(px, py))
both = ~np.isnan(D["dem"])
local["frameHeightErrorMetres"] = float(np.abs(D["dem"] - truth)[both].max())
local["seaDrawnAsLand"] = int((both & (truth < 0)).sum())
local["landDrawnAsSea"] = int((~both & (truth >= 0)).sum())
local["lowestHeightInFrame"] = float(D["dem"][both].min())

# Traps that need arithmetic
cols, rows = np.array([1, 4, 7]), np.array([1, 4, 7])
traps["decimated read, default kernel: cells equal to the middle cell of each 3x3 block, of 693"] = int((D["trap/defaultKernel"] == flat[1::3, 1::3]).sum())
undeclared = D["trap/undeclared"]
near_hole = gone.reshape(21, 3, 33, 3).any((1, 3))
traps["nodata not declared, average: block means dragged below every real height"] = int((undeclared < base[~gone].min()).sum())
traps["nodata not declared, average: blocks touching the hole"] = int(near_hole.sum())
over = D["trap/nearestOverOverview"]
traps["half-size nearest read of a file with averaged overviews: cells equal to the overview, cells equal to any base cell"] = [int((over == D["overview/0"]).sum()), int(np.isin(over, tall).sum())]
for key in ("loose", "whole"):
    got, t = D[f"fraction/{key}"], facts[f"fraction/{key}"]
    ex = t[2] + (np.arange(got.shape[2]) + 0.5) * t[0]
    ey = t[5] + (np.arange(got.shape[1]) + 0.5) * t[4]
    off = max(np.abs(got[0] - ex).max() / G["cell"], np.abs(got[1] - ey[:, None]).max() / G["cell"])
    traps[f"window from uneven bounds, {key}: cells between window_transform and the data"] = round(float(off), 3)
checks["workarounds"] = traps["window from uneven bounds, whole: cells between window_transform and the data"] < 1e-6

environment = dict(line.split("=", 1) for line in (root / "environment.txt").read_text().splitlines())
controls = {
    "changedSample": control_sample == 1,
    "movedByHalfACell": local["misplacedCells"]["control-shift"] > 0.125,
    "upsideDown": sum(d is not None and d <= 1.5 for d in flipped) < 5,
}
local["upsideDownPeakErrorPixels"] = flipped
summary = {
    "rasterio": report["versions"]["rasterio"],
    "checks": checks,
    "failed": [k for k, v in checks.items() if not v],
    "controlsCaught": controls,
    "observed": seen,
    "position of 9 W, 53 N by environment": environment,
    "traps": traps,
}
(root / "summary.json").write_text(json.dumps(summary, indent=2) + "\n")
(root / "measured.json").write_text(json.dumps({"versions": report["versions"], **local}, indent=2) + "\n")
if not all(controls.values()):
    sys.exit(f"a wrong-input control was not caught: {controls}")
