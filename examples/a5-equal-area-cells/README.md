# A5 cells measured from their outlines

Status: planned 2026-12-30; not run.

## Intent and scope

- Tool ID and version/build: `a5` (`a5-js` 1.0.0 from npm, exact pin, installed into this example by the pnpm workspace). Node v22.19.0.
- VCR job and exact claim being tested: the card recommends A5 over `h3-js` for world-scale density maps because "every cell at a resolution has the same area", and its notes say "Equal area is the project's claim and was not measured". The claim here: at resolution 5, the area enclosed by each cell's own outline, computed independently of the library, equals an equal share of the sphere. Around it, the facts a scene builder relies on: a cell's centre maps back to it, parents list their children, hex ids round trip, and coordinates are lon then lat.
- How area is measured: `cellToBoundary` gives the outline as lon/lat points. `measure.ts` turns them into unit vectors and sums the solid angles of the triangles from the cell centre to each outline segment (Van Oosterom and Strackee's formula, exact for great-circle triangles). 32 segments per edge is the measurement; 8 is reported beside it to show how much the edge sampling matters. `cellArea()` is not used for this check.
- Explicit exclusions: other resolutions for the outline measurement; `polygonToCells`, `lineStringToCells`, `gridDisk`, `sphericalCap`, `compact` and the set operations; `migrate` and ids from before 1.0; the `pya5` Python package; the deck.gl `A5Layer` and its version match; any rendering beyond one inspection picture; a comparison with `h3-js`.
- Tool documentation and licence sources, checked 2026-12-30: the package's `README.md`, `dist/a5.d.ts` and `package.json` (`Apache-2.0`) as installed. The project site was not read. No assets: sample points come from a seeded generator in `measure.ts`.
- Environment: macOS arm64 (Darwin 25.6.0), Apple M3 MacBook Pro. `resvg` (already on PATH) rasterises the inspection picture only.
- Dependencies, installation plan, permissions, network and expected side effects: `a5-js` 1.0.0 was installed project-locally with `pnpm install` before this plan was written, to read its type declarations; nothing was run. It adds one importer and one package entry to `pnpm-lock.yaml`. No network at run time. Writes stay in ignored `output/`.

## Plan, before running

- Commands: `./run.sh --record`, then `./run.sh`. `run.sh` runs `measure.ts` twice in separate processes and requires byte-identical `result.json`.
- Sample: 2,000 points uniform on the sphere from mulberry32 seed 7, mapped to cells at resolution 5 and de-duplicated.
- Predeclared checks (fixed before any run; each a named boolean in `result.json`):
  - `sampled_cells_are_valid_at_resolution_5`
  - `at_least_1500_distinct_cells_sampled`
  - `every_outline_area_within_0_1pct_of_equal_share`: each cell's outline area is within 0.1% of 4π divided by `getNumCells(5)`.
  - `area_spread_at_most_0_2pct`: (largest − smallest) / mean over the sample.
  - `cell_area_times_count_is_constant_res_0_to_10`: `cellArea(r) × getNumCells(r)` agrees across resolutions within 1e-9.
  - `cell_area_times_count_is_earth_within_0_1pct`: that product is within 0.1% of 4π × (6,371,007.2 m)².
  - `centre_maps_back_to_its_cell`
  - `parent_lists_the_cell_among_its_children`: the parent is at resolution 4, its children include the cell, and there are `getNumChildren(4, 5)` of them.
  - `resolution_3_children_cover_every_cell_once`: the resolution-0 cells' descendants at resolution 3 number `getNumCells(3)`, with no repeats.
  - `hex_ids_round_trip`
  - `bigint_ids_are_rejected_by_json_stringify`
  - `lon_lat_order_dublin_cell_is_near_dublin`: the centre of `lonLatToCell([-6.26, 53.35], 7)` is within two average edge lengths of that point.
  - `swapped_lat_lon_gives_a_different_cell`
- Expected artifacts: `output/result.json`, `output/cells.svg` and `output/cells.png` (every resolution-2 cell on a plate carrée map, for inspection); `expected/result.json` after `--record`.
- Expected failure modes and stop conditions: outline edges that are not great-circle arcs, so that 32 segments under-resolves them; a centre that is not inside its cell; the two runs differing. A false check is kept as `KNOWN FAIL` and the result is partial. Tolerances and the sample are not changed after a run; a measurement error may be corrected and is then stated.
- Reproduction: as above; inspect `output/cells.png`.

## Observation, after running

Not run yet.
