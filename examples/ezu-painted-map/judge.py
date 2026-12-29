"""Compare ezu's pictures with coordinates projected here. Usage: judge.py WORK_DIR FACTS.json"""
import json, math, sys

import numpy as np
from fontTools.ttLib import TTFont
from PIL import Image, ImageChops, ImageDraw

from geo import RADIUS, ROUTE, TOWNS, land_rings, mercator

work, facts_path = sys.argv[1], sys.argv[2]
rings = [r for r in land_rings(f"{work}/land.json") if max(p[1] for p in r[0]) > 45 and max(p[0] for p in r[0]) > -30 and min(p[0] for p in r[0]) < 10]
COAST, NEAR, SHIFT, FONT_PX = 14, 4, 4, 26


def read(name):
    return Image.open(f"{work}/{name}.png").convert("RGB")


def plate_view(lon=-7.6, lat=53.4, size=(1920, 1080), scale=1_750_000, dpi=96):
    """Print scale holds on the ground at the centre latitude, so Mercator metres are ground metres / cos(lat)."""
    step = scale * 0.0254 / dpi / math.cos(math.radians(lat))
    cx, cy = mercator(lon, lat)
    return size, lambda lon, lat: ((mercator(lon, lat)[0] - cx) / step + size[0] / 2, (cy - mercator(lon, lat)[1]) / step + size[1] / 2)


def mosaic_view(box=(-10.7, 51.3, -5.3, 55.5), zoom=7, tile=512):
    half = math.pi * RADIUS
    unit = lambda lon, lat: tuple(v / (2 * half) * 2**zoom for v in (mercator(lon, lat)[0] + half, half - mercator(lon, lat)[1]))
    x0, y0 = map(math.floor, unit(box[0], box[3]))
    x1, y1 = map(math.floor, unit(box[2], box[1]))
    return ((x1 - x0 + 1) * tile, (y1 - y0 + 1) * tile), lambda lon, lat: ((unit(lon, lat)[0] - x0) * tile, (unit(lon, lat)[1] - y0) * tile)


def true_land(size, project):
    mask = Image.new("L", size, 0)
    draw = ImageDraw.Draw(mask)
    for outer, *holes in rings:
        draw.polygon([project(*p) for p in outer], fill=255)
        for hole in holes:
            draw.polygon([project(*p) for p in hole], fill=0)
    return np.asarray(mask) > 0


def is_sea(name):
    px = np.asarray(read(name)).astype(int)
    return px[..., 2] > px[..., 0]


