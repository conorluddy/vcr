# prettymapp draws a poster map from an OSM file on disk

## Intent and scope

- Tool/version: prettymapp 0.7.0 (PyPI wheel, MIT, published 2026-07-08, repository chrieke/prettymapp), with osmnx 2.2.0 and matplotlib 3.11.2.
- Claim: map geometries already on disk (an OSM XML file, or the GeoJSON saved from it) become a print-style poster map still, PNG and SVG, in a preset style and in an edited palette, with everything in the right place, order, colour and width, and no network.
- **Downloads and real cities were not tested.** Overpass and Nominatim are refused on this network, so `get_osm_geometries` and `get_aoi(address=...)` never met a real server. Only their failure with no server, and the cache with a stand-in on localhost, are looked at.
- Exclusions: the Streamlit app, animation, text rotation, other fonts, speed on a large city, macOS and Windows.
- Input: `town.py` writes an invented town in open ocean (60 N, 20 W) into ignored `output/`. No OpenStreetMap data is used, so no ODbL terms apply here. **Real OSM data is ODbL**: a video made from it must credit "© OpenStreetMap contributors" and point to openstreetmap.org/copyright.
- What the plotting part accepts, from the source: a GeoDataFrame in degrees with `geometry`, `landcover_class` and, for streets, `highway`; plus the bounds of the map area. `get_osm_geometries_from_xml` makes one from a file through osmnx's `features_from_xml` and the same clean-up as the download.
- Independent side: `own.py` (standard library and numpy) reads the XML itself, sorts tags into layers with its own table, and projects through its own WGS84 east-north plane at the map centre. `judge.py` never imports prettymapp, osmnx, Shapely, pyproj or matplotlib. resvg rasterises the SVG.
- Network: PyPI at install only.

## Plan, before running

prettymapp's source was read first, so several traps are expected. Nothing had been rendered. `./run.sh --record`, then `./run.sh`. Every check is gating; one that fails stays as KNOWN FAIL.

Pictures: *round* (preset Peach, circle of 500 m, title, 3 pt contour, 3600 px); *rect* (own palette without dots, square area, 3 pt contour, 3600 px); *wide* (own palette, 16:9 area, full bleed, 1920x1080); *clear* (round, no background, transparent, 1200 px).

1. `size`: the PNGs have those sizes; the SVG is 864 pt square.
2. `areas`: at 20,000 seeded points of round, rect and wide, more than 7 px from any outline or street edge, the colour is that of the topmost layer there, lake island and courtyard holes included. Exactly equal for plain layers; between the two given colours for dotted ones.
3. `streets`: every 5 m along each street the street colour lies within 3 px of the own line, on the bridge over the lake too, except under a building, where the building shows.
4. `positions`: centroids of free-standing buildings are within 3 px of the own projection (round, rect).
5. `aspect`: pixels per metre north and east, fitted from those centroids, agree within 0.5 % at 60 degrees north.
6. `widths`: each street class is as wide as its documented points at 300 dpi, within 0.35 px (rect).
7. `edge`: nothing is drawn outside the round and the square edge, and features that cross it are drawn up to it.
8. `contour`: a line of the given colour and width runs round the edge (round, rect).
9. `title`: ink width within 2 % of Pillow's for the same font file and size; centre within 1 % of the map width and baseline within 4 px of the given position.
10. `svg`: rasterised by resvg, the round SVG passes `areas` and `streets`.
11. `transparent`: *clear* has alpha 0 outside the circle and on bare ground, 255 on buildings.
12. `geojson`: the cleaned table saved as GeoJSON, read back and drawn, gives the same PNG bytes.
13. `repeat`: a second process with another `PYTHONHASHSEED` gives the same PNG bytes, and the same SVG bytes with a fixed `svg.hashsalt` and no date.
14. `offline`: that second process has networking cut off and dead proxies, and leaves nothing in its working directory.

Wrong inputs that must be caught: one building moved by 10 m (4); a map drawn without the latitude correction (5); one colour off by one level (2); streets and buildings swapped in the expected order (3).

Traps, recorded as observed: unknown or misspelt layer names; a layer with no features; a file with none; no area given; round shape with uncut data; multipolygons left whole, or with a missing member; tags that hide a building; streets and rivers that vanish; order when two layers share a level; outlines over bridges; metres instead of degrees; editing a preset in place; building colours when a building is added; letters the title font lacks; a long title; the credit line; many figures in one process; online calls with no network; a stale cache; SVG bytes by default.

Stop conditions: a wrong input is not caught, or the plotting part needs a download.

## Observation

