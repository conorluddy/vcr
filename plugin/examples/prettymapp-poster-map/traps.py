"""What prettymapp does with awkward input. Recorded as observed; small pictures, 50 dpi."""

import copy
import json
import os
import sys
import warnings
from io import BytesIO
from pathlib import Path

os.environ.setdefault("MPLBACKEND", "agg")
import geopandas as gpd
import numpy as np
import prettymapp.osm as osm
from matplotlib import pyplot
from PIL import Image
from prettymapp.geo import get_aoi
from prettymapp.plotting import Plot
from prettymapp.settings import STYLES
from shapely.geometry import LineString, MultiPolygon, Polygon, box

source, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
found = {}
FLAT = {
    "urban": {"cmap": ["#FF0000"], "ec": "#FF0000", "lw": 0, "zorder": 5},
    "water": {"fc": "#0000FF", "ec": "#0000FF", "lw": 0, "zorder": 1},
    "grassland": {"fc": "#00FF00", "ec": "#00FF00", "lw": 0, "zorder": 2},
    "woodland": {"fc": "#008000", "ec": "#008000", "lw": 0, "zorder": 2},
    "streets": {"fc": "#000000", "zorder": 3},
    "other": {"fc": "#FF00FF", "ec": "#FF00FF", "lw": 0, "zorder": 3},
}
RED, BLUE, GREEN, WOOD, BLACK = (255, 0, 0), (0, 0, 255), (0, 255, 0), (0, 128, 0), (0, 0, 0)
AREA = box(-20.002, 59.999, -19.998, 60.001)  # twice as many degrees wide as high: square on the ground


def draw(table, style=None, bounds=AREA.bounds, **options):
    plot = Plot(table, bounds, FLAT if style is None else style, **{"bg_shape": None, "credits": False, "dpi": 50, **options})
    fig = plot.plot_all()
    fig.canvas.draw()
    pixels = np.asarray(fig.canvas.buffer_rgba())[:, :, :3].copy()
    pyplot.close(fig)
    return pixels


def count(pixels, colour):
    return int((pixels == colour).all(2).sum())


def shows(pixels, colour, least=20):
    return "drawn" if count(pixels, colour) >= least else "missing"


def cell(i, j, size=0.0004):
    x, y = -20.0016 + i * 0.0008, 59.9992 + j * 0.0004
    return box(x, y, x + 2 * size, y + size)


def table(*rows):
    return gpd.GeoDataFrame([{"geometry": g, "landcover_class": c, "highway": h} for g, c, h in rows], crs=4326)


def outcome(call):
    with warnings.catch_warnings(record=True) as heard:
        warnings.simplefilter("always")
        try:
            value = call()
        except Exception as error:  # noqa: BLE001  the kind of error is the finding
            return f"{type(error).__name__}: {str(error).splitlines()[0][:90]}", None, []
    return "no error", value, sorted({str(w.message).splitlines()[0][:90] for w in heard})