def land_nearby(land, k):
    """How many of the k x k pixels around each pixel are land, by summed-area table."""
    padded = np.pad(np.pad(land, k // 2, mode="edge").astype(np.int32), ((1, 0), (1, 0)))
    table = padded.cumsum(0).cumsum(1)
    return table[k:, k:] - table[:-k, k:] - table[k:, :-k] + table[:-k, :-k]


def land_sea(sea, land):
    k = 2 * COAST + 1
    count = land_nearby(land, k)
    inland, offshore = count == k * k, count == 0
    right = (inland & ~sea).sum() + (offshore & sea).sum()
    return float(right / (inland.sum() + offshore.sum()))


def best_shift(sea, land):
    score, s = {}, SHIFT
    inner = sea[s:-s, s:-s]
    for dy in range(-s, s + 1):
        for dx in range(-s, s + 1):
            moved = land[s - dy:land.shape[0] - s - dy, s - dx:land.shape[1] - s - dx]
            score[dx, dy] = int((moved == inner).sum())  # land painted as sea, or sea as land
    return min(score, key=score.get)


def changed(full, without):
    return np.asarray(ImageChops.difference(read(full), read(without))).max(axis=2)


def town_errors(diff, view):
    errors = {}
    for name, place in TOWNS.items():
        x, y = view[1](*place)
        x0, y0 = int(x) - 12, int(y) - 12
        w = diff[y0:y0 + 25, x0:x0 + 25].astype(float)
        if not w.sum():
            errors[name] = None
            continue
        ys, xs = np.mgrid[y0:y0 + w.shape[0], x0:x0 + w.shape[1]] + 0.5
        errors[name] = round(math.hypot((xs * w).sum() / w.sum() - x, (ys * w).sum() / w.sum() - y), 3)
    return errors


def route_error(diff, view):
    pts = [view[1](*p) for p in ROUTE]
    dots = [view[1](*t) for t in TOWNS.values()]
    covered = lambda p: any(math.dist(p, t) < 8 for t in dots)  # the dots are painted over the route
    line = np.array([[ax + (bx - ax) * t, ay + (by - ay) * t] for (ax, ay), (bx, by) in zip(pts, pts[1:]) for t in np.linspace(0, 1, 600)])
    line = np.array([p for p in line if not covered(p)])
    ys, xs = np.nonzero(diff > 12)
    ink = np.stack([xs, ys], 1) + 0.5
    ink = np.array([p for p in ink if not covered(p)])
    if not len(ink):
        return None, None
    far = lambda a, b: max(float(np.sqrt(((c[:, None] - b[None]) ** 2).sum(2).min(1)).max()) for c in np.array_split(a, len(a) // 500 + 1))
    return round(far(ink, line), 2), round(far(line, ink), 2)


def label_errors(diff, view):
    """Ink width of each label against advances minus side bearings (plus kerning, which is ignored)."""
    font = TTFont(f"{work}/inter.ttf")
    cmap, hmtx, glyf, em = font.getBestCmap(), font["hmtx"], font["glyf"], font["head"].unitsPerEm
    out = {}
    for name, place in TOWNS.items():
        glyphs = [cmap[ord(c)] for c in name]
        last = glyphs[-1]
        width = (sum(hmtx[g][0] for g in glyphs) - hmtx[glyphs[0]][1] - (hmtx[last][0] - glyf[last].xMax)) * FONT_PX / em
        x, y = view[1](*place)
        window = diff[int(y) - 24:int(y) + 24, int(x) - 160:int(x) + 160] > 40
        cols = np.nonzero(window.any(0))[0]
        out[name] = round(float(cols[-1] - cols[0] + 1 - width), 1) if len(cols) else None
    return out


def seam_ratios(name, tile=512):
    px = np.asarray(read(name)).astype(float)
    worst = []
    for axis in (0, 1):
        step = np.abs(np.diff(px, axis=axis)).mean(axis=(1 - axis, 2))
        for edge in range(tile, px.shape[axis], tile):
            near = np.r_[step[edge - 13:edge - 1], step[edge:edge + 12]]
            worst.append(round(float(step[edge - 1] / np.median(near)), 3))
    return worst


def within(values, limit):
    return all(v is not None and v <= limit for v in values)


measured, checks = {}, {}
views = {"plate": plate_view(), "mosaic": mosaic_view()}
for name, view in views.items():
    sea, land = is_sea(name), true_land(*view)
    town = town_errors(changed(name, f"{name}-no-towns"), view)
    route = route_error(changed(name, f"{name}-no-route"), view)
    label = label_errors(changed(name, f"{name}-no-labels"), view)
    measured[name] = m = {
        "size": list(read(name).size), "land_sea": land_sea(sea, land), "shift": best_shift(sea, land),
        "town_error_px": town, "route_error_px": route, "label_width_error_px": label,
        "sea_share": [round(float(sea.mean()), 4), round(1 - float(land.mean()), 4)],
    }
    checks |= {
        f"{name}_size": tuple(m["size"]) == view[0],
        f"{name}_land_sea": m["land_sea"] >= 0.999,
        f"{name}_offset": max(map(abs, m["shift"])) <= 1,
        f"{name}_towns": within(town.values(), 1),
        f"{name}_route": within(route, NEAR),
        f"{name}_labels": all(v is not None and abs(v) <= 3 for v in label.values()),
    }
measured["seams"] = seam_ratios("mosaic")
measured["seams_no_buffer"] = seam_ratios("mosaic-no-buffer")
measured["seams_default_tippecanoe_buffer"] = seam_ratios("mosaic-buffer-80")
checks["mosaic_seams"] = max(measured["seams"]) <= 1.25

wrong = plate_view(lon=-7.55)
measured["wrong_centre"] = {"shift": best_shift(is_sea("plate"), true_land(*wrong)), "towns": town_errors(changed("plate", "plate-no-towns"), wrong)}
measured["misspelt_water"] = {"land_sea": land_sea(is_sea("misspelt-layer"), true_land(*views["plate"]))}
controls = {
    "wrong_centre_fails_offset": max(map(abs, measured["wrong_centre"]["shift"])) > 1,
    "wrong_centre_fails_towns": not within(measured["wrong_centre"]["towns"].values(), 1),
    "misspelt_water_fails_land_sea": measured["misspelt_water"]["land_sea"] < 0.999,
    "no_buffer_fails_seams": max(measured["seams_no_buffer"]) > 1.25,
}
json.dump(measured, open(f"{work}/measured.json", "w"), indent=1)
json.dump({"plate": measured["plate"]["size"], "mosaic": measured["mosaic"]["size"], "checks": checks, "wrong_inputs": controls}, open(facts_path, "w"), indent=1)
print(json.dumps(measured, indent=1))
