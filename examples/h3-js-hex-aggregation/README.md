# Seeded points aggregated into an H3 hex map

## Intent and scope

- **Claim:** h3-js 4.5.0 turns seeded synthetic points into a correct, repeatable hex map for a scene. Every point is inside the cell drawn for it, every drawn cell's tally is right, cell areas are right, and a polygon fill picks the right cells.
- **Not covered:** deck.gl's or three-globe's own H3 layers, a browser run, animated capture, speed, resolutions other than 2 to 4, `polygonToCellsExperimental`, `compactCells`, edges, vertices and local IJ, and the Python package.
- **Independent judges:** d3-geo 3.1.2 (spherical point-in-polygon and area) and d3-polygon 3.0.2 (planar point-in-polygon). Neither shares code with H3.
- **Input:** made by `scene.mjs` from a fixed seed: an invented island with a lagoon in the mid-Atlantic. No map tiles, no downloaded data.
- **Licences:** h3-js Apache-2.0, d3-geo and d3-polygon ISC, sharp Apache-2.0 (preview PNG only). Read from the installed packages.
- **Environment:** Linux x86_64 cloud VM, Node 22.
- **Side effects:** writes only `node_modules/` and the ignored `output/`.

## Plan, before running

`build.mjs` runs twice in separate processes, writing `map.svg` and `cells.json`. `check.mjs` judges them. Predeclared checks, each with what would make it fail:

| Check | Fails if |
| --- | --- |
| Each of 3,000 island points (res 4) and 2,000 global points (res 3) is inside its own cell and in none of that cell's neighbours, by `d3.geoContains` | the index and the boundary disagree, or cells overlap |
| Recounting all points inside each drawn cell with `d3.geoContains` gives that cell's tally | points are lost, doubled or misfiled. The sum alone would be bookkeeping by our own code |
| Each projected point is inside the path read back from `map.svg` for its cell, by `d3.polygonContains` | the drawing step swaps axes or winding |
| All 5,882 res 2 cells: `cellArea` agrees with `d3.geoArea` to 1e-6, and the d3 areas sum to 4π to 1e-9 | areas are wrong, or the grid has gaps or overlaps |
| `polygonToCells` equals the set of cells whose centre `d3.polygonContains` puts inside the island and outside the lagoon | the fill rule is not "centre inside, straight edges in lng/lat" |
| `cellsToMultiPolygon` of the fill has one hole, and its area equals the sum of its cells | the outline is wrong |
| Two processes give the same bytes, and shuffled points give the same tallies | the result depends on order or on hidden state |

Traps, also predeclared:

- **Axis order:** swapping lat and lng is accepted without an error and misfiles the points. This is also the wrong-input proof: the main check must reject it.
- **Winding:** `cellToBoundary(cell, true)` is counterclockwise, so d3 reads it as the whole globe minus the cell until the ring is reversed.
- **Antimeridian:** cells across ±180° have boundaries that jump about 360° in longitude; d3-geo still gets their area right and splits them in two. A `polygonToCells` box across it matches a planar test in unwrapped longitudes.
- **Pentagons:** 12 per resolution, 5 neighbours each, and point membership still holds inside them.
- **Parent and child:** some points in a child cell lie outside the drawn parent, so rolling child tallies up with `cellToParent` gives different tallies from indexing the points at the coarser resolution, with the same total.

Stop if h3-js needs a network, or a check needs more than a minute. Run `./run.sh --record` once, inspect `output/map.png`, then `./run.sh`, which must print `h3-js-hex-aggregation: OK`.

## Observation, after running

**Pass**, 2026-12-28, on `vm` (Linux x86_64, Node 22.24.0), h3-js 4.5.0. No predeclared check changed. All held on the first run:

- **Membership:** 3,000 of 3,000 island points and 2,000 of 2,000 global points are inside their own cell; none is inside a neighbour.
- **Tallies:** the d3 recount matches all 287 drawn cells. Moving one point between two cells is rejected.
- **SVG:** all 3,000 projected points are inside the path read back for their cell.
- **Areas:** the worst difference from d3 over 5,882 cells was 1.1e-12, and the d3 areas sum to the whole globe.
- **Fill:** 315 cells, equal to the centre test. Leaving out the lagoon is rejected. The outline has one hole, and its area is the sum of its cells.
- **Repeat:** identical bytes from two processes; shuffled points give the same tallies.

What the traps showed:

- **Axis order:** the swapped call never throws, not even for a latitude of -140. None of the 3,000 points is then inside its own cell. Swapping the call in `build.mjs` by hand made `run.sh` exit 1 on the tallies, SVG and shuffled-order checks.
- **Winding:** removing the reversal in `check.mjs` by hand put 0 points inside their own cell and all 5,000 inside a "neighbour", so `run.sh` exited 1.
- **Fill edges:** 45 of the 3,000 points are on the island but in cells whose centre is not, so a map drawn from the fill alone would drop them. On a 60° wide box the fill has 748 cells, matching straight lng/lat edges; great-circle edges, which d3-geo draws, would give 705.
- **Antimeridian:** 8 crossing cells, each split into two pieces by d3-geo, with correct areas. A box across it gave 499 cells, equal to the unwrapped test.
- **Pentagons:** 12 at each resolution, with 5 neighbours. Their boundaries have 10 corners at res 3 and 5 at res 4. All 4,800 points near them are inside their cells.
- **Parent and child:** 204 of 3,000 points roll up to a parent whose outline does not contain them, which changes 36 of 57 coarse tallies. Totals are equal.

**Inspected** `output/map.png` at 1280x720: a hex-covered island with an open lagoon, three bright clusters and a fainter spread where the generator puts them, no gaps, overlaps or globe-filling shapes. The inset shows a parent hexagon with its grandchildren poking out and leaving notches along every side.

Largest over smallest cell at res 2 is 2.33 with pentagons and 1.84 without (`output/measured.json`), so equal counts do not mean equal density on a world map.

**Changes after the first run, none to a check's meaning:** a legend entry for empty cells, the hexagon-only area ratio, and a guard so that a missing SVG path fails the check instead of crashing it.