# 1. The style and the table.
two = table((cell(0, 0), "urban", None), (cell(2, 2), "water", None))
misspelt = {("watre" if k == "water" else k): v for k, v in FLAT.items()}
said, pixels, heard = outcome(lambda: draw(two, misspelt))
found["misspelt layer in the style"] = [said, *heard, "water " + shows(pixels, BLUE)]
said, pixels, heard = outcome(lambda: draw(table((cell(0, 0), "buildings", None), (cell(2, 2), "water", None))))
found["unknown landcover class in the table"] = [said, *heard, "building " + shows(pixels, RED)]
said, pixels, heard = outcome(lambda: draw(two.iloc[:0]))
found["empty table to Plot"] = [said, *heard, f"{len(np.unique(pixels.reshape(-1, 3), axis=0))} colour in the picture"]
found["style given but no such feature"] = outcome(lambda: draw(two))[0]
said, pixels, _ = outcome(lambda: draw(table((MultiPolygon([cell(0, 0), cell(2, 2)]), "urban", None))))
found["MultiPolygon row to Plot"] = [said, "buildings " + shows(pixels, RED)]
found["streets without a highway column"] = outcome(lambda: draw(table((LineString([(-20.001, 60), (-19.999, 60)]), "streets", "primary")).drop(columns="highway")))[0]
grass, wood = (cell(1, 1, 0.0008), "grassland", None), (cell(1, 1), "woodland", None)
found["forest inside a park, same zorder"] = {"park first": shows(draw(table(grass, wood)), WOOD), "forest first": shows(draw(table(wood, grass)), WOOD)}
outlined = copy.deepcopy(FLAT)
outlined["water"].update(hatch="ooo", hatch_c="#00FFFF", lw=1)
bridge = LineString([(-20.0016, 60.0), (-19.9984, 60.0)])
pixels = draw(table((cell(1, 1, 0.0008), "water", None), (bridge, "streets", "motorway")), outlined, dpi=300)
row = pixels[1800 - 3 : 1800 + 3]
found["hatch_c outline of a lake crosses the bridge above it"] = bool((row == (0, 255, 255)).all(2).any())
ground = draw(two, bg_shape="rectangle", dpi=100)[150:1000, 150:1000]
round_ground = draw(two, bg_shape="circle", dpi=100)[150:1000, 150:1000]
dots = np.array([190, 194, 24])
found["dots in the background"] = {n: "drawn" if len(np.unique(p.reshape(-1, 3), axis=0)) > 40 else "missing" for n, p in (("bg_shape rectangle", ground), ("bg_shape circle", round_ground))}

# 2. The map area.
town = osm.get_osm_geometries_from_xml(source)
circle = get_aoi(coordinates=(60.0, -20.0), radius=500)
cut = osm.get_osm_geometries_from_xml(source, aoi=circle)


def corner(pixels):
    return "drawn" if (pixels[20:80, 20:80] != 255).any() else "empty"


found["shape circle: corner of the picture"] = {"file read without aoi": corner(draw(town, bounds=circle.bounds, shape="circle")), "file read with aoi": corner(draw(cut, bounds=circle.bounds, shape="circle"))}
metric = town.to_crs(32627)
found["table and bounds in metres"] = outcome(lambda: draw(metric, bounds=tuple(metric.total_bounds)))[0]


def shape_of(pixels):
    y, x = np.nonzero((pixels == RED).all(2))
    return round(float(np.ptp(x) + 1) / float(np.ptp(y) + 1), 1)


hundred = gpd.GeoDataFrame({"landcover_class": ["urban"], "highway": [None]}, geometry=[box(500000 - 50, 6651400 - 50, 500050, 6651450)], crs=32627)
said, pixels, heard = outcome(lambda: draw(hundred, bounds=(499800, 6651200, 500200, 6651600)))
found["a 100 m square given in metres"] = [said, *heard, f"width / height {shape_of(pixels)}" if pixels is not None else "no picture"]

# 3. The clean-up of the tags, through a file.
def write(ways, relations=""):
    nodes, lines = [], []
    for i, (points, tags) in enumerate(ways, 1):
        first = len(nodes) + 1
        closed = points[0] == points[-1]
        points = points[:-1] if closed else points
        nodes += points
        refs = [*range(first, len(nodes) + 1)] + ([first] if closed else [])
        lines.append(f'<way id="{i}">' + "".join(f'<nd ref="{r}"/>' for r in refs) + "".join(f'<tag k="{k}" v="{v}"/>' for k, v in tags.items()) + "</way>")
    text = "".join(f'<node id="{i}" lat="{y:.7f}" lon="{x:.7f}"/>' for i, (x, y) in enumerate(nodes, 1))
    path = out / "trap.osm"
    path.write_text(f'<osm version="0.6">{text}{"".join(lines)}{relations}</osm>')
    return path


