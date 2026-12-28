"""Draw what goes wrong without an error, the defaults, the wrong inputs and the random views."""
import hashlib
import json
import math
import os
import random
import subprocess
import sys
import time
import warnings
from pathlib import Path

import cartopy
import cartopy.crs as ccrs
import matplotlib.pyplot as plt
import numpy as np
import pyproj
import shapely
from PIL import Image

import draw
import plan
from draw import GREAT_CIRCLE, LONLAT

warnings.simplefilter("ignore")
OUT = Path("output/traps")
OUT.mkdir(parents=True, exist_ok=True)
facts, points = {}, {}
PINNED = Path(os.environ["CARTOPY_DATA_DIR"])

# --- data: Cartopy's own downloader, in a process without the pinned directory ---
DOWNLOAD = "from cartopy.io.shapereader import natural_earth as n; n('110m','physical','land'); n('110m','physical','coastline')"
own = Path("output/own-download").resolve()
env = {**os.environ, "XDG_DATA_HOME": str(own), "CARTOPY_DATA_DIR": ""}
subprocess.run([sys.executable, "-W", "ignore", "-c", DOWNLOAD], env=env, check=True)
where = "shapefiles/natural_earth/physical"
same = [(own / "cartopy" / where / f.name).read_bytes() == f.read_bytes()
        for f in sorted((PINNED / where).glob("ne_*")) if f.suffix != ".done"]
facts["cartopy_download_equals_pinned"] = all(same) and len(same) == 10


def draw_with(folder, png):
    """Draw land in a new process, sockets blocked, using only the data in `folder`."""
    code = ("import draw, plan, sys, matplotlib.pyplot as p; draw.block_network();"
            "f, a = draw.axes(draw.CRS['eqc'](0, 0), 180.0); draw.land(a); draw.save(f, sys.argv[1])")
    run = subprocess.run([sys.executable, "-W", "ignore", "-c", code, str(png)], capture_output=True, text=True,
                         env={**os.environ, "XDG_DATA_HOME": str(folder), "CARTOPY_DATA_DIR": "", "PYTHONPATH": "."})
    error = run.stderr.strip().splitlines()[-1].split(":")[0].split(".")[-1] if run.returncode else None
    return {"error": error, "png_written": Path(png).exists()}


facts["offline_with_cache"] = draw_with(own, OUT / "cached.png")
facts["offline_without_data"] = draw_with(Path("output/empty").resolve(), OUT / "no-data.png")
for name in ("truncated-shp", "missing-shx"):
    folder = Path("output/damaged", name).resolve()
    target = folder / "cartopy" / where
    target.mkdir(parents=True)
    for f in (own / "cartopy" / where).iterdir():
        if name == "missing-shx" and f.suffix == ".shx":
            continue
        (target / f.name).write_bytes(f.read_bytes()[: 40000 if f.name == "ne_110m_land.shp" and "trunc" in name else None])
    facts[f"cache_{name}"] = draw_with(folder, OUT / f"{name}.png")

draw.block_network()

# --- formulae: Cartopy's numbers for judge.py to compare ---
rng = np.random.default_rng(7)
lon, lat = rng.uniform(-180, 180, 5000), rng.uniform(-85, 85, 5000)
points["lonlat"] = [lon.tolist(), lat.tolist()]
for kind, centre in (("ortho", (-30, 20)), ("eqc", (0, 0)), ("merc", (0, 0)), ("moll", (0, 0))):
    xy = draw.CRS[kind](*centre).transform_points(LONLAT, lon, lat)[:, :2]
    points[kind] = [[v if math.isfinite(v) else None for v in column] for column in xy.T]

# --- the defaults, and wrong inputs for the main checks ---
for name in plan.FRAMES:
    draw.save(draw.frame(name, defaults=True)[0], OUT / f"default-{name}.png")
    # Markers alone on plain ocean, so that every pixel's coverage can be read back.
    draw.save(draw.frame(name, only_markers=True)[0], OUT / f"marks-{name}.png")
    draw.save(draw.frame(name, only_markers=True, defaults=True)[0], OUT / f"default-marks-{name}.png")
draw.save(draw.frame("globe-3", route=LONLAT)[0], OUT / "wrong-route.png")
draw.save(draw.frame("globe-3", swap=True, only_markers=True)[0], OUT / "wrong-marker.png")

# --- a parallel whose middle is behind the globe: one long segment, then a point every 2 degrees ---
for name, step in (("behind", None), ("behind-dense", 2)):
    proj = ccrs.Orthographic(180, 40)
    proj.threshold = plan.units_per_pixel("globe-0") / 4
    fig, ax = draw.axes(proj, plan.FRAMES["globe-0"][2])
    lons = np.array([140.0, -118.0]) if step is None else np.arange(140, -119, -step)
    ax.plot(lons, np.full(len(lons), 35.0), color=plan.ROUTE, linewidth=1.44, transform=LONLAT)
    draw.save(fig, OUT / f"{name}.png")

# --- land area in random views ---
random.seed(20261228)
views = [(0.0, 90.0), (0.0, -90.0)]
views += [(random.uniform(-180, 180), math.degrees(math.asin(random.uniform(-1, 1)))) for _ in range(38)]
for i, view in enumerate(views):
    fig, ax = draw.axes(ccrs.Orthographic(*view), plan.FRAMES["globe-0"][2], (480, 270))
    draw.land(ax)
    draw.save(fig, OUT / f"view-{i:02}.png")
