---
name: ply2d
description: Turn a small voxel or mesh model into stacked-slice pixel art that rotates on seek time in a 2D canvas, with ply2d. Load before importing any .vox, .glb or .obj with it, since version 0.1.1 mirrors them silently. VCR evidence is one small model on Linux x86_64.
---

# ply2d

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Use it to turn a small model as pixel art. Drawing in the browser was right; importing and the turntable sheet were not (evidence: partial).
- Flat sprites: `pixelbolt`. Voxels as SVG: `heerich`. Smooth 3D: `three-js`.

Silent in 0.1.1 (exit 0, no message):
- **Every `.vox`, `.glb` and `.obj` comes in reversed in depth**: mirrored, back to front. Flip it (below).
- **`convert --sheet` is unusable:** the model turns about its corner, not its centre; 1 of 8 directions was right, and some were cut off. Capture frames instead.
- **GLB colours:** `baseColorFactor` is not converted from linear (green 40,160,70 became 5,90,16). Use a PNG texture and write `baseColorFactor: [1,1,1,1]` out; if it is absent, texture colours are multiplied by 0.78.
- **GLB content:** JPEG textures become flat grey, triangle strips vanish, a Draco file becomes 1 voxel, and alpha 0.3 draws opaque.
- **GLB and OBJ shape:** faces inside the bounding box gain a one-voxel shell. `.vox` slices are exact.

## Capability map
[README](https://github.com/danielwh2/ply2d#readme); types ship in `dist/`.
- `ply2d`: `createSpriteStack`, `createVolume`. Tested.
- `ply2d/importers`: vox, glb, obj, PNG strip and manifest tested; aseprite and carve untested.
- CLI `convert`: tested. `inspect`: untested.
- `ply2d/scene`: only `createLoop` tested (real time). `cache`, `rig`, `fx`, `react`, engine adapters: untested.

## Install and doctor
```sh
pnpm add ply2d@0.1.1   # no runtime dependencies
```
A project dependency, so `vcr doctor` does not check it. Pin it: import facing is due to change in the next release, and a flip would then be wrong.

## Smoke test
```sh
examples/ply2d-sprite-turntable/run.sh
# expect: ply2d-sprite-turntable: OK
```
It prints 14 KNOWN FAIL lines first.

## Scene contract
Copy `flip-depth.js` and the import map in `scene.html` from the example.
```js
const volume = flipDepth(await loadVolume("./model.vox"));
const stack = createSpriteStack(canvas, { volume, scale: 8, yaw: 0 });
window.__scene = { duration: 2, seek: (t) => stack.setPose({ yaw: (t / 2) * Math.PI * 2 }) };
```
- `setPose` draws before it returns. 60 frames matched in shuffled order and in a second browser.
- Publish `__scene` after loading: with no volume, or a NaN yaw, the canvas is blank without an error.
- Never use `autoSpin`, `explode()` or `createLoop`: frames then depend on capture order.
- Positive yaw brings the model's right side to the front.
- Load `ply2d/style.css`, or device pixel ratio 2 smooths the pixels.
- `scale` rounds to a whole number (2.5 drew at 3), so it cannot ease.
- Set `size` for tall models: the automatic canvas cut an 8x8x128 one.
- Shading multiplies colours by 0.73 to 1.14; no drawn pixel kept the model's own colour. Check brand colours against `ART-BRD-01`.
- For a loop, see `ART-LOOP-01`.
- For the CLI, flip before converting: a root node `scale: [1, 1, -1]` in the GLB worked. Pass `--resolution` (longest side in voxels).

## Troubleshooting
- Lettering reversed, or the back shows at yaw 0: depth was not flipped.
- Files missing from the output folder: write `-o dir`; `--out=dir` is ignored and files land in the current folder.
- JPEG in a GLB: pass `decodeImage` to `parseGlbToVolume`, or convert to PNG.

## Official docs
- [Repository](https://github.com/danielwh2/ply2d)
- [0.1.1 on npm](https://www.npmjs.com/package/ply2d/v/0.1.1)
