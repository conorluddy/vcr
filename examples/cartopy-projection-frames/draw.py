"""Draw every frame with Cartopy. Usage: draw.py <dir> [reverse]"""
import json
import math
import socket
import sys
import time
from pathlib import Path

import cartopy.crs as ccrs
import cartopy.feature as cfeature
import matplotlib.pyplot as plt
from matplotlib.patches import Ellipse

import plan


def no_network(*_args, **_kwargs):
    raise OSError("network blocked by the fixture")


def block_network():
    socket.socket.connect = no_network
    socket.getaddrinfo = no_network


CRS = {
    "ortho": lambda lon, lat: ccrs.Orthographic(lon, lat),
    "eqc": lambda lon, lat: ccrs.PlateCarree(lon),
    "merc": lambda lon, lat: ccrs.Mercator(lon),
    "moll": lambda lon, lat: ccrs.Mollweide(lon),
}
LONLAT, GREAT_CIRCLE = ccrs.PlateCarree(), ccrs.Geodetic()


def axes(proj, half_width, size=(plan.W, plan.H)):
    w, h = size
    fig = plt.figure(figsize=(w / 100, h / 100), dpi=100, facecolor=plan.OUTSIDE)
    ax = fig.add_axes([0, 0, 1, 1], projection=proj)
    ax.spines["geo"].set_visible(False)
    ax.set_facecolor(plan.OCEAN)
    ax.set_xlim(-half_width, half_width)
    ax.set_ylim(-half_width * h / w, half_width * h / w)
    return fig, ax


def land(ax):
    ax.add_feature(cfeature.LAND.with_scale("110m"), facecolor=plan.LAND, edgecolor="none")


def patch_marker(ax, lonlat, pixel):
    x, y = ax.projection.transform_point(*lonlat, LONLAT)
    if math.isfinite(x) and math.isfinite(y):  # not finite on the far side of a globe
        d = 2 * plan.MARK_RADIUS * pixel
        ax.add_patch(Ellipse((x, y), d, d, facecolor=plan.MARK, linewidth=0, zorder=5))


def frame(name, defaults=False, route=GREAT_CIRCLE, swap=False, only_markers=False):
    kind, centre, half = plan.FRAMES[name]
    proj = CRS[kind](*centre)
    pixel = plan.units_per_pixel(name)
    if not defaults:
        proj.threshold = pixel / 4
    fig, ax = axes(proj, half)
    if not only_markers:
        land(ax)
        ax.coastlines("110m", color=plan.COAST, linewidth=1.08)
        (x0, y0), (x1, y1) = plan.TOKYO, plan.SAN_FRANCISCO
        ax.plot([x0, x1], [y0, y1], color=plan.ROUTE, linewidth=1.44, transform=route)
    for lon, lat in plan.MARKERS.values():
        if swap:
            lon, lat = lat, max(-90, min(90, lon))
        if defaults:
            ax.plot([lon], [lat], "o", color=plan.MARK, markeredgewidth=0,
                    markersize=2 * plan.MARK_RADIUS * 0.72, transform=LONLAT)
        else:
            patch_marker(ax, (lon, lat), pixel)
    return fig, ax


def save(fig, path, **options):
    fig.savefig(path, **options)
    plt.close(fig)


if __name__ == "__main__":
    block_network()
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    plt.rcParams["svg.hashsalt"] = "cartopy-projection-frames"
    names = list(plan.FRAMES)
    if "reverse" in sys.argv:
        names.reverse()
    seconds = {}
    for name in names:
        start = time.perf_counter()
        fig, _ = frame(name)
        save(fig, out / f"{name}.png")
        seconds[name] = round(time.perf_counter() - start, 3)
    fig, ax = frame("globe-3")
    ax.gridlines(linewidth=0.5)
    ax.text(-150, 0, "Pacific", color="white", family="DejaVu Sans", transform=LONLAT)
    save(fig, out / "label.svg", metadata={"Date": None})
    (out / "seconds.json").write_text(json.dumps(seconds))
