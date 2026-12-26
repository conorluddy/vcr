---
name: pretext
description: Break paragraphs into lines for canvas or SVG scenes with Pretext, matching the browser without DOM layout. Load when text must wrap, reflow or run around a shape on each seek; use satori or plutobook for whole-page layout.
---

# Pretext

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Gives line text and widths. Your scene draws them.
- Good for a box that changes width, text around a shape, or a check that copy fits before drawing it.
- Needs a browser page. In Node every `prepare` call throws unless you supply your own text measurement; use `canvaskit-skia` or `skia-canvas` there.
- VCR evidence covers one English paragraph, 1.0.0, in Chromium 159 on Linux x86_64.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| `prepareWithSegments`, `layoutWithLines` | [README](https://github.com/chenglou/pretext#readme) | tested |
| `layoutNextLineRange`, `materializeLineRange` for varying widths | same page | tested |
| `prepare`, `layout` for height only | same page | untested |
| Rich inline text (`/rich-inline`) | same page | untested |
| `pre-wrap`, `keep-all`, letter spacing | same page | untested |

## Install and doctor
```sh
pnpm add @chenglou/pretext@1.0.0
```
Project-local, so `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/pretext-line-breaks && ./run.sh
# expect: pretext-line-breaks: OK
```

## Scene contract
Expose `window.__scene = { duration, seek(t) }`, draw inside `requestAnimationFrame`, and make every position a function of `t` alone. Load the font before exposing the scene (`TYPO-FONT-READY`).

## Recipe: reflow on every seek
```js
import { layoutWithLines, prepareWithSegments } from './node_modules/@chenglou/pretext/dist/layout.js';
const font = '400 28px "Fixture Inter"';
await document.fonts.load(font, text);
const prepared = prepareWithSegments(text, font); // once
// inside seek(t), with width a function of t:
context.clearRect(0, 0, canvas.width, canvas.height);
context.font = font;
layoutWithLines(prepared, width, 40).lines.forEach((line, i) => context.fillText(line.text, x, y + i * 40));
```
- Prepare once, lay out per frame. Prepare again only if the text or font changes.
- Clear the canvas on every seek, and keep `context.font` the same string you prepared with.
- For text beside a shape, call `layoutNextLineRange` with each line's own width and pass `range.end` on as the next cursor.
- Lines jump when a word moves. Hold the width still while people read, and check the measure at its narrowest (`TYPO-MEASURE`).

## Troubleshooting
- Breaks differ from the page: the font was not loaded, or is `system-ui`. Load a named font with the text first (documented; the fixture loads its font this way).
- DOM text for comparison needs `overflow-wrap: break-word` and the same font and line height.

## Official docs
- [README and API](https://github.com/chenglou/pretext#readme)
- [Platform bugs](https://github.com/chenglou/pretext/blob/main/PLATFORM_BUGS.md)
