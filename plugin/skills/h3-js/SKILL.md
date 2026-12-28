---
name: h3-js
description: Count points into H3 hexagons, fill a polygon with cells and draw them as SVG in Node with h3-js. Load once H3 has been chosen for a geographic hex map; use d3 for flat screen-space hexbins.
---

# h3-js

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Geometry and ids only: h3-js draws nothing. Project its rings with `d3` (d3-geo), or pass cell ids to `deck-gl` (untested).
- Cells are not equal in area: at res 2 the largest hexagon is 1.84 times the smallest. On a world map, colour by count per area (`DATA-RATE-NORMALISE`) in an equal-area projection (`DATA-EQUAL-AREA`).
- VCR evidence covers 4.5.0 in Node 22 on Linux x86_64, resolutions 2 to 4.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| Indexing: `latLngToCell`, `cellToBoundary`, `cellToLatLng` | [Indexing](https://github.com/uber/h3-js#module_h3.latLngToCell) | tested |
| Hierarchy: `cellToParent`, `cellToChildren`, `compactCells` | [Hierarchy](https://github.com/uber/h3-js#module_h3.cellToParent) | parent and children tested; compaction untested |
| Regions: `polygonToCells`, `cellsToMultiPolygon` | [Regions](https://github.com/uber/h3-js#module_h3.polygonToCells) | tested; `polygonToCellsExperimental` untested |
| Traversal: `gridDisk`, `gridRing`, `gridDistance` | [Traversal](https://github.com/uber/h3-js#module_h3.gridDisk) | `gridDisk` tested |
| `cellArea`, `getPentagons`, `isPentagon` | [Miscellaneous](https://github.com/uber/h3-js#module_h3.cellArea) | tested |
| Directed edges, vertices, local IJ | [Edges and vertices](https://github.com/uber/h3-js#module_h3.cellToVertex) | untested |

## Install and doctor
```sh
pnpm add h3-js@4.5.0 d3-geo@3.1.2
```
A project-local library: `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/h3-js-hex-aggregation && ./run.sh
# expect: h3-js-hex-aggregation: OK
```

## Recipe: points to hexagons
```js
import { geoAzimuthalEqualArea, geoPath } from 'd3-geo';
import * as h3 from 'h3-js';

const tally = new Map();
for (const [lng, lat] of points) {
  const cell = h3.latLngToCell(lat, lng, 4); // lat first
  tally.set(cell, (tally.get(cell) ?? 0) + 1);
}
const path = geoPath(geoAzimuthalEqualArea().rotate([-lng0, -lat0]).scale(4100).translate([640, 360]));
const hexagon = (cell) => ({ type: 'Polygon', coordinates: [h3.cellToBoundary(cell, true).reverse()] });
const shapes = [...tally].sort(([a], [b]) => (a < b ? -1 : 1)).map(([cell, n]) => ({ d: path(hexagon(cell)), n }));
```
- Pass `true` for GeoJSON order (`[lng, lat]`, closed ring); without it, pairs are `[lat, lng]`.
- Sort by cell id so the file does not depend on point order.
- `polygonToCells([outer, hole], res, true)` keeps cells whose centre is inside, with straight edges in lng/lat. Coastal points can sit in cells outside the fill (45 of 3,000 in the fixture), so draw the union of filled and counted cells.

## Zooming between resolutions
- Children do not tile their parent's outline: they poke out and leave notches. A cut or crossfade hides this; clipping children to the parent does not match the data (both treatments untested).
- Rolling counts up with `cellToParent` and re-indexing the points at the coarser resolution give different tallies (36 of 57 cells in the fixture) with the same total. Pick one for the whole shot.
- Keep colour breaks fixed within a shot (`DATA-COLOUR-DOMAIN-STABLE`). Counts change with resolution, so stage any rescale (`DATA-RESCALE-STAGED`).

## Troubleshooting
- Hexagons in the wrong place, no error: lat and lng are swapped. h3-js accepts even a latitude of -140, so check ranges yourself.
- One cell floods the whole map in d3-geo: the ring was not reversed.
- A cell smears across a flat map at ±180°: its raw longitudes jump about 360°. Let d3-geo project it; it splits the cell in two.
- Code that assumes six corners or six neighbours breaks at the 12 pentagons per resolution: 5 neighbours, and 10 corners at res 3.

## Official docs
- [H3 documentation](https://h3geo.org)
- [h3-js repository and API reference](https://github.com/uber/h3-js#api-reference); the 4.5.0 copy ships as `node_modules/h3-js/README.md`
