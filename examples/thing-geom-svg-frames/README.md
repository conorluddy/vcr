# thi.ng geom, hiccup-svg and color: SVG frames as a function of time

## Intent and scope

- Tool: `@thi.ng/geom` 8.3.41, `@thi.ng/hiccup-svg` 5.6.26, `@thi.ng/color` 5.8.36 (npm, published 2026-12-16 by `thi.ng`). The newest releases (8.3.43, 5.6.28, 5.8.38) were two days old; their code is identical, only dependency ranges differ.
- Claim: in Node, `frame(t)` built from these packages is a pure function of time, its shapes have the areas, lengths, even spacing, offsets and clipped outlines the arguments ask for, its colours match CSS, and the SVG text draws there in Chromium.
- Exclusions: the other umbrella packages, 3D shapes, tessellation, `smoothPoly`, path booleans, `geom-sdf` offsets, gradients and image nodes, themes and random palettes, speed, macOS.
- Sources: the packages' own type declarations and READMEs, npm metadata, https://github.com/thi-ng/umbrella (README: now a read-only mirror of https://codeberg.org/thi.ng/umbrella). Checked 2026-12-28.
- Judges, independent of the tool: closed forms; `clipper2-wasm` 0.4.0 for clipping and offsets; `colorjs.io` 0.7.1 and Chromium for colour; Chromium's SVG geometry and pixels.

## Plan, before running

Written after reading the package source and a scratch probe of the API, before the first fixture run. The probe already showed that polygon `offset` and one `resample` count look wrong; those checks stay.

Checks (`result.json`), with deliberately wrong inputs that must be rejected (`controls`):

1. `measures`: `area` and `arcLength` of a circle, rectangle, star and hexagon equal closed forms within 1e-9 relative.
2. `resample_spacing`: samples of a square and a star lie on the outline at equal distances along it, within 1e-6.
3. `resample_count`: `num: n` gives n points on a closed shape and n + 1 on an open one, for n = 3 to 200.
4. `clip_convex`: 400 seeded cases, stars and rectangles against rotated regular polygons and edge-aligned rectangles, both windings: area within 0.01 of Clipper2.
5. `offset_circle_rect`: offsets have the closed-form size. `offset_polygon`: a square and a hexagon offset by 10 match Clipper2's miter offset within 0.1 per cent.
6. `inputs_unchanged`: each function used leaves its input shape as it was.
7. `frames_pure`: 24 frames in order, shuffled, and in a second process are the same text; the shuffled Chromium capture matches too.
8. `svg_geometry` in Chromium at four times: outline length, dot centres against `getPointAtLength`, clipped region against `isPointInFill` of both source shapes, arc, ring radii, title text. Tolerance 0.01 px.
9. `svg_pixels`: the painted colour at each dot centre equals Chromium's own `oklch()` within 1/255.
10. `colour_grid`: in-gamut OKLCH grid through `css()` within 1/255 of Chromium and Color.js.

Traps are recorded in the same file as observed facts, not as passes: concave clips, attributes lost by functions, corner radii, hue and angle units, hue mixing, linear `rgb`, out-of-gamut colours, NaN, escaping, full circles, matrix precision, shared state.

Stop if a judge disagrees with its own closed form. Run `./run.sh --record`, open `output/sheet.png`, then `./run.sh`.

## Observation

2026-12-28, Linux x86_64, Node 22.24.0, Chromium 159.0.8154.112. Result: **partial**. Nine checks pass; three fail and stay as `KNOWN FAIL`.

| Check | Observed |
| --- | --- |
| `measures` | largest relative error 1.6e-16 |
| `resample_spacing` | largest error 3.2e-12 |
| `resample_count` **fails** | 97 of 198 closed and 100 of 198 open counts return one extra point (first at `num: 10`), on top of the start or end point. The spacing divided by the length is added up until it reaches 1, and rounding leaves it just below. `points.slice(0, num)` corrects the closed case for every n |
| `clip_convex` | 400 cases, largest area difference 0.0012 |
| `offset_circle_rect` | exact |
| `offset_polygon` **fails** | square: 13027.6 against 14400 (9.5 per cent); hexagon: 9347.1 against 9841.6 (5 per cent) |
| `inputs_unchanged` **fails** | 14 functions leave the input alone; `offset` on a polygon overwrites it, and later corners are computed from corners already moved, so the result is lopsided too |
| `frames_pure` | 24 of 24 frames the same in shuffled order, in a second process and in the shuffled capture |
| `svg_geometry` | largest error 0.003 px at the default three decimals; 0 mismatches over 5956 points inside the clipped region |
| `svg_pixels` | 1/255 |
| `colour_grid` | 1861 colours: 1/255 from Chromium, 0 from Color.js |

Every control was rejected: shapes 1 per cent larger, a three-point outline as even samples, a concave clip (area off by 4620), a scene that offsets a polygon kept between calls, the next frame's numbers, a hue 15 degrees off, hue in degrees.

Changed after the first run:

- `svg_geometry` failed at first by 0.019 px against 0.01. The whole error was the arc's `getTotalLength()`, unchanged with six decimals in the SVG; Chromium's own `<circle>` of the same radius measures 0.41 short. The arc is now held to its end points, its radius halfway and its side, with the tolerance as planned.
- Added `css_strings_parsed_like_chromium`, the shared-polygon control, and the trap of a subject cut in two.

Contact sheet: six frames show the escaped title, a turning star of evenly spaced dots with hue running round it, a square turning inside a hexagon and cut by it, a growing arc, and concentric rings. Below: the lopsided, too small polygon offset beside Clipper2's; a square cut to 2500 instead of 3900 by an L-shaped clip, and a U whose two pieces stay joined by an edge; an OKLCH mix from 350 to 20 degrees running through blue and green.

Installation: 45 packages, all `@thi.ng`, 3.4 MB, all Apache-2.0 by manifest; `@thi.ng/sparse` ships no licence file. The three direct packages are pinned to 2026-12-16, but their caret ranges pull 2026-12-23 and 2026-12-26 releases of the others. Those were diffed against the 2026-12-16 set: the only code change is one new function in `@thi.ng/vectors`.

Types: `scene.ts` with the package's own types passes `strict` with `noUncheckedIndexedAccess`, library files checked. Under this repository's `exactOptionalPropertyTypes` it gives 11 error lines, because `attribs` may be undefined; `geom.ts` re-types the functions used.

Not established: macOS, other browsers, the excluded packages, speed.
