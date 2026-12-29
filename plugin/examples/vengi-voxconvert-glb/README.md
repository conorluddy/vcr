# vengi voxconvert: MagicaVoxel model to GLB

## Intent and scope

- **Claim:** `vengi-voxconvert` turns a MagicaVoxel `.vox` into a GLB that three.js draws with the right shape, colours, size, up axis and facing, from the command line with no window.
- **Not covered:** macOS and Windows, the official binaries, files saved by MagicaVoxel itself (the inputs are written here, byte by byte), animation, Lua scripts, every other voxel format, materials beyond colour, large models, Minecraft and map imports.
- **Sources and licences:** [vengi](https://github.com/vengi-voxel/vengi) 0.7.1, tag `v0.7.1`, commit `fe66ad81`, released 2026-11-29. Code MIT (`LICENSE`); `debian/copyright` puts the bundled assets under CC BY-NC 3.0. `gltf-validator` 2.0.0-dev.3.10 (Khronos, Apache-2.0) and three 0.186.1 (MIT) only check.
- **Environment:** Linux x86_64 cloud VM, Ubuntu 24.04. The release `.deb` needs glibc 2.43 (Ubuntu 26.04) and does not start here, so `build.sh` compiles only the command line tool from the release commit, with the bundled libraries and no X11 or Wayland. That build found no libcurl, so it cannot use the network at all; the release binary links it.
- **Side effects:** everything goes to the ignored `output/`, including `HOME`. Usage statistics are off unless `metric_flavor` is set; the fixture never sets it. Map downloads (`--osm-*`) are never used.

## Plan, before running

The truth is the grid in `model.mjs`, written to `.vox` by the fixture. A `.vox` is Z up and right-handed, and its front is low Y; glTF is Y up and right-handed, with its front at +Z. So (x, y, z) should land at (x, z, -y). The palette index i means entry i-1 of the `RGBA` chunk.

Models: `letter`, a 7x5x8 plate with a letter F on its front edge and a chimney at the back right, 55 voxels, 168 exposed faces counted by hand, two colours one level apart, palette indexes 1 to 255; `hollow`, a 4x4x4 cube with a sealed 2x2x2 hole, 56 voxels and 120 faces; `scene`, two models placed four times with a translation, a 90 degree turn, a nested group and one hidden copy.

Each GLB is parsed here, without vengi or three. Every triangle is laid over the unit faces of the grid: each exposed face must be covered exactly once, facing outwards, and nothing else covered.

1. **Shape.** `letter` and `hollow`, default options: faces exact, enclosed volume equals the voxel count, one unit per voxel.
2. **Up and handedness.** Z becomes +Y and the model is not mirrored.
3. **Facing.** The model's front ends at +Z. The source was read first and says it ends at -Z, so this is expected to fail.
4. **Colours, default options.** Per the glTF spec: texture (sRGB) x factor x `COLOR_0` (linear), back to sRGB, within 1 level of the palette. The source writes both a texture and vertex colours, so this is expected to fail.
5. **Colours, one source.** Texture only (`voxformat_withcolor false`), and vertex colours only (`voxformat_withtexcoords false`).
6. **Scene.** All instances present and in the right place relative to each other, node transforms applied. What happens to the hidden copy is recorded.
7. **Khronos validator:** no errors, for each file.
8. **three.js.** Same picture, from 6 perspective views, as boxes three.js draws from the grid: at most 0.1% of the model's pixels differ. For the default file as it comes, and with the fixes found (if any).
   Controls that must fail: the grid mirrored in x; one voxel removed; palette shifted by one.
9. **Repeat.** Two runs give identical bytes. Runs without a display.
10. **Back to voxels.** A closed 10x6x4 box (OBJ and GLB) becomes 240 voxels in its own colour; a sphere of radius 10 is within 10% of 4189; `letter` to GLB and back gives the same grid and colours.
11. **Bad input** gives a non-zero exit: missing file, empty file, garbage, a `.vox` cut in half, existing output without `--force`, unwritable output, misspelt option, misspelt setting.
12. **Recorded whichever way it goes:** other mesh modes; unmatched edges with merged faces; settings that change size; whether a `-set` value stays for the next run; files written to `HOME`; palette missing from the file; a glass colour beside an opaque one; normals.

Known failures stay in the run as KNOWN FAIL. Stop if the tool will not build or Chromium will not start.

## Observation, after running

Partial, 2026-12-29, on `vm`: voxconvert 0.7.1.0, Node 22.24.0, Playwright 1.64.1 driving Chromium 159.0.8154.112 (the container's build, not the pinned one). About 11 s once built; the build took 19 minutes on a very busy machine (9 minutes of processor time). 18 checks pass and 12 are KNOWN FAIL. Shape, size and placement are right; default colours, facing and glass are not, and each has a fix that passed here. Machine-dependent numbers are in the ignored `output/measured.json`.

1. **Shape.** `letter`: 168 of 168 faces covered once, volume 55, 7x8x5 units, 68 triangles. `hollow`: 120 of 120, volume 56, the inner walls included.
2. **Axes.** Z becomes +Y, not mirrored. (x, y, z) lands at (-x, z, y).
3. **Facing.** KNOWN FAIL: the front is at -Z, so a viewer at +Z sees the back. `--rotate y:180` puts it at (x, z, -y), exact, for one model and for the whole scene.
4. **Default colours.** KNOWN FAIL: the file has a palette texture and vertex colours in the same colour, which the spec multiplies: green 40,160,70 shows as 11,129,35.
5. **One source.** `voxformat_withcolor false` leaves the texture and all 168 faces are right, including the two greens one level apart and palette index 255. KNOWN FAIL: vertex colours alone hold sRGB numbers where glTF wants linear, so green shows as 110,208,143.
6. **Scene.** Four placed copies, 192 faces, all exact: turn, nested group and names kept. The hidden copy is exported too; `voxformat_savevisibleonly true` leaves it out, and so does `--merge`. `voxformat_mvapplytransform false`, documented for sharing models, put the turned copy one voxel off (depth 21, not 20).
7. **Validator.** No errors. Files with a texture get the warning `DATA_URI_GLB`: the image is base64 text in the JSON.
8. **three.js.** KNOWN FAIL for the default file: 99.9% of pixels differ. With `voxformat_withcolor false` and `--rotate y:180`: 0.034%, single dots along long edges; turning in three.js instead: 0.032%. Controls: mirrored 53.6%, one voxel removed 2.8%, palette shifted 91.7%. The grid comparison was also given a file made with `--mirror x`, a grid short of one voxel and a shifted palette, and caught all three.
9. **Repeat.** Identical bytes, no display. One run under `strace` made no network call (this build has no libcurl).
10. **Back to voxels.** The box gives exactly 240 voxels from OBJ and GLB, in a volume one cell too large on each axis (11x5x7), with the 64 inner voxels black.
    - KNOWN FAIL: `baseColorFactor` is used without conversion from linear: 40,160,70 becomes 5,89,15.
    - KNOWN FAIL: the sphere gives 4936 voxels, 18% over 4189.
    - KNOWN FAIL: `letter` to GLB and back keeps all 55 voxels and the axes, but 3 voxels take the neighbouring green, one level off.
    - `voxformat_voxelizemode 1` ("faster") gave 385 voxels instead of 240. `voxformat_scale 2` and `voxformat_voxelsize 20` each gave 1920, as they should.
11. **Bad input.** Missing, empty and garbage files, an existing output and unwritable paths all exit non-zero.
    - KNOWN FAIL: a file cut in half exits 0 with 33 faces in wrong colours; one cut inside the voxel list exits 0 with 30 of 55 voxels, all white. No warning.
    - KNOWN FAIL: a misspelt option prints an error, writes nothing and exits 0. A misspelt `-set` name is accepted without a word.
12. **Recorded.**
    - KNOWN FAIL (check added after the first run): in a model with one glass voxel between two red ones, the red part is in the file but in no scene, so three.js draws only the glass. Adding the lost node gives the right picture (0% differ). `voxformat_meshmode 3` keeps all three voxels, all opaque.
    - Mesh modes 0, 2 (default) and 3 are exact. Modes 1 and 4 round the shape: volume 42 and 49 for 55.
    - 32 edges have no exact partner (T-junctions). `voxformat_mergequads false` changed nothing in the default mode.
    - `voxformat_scale` does not change a GLB made from voxels; `--scale` halves the model, here 7x8x5 to 3x4x2.
    - A single model without a scene graph is centred on the origin, height included: `letter` stands from -4 to 4.
    - A `-set` value is not kept for the next run. The same name in capitals as an environment variable works. Three files are written to `HOME/.local/share/vengi/voxconvert`.
    - Without an `RGBA` chunk the default palette is used: index 1 white, index 2 255,255,204 (expected values typed from memory of the format).
    - No normals unless `voxformat_withnormals true`; then all were right.

`output/sheet.png` was opened. Rows: boxes from the grid; the default file, seen from behind and darker; the fixed file, matching row one; the default and the fixed file with lights; the scene with its four pieces; glass as it comes (a lone dark cube) and with the lost node added. The F reads correctly in row three, with a few dark dots on the plate.

**Checks changed after the first run:**

- The first run reported one or more uncovered faces although area and volume were exact: some sample points lay on a triangle's diagonal. They are now irrational offsets. No tolerance changed.
- Added: the glass check, the grid controls, the environment variable, scale on mesh input, colours of the cut files.
- The setting used to test whether values persist was `voxformat_scale`, which turned out not to affect a GLB; it is now `voxformat_withcolor`.
- The merged scene is compared without the hidden copy, because `--merge` drops it.
