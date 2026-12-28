---
name: d3-geo-voronoi
description: Compute nearest-site (Voronoi) cells on the sphere as GeoJSON with d3-geo-voronoi, and look up the nearest site to a point. Load once it is chosen for catchment or nearest-city maps and globes.
---

# d3-geo-voronoi

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Nearest-city cells that stay right across the antimeridian and poles. Planar nearest in lon/lat was wrong for 14.9% of the globe.
- Tested: 2.1.0 with d3-geo 3.1.2, up to 1,000 sites, Node 22, Linux x86_64. macOS is untested.
- Symmetric or repeated sites give wrong cells with no error: see Clean the sites.
- Flat local maps: d3-delaunay, inside `d3`. Drawing a 3D globe: `three-globe`.

## Capability map
| Area ([README](https://github.com/Fil/d3-geo-voronoi#api-reference)) | VCR |
| --- | --- |
| `geoVoronoi`: `polygons`, `find`, `delaunay` triangles | tested |
| `geoContour().contour` | tested on one smooth field |
| `links`, `mesh`, `cellMesh`, `hull`, Urquhart graph, isobands | untested |
| Cells in three-globe or other GeoJSON readers | untested |

## Install and doctor
```sh
pnpm add d3-geo-voronoi@2.1.0 d3-geo@3.1.2
```
Project-local; `vcr doctor` does not probe it. It has no types; copy the example's `d3-geo-voronoi.d.ts`.

## Smoke test
```sh
cd examples/spherical-voronoi-map && ./run.sh
# expect: OK: spherical-voronoi-map
```

## Recipe: cells and lookup
```js
import { geoVoronoi } from 'd3-geo-voronoi';
import { geoArea, geoContains, geoPath } from 'd3-geo';
const voronoi = geoVoronoi(sites);            // [[lon, lat], ...]
const { features } = voronoi.polygons();      // one Polygon a site
const path = geoPath(projection);             // any d3-geo projection
features.map((f) => path(f));                 // SVG path data
features[0].properties.site;                  // the site, not an index
voronoi.valid[voronoi.find(lon, lat)];        // nearest site
```
- Compute cells once, then rotate the projection from `t` (GEN-PURE-TIME). The same sites gave the same bytes.
- Rings are clockwise, as d3-geo needs. RFC 7946 is the opposite; reversed, a cell fills everything but itself.

## Clean the sites
- Drop missing values yourself. `NaN` rows vanish and shift `find`'s indices; `[null, null]` becomes a site at 0, 0. Swapped lon/lat is accepted.
- Remove repeats, counting 180 and -180 as one longitude. A repeat of the first site, even 1e-7 degrees off, breaks its neighbours' cells and `find`.
- Grids and rings: move every site by up to 0.01 degrees, seeded. Sites all on one circle leave most of the globe uncovered. In a regular grid, corners land on a pole and d3-geo floods the flat map.
- Then check:
```js
const area = features.reduce((s, f) => s + geoArea(f), 0);
const ok = features.length === sites.length && Math.abs(area - 4 * Math.PI) < 1e-6
  && sites.every((p, i) => features.every((f, j) => geoContains(f, p) === (i === j)));
```
It caught every bad set tried except two exactly opposite sites and nine sites within about 200 m.

## Troubleshooting
- `find` with a radius matches everything: 2.1.0 takes radians, though its README says degrees. A miss is `undefined`; 0 means no limit.
- `find` throws `TypeError` after new data: make a new `geoVoronoi` instead of reusing one.
- `find(NaN, NaN)` returns the previous answer.

## Official docs
- [README](https://github.com/Fil/d3-geo-voronoi) and [npm](https://www.npmjs.com/package/d3-geo-voronoi)
- [d3-geo](https://d3js.org/d3-geo)
