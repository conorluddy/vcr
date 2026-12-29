---
name: cartopy
description: Draw projected map frames (coastlines, routes, markers, turning globes) from Python with Cartopy. Load once Cartopy has been chosen; default routes are visibly off, markers jitter, and antimeridian shapes fill the wrong side without an error.
---

# Cartopy

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- PNG frames of a globe or flat map sharing Matplotlib's axes and fonts. For styled tiles use `maplibre-native` or `mapnik`; to reproject data only, `gdal`.
- VCR evidence is **partial**: 0.26.0, 110m data, Linux x86_64. No macOS run, no movie.
- For thematic world maps see `DATA-EQUAL-AREA`; for moving the view, `DATA-MAP-CAMERA`.

## Capability map
| Area | VCR |
| --- | --- |
| [Projections](https://cartopy.readthedocs.io/stable/reference/projections.html) | Orthographic, PlateCarree, Mercator, Mollweide tested |
| [Features](https://cartopy.readthedocs.io/stable/reference/feature.html) | 110m land and coastline tested |
| [GeoAxes](https://cartopy.readthedocs.io/stable/reference/matplotlib.html) | lines, markers, polygons, extent tested |
| Tiles, web services, rasters, GSHHS | untested |

## Install and doctor
```sh
python3.12 -m venv .venv && .venv/bin/pip install cartopy==0.26.0
.venv/bin/python -c "import cartopy; print(cartopy.__version__)"
```
Shapely's wheel bundles GEOS (LGPL-2.1): check before redistributing.

## Smoke test
```sh
cd examples/cartopy-projection-frames && ./run.sh
# expect: cartopy-projection-frames: OK
```
It prints three `KNOWN FAIL` lines first.

## Frame recipe
```python
W, H, half = 960, 540, 1.1 * 6378137 * 960 / 540   # half = metres from centre to side
proj = ccrs.Orthographic(lon, 20)
proj.threshold = 2 * half / W / 4                   # quarter of a pixel
fig = plt.figure(figsize=(W / 100, H / 100), dpi=100)
ax = fig.add_axes([0, 0, 1, 1], projection=proj)
ax.set_xlim(-half, half); ax.set_ylim(-half * H / W, half * H / W)
ax.add_feature(cfeature.LAND.with_scale("110m"), edgecolor="none")
ax.plot([lon0, lon1], [lat0, lat1], transform=ccrs.Geodetic())
x, y = proj.transform_point(lon0, lat0, ccrs.PlateCarree())
if math.isfinite(x):                                # not finite on the far side
    ax.add_patch(Ellipse((x, y), d, d, zorder=5))   # d in metres
fig.savefig(path); plt.close(fig)
```
- **Lower `threshold`.** By default the route was up to 10.2 pixels off, with a kink; with it, 1.25.
- **Draw markers as patches.** `ax.plot` markers snap to whole pixels (up to 0.99 off) and jitter as the globe turns.
- **Give long lines a point every 2 degrees.** A segment whose middle is hidden is joined straight across the globe; one whose ends are hidden may vanish.
- Never save with `bbox_inches="tight"`: 480x270 became 425x290.
- A globe took about 0.4 s a frame at 110m. 50m was many times slower in a probe.

## Silent mistakes
| Input | Result |
| --- | --- |
| No `transform=` | marker at the globe's centre |
| Pacific route in `PlateCarree` | goes over Greenwich; use `Geodetic` |
| Box 170 to -170, `PlateCarree` | fills the long way; write 170 to 190 |
| Clockwise ring in `Geodetic` | fills everything else; use anticlockwise |
| Polar cap in `PlateCarree` | nothing; use `Geodetic` |
| `set_extent([170, -170, ...])` | shows -170 to 170 |

## Data offline
Cartopy downloads Natural Earth on first use, without a checksum. Copy the example's `fetch.py`, which pins it, and set `CARTOPY_DATA_DIR` to the folder holding `shapefiles/natural_earth/`.

PNG bytes repeat. For SVG set `rcParams["svg.hashsalt"]` and save with `metadata={"Date": None}`.

## Troubleshooting
- `URLError`: no data and no network.
- `ShapefileException`: a damaged cached file, never fetched again. Delete it.

## Official docs
- [Documentation](https://cartopy.readthedocs.io/stable/)
- [0.26.0 on PyPI](https://pypi.org/project/cartopy/0.26.0/)
