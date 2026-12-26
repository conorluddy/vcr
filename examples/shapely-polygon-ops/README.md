# Polygon union, inset, outset and holes with Shapely

## Intent and scope

- **Claim:** Shapely does the polygon Booleans and offsets a Python scene needs, with areas that match exact formulas, and the result can be written straight to SVG.
- **Not covered:** curves (they become line segments), 3D, geographic projections, large datasets, and equality across GEOS versions.
- **Sources and licences:** [Shapely](https://github.com/shapely/shapely), BSD-3-Clause; the wheel bundles GEOS, LGPL-2.1. Checked 2026-12-26.
- **Environment:** Linux x86_64 cloud VM (Ubuntu 24.04, kernel 6.18), Node 22.24.0.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

- Python 3.12 venv in `output/venv` from the pinned `requirements.txt`.
- A 200 px square, an 80 px disc drawn with 32 segments per quarter, a 20 px inset and outset, a ring and a 400 px route.
- Checks: each area against its formula to one part in a million; the ring has one hole; every shape is valid; the midpoint is (200, 0); a repeat gives the same SVG.

Run `./run.sh --record` once, inspect the output, then `./run.sh`, which must print `shapely-polygon-ops: OK`.

## Observation, after running

Pass, 2026-12-26, on `vm`. Shapely 2.2.0 with GEOS 3.14.1, Python 3.12, NumPy 2.5.5. All checks held. Inspected the SVG in Chromium: merged square and disc, bitten square, rounded outset, sharp inset and an open ring.
