# zpup: a JSON scene at two rotations against a hand projection

## Intent and scope

- Tool: `@zpup/core` 1.4.0 (npm, published 2026-12-07, MIT, no runtime dependencies). Checked
  2026-12-29 against the npm registry and https://github.com/rxolve/zpup (MIT `LICENSE`, last
  push 2026-12-07, one author, 26 stars, not archived).
- Tarball integrity (checked by `run.sh`):
  `sha512-bAbAS63rlbiPKjrl5cFvfWMyRAP0C9qD8NX+mi+MMDCYPFMNluhCOtbu5dPOsysbq5LxpXANjMJAq7y2LzR7eg==`
- Claim: a box described in JSON and rendered by `renderSvg` at two view rotations puts its
  corners where a hand projection says, to the SVG's printed precision.
- Excluded: round shapes, paths, groups with their own transforms, shading, outlines,
  `renderSpinSvg`, the other `@zpup/*` packages and the MCP server, other platforms.
- Environment: macOS arm64, Node, no GPU. resvg and ImageMagick only check the output.
- Input: invented scenes in `scenes.json`. Network: the npm registry on the first run only.
  Writes only under `output/`.
- Before writing this plan the package's `llms.txt`, type files and parts of `dist/` were read,
  and `resvg`/`magick` versions checked. The library had not been run.

## Plan, before running

The documented projection (`llms.txt` "Conventions", `docs/decisions.md`): x right, y down,
z toward the viewer; degrees; a point is rotated about z, then y, then x; positive z is
clockwise on screen, positive y moves +x away, positive x moves +y toward the viewer;
orthographic; origin at the image centre; one unit is one pixel at `zoom: 1`. `check.mjs`
implements exactly that with its own arithmetic and imports nothing from the library.

Command: `./run.sh`. Checks:

1. Views A `{x:-25,y:35}` and B `{x:20,y:-50,z:15}` (zoom 1.5), box 70x44x30 translated to
   (12,-9,7) on a 240x180 image: the SVG holds exactly one path per face whose normal points to
   the viewer, and every vertex is within 0.0051 px of a hand-projected corner of that face.
   Limit: coordinates are printed with 2 decimals, so rounding is at most 0.005.
2. Negative controls, which must fail: view B's expectation against view A's SVG, and a checker
   that rotates x first instead of z first against view B.
3. Depth order: three boxes that do not cut into each other (a floor slab, a block resting on
   it, a second block), flat colour per box, at 8 views. Rasterised by resvg, every pixel more
   than 1.5 px from any projected edge has the colour an orthographic ray cast gives (nearest
   box, else transparent). Limit: 0 wrong pixels, since the library claims exact order for
   boxes that only touch and 1.5 px clears antialiasing. Negative control: a ray cast that
   takes the farthest box must disagree.
4. Two separate processes write byte-identical SVGs, also with `Math.random` and `Date.now`
   replaced by functions that throw.
5. `probes.mjs` records what bad or odd input does (no pass limit; the record must reproduce).

Stop if the tarball hash differs or the package does not load.

## Observation, after running (2026-12-29, MAC-218F58.station)

macOS 26.6 arm64, Apple M3, Node 22.19.0, resvg 0.47.0, ImageMagick 7.1.2-36. All planned
checks passed on the first run; the probes for fills, raster sizes, intersecting boxes and the
shared-edge alpha were added after it, and `expected/` re-recorded.

- Corners: 3 faces and 3 paths in both views; worst error 0.0048 px (A) and 0.0046 px (B).
- Depth order: 0 wrong of about 45,000 compared pixels in each of 8 views, with 946 to 2,740
  pixels per view where boxes overlap. All three negative controls failed as they should.
- Two processes and the trapped-random run wrote identical bytes. A grep of the package's
  `dist/` finds no `Math.random`, `Date.`, `performance.now` or `crypto`.
- Reruns: passed again, after `rm -rf output`, and with every proxy pointed at a dead port
  (the same proxies made a fresh `npm install` fail with `ECONNREFUSED`).
- Looked at all ten renders: boxes read as solids, the order is right from above, below and
  behind, and with `stroke: 0` faint hairlines show where two faces of one box meet (alpha 207
  of 255 at the shared edge, 253 with the default stroke).
- Bad input: unknown keys, wrong types, negative sizes, `zoom: 0` and non-finite angles throw.
  These render without error: radians (only `checkSceneWarnings` mentions it), a zero-width box
  (a line), a box far outside the image (warning only), an empty `children` (blank, warning
  only) and two boxes cutting into each other (143 pixels in the wrong order, warning only).
- One declared colour comes out as three fills (`#6699d9`, `#4b87d2`, `#3377cc`) unless
  `shade: false`. The default `stroke: 1` rounds each edge outward by half a unit: a 40-unit
  box covers 42 pixels in the raster (30 to 70 plus antialiased half units).

Licence: MIT (package `LICENSE`, copyright 2026 rxolve); no dependencies, no bundled binaries
or models. Not established: anything listed under Excluded, other rasterisers or browsers,
other platforms, and scenes larger than a few solids.

Side effects: `run.sh` writes only under `output/` (its own npm cache). Exploring before the
plan with `npm view` and `npm pack` did leave entries in the user's npm cache.