def ring(i, j, size=0.0004):
    return [tuple(round(v, 7) for v in p) for p in cell(i, j, size).exterior.coords]


LINE = [(-20.0016, 60.0), (-19.9984, 60.0)]


def fate(points, **tags):
    anchor = (ring(0, 0), {"building": "yes"})
    path = write([anchor, (points, {k.replace("__", ":"): v for k, v in tags.items()})])
    result = osm.get_osm_geometries_from_xml(path, aoi=AREA)
    picture = draw(result.iloc[1:]) if len(result) > 1 else None
    if picture is None:
        return "not in the table"
    name = result.iloc[1].landcover_class
    return f"{name}, {'drawn' if (picture != 255).any() else 'not drawn'}"


found["tags"] = {
    "building": fate(ring(2, 2), building="yes"),
    "building + landuse=retail": fate(ring(2, 2), building="yes", landuse="retail"),
    "building + amenity=parking": fate(ring(2, 2), building="yes", amenity="parking"),
    "leisure=park + natural=scrub": fate(ring(2, 2), leisure="park", natural="scrub"),
    "natural=wood": fate(ring(2, 2), natural="wood"),
    "landuse=residential": fate(ring(2, 2), landuse="residential"),
    "highway=primary": fate(LINE, highway="primary"),
    "highway=primary_link": fate(LINE, highway="primary_link"),
    "highway=living_street": fate(LINE, highway="living_street"),
    "highway=path": fate(LINE, highway="path"),
    "highway=pedestrian (line)": fate(LINE, highway="pedestrian"),
    "highway=pedestrian + area=yes": fate(ring(2, 2), highway="pedestrian", area="yes"),
    "highway=footway + area=yes": fate(ring(2, 2), highway="footway", area="yes"),
    "waterway=river (line)": fate(LINE, waterway="river"),
    "man_made=pier (line)": fate(LINE, man_made="pier"),
}
found["file with nothing it knows"] = outcome(lambda: osm.get_osm_geometries_from_xml(write([(ring(0, 0), {"landuse": "residential"})])))[0]
found["area that misses the town"] = outcome(lambda: osm.get_osm_geometries_from_xml(source, aoi=box(10, 50, 10.01, 50.01)))[0]
half = '<relation id="1"><member type="way" ref="1" role="outer"/><member type="way" ref="99" role="outer"/><tag k="type" v="multipolygon"/><tag k="natural" v="water"/></relation>'
shore = ring(0, 0, 0.0008)[:3]
said, result, heard = outcome(lambda: osm.get_osm_geometries_from_xml(write([(shore, {}), (ring(3, 3), {"building": "yes"})], half)))
found["lake with a shore way missing from the file"] = [said, *heard, f"layers: {sorted(result.landcover_class) if result is not None else None}"]

# 4. Styles and colours.
mine = STYLES["Citrus"].copy()
mine["water"]["fc"] = "#123456"
found["style.copy() then edit a layer: the preset itself is now"] = STYLES["Citrus"]["water"]["fc"]
three = copy.deepcopy(FLAT)
three["urban"]["cmap"] = ["#FF0000", "#00FF00", "#0000FF"]
houses = [(cell(i, j, 0.0002), "urban", None) for i in range(4) for j in range(4)]


def colours(rows):
    pixels = draw(table(*rows), three)
    out_ = []
    for g, *_ in rows:
        w = (pixels.shape[1] - 50 / 12) / (0.004 * 1.04)
        x, y = 300 + (g.centroid.x + 20) * w, 300 - (g.centroid.y - 60) * w * 2
        out_.append(tuple(int(v) for v in pixels[int(y), int(x)]))
    return out_


