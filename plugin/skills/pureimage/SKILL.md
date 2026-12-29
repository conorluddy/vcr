---
name: pureimage
description: Draw simple Canvas 2D frames in Node with pureimage, plain JavaScript with no native module or browser. Load once pureimage has been chosen because neither can be installed, and to avoid the settings it ignores without an error.
---

# pureimage

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Flat shapes, gradients, blends and unkerned text to PNG or JPEG, where nothing native can be installed.
- Otherwise use `skia-canvas` (tens of times faster), or `canvas-2d` with `playwright` when the picture must match a browser.
- Evidence is partial: 34 of 51 features agree with one Chromium build on Linux x86_64.

## Fails without an error
- A new bitmap is opaque black. Call `ctx.reset()` first for transparency.
- `shadow*`, `filter`, `fontKerning`, `fontVariantCaps`, bold and italic are ignored.
- Edges are softened sideways only: slow vertical moves jump by whole pixels. `fillRect` at a fractional position has no soft edge, nor has a clip.
- Scaled images are always nearest neighbour. `imageSmoothingEnabled = false` removes antialiasing from shapes too.
- `fillText` replaces the current path: draw text before `beginPath()`.
- Inter gets no kerning. A font that is kerned (Noto Sans JP) is still measured without it, so right-aligned or centred text lands off.
- An unknown family uses the first registered font. An unloaded one draws nothing and only warns.
- `30pt` is drawn as 30 px. Use px.
- JPEG quality is 0 to 100, not 0 to 1. Alpha is dropped, not blended: fill a background first.

`setLineDash` is missing and throws; drawing dashes as segments is untested.

## Capability map
| Area | VCR |
| --- | --- |
| Paths, strokes, joins, caps, clips, transforms, `Path2D` | tested, harder edges |
| Gradients, patterns, 26 composite operations, alpha, image data | tested, within 3 levels |
| Text, `measureText` | tested, faults above |
| PNG and JPEG encoding | tested |
| PNG and JPEG decoding, `isPointInPath`, complex scripts | untested |

The [package README](https://github.com/joshmarinacci/node-pureimage) lists gradients, image fills and blend modes as missing; 0.5.0 has them.

## Install and doctor
```sh
pnpm add pureimage@0.5.0
```
Project-local; `vcr doctor` does not probe it. WOFF fonts were tested; WOFF2 is rejected.

## Smoke test
```sh
cd examples/pureimage-node-frames && ./run.sh
# expect: OK: pureimage-node-frames
```
Also prints 17 known failures. Only the comparison needs Chromium.

## Recipe: one frame
```js
import { createWriteStream } from "node:fs";
import { make, registerFont, encodePNGToStream } from "pureimage";
registerFont("Inter-400.woff", "Inter").loadSync();
registerFont("Inter-700.woff", "InterBold").loadSync(); // one family name per weight

const bitmap = make(320, 180);
const ctx = bitmap.getContext("2d");
ctx.reset(); // transparent
ctx.fillStyle = "#17bebb";
ctx.beginPath();
ctx.arc(60, 60, 28, 0, Math.PI * 2);
ctx.fill();
ctx.font = "32px InterBold";
ctx.fillText("Title", 105, 140);
await encodePNGToStream(bitmap, createWriteStream("frame-0000.png"));
```
- Make a new bitmap per frame and draw from the frame number: 24 frames were byte-equal between two processes in different orders.
- Better edges: draw at 4x with `ctx.scale(4, 4)` and average each block, premultiplied (`supersample` in the example's `node-canvas.mjs`). Vertical steps become a quarter pixel; it cost over ten times the time. `setTransform` discards the scale, so use `translate`, `rotate` and `scale`.
- Clips are slow, because every pixel is tested: one circle made a 1280x720 frame several times slower.
- Fonts: `vcr rules info TYPO-FONTS`, `TYPO-FONT-READY`. Alpha: `DELIVERY-MASTER-ALPHA`.

## Troubleshooting
- `Unsupported OpenType signature wOF2`: use a WOFF file; `@fontsource/inter` 6.0.0 ships WOFF2 only, 5.3.0 has WOFF.

## Official docs
- [Repository and README](https://github.com/joshmarinacci/node-pureimage)
- [npm](https://www.npmjs.com/package/pureimage)
