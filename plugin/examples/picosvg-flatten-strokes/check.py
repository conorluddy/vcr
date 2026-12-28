"""Check picosvg's flattened output with a separate XML parser, a separate rasteriser and closed area formulas."""
import io
import json
import math
import re
import sys
import xml.etree.ElementTree as ElementTree
from importlib.metadata import version
from pathlib import Path

import numpy as np
import resvg_py
from fontTools.pens.areaPen import AreaPen
from fontTools.svgLib.path import parse_path
from picosvg.svg import SVG
from PIL import Image, ImageDraw

EDGE_LIMIT, FLAT_LIMIT = 64, 2
ALLOWED_TAGS = {"svg", "defs", "linearGradient", "radialGradient", "stop", "g", "path"}
BANNED = re.compile(r"^(stroke.*|clip-path|transform|href|style|mask|filter|marker.*|x|y|points)$")


def wrap(body, size=200, root=""):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" {root}>{body}</svg>'


def local(name):
    return name.rsplit("}", 1)[-1]


def paths(svg):
    return [el.get("d") for el in ElementTree.fromstring(svg).iter() if local(el.tag) == "path"]


def problems(svg):
    """Everything in the file that is not a plain absolute filled path."""
    found = set()
    for el in ElementTree.fromstring(svg).iter():
        tag = local(el.tag)
        if tag not in ALLOWED_TAGS:
            found.add(f"<{tag}>")
        found |= {f"{tag}@{local(a)}" for a in el.attrib if BANNED.match(local(a))}
        if tag == "path" and re.search(r"[a-df-z]", el.get("d")):  # e is an exponent
            found.add("relative command")
    return sorted(found)


def commands(d):
    return "".join(re.findall(r"[A-DF-Za-df-z]", d))


def raster(svg, width, height=None):
    png = resvg_py.svg_to_bytes(svg_string=svg, width=width, height=height or width, background="#ffffff")
    return np.asarray(Image.open(io.BytesIO(bytes(png))).convert("RGB")).astype(int)


def compare(before, after):
    """Largest channel difference away from edges and on them."""
    difference = np.abs(before - after).max(axis=2)
    padded = np.pad(before, ((1, 1), (1, 1), (0, 0)), mode="edge")
    windows = np.lib.stride_tricks.sliding_window_view(padded, (3, 3), axis=(0, 1))
    edge = (windows.max(axis=(3, 4)) - windows.min(axis=(3, 4))).max(axis=2) > 8
    flat_max = int(difference[~edge].max(initial=0))
    edge_max = int(difference[edge].max(initial=0))
    return {"off_edge_max": flat_max, "edge_max": edge_max, "mean": round(float(difference.mean()), 4),
            "changed_share": round(float((difference > EDGE_LIMIT).mean()), 4),
            "same": flat_max <= FLAT_LIMIT and edge_max <= EDGE_LIMIT}


def flatten(svg, ndigits=3):
    return SVG.fromstring(svg).topicosvg(ndigits=ndigits).tostring()


def area(svg):
    pen = AreaPen()
    for d in paths(svg):
        parse_path(d, pen)
    return abs(pen.value)


measured = {}
installed = {name: version(name) for name in ("picosvg", "skia-pathops")}

# 1 and 2: structure and picture of the artwork flattened by the CLI
source = Path("artwork.svg").read_text()
flat = Path("output/flat.svg").read_text()
before, after = raster(source, 1280, 960), raster(flat, 1280, 960)
measured["artwork"] = compare(before, after)
thinner = source.replace('stroke-width="20" stroke-linejoin="miter"', 'stroke-width="18" stroke-linejoin="miter"')
assert thinner != source
measured["control_thinner_stroke"] = compare(before, raster(flatten(thinner), 1280, 960))
measured["source_problems"] = problems(source)

