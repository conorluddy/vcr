# Projected map frames with Cartopy

## Intent and scope

- **Claim:** Cartopy draws Natural Earth land, coastlines, a route and markers in a chosen projection to PNG frames without a display, in the right place, at a fixed size and with repeatable bytes, including while the globe turns.
- **Not covered:** 10m data, borders, tiles and web services, rasters, GSHHS, gridline labels, an encoded movie, macOS.
- **Input:** Natural Earth 110m land and coastline (the card says public domain; the zip carries no licence text and the terms page could not be reached from here), downloaded from the host Cartopy itself uses and pinned by SHA-256 in `fetch.py`. Nothing is committed.
- **Environment:** Linux x86_64 cloud VM, Python 3.12 venv in `output/venv`. The first run needs the network for PyPI and Natural Earth; drawing runs with sockets blocked.
- **Side effects:** writes only the ignored `output/` in this directory.

## Plan, before running

Short probes of the library came before this plan, so some default settings were already expected to fail. They stay in as checks, because they are what a production would write first.

`judge.py` never imports Cartopy. It has its own shapefile reader, even-odd point-in-polygon test, great-circle formula, and formulae for orthographic, equirectangular, Mercator (conformal, ellipsoid) and Mollweide (equal-area). The pixel grid follows from the axis limits that the plan fixes, not from anything Cartopy reports. Frames are 960x540: eight globe views, 24 degrees apart, and three flat maps.

1. `data`: Cartopy's own downloader fetches the same bytes as the pinned zips; with sockets blocked it draws from `CARTOPY_DATA_DIR`; with no data and no network it raises and writes no PNG.
2. `formulae`: Cartopy, pyproj given a hand-written PROJ string, and the formulae agree within 0.01 m at 5,000 points.
3. `land`: every pixel on a 2-pixel grid, more than 3 pixels from a coast, limb, route or marker, has the colour the point-in-polygon test gives.
4. `coast`: coastline pixels lie within 1.5 pixels of the source line, and the source line within 1.5 pixels of a coastline pixel.
5. `sweep`: in 40 seeded random globe views, the drawn land area is within 1% of the disc of the expected area. Fails if a fill inverts or drops out.
6. `route`: drawn pixels and the true great circle are within 1.5 pixels of each other, with `threshold` set to a quarter of a pixel. `route-default` is the same with nothing set.
7. `marker`: the centroid is within 0.1 pixels when drawn as a patch, and absent when the point is on the far side. `marker-default` asks `ax.plot` for 0.5 pixels.
8. `behind`: a line of latitude whose middle is behind the globe is within 1.5 pixels.
9. `repeat`: two processes, the second in reverse frame order, write the same PNG and SVG bytes; every PNG is 960x540.

Wrong inputs that must fail: a globe turned by 1 degree (3), longitude and latitude swapped in a marker (7), a `PlateCarree` route (6), a flooded map (5).

Traps recorded as facts: no `transform=`, routes and boxes across the antimeridian, ring direction, a polar cap, a full parallel, `set_extent`, `bbox_inches="tight"`, default SVG, damaged cache files.

Run `./run.sh --record`, open `output/contact.png`, then `./run.sh`, which must print OK. A failed check stays as `KNOWN FAIL`.

## Changes after the first run

No tolerance was changed. The first runs failed `coast`, `marker` and `sweep`, and later `land`, because of the judge:

- The area outside the globe was white, like the coast; it is now dark, and coast and land area count pixels at least half covered.
- Markers are measured on a second drawing without land, coast or route, because a coast under a marker moved its centroid. A marker cut by the globe's edge is only counted.
- `land` skips 2 pixels beside a coast, not 3: at 3, a globe turned by 1 degree gave a single wrong pixel; now it gives 29. The outermost 2 pixels of the frame are skipped, since a coast just outside had coloured two of them.
- `coast`, `route` and `behind` leave out the outermost pixel along a curved map edge. Without that, `coast` fails there (see below).
- `behind-dense` was added as the way round `behind`.
- The full-parallel trap moved to a view where its ends are hidden; where the whole parallel is visible it is drawn, as a coarse polygon.
- The distance search reports anything over 16 pixels as 16.

## Observation, after running

**Partial**, 2026-12-28, on `vm`: Cartopy 0.26.0, Matplotlib 3.11.2, pyproj 3.8.0 (PROJ 9.8.1), Shapely 2.2.0 (GEOS 3.14.1), Python 3.12, Linux x86_64. Measurements are in `output/measured.json`.

