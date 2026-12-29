"""Judge xyzrender's pictures with separate maths. Facts go to output/result.json, measurements to output/measured.json."""
import io
import json
import math
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from molecules import ATOMS, BONDS

OUT = Path("output")
SIZE, PADDING, PLACE = 800, 20, 0.051  # places are judged along x and y separately
JMOL = {"H": "FFFFFF", "N": "3050F8", "O": "FF0D0D", "F": "90E050", "Cl": "1FF01F", "Br": "A62929"}
RGB = {s: tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) for s, h in (JMOL | {"C": "AAAAAA"}).items()}
tool = json.loads((OUT / "tool.json").read_text())
measured, result = {"versions": tool["versions"], "chromium": (OUT / "chromium.txt").read_text()}, {}


# --- Our own camera: x right, y up, z towards the viewer. ---
def camera(atoms, tilt, turn, pivot):
    """Tilt about x, then turn about y, both anticlockwise seen from the tip of the axis."""
    a, b, placed = math.radians(tilt), math.radians(turn), []
    for _, x, y, z in atoms:
        x, y, z = x - pivot[0], y - pivot[1], z - pivot[2]
        y, z = y * math.cos(a) - z * math.sin(a), y * math.sin(a) + z * math.cos(a)
        placed.append((x * math.cos(b) + z * math.sin(b), y, -x * math.sin(b) + z * math.cos(b)))
    return np.array(placed)


def middle(atoms):
    return [sum(a[k] for a in atoms) / len(atoms) for k in (1, 2, 3)]


def on_canvas(placed, span, size=SIZE):
    scale = (size - 2 * PADDING) / span
    return np.column_stack([size / 2 + scale * placed[:, 0], size / 2 - scale * placed[:, 1]])


# --- Reading the SVG. ---
def circles(svg):
    return np.array([[float(v) for v in m] for m in re.findall(r'<circle cx="([-\d.]+)" cy="([-\d.]+)" r="([\d.]+)"', svg)])


def lines(svg):
    found = re.findall(r'<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"([^>]*)>', svg)
    return [(np.array([float(v) for v in m[:4]]).reshape(2, 2), "dasharray" in m[4], float(re.search(r'stroke-width="([\d.]+)"', m[4])[1])) for m in found]