# 3: areas
line = lambda extra: f'<path d="M20 100H180" fill="none" stroke="#000" stroke-width="40" {extra}/>'
corner = lambda join: f'<path d="M50 150V50H150" fill="none" stroke="#000" stroke-width="20" stroke-linejoin="{join}"/>'
ring = '<circle cx="100" cy="100" r="60" fill="none" stroke="#000" stroke-width="20" {}/>'
ring_area = math.pi * (70**2 - 50**2)
formulas = {
    "butt_line": (line(""), 160 * 40),
    "square_line": (line('stroke-linecap="square"'), 200 * 40),
    "round_line": (line('stroke-linecap="round"'), 160 * 40 + math.pi * 20**2),
    "mitre_corner": (corner("miter"), 2 * 100 * 20),
    "bevel_corner": (corner("bevel"), 2 * 100 * 20 - 10 * 10 / 2),
    "round_corner": (corner("round"), 2 * 100 * 20 - 10 * 10 + math.pi * 10**2 / 4),
    "ring": (ring.format(""), ring_area),
    "ring_scaled_1_by_half": (ring.format('transform="scale(1 0.5)"'), ring_area / 2),
    "dashes_seven_of_20": ('<path d="M0 50H200" stroke="#000" stroke-width="10" stroke-dasharray="20 10"/>', 7 * 20 * 10),
    "clipped_half_disc": ('<defs><clipPath id="c"><rect width="100" height="200"/></clipPath></defs>'
                          '<circle cx="100" cy="100" r="60" clip-path="url(#c)"/>', math.pi * 60**2 / 2),
}
within = lambda value, expected: abs(value / expected - 1) < 0.005
areas = {}
for name, (body, expected) in formulas.items():
    value = area(flatten(wrap(body)))
    areas[name] = within(value, expected)
    measured[f"area_{name}"] = [round(value, 3), round(expected, 3), f"{100 * (value / expected - 1):+.4f}%"]
butt_as_round = within(area(flatten(wrap(formulas["butt_line"][0]))), formulas["round_line"][1])

# 5: traps, drawn before and after
stops = '<stop offset="0" stop-color="#ffb000"/><stop offset="1" stop-color="#1f2a88"/>'
box = '<rect x="40" y="40" width="120" height="120" fill="#d6336c" {}/>'
must_match = {
    "even-odd star": '<path fill-rule="evenodd" fill="#d6336c" d="M100 20L150 180L20 80H180L50 180Z"/>',
    "group opacity": '<g opacity=".5"><rect x="20" y="20" width="110" height="110"/><rect x="70" y="70" width="110" height="110"/></g>',
    "bbox gradient fill": f'<defs><linearGradient id="g">{stops}</linearGradient></defs><circle cx="50" cy="50" r="40" transform="translate(20 10) scale(1.6 1.8)" fill="url(#g)"/>',
    "bbox gradient stroke": f'<defs><linearGradient id="g">{stops}</linearGradient></defs><circle cx="100" cy="100" r="50" fill="none" stroke="url(#g)" stroke-width="60"/>',
    "opacity on fill+stroke": '<rect x="50" y="50" width="100" height="100" opacity=".5" fill="#d6336c" stroke="#1f6feb" stroke-width="40"/>',
    "opacity on a group instead": '<g opacity=".5"><rect x="50" y="50" width="100" height="100" fill="#d6336c" stroke="#1f6feb" stroke-width="40"/></g>',
}
must_raise = {
    "mask in defs": '<defs><mask id="m"><circle cx="100" cy="100" r="50" fill="#fff"/></mask></defs>' + box.format('mask="url(#m)"'),
    "mask outside defs": '<mask id="m"><circle cx="100" cy="100" r="50" fill="#fff"/></mask>' + box.format('mask="url(#m)"'),
    "filter in defs": '<defs><filter id="f"><feGaussianBlur stdDeviation="12"/></filter></defs>' + box.format('filter="url(#f)"'),
    "filter outside defs": '<filter id="f"><feGaussianBlur stdDeviation="12"/></filter>' + box.format('filter="url(#f)"'),
    "text": '<text x="20" y="120" font-size="80">Hi</text>',
    "image": '<image width="9" height="9" href="data:image/gif;base64,R0lGODlhAQABAAAAACw="/>',
    "style in defs": '<defs><style>.a{fill:#2b8a3e}</style></defs><rect class="a" x="40" y="40" width="120" height="120"/>',
    "style outside defs": '<style>.a{fill:#2b8a3e}</style><rect class="a" x="40" y="40" width="120" height="120"/>',
    "marker": '<defs><marker id="a" markerWidth="4" markerHeight="4" refY="2" orient="auto"><path d="M0 0L4 2L0 4Z"/></marker></defs><path d="M20 100H120" stroke="#000" stroke-width="14" marker-end="url(#a)"/>',
    "blend mode": '<rect width="140" height="200" fill="#ffb000"/><rect x="60" y="50" width="140" height="100" fill="#1f6feb" style="mix-blend-mode:multiply"/>',
    "pattern": '<defs><pattern id="p" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="10" height="20" fill="#2b8a3e"/></pattern></defs><rect x="40" y="40" width="120" height="120" fill="url(#p)"/>',
    "vector-effect": '<circle cx="100" cy="25" r="15" transform="scale(1 4)" fill="none" stroke="#000" stroke-width="10" vector-effect="non-scaling-stroke"/>',
    "paint-order": '<rect x="50" y="50" width="100" height="100" fill="#ffd43b" stroke="#1f2a44" stroke-width="40" paint-order="stroke"/>',
    "use with plain href": '<defs><rect id="r" width="80" height="80"/></defs><use href="#r" x="60" y="60"/>',
    "clip in bbox units": '<defs><clipPath id="c" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath></defs>' + box.format('clip-path="url(#c)"'),
}
tiles, outcomes = [], {}
for name, body in {**must_match, **must_raise}.items():
    svg = wrap(body)
    drawn = raster(svg, 200)
    try:
        result = flatten(svg)
    except ValueError as error:
        outcomes[name] = f"error: {error}"
        tiles.append((name + ": error", drawn, None))
        continue
    comparison = compare(drawn, raster(result, 200))
    measured[f"trap {name}"] = comparison
    same = comparison["same"]
    if name == "vector-effect":  # resvg ignores this attribute too, so ask whether picosvg read it at all
        same = result != flatten(svg.replace(' vector-effect="non-scaling-stroke"', ""))
    outcomes[name] = "same" if same else "changed silently"
    tiles.append((f"{name}: {outcomes[name]}", drawn, raster(result, 200)))

