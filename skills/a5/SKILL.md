---
name: a5
description: A5 equal-area pentagonal cell ids for the globe, via a5-js in Node. Load when a world-scale density map needs bins of equal area, or a deck.gl A5Layer needs cell ids; use h3-js for hexagons or city-scale maps and d3 for bins in screen space.
---

# A5

`vcr` below means `node <plugin-root>/cli/vcr.mjs`; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits

- Turns a lon/lat into a cell id, and a cell into its centre, outline, parent and children. Every cell at a resolution has the same area, so counts per cell are densities without a correction.
- It draws nothing. Outlines go to a renderer (`deck-gl`, `three-globe`, `d3`); none of those routes is tested with A5 here.
- Evidence covers a5-js 1.0.0 in Node on macOS arm64: resolution-5 areas measured from outlines, hierarchy, hex ids and coordinate order (`examples/a5-equal-area-cells`).
- Untested: `polygonToCells`, `lineStringToCells`, `gridDisk`, `sphericalCap`, `compact` and the set operations, `migrate`, the Python `pya5`, and deck.gl's `A5Layer`.
- Cells do not nest geometrically: a parent's outline is not the union of its children's. Roll points up by id, not by shape.

## Capability map

From `dist/a5.d.ts` (1.0.0) and the [README](https://github.com/felixpalmer/a5).

| Area | Functions | In the fixture |
| --- | --- | --- |
| Index | `lonLatToCell`, `cellToLonLat`, `cellToBoundary` | all three |
| Hierarchy | `cellToParent`, `cellToChildren`, `getRes0Cells`, `getNumCells`, `getNumChildren`, `getResolution` | all |
| Size | `cellArea`, `cellEdgeLengthAvg` | both |
| Ids | `u64ToHex`, `hexToU64`, `isValidCell` | all three |
| Covering | `polygonToCells`, `lineStringToCells`, `gridDisk`, `gridDiskVertex`, `sphericalCap` | untested |
| Cell sets | `compact`, `uncompact`, `union`, `intersect`, `difference`, `contains`, `count`, `area` | untested |
| Old ids | `migrate` | untested |

Cells per resolution: 12, 60, 240, 960, 3,840, 15,360 for resolutions 0 to 5, four times as many at each step, up to resolution 30.

## Install and doctor

Project-local, exact pin; no global install:

```sh
pnpm add a5-js@1.0.0
node -e "const a=require('a5-js');console.log(a.u64ToHex(a.lonLatToCell([-6.26,53.35],7)))"
# expect: 63ace00000000000
```

`vcr doctor` does not check per-project packages; `vcr tools info a5` reads the project's own.

## Smoke test

```sh
vcr example create a5-equal-area-cells
cd examples/a5-equal-area-cells && ./run.sh
# expect: a5-equal-area-cells: OK
```

Recorded on 2026-12-30: 1,876 cells at resolution 5, each within 0.001% of an equal share of the globe.

## Recipes

```ts
import { cellToBoundary, cellToLonLat, lonLatToCell, u64ToHex, hexToU64 } from "a5-js";

const cell = lonLatToCell([-6.26, 53.35], 7);          // lon first, then lat
const id = u64ToHex(cell);                             // "63ace00000000000"; store this, not the BigInt
const ring = cellToBoundary(hexToU64(id), { closedRing: false, segments: 8 });
const centre = cellToLonLat(cell);
```

- **Lon, then lat.** `h3-js` takes lat first. Swapping them gives a valid cell somewhere else, with no error.
- **Ids are BigInt.** `JSON.stringify` throws on them; convert with `u64ToHex` and `hexToU64`.
- **Density:** count points per cell and divide by `cellArea(resolution)` (square metres), or compare counts directly since every cell is the same size.
- TypeScript brands angles as `Degrees`; cast a plain `[number, number]` at the call.

## Area and latitude

Returned latitudes are WGS84 geodetic, and the cells are equal-area on the ellipsoid. If a scene computes area from an outline with a spherical formula, the result varies with latitude by up to 0.9%; that is the formula, not the cells. Use `cellArea()`, or convert to authalic latitude first (the fixture's `measure.ts` has the closed form).

Outline edges are slightly curved. At 8 segments per edge a cell's outline encloses its area within 0.017%; at 32, within 0.001%.

## Troubleshooting

- A cell is far from the input point: the pair was passed lat first.
- `TypeError: Do not know how to serialize a BigInt`: use `u64ToHex`.
- Cells drawn on a flat map smear across the whole width: the cell crosses the antimeridian or contains a pole; split or skip it. The fixture's picture skips any cell spanning more than 180° of longitude and still shows bands and gaps at the poles.
- Ids from a5-js 0.10 or earlier name other cells: pass them through `migrate()` (untested here). deck.gl 9.4 depends on a5-js 0.10 and deck.gl 10 on 1.x; match the major versions.

## Official docs

- [felixpalmer/a5](https://github.com/felixpalmer/a5) and [a5geo.org](https://a5geo.org) (the site was not read); 1.0.0 ran.
- Licence: Apache-2.0 (`package.json`).