def canvas(svg):
    return [float(v) for v in re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', svg).groups()]


def match(expected, drawn):
    """Each expected atom's nearest circle; the worst error along x or y, or infinity when two atoms share one."""
    distance = np.abs(expected[:, None] - drawn[None, :, :2]).max(axis=2)
    pick = distance.argmin(axis=1)
    return (float(distance.min(axis=1).max()) if len(set(pick)) == len(pick) == len(drawn) else math.inf), pick


# --- 1, 2: places, canvas, scale. 4: colours and depth. ---
def colour_errors(atoms, placed, xy, radius, bonds, pixels):
    """Wrong and tested counts for atom centres, and for places where two different elements overlap."""
    def nearer_cover(point, i, slack=0.0):
        return any(placed[k][2] > placed[i][2] and math.dist(point, xy[k]) < radius[k] + slack + 5 for k in range(len(atoms)) if k != i)

    def near_line(point):
        for ends, _, width in bonds:
            d = ends[1] - ends[0]
            t = np.clip(np.dot(point - ends[0], d) / max(np.dot(d, d), 1e-9), 0, 1)
            if np.linalg.norm(point - ends[0] - t * d) < width / 2 + 2:
                return True
        return False

    def shows(point, i):
        colour = pixels[int(point[1]), int(point[0])]
        return max(abs(int(c) - w) for c, w in zip(colour, RGB[atoms[i][0]])) <= 3

    centre, overlap = [0, 0], [0, 0]
    for i in range(len(atoms)):
        if not nearer_cover(xy[i], i) and not near_line(xy[i]):
            centre[1] += 1
            centre[0] += not shows(xy[i], i)
        for j in range(len(atoms)):
            gap = math.dist(xy[i], xy[j])
            if atoms[i][0] == atoms[j][0] or placed[i][2] <= placed[j][2] or gap >= radius[i] + radius[j]:
                continue
            # Points in the shared lens, kept clear of the near atom's outline, bond lines and any third atom.
            for u in np.linspace(-0.9, 0.9, 13):
                for v in np.linspace(-0.9, 0.9, 13):
                    point = xy[i] + radius[i] * np.array([u, v])
                    if math.dist(point, xy[i]) > radius[i] - 6 or math.dist(point, xy[j]) > radius[j] - 1:
                        continue
                    if near_line(point) or nearer_cover(point, i):
                        continue
                    overlap[1] += 1
                    overlap[0] += not shows(point, i)
    return np.array(centre), np.array(overlap)


def follow(name, change=None):
    """Compare all frames of one molecule with our camera; `change` spoils our side on purpose."""
    atoms, view = ATOMS[name], tool["view"][name]
    spoiled = [(s, x, y, -z) for s, x, y, z in atoms] if change == "mirrored" else atoms
    worst, canvases, radii, edge, centre, overlap = 0.0, set(), [], math.inf, np.zeros(2, int), np.zeros(2, int)
    for k in range(24):
        svg = (OUT / name / f"{k:02}.svg").read_text()
        turn = -k * tool["step"] if change == "reversed angle" else k * tool["step"]
        placed = camera(spoiled, tool["tilt"], turn, middle(spoiled))
        expected, drawn = on_canvas(placed, view["fixed_span"]), circles(svg)
        error, pick = match(expected, drawn)
        worst = max(worst, error)
        canvases.add(tuple(canvas(svg)))
        if change in (None, "reversed depth") and error < 1:
            order = -placed if change == "reversed depth" else placed
            radius = drawn[pick, 2]
            radii.append(radius)
            edge = min(edge, float(min(drawn[:, :2].min(axis=0).min() - drawn[:, 2].max(), SIZE - (drawn[:, :2].max(axis=0).max() + drawn[:, 2].max()))))
            pixels = np.asarray(Image.open(OUT / name / f"{k:02}.png").convert("RGB"))
            c, o = colour_errors(atoms, order, expected, radius, lines(svg), pixels)
            centre, overlap = centre + c, overlap + o
    return {"worst_px": worst, "canvases": sorted(canvases), "radius_change": float(np.ptp(radii, axis=0).max()) if radii else None,
            "edge_px": edge, "centres_wrong_of": centre.tolist(), "overlaps_wrong_of": overlap.tolist()}


result["turn"], measured["turn"] = {}, {}
for name in ("caffeine", "CHFClBr"):
    m = measured["turn"][name] = follow(name)
    result["turn"][name] = {
        "places": m["worst_px"] < PLACE, "canvas": m["canvases"], "radius_constant": m["radius_change"] == 0, "clear_of_edge": m["edge_px"] > 0,
        "centre_colours": m["centres_wrong_of"][0] == 0 and m["centres_wrong_of"][1] > 0,
        "nearer_atom_on_top": m["overlaps_wrong_of"][0] == 0 and m["overlaps_wrong_of"][1] > 0}
# The default look, hydrogens hidden, in the same fixed frame.
heavy = [k for k, a in enumerate(ATOMS["caffeine"]) if a[0] != "H"]
worst = max(match(on_canvas(camera(ATOMS["caffeine"], tool["tilt"], k * tool["step"], middle(ATOMS["caffeine"])), tool["view"]["caffeine"]["fixed_span"])[heavy],
                  circles((OUT / "turn" / f"{k:02}.svg").read_text()))[0] for k in range(24))
measured["turn"]["caffeine, default style"], result["turn"]["caffeine, default style"] = worst, {"places": worst < PLACE}
result["controls_pass"], measured["controls"] = {}, {}
for change in ("mirrored", "reversed angle", "reversed depth"):
    m = measured["controls"][change] = follow("CHFClBr", change)
    result["controls_pass"][change] = m["worst_px"] < PLACE and m["overlaps_wrong_of"][0] == 0 and m["centres_wrong_of"][0] == 0

# --- 3: the plain loop. Its frames, then the fixed ones with hydrogens hidden. ---
measured["loops"] = {}
for name in ("plain", "turn"):
    svgs = [(OUT / name / f"{k:02}.svg").read_text() for k in range(24)]
    radii = [circles(s)[:, 2].max() for s in svgs]
    measured["loops"][name] = {"canvases": len({tuple(canvas(s)) for s in svgs}), "widths": [min(canvas(s)[0] for s in svgs), max(canvas(s)[0] for s in svgs)],
                               "heights": [min(canvas(s)[1] for s in svgs), max(canvas(s)[1] for s in svgs)], "largest_over_smallest_radius": max(radii) / min(radii)}
result["canvas_and_scale_constant"] = {n: m["canvases"] == 1 and m["largest_over_smallest_radius"] == 1 for n, m in measured["loops"].items()}


# --- 5: bonds. ---
def read_bonds(svg, xy, angstrom):
    """Give each line to the pair of atoms it runs along and between, with the least length left over."""
    counts = {}
    for ends, dashed, _ in lines(svg):
        best = (math.inf, None)
        for i in range(len(xy)):
            for j in range(i + 1, len(xy)):
                d = xy[j] - xy[i]
                length = np.linalg.norm(d)
                along = [np.dot(e - xy[i], d) / length for e in ends]
                across = [(d[0] * (e - xy[i])[1] - d[1] * (e - xy[i])[0]) / length for e in ends]
                if min(along) > 0 and max(along) < length and abs(across[0] - across[1]) < 1 and abs(np.mean(across)) < 0.3 * angstrom:
                    best = min(best, (length - abs(along[1] - along[0]) + abs(np.mean(across)), (i + 1, j + 1)))
        solid, broken = counts.get(best[1], (0, 0))
        counts[best[1]] = (solid + (not dashed), broken + dashed)
    return counts


def expected_bonds(name):
    return {tuple(sorted((a, b))): (1, 1) if o == "a" else (o, 0) for a, b, o in BONDS[name]}


result["bonds"] = {}
for name, atoms in ATOMS.items():
    span = tool["bond_views"][name]["fixed_span"]
    xy = on_canvas(camera(atoms, -20, 15, middle(atoms)), span, 1600)
    got = read_bonds((OUT / "input" / f"bonds {name}.svg").read_text(), xy, 1560 / span)
    want = expected_bonds(name)
    result["bonds"][name] = "as listed" if got == want else {"extra or different": sorted(map(str, got.items() - want.items())), "missing": sorted(map(str, want.items() - got.items()))}

# --- 7, 8: command line, repeats, network. ---
result["command_line_frames_same"] = tool["cli_same"]
again = json.loads((OUT / "repeat.json").read_text())
result["second_process"] = {"svg_same": all(again[k][0] == v[0] for k, v in tool["hashes"].items()), "png_same": all(again[k][1] == v[1] for k, v in tool["hashes"].items())}
result["first_svg_ids_random"] = len(set(re.findall(r"x[0-9a-f]{32}", (OUT / "turn" / "00.svg").read_text() + (OUT / "turn" / "01.svg").read_text()))) == 2
result["python_sockets"] = tool["sockets"]

# --- 9: other renderers. ---
result["renderers_agree"], measured["renderers"] = {}, {}
for name in ("default", "blur", "labels", "vdw"):
    pictures = {r: np.asarray(Image.open(OUT / "input" / f"other {name} {r}.png").convert("RGB"), dtype=int) for r in ("resvg", "sharp", "chromium")}
    for other in ("sharp", "chromium"):
        off = np.abs(pictures["resvg"] - pictures[other]).max(axis=2)
        m = measured["renderers"][f"{name}, {other}"] = {"mean_percent": float(off.mean() / 2.55), "over_64_percent": float((off > 64).mean() * 100)}
        result["renderers_agree"][f"{name}, {other}"] = m["mean_percent"] < 1 and m["over_64_percent"] < 1

# --- 10: SDF. ---
pair = [(OUT / "input" / f"bonds from {kind}.svg").read_text() for kind in ("sdf", "xyz")]
span = tool["bond_views"]["benzene"]["fixed_span"]
xy = on_canvas(camera(ATOMS["benzene"], -20, 15, middle(ATOMS["benzene"])), span)
result["sdf"] = {"places": match(xy, circles(pair[0]))[0] < PLACE, "bonds": read_bonds(pair[0], xy, 760 / span) == expected_bonds("benzene"), "same_as_xyz": match(circles(pair[0])[:, :2], circles(pair[1]))[0] < 0.101}

# --- 11: traps. ---
result["traps"] = tool["traps"]
auto = circles((OUT / "input" / "auto.svg").read_text())
halo = np.array([a[1:] for a in ATOMS["CHFClBr"]])
fills = re.findall(r'<circle [^>]*fill="#(\w+)"', (OUT / "input" / "auto.svg").read_text())
order = [fills.index(f"{r:02x}{g:02x}{b:02x}") for r, g, b in (RGB[a[0]] for a in ATOMS["CHFClBr"])]
flat = (auto[order, :2] - auto[order, :2].mean(axis=0)) * [1, -1]
rows, *_ = np.linalg.lstsq(halo - halo.mean(axis=0), flat, rcond=None)
towards = (halo - halo.mean(axis=0)) @ np.cross(rows[:, 0], rows[:, 1])
original, turned = (circles((OUT / "input" / f"auto {kind}.svg").read_text()) for kind in ("original", "turned"))
box = canvas((OUT / "input" / "auto original.svg").read_text())
flips = [np.column_stack([box[0] - turned[:, 0] if fx else turned[:, 0], box[1] - turned[:, 1] if fy else turned[:, 1]]) for fx in (0, 1) for fy in (0, 1)]
result["auto_orientation"] = {
    "changes_the_view": match(on_canvas(camera(ATOMS["CHFClBr"], 0, 0, middle(ATOMS["CHFClBr"])), 5), auto)[0] > 1,
    "keeps_handedness": sorted(range(5), key=lambda i: towards[i]) == sorted(range(5), key=lambda i: order[i]),
    "coordinates_turned_by_40": "same view" if match(flips[0], original)[0] < 0.2 else "same view after a half turn" if min(match(f, original)[0] for f in flips[1:]) < 0.2 else "another view",
    "overrides_the_view_in_a_fixed_canvas": match(on_canvas(camera(ATOMS["caffeine"], 0, 0, middle(ATOMS["caffeine"])), tool["view"]["caffeine"]["fixed_span"]), circles((OUT / "input" / "fixed with auto.svg").read_text()))[0] > 1}
default, small = (OUT / "turn" / "00.svg").read_text(), circles((OUT / "input" / "small span.svg").read_text())
result["hydrogens"] = {"caffeine_atoms": 24, "drawn_by_default": len(circles(default))}
result["span_too_small"] = {"atoms_outside_canvas": int(((small[:, :2] < 0) | (small[:, :2] > SIZE)).any(axis=1).sum()), "warned": tool["small_span_warned"]}
result["animation_output"] = tool["animation"]
result["png_from_canvas_800"] = list(Image.open(OUT / "input" / "still.png").size)
clear = np.asarray(Image.open(OUT / "input" / "clear.png").convert("RGBA"))[:, :, 3]
ring_atom = on_canvas(camera(ATOMS["caffeine"], 0, 0, middle(ATOMS["caffeine"])), tool["view"]["caffeine"]["fixed_span"])[4]
result["transparent"] = {"corner_alpha": int(clear[0, 0]), "atom_alpha": int(clear[int(ring_atom[1]), int(ring_atom[0])])}
strokes = [[int(h, 16) for h in re.findall(r'<circle [^>]*stroke="#(\w\w)', (OUT / "turn" / f"{k:02}.svg").read_text())] for k in range(24)]
measured["darkest_and_lightest_outline_by_frame"] = [[min(s), max(s)] for s in strokes]

(OUT / "result.json").write_text(json.dumps(result, indent=2, default=lambda v: v.item()) + "\n")
(OUT / "measured.json").write_text(json.dumps(measured, indent=2, default=lambda v: v.item()) + "\n")


# --- Contact sheet. ---
def tile(source, label):
    if source.endswith(".svg"):
        from resvg_py import svg_to_bytes
        svg = (OUT / source).read_text()
        w, h = canvas(svg)
        k = 300 / max(w, h)
        picture = Image.open(io.BytesIO(svg_to_bytes(svg_string=svg, width=round(w * k), height=round(h * k)))).convert("RGB")
    else:
        picture = Image.open(OUT / source).convert("RGB")
        picture.thumbnail((300, 300))
    out = Image.new("RGB", (310, 335), "#dddddd")
    out.paste(picture, (5 + (300 - picture.width) // 2, 5 + (300 - picture.height) // 2))
    ImageDraw.Draw(out).text((8, 312), label, fill="black", font_size=15)
    return out


tiles = [(f"turn/{k:02}.svg", f"fixed canvas, y {k * 15}") for k in (0, 2, 4, 6, 8, 10)]
tiles += [(f"plain/{k:02}.svg", f"plain loop, y {k * 15}") for k in (0, 2, 4, 6, 8, 10)]
tiles += [(f"CHFClBr/{k:02}.png", f"CHFClBr flat, y {k * 15}") for k in (0, 6, 12)] + [(f"input/style {s}.svg", f"style {s}") for s in ("tube", "vdw", "skeletal")]
tiles += [("input/bonds benzene.svg", "benzene, right"), ("input/no bonds.svg", "bohr read as angstrom"), ("input/wrong bonds.svg", "benzene without H"),
          ("input/small span.svg", "span too small"), ("input/other blur chromium.png", "blur, Chromium"), ("input/other labels chromium.png", "labels, Chromium")]
sheet = Image.new("RGB", (6 * 310, 4 * 335))
for n, (source, label) in enumerate(tiles):
    sheet.paste(tile(source, label), (n % 6 * 310, n // 6 * 335))
sheet.save(OUT / "contact.png")