# 6: small artwork at 1000 px wide, the same icon written in 1, 24 and 1000 user units
def icon(unit):
    c, r, w, a, b = (n * unit / 24 for n in (11, 7, 2, 16, 21))
    return wrap(f'<circle cx="{c}" cy="{c}" r="{r}" fill="none" stroke="#000" stroke-width="{w}"/>'
                f'<path d="M{a} {a}L{b} {b}" stroke="#000" stroke-width="{w}" stroke-linecap="round"/>', unit)

small = {}
for unit in (1, 24, 1000):
    for digits in (3, 6):
        name, flat_icon = f"{unit} units, {digits} decimals", flatten(icon(unit), digits)
        small[name] = compare(raster(icon(unit), 1000), raster(flat_icon, 1000))
        if digits == 3:
            tiles.append((f"icon in {unit} units: {'same' if small[name]['same'] else 'changed'}", raster(icon(unit), 200), raster(flat_icon, 200)))
        small[name]["ring_commands"] = commands(paths(flat_icon)[0])
measured["small_artwork"] = small


# 6b: a 12-unit round dot in a 640x480 file, at picosvg's own curve tolerance and at a finer one
class FineSVG(SVG):
    tolerance = 0.005  # user units; picosvg uses 0.1% of the shorter viewBox side


dot = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><path d="M100 100H101" stroke="#000" stroke-width="12" stroke-linecap="round"/></svg>'
dot_area = math.pi * 6**2 + 12
dot_default = area(flatten(dot))
dot_fine = area(FineSVG.fromstring(dot).topicosvg(inplace=True).tostring())
measured["dot_area"] = {"default": dot_default, "finer": dot_fine, "formula": dot_area}
fine_flat = FineSVG.fromstring(source).topicosvg(inplace=True).tostring()
measured["artwork_finer_tolerance"] = compare(before, raster(fine_flat, 1280, 960))

# 7: two icons as path strings
icons = {
    "search": icon(24),
    "arrow": wrap('<path d="M4 12H20M13 5L20 12L13 19" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>', 24),
}
strings = {name: [{"commands": commands(d), "d": d} for d in paths(flatten(svg))] for name, svg in icons.items()}
Path("output/icon-paths.json").write_text(json.dumps(strings, indent=2) + "\n")

