---
name: zpup
description: Use @zpup/core to turn a JSON scene of flat-shaded solids into a static SVG from any view angle in Node. Load for small pseudo-3D illustrations or stills at several rotations; not for voxel carving, perspective, lighting or text.
---

# zpup

## Use cases and limits
Silent wrong answers first (all rendered without throwing):
- Angles are degrees. Radians render as a tiny turn; only `checkSceneWarnings` says so.
- Solids that cut into each other are painted in the wrong order: 143 wrong pixels for two
  overlapping 40-unit cubes, warning only. Rest solids on faces instead.
- A zero-width box draws as a line. A box far off the image, or `children: []`, gives a blank
  picture with a warning only.
- `renderSvg` never reports warnings. Call `checkSceneWarnings(scene)` yourself.
- One declared colour becomes three face fills (`#6699d9`, `#4b87d2`, `#3377cc`); set
  `shade: false` for the exact colour.
- Default `stroke: 1` adds half a unit around every face (a 40 box covers 42 raster pixels).
  `stroke: 0` leaves faint seams between faces (shared-edge alpha 207 of 255, against 253).

Tested only: 1.4.0, Node 22.19.0, macOS arm64, boxes. At two rotations (one with zoom 1.5)
corners matched a hand projection within 0.005 px; three non-intersecting boxes sorted
correctly at 8 views. Unknown keys, negative sizes, `zoom: 0` and `Infinity` throw
`ZpupValidationError`.

zpup or heerich: use zpup for a JSON scene of arbitrary-size solids turned to any x/y/z angle.
Use heerich for voxel grids with boolean add and remove, or per-face styles. heerich also
documents perspective and orthographic cameras, untested in VCR. Neither is a 3D engine; use
Three.js for perspective and lights.

## Capability map
Documentation is not VCR validation.

| Area | Surface | Status here |
| --- | --- | --- |
| Still | `renderSvg(scene, { precision, nodeIds })` | default options tested |
| Shapes | `box` | tested |
| Shapes | `pyramid`, `cylinder`, `cone`, `hemisphere`, `dot`, `ellipsoid`, `path`, flat shapes, `group` | untested |
| Checks | `checkScene`, `checkSceneWarnings` | probed |
| Looks, motion | `shading`, `outline`, `renderSpinSvg`, `compileScene` | untested |
| Extras | `@zpup/motion`, `inspect`, `kit`, `text`, `mcp` | untested |

## Install and doctor
```sh
npm install --save-exact @zpup/core@1.4.0
```
ESM only, no dependencies, MIT. Check: `node -e "import('@zpup/core')"`, and `vcr doctor`.

## Smoke test
```sh
examples/zpup-scene-rotations/run.sh   # needs node, npm, resvg, magick; network first run only
# expect: zpup-scene-rotations: OK
```

## Scene and rotations
```js
import { checkSceneWarnings, renderSvg } from "@zpup/core";
const scene = { width: 240, height: 180, rotate: { x: -25, y: 35 }, children: [
  { type: "box", width: 70, height: 44, depth: 30, color: "#3377cc" } ] };
const warnings = checkSceneWarnings(scene);
const svg = renderSvg(scene);
```
- x right, y down, z toward the viewer; (0, 0) is the image centre; 1 unit is 1 px at zoom 1.
- A point is rotated about z, then y, then x. Negative `rotate.x` looks down from above.
- Projection is orthographic, coordinates printed to 2 decimals.
- Output was byte-identical across processes, also with `Math.random` and `Date.now` trapped.
  Upstream does not promise the same SVG across versions, so pin exactly.
- No CLI: parse JSON yourself and pass the object (a string throws).

## Troubleshooting
- `ZpupValidationError`: `issues` lists each problem with its path and a fix.
- Faint lines inside a solid: keep the default stroke, or give `stroke` a small width.

## Official docs
- [README at 1.4.0](https://www.npmjs.com/package/@zpup/core/v/1.4.0), with `llms.txt` and
  `schema.json` in the package
- [Repository](https://github.com/rxolve/zpup)
