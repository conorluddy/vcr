# Nearest-city cells on the sphere, from d3-geo-voronoi

## Intent and scope

- Tool/version: `d3-geo-voronoi` 2.1.0 in Node, drawn with `d3-geo` 3.1.2.
- Claim: for a set of cities, `geoVoronoi` gives "nearest city" cells as GeoJSON that d3-geo draws correctly on a flat map and on a globe, and `find` returns the nearest city, including across the antimeridian and at the poles.
- Independent judges: `judge.py` works out the nearest city by brute force from 3D vectors, tests cells with its own half-space test, reads pixels back with its own inverse projections, and compares cells with `scipy.spatial.SphericalVoronoi` and triangles with `scipy.spatial.ConvexHull` (Qhull). None of it uses d3.
- Input: city coordinates typed by hand to about 0.1 degree (`cities.ts`), plus seeded random sites. No map tiles and no downloaded data, so the maps have no coastlines.
- Exclusions: three-globe, deck.gl and other GeoJSON readers, browser playback, animated sites, weighted cells, distances on the ellipsoid (the sphere is assumed), and any platform but the one below.
- Docs: https://github.com/Fil/d3-geo-voronoi, checked 2026-12-28.
- Environment: Linux x86_64, Node 22, Python 3.12 or later. Output goes to ignored `output/`.

## Plan, before running

`build.ts` runs the library and writes cells, triangles and `find` answers. `draw.ts` draws them. `judge.py` judges both.

Samples: 100,000 evenly spread points, plus points on and beside the antimeridian, at both poles and on small rings round them. A sample within 1e-9 radians of a tie is left out and counted.

Checks, with what would fail each:

1. `cell-nearest`: every sample is inside the cell of its nearest city and inside no other. Fails on a wrong, missing, overlapping or reversed cell.
2. `find-nearest`: `find(lon, lat)` returns that same city for every sample.
3. `areas`: each cell's area is within 1e-9 sr of SciPy's, and the areas sum to 4 pi within 1e-9.
4. `vertices`: every cell has the same corners as SciPy's, within 1e-9 radians.
5. `delaunay`: triangles equal the Qhull hull faces as sets (2n - 4 of them), and no city is inside any triangle's circumcircle.
6. `drawn`: in a flat map and two globe views filled with one colour per city, every pixel more than two pixels' width from a border has the colour of its nearest city. Fails if d3-geo fills the complement or cuts a cell wrongly at the antimeridian.
7. `dense`: checks 1 to 4 for 1,000 seeded random sites.
8. `regional`: checks 1 to 4 for sites within one hemisphere (European cities) and within one country (Irish towns). Cells then reach round the globe.
9. `repeat`: two processes write the same bytes, and shuffled cities give the same corners and `find` answers.
10. `contour`: `geoContour` on a field that depends only on distance from an axis gives a region within 1% of the true cap's area, with the axis at a pole and on the antimeridian.

Wrong inputs that must fail: longitude and latitude swapped (1 and 2); rings reversed (1 and 6); one corner moved by 0.5 degrees (1, 3 and 4). For comparison, the usual planar way (nearest in lon/lat degrees) is scored on the same samples.

Traps recorded as facts: exact duplicates, two names for one place (180 and -180, any longitude at a pole), 0 to 3 points, points on one great circle, points on one small circle, non-numeric and out-of-range coordinates, `find` with a radius, `find` after new data, ring direction against RFC 7946.

Stop if the package cannot run in Node. A failed check stays as `KNOWN FAIL`.

## Changes after the first run

All ten checks passed on the first run, and no tolerance was changed.

- **Samples.** Only the 50 cities get all 104,910 samples; other sets get a fifth of them (20,982), because the first run took almost a minute. Those are now asked in shuffled order: `find` starts from its previous answer, and an ordered sweep hid its failures on a repeated site.
- **`drawn`** covers four globe views, not two.
- **`regional`** now also asks d3-geo's own containment test.
- **More traps.** The grid, nudged, near-duplicate, opposite-pair, town and street sets were added after a probe showed that symmetric and repeated sites go wrong. They are recorded as facts, like the planned traps.
- **`selfCheck`** was added to find out whether a short test in a production would have caught them.

## Observation, after running

Run 2026-12-28 on `vm`, Linux x86_64, Node 22.24.0, `d3-geo-voronoi` 2.1.0, `d3-geo` 3.1.2, SciPy 1.18.1, NumPy 2.5.5. Result: **pass**, for sites that are distinct and not laid out symmetrically.