points["views"] = views


# --- silent traps, one small drawing each ---
def sketch(name, action, proj=None, **options):
    fig = plt.figure(figsize=(4.8, 2.7), dpi=100)
    ax = fig.add_axes([0, 0, 1, 1], projection=proj or ccrs.PlateCarree())
    ax.set_global()
    draw.land(ax)
    action(ax)
    draw.save(fig, OUT / f"{name}.png", **options)
    a = np.asarray(Image.open(OUT / f"{name}.png").convert("RGB")).astype(int)
    red = (a[..., 0] > 200) & (a[..., 1] < 90) & (a[..., 2] < 90)
    return red, ax, [a.shape[1], a.shape[0]]


def line(lons, lats, **options):
    return lambda ax: ax.plot(lons, lats, color="red", linewidth=2, **options)


def shape(ring, crs):
    return lambda ax: ax.add_geometries([shapely.Polygon(ring)], crs=crs, facecolor="red")


GLOBE = ccrs.Orthographic(0, 30)
red, *_ = sketch("no-transform-globe", lambda ax: ax.plot([139.69], [35.69], "ro", markersize=8), GLOBE)
ys, xs = np.nonzero(red)
facts["no_transform_on_globe_draws_at_frame_centre"] = bool(abs(xs.mean() - 240) < 2 and abs(ys.mean() - 135) < 2)
red, *_ = sketch("far-marker", lambda ax: ax.plot([180], [-20], "ro", markersize=8, transform=LONLAT), GLOBE)
facts["far_side_marker_hidden"] = not red.any()
red, *_ = sketch("far-text", lambda ax: ax.text(180, -20, "FAR", color="red", transform=LONLAT), GLOBE)
facts["far_side_text_hidden"] = not red.any()

pacific = ([139.69, -122.42], [35.69, 37.77])
at_greenwich = lambda red: bool(red[:, 235:245].any())
facts["pacific_route_crosses_greenwich"] = {
    "PlateCarree": at_greenwich(sketch("pacific-platecarree", line(*pacific, transform=LONLAT))[0]),
    "PlateCarree, second longitude +360": at_greenwich(
        sketch("pacific-plus360", line([139.69, 237.58], pacific[1], transform=LONLAT))[0]),
    "Geodetic": at_greenwich(sketch("pacific-geodetic", line(*pacific, transform=GREAT_CIRCLE))[0]),
}
# At 60 N, both ends of the line are behind this globe and its middle is in front.
TILTED = ccrs.Orthographic(0, 20)
facts["parallel_with_hidden_ends_drawn"] = bool(
    sketch("full-parallel", line([-180, 180], [60, 60], transform=LONLAT), TILTED)[0].any())
facts["parallel_with_hidden_ends_every_2_degrees_drawn"] = bool(
    sketch("dense-parallel", line(np.arange(-180, 181, 2), np.full(181, 60), transform=LONLAT), TILTED)[0].any())

box = [(170, -20), (-170, -20), (-170, 20), (170, 20)]  # anticlockwise, 20 degrees wide
wide = [(170, -20), (190, -20), (190, 20), (170, 20)]
cap = [(lon, 70) for lon in range(-180, 180, 10)]  # anticlockwise seen from above the pole
for name, ring, crs in (
    ("box_170_to_-170_PlateCarree", box, LONLAT), ("box_170_to_190_PlateCarree", wide, LONLAT),
    ("box_Geodetic_anticlockwise", box, GREAT_CIRCLE), ("box_Geodetic_clockwise", box[::-1], GREAT_CIRCLE),
    ("polar_cap_PlateCarree", cap, LONLAT), ("polar_cap_Geodetic_anticlockwise", cap, GREAT_CIRCLE),
    ("polar_cap_Geodetic_clockwise", cap[::-1], GREAT_CIRCLE),
):
    red, *_ = sketch(name, shape(ring, crs))
    # The map is 480 by 240 pixels, so the box should fill 1.2% of it and the cap 11%.
    facts[f"{name}_percent_of_map"] = round(100 * red.sum() / (480 * 240))

_, ax, _ = sketch("extent-pacific", lambda ax: ax.set_extent([170, -170, -20, 20], crs=LONLAT))
facts["set_extent_170_to_-170_gives"] = [round(v) for v in ax.get_xlim()]
_, ax, size = sketch("extent-europe", lambda ax: ax.set_extent([-20, 40, 30, 70], crs=LONLAT))
facts["set_extent_map_width_in_480_px_frame"] = round(ax.get_position().width * 480)
facts["size_with_set_extent"] = size
*_, size = sketch("tight", lambda ax: ax.set_extent([-20, 40, 30, 70], crs=LONLAT), bbox_inches="tight")
facts["tight_changes_frame_size"] = size != [480, 270]
points["tight_size"] = size

# --- SVG with nothing pinned ---
digests = set()
for _ in range(2):
    fig, _ax = draw.frame("globe-3")
    draw.save(fig, OUT / "plain.svg")
    digests.add(hashlib.sha256((OUT / "plain.svg").read_bytes()).hexdigest())
    time.sleep(0.01)
facts["default_svg_repeats"] = len(digests) == 1

points["versions"] = {"cartopy": cartopy.__version__, "matplotlib": plt.matplotlib.__version__,
                      "PROJ": pyproj.proj_version_str, "GEOS": shapely.geos_version_string}
Path("output/facts.json").write_text(json.dumps(facts))
Path("output/points.json").write_text(json.dumps(points))
