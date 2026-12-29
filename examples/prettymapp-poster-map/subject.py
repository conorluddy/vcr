"""The production recipe: prettymapp from a local OSM file. Usage: subject.py town.osm outdir"""

import copy
import json
import os
import sys
from importlib.metadata import version
from pathlib import Path

os.environ.setdefault("MPLBACKEND", "agg")
import geopandas as gpd
import matplotlib
from matplotlib.pyplot import close
from prettymapp.geo import get_aoi
from prettymapp.osm import get_osm_geometries_from_xml
from prettymapp.plotting import Plot
from prettymapp.settings import STYLES
from shapely.geometry import box

HERE = (60.0, -20.0)  # latitude first
GROUND = "#10243A"
NIGHT = {
    "urban": {"cmap": ["#F2C14E"], "ec": "#10243A", "lw": 0.5, "zorder": 5},
    "water": {"fc": "#2A6F97", "ec": "#8FC1D9", "lw": 1, "zorder": 1},
    "grassland": {"fc": "#3F7D5A", "ec": "#10243A", "lw": 1, "zorder": 2},
    "woodland": {"fc": "#27553F", "ec": "#10243A", "lw": 1, "zorder": 2},
    "streets": {"fc": "#E8E3D3", "zorder": 3},
    "other": {"fc": "#8C6A8E", "ec": "#10243A", "lw": 1, "zorder": 3},
}
PEACH = copy.deepcopy(STYLES["Peach"])
TITLE = {"name_on": True, "name": "KALDVIK", "font_size": 70, "text_y": -59}


def wide_area(half_width=440.0):
    """A 16:9 box in degrees round the middle."""
    dlat = half_width * 9 / 16 / 111412
    return box(HERE[1] - (dx := dlat * 16 / 9 / 0.5), HERE[0] - dlat, HERE[1] + dx, HERE[0] + dlat)


def save(fig, path, **options):
    fig.savefig(path, **options)
    close(fig)


if __name__ == "__main__":
    source, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
    out.mkdir(parents=True, exist_ok=True)
    matplotlib.rcParams["svg.hashsalt"] = "vcr"
    round_area = get_aoi(coordinates=HERE, radius=500)
    square = get_aoi(coordinates=HERE, radius=500, rectangular=True)

    table = get_osm_geometries_from_xml(source, aoi=round_area)
    fig = Plot(table, round_area.bounds, PEACH, shape="circle", contour_width=3, bg_buffer=14, credits=False, **TITLE).plot_all()
    fig.savefig(out / "round.png")
    save(fig, out / "round.svg", metadata={"Date": None})

    fig = Plot(table, round_area.bounds, NIGHT, bg_shape=None, credits=False, dpi=100).plot_all()
    save(fig, out / "clear.png", transparent=True)
    table.to_file(out / "round.geojson")
    fig = Plot(gpd.read_file(out / "round.geojson"), round_area.bounds, NIGHT, bg_shape=None, credits=False, dpi=100).plot_all()
    save(fig, out / "clear-from-geojson.png", transparent=True)

    table = get_osm_geometries_from_xml(source, aoi=square)
    fig = Plot(table, square.bounds, NIGHT, shape="rectangle", contour_width=3, contour_color="#F06449", bg_shape=None, credits=False).plot_all()
    save(fig, out / "rect.png", facecolor=GROUND)

    area = wide_area()
    table = get_osm_geometries_from_xml(source, aoi=area)
    fig = Plot(table, area.bounds, NIGHT, bg_shape=None, bg_buffer=0, credits=False, dpi=150).plot_all()
    fig.set_layout_engine("none")
    fig.axes[0].set_position([0, 0, 1, 1])
    fig.set_size_inches(12.8, 7.2)
    save(fig, out / "wide.png", facecolor=GROUND)

    facts = {name: version(name) for name in ("prettymapp", "osmnx", "matplotlib")}
    (out / "given.json").write_text(json.dumps({"peach": PEACH, "night": NIGHT, "versions": facts}, indent=1))
