# ply2d sprite turntable

## Intent and scope

- **Claim:** ply2d turns a small voxel or mesh model into stacked-slice pixel art whose yaw is set from the scene's own time: any frame order gives the same frame, with the right shape, facing and colours.
- **Not covered:** macOS, other browsers, `.aseprite`, `.obj` colours, carving, React, `ply2d/rig`, `ply2d/fx`, the Godot, Phaser and Unity adapters, pitch and roll, look quality of real models, files saved by MagicaVoxel or Blender (the inputs here are written by the fixture).
- **Sources and licences:** [ply2d](https://github.com/danielwh2/ply2d) 0.1.1 from npm, published 2026-12-17, MIT (`LICENSE` in the package), no runtime dependencies; React is an optional peer and is not installed. No newer release on 2026-12-29.
- **Environment:** Linux x86_64 cloud VM, Node 22, headless Chromium through `@vcr/capture`. No network after install, no telemetry in the package source.
- **Input:** `model.js` writes it all: a 13x9x12 block with a different colour on each side, a letter F on the front and a chimney at the back right, as `.vox` and `.glb` bytes.
- **Side effects:** writes only `node_modules/` and the ignored `output/` here.

## Plan, before running

The reference is `project()` in `check.mjs`: for each art pixel it walks a ray through the voxel grid and returns the first voxel hit. It uses the documented view (`squash` 0.68, `spacing` 1) and no ply2d code. Which way a model faces comes from the formats: glTF is right-handed with +Y up and +Z forward; MagicaVoxel is right-handed with Z up, so its front is low Y. The F must read as an F from the front at yaw 0.

Cel shading multiplies each colour by one of four factors, so "right colour" for a drawn pixel means one of those four versions of the expected voxel's colour. Slices are compared exactly.

1. **Convert, `.vox`.** Strip is 13x12 = 156 px wide and 9 high, manifest numbers are right, and every slice equals the grid. As imported (card says mirrored), and from a file whose depth axis was flipped beforehand.
2. **Convert, `.glb`.** The same for occupancy (surface voxels, no extras), facing, and colours given as linear `baseColorFactor`, as the glTF spec defines it.
3. **Turntable sheet.** 8 directions: width is 8 frames, frame `d` matches `project()` at `d` x 45 degrees, nothing touches the frame edge. Again for a tall 8x8x64 model.
4. **Browser frames.** At 12 yaws, screenshot reduced to art pixels: every scale x scale block is one colour; the drawn silhouette and the projected one differ by at most 1 art pixel; every pixel whose 3x3 projected neighbours share a colour has that colour.
   Controls, which must fail: yaw negated; the model mirrored in depth.
5. **Frame order.** 60 frames of `scene.html` (one turn in 2 s) are distinct, equal in shuffled order, and equal in a second browser.
6. **Real-time helpers.** The same frames captured in two orders with `autoSpin`, `explode()` and `createLoop`: are they still equal?
7. **Card's other traps.** JPEG texture, triangle-strip primitive: is there a warning?
8. **Other silent traps** (recorded whichever way it goes): texture with no `baseColorFactor` (the spec's default is white); Draco-compressed mesh; `alphaMode: BLEND`; device pixel ratio 2 with and without `ply2d/style.css`; a seek before the model has loaded; a fractional `scale`; `spacing` 2 and a tall model against the automatic canvas size; the default shadow on a large model; `yaw` NaN.

Known failures stay in the run as KNOWN FAIL. Stop if Chromium will not start.

Run `./run.sh --record`, inspect `output/sheet.png`, then `./run.sh`, which must print `ply2d-sprite-turntable: OK`.

## Observation, after running

Partial, 2026-12-29, on `vm`: ply2d 0.1.1, Node 22.24.0, Playwright 1.64.1 driving Chromium 159.0.8154.112 (the container's build, not the pinned one). About 35 s. 7 checks pass and 14 are KNOWN FAIL. Drawing in the browser is right; importing and the turntable sheet are not. Machine-dependent numbers are in the ignored `output/measured.json`.

1. **`.vox`.** Strip 156x9, 12 slices, 1080 voxels, 8 colours, as written. KNOWN FAIL: as imported, with or without scene-graph nodes, the grid is the model exactly reversed in depth, so the F is on the far side and mirrored. From a file with depth flipped beforehand, all 12 slices are exact.
2. **`.glb` and `.obj`.**
   - KNOWN FAIL: both reversed in depth in the same way.
   - KNOWN FAIL: even flipped, 132 extra voxels and none missing. Faces inside the bounding box (roof, chimney walls) gain a one-voxel shell; faces on the bounding box do not.
   - KNOWN FAIL: `baseColorFactor` is used without conversion from linear: green 40,160,70 becomes 5,90,16.
   - A PNG texture with `baseColorFactor` [1,1,1,1] written out gives exact colours. KNOWN FAIL: without the factor, which the spec says means white, texture colours are multiplied by 0.78, so white 240 reads 187.
3. **Sheet.** KNOWN FAIL: only direction 0 of 8 matches. All 8 match a model turning about its corner cell instead of its centre, so it circles the frame, and directions 3 to 6 are cut off even for this small model. KNOWN FAIL: the 8x8x64 model is cut in all 8 directions, including 0. The step (45 degrees) and sense of turn are right. The manifest names the sheet but not its frame size or directions.
4. **Browser frames.** With depth flipped, 12 of 12 yaws match: no silhouette pixel more than 1 off, no wrong colour, no mixed block. Positive yaw brings the model's right side to the front. KNOWN FAIL: 0 of 12 match as imported. Control with yaw negated: 3 of 12, being 0, 180 and 359 degrees, where the two directions look the same. No corner is cut in 72 steps of a turn. Because of the shading factors, no drawn pixel had one of the model's own colours.
5. **Order.** 60 distinct frames, equal in shuffled order and in a second browser. Plain `vcr capture --verify` also passes.
6. **Real-time helpers.** `autoSpin`, `explode()` and `createLoop` each made frames depend on capture order and speed; `setPose` alone did not.
7. **Card's traps.** KNOWN FAIL: a JPEG texture turned the whole model 199 grey, and a triangle-strip primitive (the chimney) vanished; both exit 0 with no message. Passing `decodeImage` to `parseGlbToVolume` did read the JPEG.
8. **Other silent traps.**
   - KNOWN FAIL: a Draco-compressed file, which declares the extension as required, becomes one voxel, exit 0.
   - `alphaMode: BLEND` with alpha 0.3 is drawn fully opaque.
   - `--out=dir` is ignored and the files go to the current folder.
   - A pose set before the volume exists, or a NaN yaw, draws an empty canvas without an error.
   - `scale: 2.5` draws at 3.
   - At device pixel ratio 2 the browser smooths the picture unless `ply2d/style.css` is loaded.
   - The automatic canvas cut an 8x8x128 model. `spacing: 2` on the small model lost nothing.
   - The default shadow of a 64x64x8 block had no holes.
   - `--resolution 256` gives a 60,672 px wide strip, which `loadVolume` still loaded and drew.

`output/sheet.png` was opened: crisp blocks, an F that reads correctly from the front, sides in the right order through the turn, the as-imported block showing its orange back at yaw 0, and the sheet frames sliding out of view. At this size the F is unreadable at 48 and 318 degrees.

**Checks changed after the first run:**

- "More than 100 judged pixels" was a guess that no small view could meet (61 to 104 were judged, none wrong). It is now 30; the tolerances did not change.
- The sheet check gained the corner-cell comparison, to name the cause of the failure, and the small model was added to the cut-off check, which now ignores outline pixels and looks at the last row and column ply2d draws to.
- `autoSpin` went from its default to 3 radians per second, because at the default only 1 of 6 frames differed.
- The second capture of the real-time helpers now waits 250 ms after each seek. Without the wait, whether `autoSpin` showed a difference depended on how busy the machine was.
- Added: `.obj` facing, `decodeImage`, `--out=dir`, resolution 256, count of unshaded colours.