before, after = colours(houses[1:]), colours(houses)[1:]
found["one building added in front: others that change colour"] = f"{sum(a != b for a, b in zip(before, after))} of {len(before)}"
one = copy.deepcopy(FLAT)
one["urban"]["cmap"] = ["#00FF00", "#FF0000"]
found["cmap of two colours, one building: colour is always the first"] = shows(draw(table(houses[0]), one), GREEN)

# 5. Text.
def spread(pixels):
    y, x = np.nonzero((pixels == BLACK).all(2))
    return int(np.ptp(x)) + 1


street = table((LineString([(-20.0019, 60.0005), (-19.9981, 60.0005)]), "streets", "motorway"))
text = {"name_on": True, "font_size": 40, "font_color": "#FF0000"}
plain = spread(draw(street, dpi=100))
found["title"] = {}
for name in ("KALDVIK", "ÅLESUND", "ŁÓDŹ", "МОСКВА", "東京"):
    said, _, heard = outcome(lambda n=name: draw(street, name=n, **text))
    found["title"][name] = [said, f"{sum('missing from font' in h for h in heard)} glyph warnings"]
long = draw(street, name="THE VERY LONG NAME OF A NORTHERN TOWN", dpi=100, **{**text, "font_size": 60})
red = (abs(long.astype(int) - RED).max(2) < 90).any(0)
found["title wider than the picture"] = {"map width against no title": round(spread(long) / plain, 2), "ink touches": [side for side, hit in (("left", red[:3].any()), ("right", red[-3:].any())) if hit] or "neither side"}
first, second = draw(street, dpi=100), draw(street, credits=True, dpi=100)
y, x = np.nonzero((first != second).any(2))
found["credit line at 1200 px"] = {"map width against none": round(spread(second[: 700]) / plain, 2), "right end of ink": f"{round(100 * (x.max() + 1) / 1200)} % of the width", "text": "© OpenStreetMap / prettymapp | prettymaps"}

plot = Plot(street, AREA.bounds, FLAT, bg_shape=None, credits=False, name="THE VERY LONG NAME OF A NORTHERN TOWN", dpi=100, **{**text, "font_size": 60})
fig = plot.plot_all()
fig.set_layout_engine("none")
fig.axes[0].set_position([0, 0, 1, 1])
fig.canvas.draw()
found["title wider than the picture"]["map width with the layout engine off"] = round(spread(np.asarray(fig.canvas.buffer_rgba())[:, :, :3]) / plain, 2)
fig = Plot(two, AREA.bounds, FLAT, credits=False).plot_all()


def rim(**options):
    fig.savefig(picture := BytesIO(), **options)
    row = np.asarray(Image.open(picture).convert("RGB"))[1800, :60]
    return f"{int((row == 255).all(1).argmin())} px white at the left, {int((abs(row.astype(int) - (242, 244, 203)).max(1) > 8).sum())} px not the ground colour"


found["default background at 3600 px"] = {"savefig": rim(), "savefig(facecolor=bg_color)": rim(facecolor="#F2F4CB")}

# 6. A figure stays open until it is closed.
pyplot.close("all")
with warnings.catch_warnings(record=True) as heard:
    warnings.simplefilter("always")
    for _ in range(21):
        Plot(two, AREA.bounds, FLAT, dpi=20)
    found["21 maps without closing"] = [f"{len(pyplot.get_fignums())} figures open", *{type(w.message).__name__ for w in heard}]
pyplot.close("all")

# 7. SVG without a fixed salt.
svgs = []
for _ in range(2):
    fig = Plot(two, AREA.bounds, outlined, credits=False).plot_all()
    fig.savefig(buffer := BytesIO(), format="svg", metadata={"Date": None})
    svgs.append(buffer.getvalue())
    pyplot.close(fig)
found["two SVGs without svg.hashsalt"] = "equal" if svgs[0] == svgs[1] else "different"
found["imports left files in the working folder"] = sorted(str(p) for p in Path().iterdir())

(out / "traps-plot.json").write_text(json.dumps(found, indent=1, ensure_ascii=False))