result = {
    "versions": installed,
    "structure_problems": problems(flat),
    "source_reports_problems": len(problems(source)) > 0,
    "source_shapes_flat_paths": [len(re.findall(r"<(?:path|circle|ellipse|rect|line|polyline|polygon|use)\b", source)), len(paths(flat))],
    "path_commands_used": "".join(sorted(set("".join(map(commands, paths(flat)))))),
    "artwork_same": measured["artwork"]["same"],
    "control_thinner_stroke_same": measured["control_thinner_stroke"]["same"],
    "areas_match": areas,
    "control_butt_passes_as_round": butt_as_round,
    "repeat_identical": flat == Path("output/flat-repeat.svg").read_text(),
    "second_pass_same": compare(after, raster(flatten(flat), 1280, 960))["same"],
    "must_match": {name: outcomes[name] for name in must_match},
    "must_raise": {name: outcomes[name] for name in must_raise},
    "small_artwork_same": {name: found["same"] for name, found in small.items()},
    "round_dot_area_matches": {"default tolerance": within(dot_default, dot_area), "tolerance 0.005": within(dot_fine, dot_area)},
    "icon_paths": {name: [sorted(set(p["commands"])) for p in found] for name, found in strings.items()},
}

# Contact sheet: artwork before, after, difference; then every trap and small icon before and after
sheet = Image.new("RGB", (1920, 520 + 6 * 240), "white")
draw = ImageDraw.Draw(sheet)
amplified = np.clip(np.abs(before - after) * 4, 0, 255)
for i, (label, pixels) in enumerate((("source, resvg", before), ("flattened, resvg", after), ("difference x4", amplified))):
    sheet.paste(Image.fromarray(pixels.astype("uint8")).resize((640, 480), Image.Resampling.LANCZOS), (i * 640, 24))
    draw.text((i * 640 + 8, 6), label, fill="black")
for i, (label, drawn, flattened) in enumerate(tiles):
    x, y = (i % 4) * 480, 520 + (i // 4) * 240
    draw.text((x + 8, y + 4), label, fill="black")
    for j, pixels in enumerate((drawn, flattened)):
        if pixels is not None:
            sheet.paste(Image.fromarray(pixels.astype("uint8")), (x + 8 + j * 210, y + 24))
sheet.save("output/contact.png")
Path("output/measured.json").write_text(json.dumps({**measured, "errors_and_outcomes": outcomes}, indent=2) + "\n")
Path("output/result.json").write_text(json.dumps(result, indent=2) + "\n")

required = {
    "structure": not result["structure_problems"] and result["source_reports_problems"],
    "artwork looks the same": result["artwork_same"],
    "thinner stroke is caught": not result["control_thinner_stroke_same"],
    "areas": all(areas.values()) and not butt_as_round,
    "repeat": result["repeat_identical"] and result["second_pass_same"],
    "six decimals fix small artwork": all(small[f"{unit} units, 6 decimals"]["same"] for unit in (1, 24)),
    "1000-unit icon looks the same": small["1000 units, 3 decimals"]["same"],
    "finer tolerance draws a round dot": result["round_dot_area_matches"]["tolerance 0.005"],
}
for name in must_match:
    required[f"{name} looks the same"] = outcomes[name] == "same"
for name in must_raise:
    required[f"{name} raises an error"] = outcomes[name].startswith("error")
# Checks that fail in 0.23.0. A new failure, or one of these passing, stops the run.
KNOWN_FAILS = {
    "artwork looks the same",
    "six decimals fix small artwork",
    "bbox gradient stroke looks the same",
    "opacity on fill+stroke looks the same",
    *(f"{name} raises an error" for name in (
        "mask in defs", "filter in defs", "style in defs", "marker", "blend mode", "pattern",
        "vector-effect", "paint-order", "clip in bbox units")),
}
failed = {name for name, passed in required.items() if not passed}
for name in sorted(failed & KNOWN_FAILS):
    print(f"KNOWN FAIL: {name}")
if failed != KNOWN_FAILS:
    sys.exit(f"Unexpected: failing {sorted(failed - KNOWN_FAILS)}, passing {sorted(KNOWN_FAILS - failed)}")