| Check | Observed |
| --- | --- |
| `data` | Cartopy's download equals the pinned files; drawing works with sockets blocked; with no data, `URLError` and no PNG |
| `formulae` | Cartopy and pyproj within 2e-7 m of the formulae; far-side points are not finite |
| `land` | 0 wrong of about 40,000 pixels on each globe and 64,000 to 117,000 on each flat map |
| `coast` | within 1.03 pixels |
| `sweep` | 40 views, worst 0.42% of the disc |
| `route` | within 1.25 pixels |
| `route-default` | **KNOWN FAIL**: up to 10.2 pixels off on globes, 2.85 on flat maps |
| `marker` | within 0.003 pixels; hidden on the far side |
| `marker-default` | **KNOWN FAIL**: up to 0.99 pixels off |
| `behind` | **KNOWN FAIL**: a straight line across the globe, 16 pixels or more off |
| `behind-dense` | within 0.8 pixels |
| `repeat` | PNG and SVG bytes equal in two processes and in reverse order; every frame 960x540 |

Why the three defaults fail:

- **Lines are cut into few pieces.** A projection's `threshold` allows 2% of the globe's width in error, so the route is two straight pieces with a kink. Setting `threshold` to a quarter of a pixel fixes it.
- **Markers sit on whole pixels.** Matplotlib draws `ax.plot` markers at rounded positions, so on a turning globe they jitter against the coast. A patch in projected coordinates does not.
- **A segment whose middle is hidden** is joined straight across the globe. A 60 N parallel from -180 to 180 with both ends hidden and its middle in front is not drawn at all. Points every 2 degrees fix both.

Traps, none of which raises an error:

- Without `transform=`, a marker for Tokyo lands at the centre of the globe, because degrees are read as metres.
- `PlateCarree` from Tokyo to San Francisco goes the long way, over Greenwich. `Geodetic`, or adding 360 to the second longitude, crosses the Pacific.
- A box from 170 to -170 covers 21% of the map in `PlateCarree`; it should cover 1%. 170 to 190 is right. In `Geodetic`, ring direction decides: anticlockwise is right, clockwise fills the other 98%.
- A cap north of 70 N disappears in `PlateCarree`, fills 11% (right) in `Geodetic` anticlockwise and 89% clockwise.
- `set_extent([170, -170, ...])` shows -170 to 170. `set_extent` keeps the image size but not the map's: Europe was 405 pixels wide in a 480-pixel frame. `bbox_inches="tight"` changed 480x270 to 425x290.
- The globe is clipped to a 60-sided outline, so coast in the last pixel at the edge can be missing.
- SVG differs on every save until `svg.hashsalt` is set and the date removed. PNG does not.
- A truncated `.shp` or a missing `.shx` in the cache raises `ShapefileException` and is not downloaded again. The download has no checksum, and is not written to a temporary name first (seen in source).

Wrong inputs, all rejected: globe turned by 1 degree, swapped marker, `PlateCarree` route. The flooded map is arithmetic, not a drawing. Editing `draw.py` by hand to turn every globe by 1 degree made `run.sh` exit 1, with 180 to 774 wrong land pixels on each globe and coasts over 4 pixels off.

Time per frame on a shared 4-core machine: about 0.35 to 0.6 s for a globe, 0.1 s for equirectangular; the whole fixture takes 40 to 70 s depending on load. Before the plan, a probe with 50m data took 4.7 s a frame, and 324 globe views at 110m showed no inverted fill.

Contact sheet (`output/contact.png`), opened: Asia turns to the Americas over eight globes with coasts on the land edges, the red route bends over the North Pacific and passes behind the edge, and green dots sit on Tokyo, San Francisco and Auckland. The flat maps split the route at the sides. The default panel shows the kink; the last row shows the false line, its repair and the two flooded boxes.

Licences, read from the installed wheels: Cartopy BSD-3-Clause; pyproj MIT, PROJ MIT-style; Shapely BSD-3-Clause, but its wheel bundles **GEOS under LGPL-2.1**; Matplotlib its own BSD-style licence; NumPy BSD-3-Clause, bundling the GCC runtime (GPL-3.0 with the runtime exception); certifi MPL-2.0; contourpy, cycler, kiwisolver and python-dateutil BSD; fonttools, pyparsing and pyshp MIT; Pillow MIT-CMU; packaging Apache-2.0 or BSD-2-Clause; tzdata Apache-2.0. The pyproj wheel also bundles libcurl, nghttp2, SQLite and libtiff without their licence texts.

Not established: anything under "Not covered", 50m positions, other projections, and other systems.