Executed 2026-12-29 on `vm`, Linux x86_64, Python 3.13.18. **Partial: 11 of 14 checks pass; `areas`, `edge` and `svg` are KNOWN FAIL, all three from one cause.** The default background does not reach the edge of the picture. It stops 13 to 16 px short at 3600 px (matplotlib's layout padding), leaving a white rim with a thin darker line inside it. 188 of 14,247 judged points of *round* fall there, 169 in the SVG. Away from the rim no point is wrong in any picture. `savefig(facecolor=bg_color)` fills the rim but keeps a 2 px line; `bg_shape=None` with a `facecolor`, as in *rect* and *wide*, has neither.

- Buildings: 174 (round) and 196 (rect) centroids within 2.1 and 2.7 px. Most of that is the correction for latitude: it is made on a sphere, so north is 0.17 % longer than east at 60 degrees. No visible stretch.
- Widths: all eight within 0.01 px of points x dpi / 72 (motorway 16.67 px, footway 2.92 px).
- Edge line 12.0 to 12.1 px where 12.5 was asked. Title 1,331 px wide against Pillow's 1,332, 4.5 px right of centre, 0.9 px off the baseline.
- Same PNG bytes from the saved GeoJSON, from a second hash seed and with networking cut off; same SVG bytes with `svg.hashsalt` set and no date. `offline` needs `unshare`, so it fails on a machine without it.
- Wrong inputs: all four caught.
- The sheet shows a cream poster with a round map, yellow, orange and red houses, a dotted lake with an island and a bridge, and a hand-lettered KALDVIK; a night-blue square map with a coral frame; the same palette full bleed at 16:9; and the cut-out on grey. In Peach the car park (`other`) has the colour of the background, so only its outline shows.
- About 65 s of processor time in all. Every timed run was on a machine loaded by other work (74 and 84 s of wall time at a load near 20), so the time on an idle machine is not known.

Accepted without an error, and wrong (`traps` in `expected/summary.json`):

- A misspelt layer in the style, an unknown class in the table, MultiPolygon rows and an empty table are skipped. The picture just lacks them.
- Never drawn: rivers and piers as lines, `primary_link`, `living_street`, `path`, `landuse=residential`, footway areas, pedestrian lines. `natural=wood` is grass, not forest.
- **A second tag can remove a feature.** A building with `landuse=retail` and a park with `natural=scrub` vanish; a building with `amenity=parking` becomes a car park.
- A lake with one shore way missing from the file vanishes.
- `shape="circle"` only bends the frame line. Data read without `aoi` fills the corners.
- Layers with the same `zorder` are drawn in file order: a forest that comes before its park is hidden.
- `hatch_c` draws the layer's outline above everything, so a lake's shore crosses the bridge.
- A table in metres is drawn stretched (0.8 where 1 is right).
- `STYLES["Citrus"].copy()` is shallow: editing a layer in place changed the preset.
- With several `cmap` colours, one building added in front recoloured 8 of 15 others. The colours are random, not a meaning.
- A title wider than the picture shrank the map to 14 % of its width. Turning the layout engine off kept it.
- The one font lacks some letters: Cyrillic, Japanese and one letter of ŁÓDŹ became boxes, with only a Python warning.
- The background dots show with `bg_shape="circle"` but not with the default rectangle.
- Figures stay open until closed (matplotlib warns after 20).

Loud: streets without a `highway` column (`KeyError`), a file or area with nothing usable (`OsmDataError`).

Network: importing, `get_aoi(coordinates=...)` and the file route asked for nothing. With DNS failing (simulated) and dead proxies, `get_osm_geometries` tried Google's DNS service at 8.8.8.8, then Overpass, paused 60 seconds (recorded, not waited for) and raised `requests.exceptions.ProxyError`, not prettymapp's own `OsmDataError`. `get_aoi(address=...)` raised `GeoCodingError`. With a stand-in on localhost the fetch step gave the same table as the file route, saved the answer in `./cache/`, and returned the old map after the data changed.

The credit line reads "© OpenStreetMap / prettymapp | prettymaps", 9 pt, lower right. It is on by default and is off here because the town is invented.

### Changed after the first run

No check or tolerance in the plan changed. The first run of the judge also failed `streets` and `positions`, through limits of the judge's own that the plan does not mention: it asked for more than two places under a building (round has two; now at least one) and found too few free-standing houses (16; it now allows closer neighbours and masks them out). Counting failures away from the rim was added to name the cause.

Licences, from the installed files: prettymapp MIT; its bundled title font, Permanent Marker, names Apache-2.0 in its name table, but the wheel ships no copy of that licence. matplotlib has its own BSD-style licence and bundles FreeType (FTL or GPL-2.0+). Shapely bundles GEOS (LGPL-2.1). NumPy bundles the GCC runtime (GPL-3.0 with exception). certifi is MPL-2.0. The rest are MIT, BSD, Apache-2.0 or MIT-CMU. This matters if the venv is redistributed, not for rendered stills.
