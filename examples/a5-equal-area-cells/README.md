# A5 cells measured from their outlines

Status: pass, 2026-12-30, after an error in this fixture's own area measurement was corrected (see the observation). Thirteen of thirteen checks hold and three runs reproduce `expected/result.json`.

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

Executed 2026-12-30 on `MAC-218F58.station` (Apple M3 MacBook Pro, macOS arm64, Darwin 25.6.0; the machine earlier entries call `Conors-MacBook-Pro-2.local`). `a5-js` 1.0.0; Node v22.19.0; tsx 4.23.15; resvg 0.47.0 for the picture. The plan above was committed (`7d40b8f7`) before `measure.ts` was run.

### First run: 11 of 13, and the measurement was mine to fix

2,000 points gave 1,876 distinct cells of the 15,360 at resolution 5. Eleven checks held. The two area checks did not: outline areas were up to 0.889% from an equal share and the spread was 1.337%, against limits of 0.1% and 0.2%. Using 8 segments per edge instead of 32 moved the error only from 0.889% to 0.892%, so edge sampling was not the cause.

The cause was in `measure.ts`. It read the latitudes a5-js returns as latitudes on a sphere. The library's source (`modules/core/coordinate-transforms.ts` in `dist/a5.js`) works on the authalic sphere and converts to and from **geodetic** latitude at its boundary: `toLonLat` ends with `authalic.inverse(authalicLat)`. A5's cells are equal-area on the WGS84 ellipsoid. Reading a geodetic latitude as spherical distorts area by up to about the ellipsoid's eccentricity squared (0.67%) depending on latitude, which is the size of error seen.

### Correction

`measure.ts` now converts each returned latitude to authalic latitude before taking the solid angle, with the closed form from Snyder (1987, eq. 3-11 and 3-12), written here and not taken from the library's own series. The two thresholds, the sample and every other check are unchanged; every other fact in `result.json` is identical between the two runs. The uncorrected figure is kept in the result as `max_relative_error_if_latitude_read_as_spherical` (0.889%), because it is what a scene would get from a naive area sum.

One further edit, to types only: a5-js brands its angles (`Degrees`), so plain number pairs are cast at the call sites. Strict `pnpm typecheck` required it.

### Run that counts

`./run.sh --record`, then `./run.sh` twice; each ran `measure.ts` twice in separate processes with byte-identical results and printed `a5-equal-area-cells: OK`, with no `KNOWN FAIL`.

- `every_outline_area_within_0_1pct_of_equal_share`: the worst cell is 0.00105% from 4π / 15,360 at 32 segments per edge (0.0168% at 8 segments, so the outlines' edges are slightly curved and finer sampling converges on the equal share).
- `area_spread_at_most_0_2pct`: 0.00147%.
- `cell_area_times_count_is_constant_res_0_to_10` and `cell_area_times_count_is_earth_within_0_1pct`: `cellArea × getNumCells` is 510,065,624,779,439.1 m² at every resolution, against 510,065,624,779,439.2 m² for a sphere of radius 6,371,007.2 m. Cell counts are 12, 60, 240, 960, 3,840 and 15,360 for resolutions 0 to 5.
- `centre_maps_back_to_its_cell`, `parent_lists_the_cell_among_its_children`, `resolution_3_children_cover_every_cell_once`, `hex_ids_round_trip`, `bigint_ids_are_rejected_by_json_stringify`: hold.
- `lon_lat_order_dublin_cell_is_near_dublin`: `lonLatToCell([-6.26, 53.35], 7)` is `63ace00000000000`, centred 22.6 km from the point; the average edge at resolution 7 is 37.4 km. With the pair swapped the cell is `7019e00000000000`.

Inspection: `output/cells.png`, 1440×720, every resolution-2 cell on a plate carrée map. It shows a continuous tiling of five-sided cells with no overlaps or holes across the body of the map. 2 of the 240 cells span more than 180° of longitude and are not drawn (the SVG's closing comment counts them). Cells near the poles and the antimeridian are drawn as bands along the top and bottom edges with dark gaps beside them, which is what a pole and a wrap do on this projection; the picture does not show whether those cells are correct. The picture is for looking at, and no check reads it.

Result: **pass**, with the correction above stated.

What this establishes: with a5-js 1.0.0, the 1,876 sampled resolution-5 cells each enclose an equal share of the WGS84 ellipsoid's area to within 0.001%, measured from their own outlines; the hierarchy, id and coordinate-order facts above hold.

What it does not establish: other resolutions for the outline measurement; the covering, disk and set functions; ids from before 1.0; `pya5`; deck.gl's `A5Layer`; a comparison with `h3-js`.

Reviewer, follow-up and revisit triggers: draw the cells with `deck-gl` or `three-globe` in a capture fixture before relying on them in a scene; re-run on an a5-js upgrade.
