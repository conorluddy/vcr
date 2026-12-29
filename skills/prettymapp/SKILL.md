---
name: prettymapp
description: Draw a print-style poster map still (PNG, SVG, transparent) from a local OpenStreetMap file with prettymapp in Python. Load before making a map title card with it, because it drops features and layers without an error.
---

# prettymapp

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- One stylised map still. Moving maps: `maplibre-native`. River lines or your own layers: `mapnik`.
- Evidence: 0.7.0, Linux x86_64, one invented town at 60 N, against an own projection. **Downloads and real cities are untested.**
- Real OSM data is ODbL: credit "© OpenStreetMap contributors" (`DATA-SOURCE-LINE`).

## Silent failures
- **The default background leaves a white rim** (KNOWN FAIL). Use `bg_shape=None` and `savefig(facecolor=...)`.
- **Never drawn:** river and pier lines, `primary_link`, `living_street`, `path`, MultiPolygon rows, misspelt or unknown layers.
- **A second tag removes a feature:** a building with `landuse=retail`, a park with `natural=scrub`. Count rows per `landcover_class`, and look.
- **A title wider than the picture shrinks the map**, to 14 % in the test.
- Title letters the font lacks (Cyrillic, Japanese, some Polish) become boxes. Leave `name_on` off and set the title elsewhere.
- `shape="circle"` does not cut the data; `aoi` does.
- Equal `zorder` means file order: a forest can hide under its park.
- `hatch_c` draws a lake's outline over its bridge.
- Several `cmap` colours are dealt at random; one new building recoloured 8 of 15 others.
- `STYLES[...].copy()` is shallow. Use `copy.deepcopy`.

## Capability map
| Area | VCR |
| --- | --- |
| `get_osm_geometries_from_xml`, `get_aoi(coordinates=)`, `Plot`, `STYLES` | tested |
| `get_osm_geometries`, `get_aoi(address=)` | only without a server |
| Own `landcover_classes`, `text_rotation`, the Streamlit app | untested |

## Install and doctor
```sh
uv pip install prettymapp==0.7.0
python -c "from importlib.metadata import version; print(version('prettymapp'))"
# expect: 0.7.0
```
`vcr doctor` does not probe Python packages.

## Smoke test
```sh
cd examples/prettymapp-poster-map && ./run.sh
# expect: KNOWN FAIL: areas
# expect: KNOWN FAIL: edge
# expect: KNOWN FAIL: svg
# expect: prettymapp-poster-map: OK
```

## Recipe
A full-bleed 1920x1080 still:
```python
import copy
from matplotlib.pyplot import close
from prettymapp.osm import get_osm_geometries_from_xml
from prettymapp.plotting import Plot
from prettymapp.settings import STYLES
from shapely.geometry import box

style = copy.deepcopy(STYLES["Peach"])
style["urban"]["cmap"] = ["#F2C14E"]
lat, lon, dlat = 60.0, -20.0, 0.00222
dlon = dlat * 16 / 9 / 0.5            # 0.5 = cos(lat)
area = box(lon - dlon, lat - dlat, lon + dlon, lat + dlat)
table = get_osm_geometries_from_xml("town.osm", aoi=area)
print(table.landcover_class.value_counts())
fig = Plot(table, area.bounds, style, bg_shape=None, bg_buffer=0,
           credits=False, dpi=150).plot_all()
fig.set_layout_engine("none")
fig.axes[0].set_position([0, 0, 1, 1])
fig.set_size_inches(12.8, 7.2)
fig.savefig("map.png", facecolor="#10243A")
close(fig)
```
- `credits=False` suits invented data only.
- Round poster: `get_aoi(coordinates=(lat, lon), radius=500)`, latitude first. Without `set_size_inches` the picture is 12 in square: 3600 px at 300 dpi.
- Overlay: `bg_shape=None`, `savefig(..., transparent=True)`.
- Pin the data: `table.to_file("map.geojson")`, read with geopandas, redraws the same bytes. Keep degrees.
- Stable SVG: `rcParams["svg.hashsalt"] = "x"` and `metadata={"Date": None}`.
- Street widths are points: at 300 dpi a footway is 2.92 px.

## Troubleshooting
- `OsmDataError`: nothing usable in the file or area.
- `KeyError: 'highway'`: street rows need that column.
- Offline, a download pauses 60 s, then raises `ProxyError`. Answers are cached in `./cache` and reused after the map changes.

## Official docs
[Repository and README](https://github.com/chrieke/prettymapp)