| Check | Observed |
| --- | --- |
| `cell-nearest` | 0 of 104,910 samples wrong for 50 cities |
| `find-nearest` | 0 of 104,910 wrong |
| `areas` | worst cell 2.2e-15 sr from SciPy; sum is 4 pi to 1e-14 |
| `vertices` | worst corner 1.8e-15 radians from SciPy's |
| `delaunay` | 96 triangles, the same set as Qhull; no city inside a circumcircle |
| `drawn` | 0 wrong of 646,610 flat pixels and of 220,142 to 227,366 on each of four globes (about 10% and 38% left out near borders, limb and background) |
| `dense` | 0 wrong for 1,000 random sites; corners within 4.8e-13 |
| `regional` | 0 wrong for 14 European cities and 9 Irish towns |
| `repeat` | same bytes from two processes; shuffled cities move no corner by more than 1e-15 and change no answer |
| `contour` | cap areas 0.998 of the true area at the pole and on the antimeridian |

Wrong inputs, all rejected: swapped longitude and latitude, 19,427 of 20,982 samples wrong; reversed rings, every sample and every flat pixel wrong; one corner moved by half a degree of latitude, 4 samples wrong and area and corner errors far over the limits. Editing `build.ts` by hand to call `find(lat, lon)` made `run.sh` exit 1. Planar nearest in lon/lat degrees is wrong for 14.9% of the evenly spread samples.

Traps. None of these raises an error unless it says so:

| Sites | Cells | d3-geo fill | `find` |
| --- | --- | --- | --- |
| 1, 2, 3 or 4 cities | right | right | right |
| 12 on the equator, 6 on one meridian circle, 12 on one parallel | **wrong**: most of the sphere uncovered | **wrong** | right |
| Equator with one site moved 0.01 degrees | right | right | right |
| Parallel with one site moved 0.01 degrees | right | **wrong** | right |
| 30-degree grid of 60 sites | right | **wrong**: some fills cover the whole map | right |
| The same grid, every site moved up to 0.01 degrees | right | right | right |
| First site repeated, exactly or 1e-7 degrees away | **wrong**, also for its neighbours | **wrong** | **wrong** |
| First site and another 1e-4 degrees away | right | right | right |
| A later site repeated, or both poles' names for one pole | right, but one cell fewer | right | right |
| The same place as 180 and -180 | **wrong**, though areas sum to 4 pi | **wrong** | **wrong** |
| Two exactly opposite sites | **wrong** | **wrong** | right |
| 9 sites across about 2 km | right | right | right |
| 9 sites across about 200 m | **wrong** | **wrong** | right |

- The grid and parallel fills fail because several sites are equally far from a pole: the cell corner lands on the pole and is written with different longitudes (`[90,-90],[0,-90]`), and d3-geo then takes the outside for the inside. The polygons are right by our own test. In a probe drawing, the flat map was flooded and a globe view looked right.
- `selfCheck` (one cell a site, areas summing to 4 pi, each site inside its own cell only by `geoContains`) caught every wrong set except the opposite pair and the 200 m street.
- Invalid coordinates are dropped silently, and `find` then returns an index into the remaining sites (`voronoi.valid`): with one `NaN` row inserted, reading it from the input array named Beijing for a point beside Tokyo. `[null, null]` is kept as a site at 0, 0; latitude 140 and longitude 540 are accepted.
- The upstream README says `find`'s third argument is in degrees and a miss returns null. In 2.1.0 it is radians and a miss returns `undefined`: 5 "degrees" matched from anywhere. A radius of 0 means no limit. `find(NaN, NaN)` returns the previous answer.
- Giving a used instance fewer sites and calling `find` throws `TypeError`, because it starts from the old answer. A new instance works. Two copies of the first site plus one other also make `find` throw.
- Rings are clockwise, which d3-geo needs. RFC 7946 asks for the opposite, and in d3-geo a reversed cell fills everything but itself (0.992 of the sphere for Dublin's 0.008).

Contact sheet (`output/contact.png`), opened: the flat map is tiled without gaps, no neighbours share a colour, and each dot is in its own cell. Anadyr, Suva, Auckland and McMurdo continue across the left and right edges; the South Pole cell runs along the bottom and Longyearbyen's along the top. The four globes show the same cells closed over both poles and the antimeridian. Some labels overlap near the limb. The last panel, with rings reversed, is flooded with one colour.

Licences, read from the shipped files: `d3-geo-voronoi`, `d3-array`, `d3-delaunay`, `d3-geo`, `d3-tricontour`, `d3-scale`, `delaunator` and `internmap` ISC; `robust-predicates` Unlicense. No types are shipped or published, so `d3-geo-voronoi.d.ts` declares the parts used.

Not established: other platforms, everything under Exclusions, and how fast it is. Revisit on a release after 2.1.0 or a new `d3-geo`.
