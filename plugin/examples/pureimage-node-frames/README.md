# pureimage: Canvas 2D frames in Node with no native module and no browser

## Intent and scope

- Tool: `pureimage` 0.5.0 (MIT, published 2026-11-24), with its dependencies `pngjs`, `jpeg-js` and `opentype.js` 1.3.4.
- Claim: for flat shapes, paths, arcs, strokes, gradients, clips, transforms, images and text in a font loaded from a file, the same drawing code gives the picture Chromium's own canvas gives, feature by feature, to within one pixel at edges; and a short frame sequence is a pure function of frame number, byte-equal across processes.
- Job: simple Canvas 2D frames where neither a native module nor a browser can be installed.
- Exclusions: other browsers, complex scripts, colour management, fonts other than Inter 400 and 700, long sequences, macOS.
- Input: the drawing code in `cases.mjs`; Inter WOFF files from `@fontsource/inter` 5.3.0 (OFL; 6.0.0 ships WOFF2 only, which opentype.js 1.3.4 rejects). Output: ignored `output/`.

## Plan, before running

The package's source and README were read before this plan was written, so several of these checks were chosen because the source suggested they would fail. They are stated as the claim needs them, not as the source suggests.

One function per feature draws on pureimage and on a Chromium canvas (`willReadFrequently`, so CPU raster). Pixels are compared as premultiplied RGBA.

- **same**: every channel within 3 of 255.
- **edge**: every channel lies within 8 of the range Chromium has in the 3 x 3 pixels around it. Softer or harder edges and shifts below a pixel pass; a missing, displaced or miscoloured shape does not.
- **wrong**: anything else. **throws**: the call failed loudly.

Checks:

1. Every feature case is `same` or `edge`. Those that are not are KNOWN FAIL.
2. All 26 `globalCompositeOperation` values match Chromium within 3 on translucent colours.
3. Exact geometry, no browser: disc, ring and fractional-rectangle areas within 0.5 % of the formula; the partly covered pixels of a fractional rectangle within 3 of their exact coverage on vertical and on horizontal edges; source-over alpha by formula within 1.
4. Settings that are accepted, read back, and change nothing here while they change Chromium's picture are listed by name.
5. `measureText` agrees with Chromium within 0.5 px, and with the ink pureimage itself draws.
6. PNG alpha survives (decoded by sharp). JPEG quality is on the scale the caller expects.
7. A 24-frame sequence is byte-equal from two processes, one in shuffled order, and every frame is `same` or `edge` against Chromium.
8. Controls: the comparison must say `wrong` for a shape moved 3 px and for a colour 12 levels off, and the area check must reject a radius 1 px too large.

Speed is measured against `skia-canvas` 4.0.1 and written to `output/` only.
Stop if the font does not load or Chromium does not start.

Added after the first run, with nothing loosened: `wrong` was split so that a picture with at most 0.1 % of its pixels outside the `edge` rule is called `near`. It still counts as a failure. The strays (1 to 12 pixels) are hard pixels next to Chromium's soft edge, not displaced shapes. Also added: a second font that `opentype.js` does kern (Noto Sans JP, Latin file), 4x supersampling as a workaround, `reset()`, the mirrored-image width, the soft-edge count with smoothing off, and Chromium's own JPEG of a half-transparent picture.

## Observation

Executed 2026-12-29 on `vm` (Linux x86_64, Node 22.24.0, Chromium 159.0.8154.112). **Partial.** `./run.sh --record` and then `./run.sh` passed; a further run with three cores kept busy gave the same facts. About 20 s.

Features: 34 of 51 pass (13 `same`, 21 `edge`), 4 are `near`, 12 `wrong`, 1 throws. Both controls were rejected: the star moved 3 px and the rectangle 12 levels off in green came back `wrong`, and a disc of radius 41 failed the area check for radius 40.

| Area | Result |
| --- | --- |
| Gradients (linear, radial, conic, fading alpha), patterns, all 26 composite operations, `globalAlpha`, `putImageData`, 1:1 and nearest-neighbour images | Within 3 levels of Chromium. The package README still lists gradient fills, image fills and blend modes as missing; they work |
| Fills, even-odd, curves, `roundRect`, `Path2D`, joins, caps, miter limit, nested clips, transforms, save and restore | Right shape, harder edges |
| Antialiasing | Horizontal only. An edge covering 0.75 of a row is drawn full (255, exact 191). Eleven positions a tenth of a pixel apart give 11 pictures sideways and 2 vertically |
| `fillRect` at a fractional position with no transform | No antialiasing on any side |
| Clip | Hard edge |
| `setLineDash`, `getLineDash` | Missing; the call throws |
| `shadow*`, `filter`, `fontKerning`, `fontVariantCaps`, bold, italic | Accepted, ignored, no error |
| New bitmap | Opaque black, so a PNG has no transparency until `clearRect` or `reset()` |
| Scaled images | Nearest neighbour whatever `imageSmoothingEnabled` says; a 1 px stripe pattern halved comes out plain white, not grey. Setting it to `false` also removes antialiasing from shapes |
| Mirrored `drawImage` | Loses one pixel column (15 of 16) |
| Kerning | Inter is never kerned (`AVATo` at 40 px: 132.60 against 120.61). Noto Sans JP is drawn kerned but measured unkerned (119.84, ink ends at 111), so right-aligned text stops 9 px short |
| `fillText` | Replaces the current path; a later `fill()` misses the shape built before it |
| `font = "30pt ..."` | Treated as 30 px |
| Font lookup | An unknown family silently uses the first registered font. Registering bold under the same family replaces regular. An unloaded font draws nothing and only warns |
| JPEG | Quality runs 0 to 100: 0.9 gives the same size and error as 1. Alpha is dropped, not blended: half-transparent white is 255, against 128 from Chromium |
| 4x supersampling (own code) | Fractional rectangle exact, 5 vertical positions instead of 2, hairline becomes `edge`. A scene that calls `setTransform` breaks, because that discards the scale (`transforms` is `wrong`) |
| Sequence | 24 distinct frames, byte-equal between an ordered and a shuffled process. Against Chromium 4 frames are `edge` and 20 `near`, none `wrong` |

Inspected `output/features.png` (Chromium left, pureimage right) and `output/sequence.png`: shapes, colours and positions agree; discs and arcs show stair-steps near the top and bottom; text without kerning is visibly wider.

Speed, one shared machine, 1280x720: about 0.24 s a frame, tens of times slower than `skia-canvas`; one circular clip took it to about 1.6 s, and 4x supersampling to about 4 s.

Which cases are `edge` and which `near` depends on Chromium's own antialiasing, so another Chromium build may move one. The rest is arithmetic in JavaScript.

Not established: macOS or Windows, other browsers, complex scripts, colour emoji, long sequences, `isPointInPath`, `maxWidth` beyond one case, memory use.
Licences: pureimage, pngjs, opentype.js, tiny-inflate, string.prototype.codepointat and @types/opentype.js are MIT; jpeg-js is BSD-3-Clause with an Apache-2.0 decoder file. No GPL or LGPL.
