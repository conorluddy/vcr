---
name: canvas-2d
description: Draw browser canvas 2D scenes redrawn as a pure function of time and seed (gradients, arcs, paths, loaded-font text) and capture them deterministically for VCR, with no library. Use once plain canvas 2D has been chosen for raster motion graphics without a dependency.
---

# Canvas 2D

Immediate-mode drawing with no library: `seek(t)` clears the canvas and redraws everything from `t` and a fixed seed. Evidence: Chromium 156.0.8078.4 on macOS arm64 (`examples/canvas2d-capture`, 2026-11-05). Anything beyond that fixture is marked untested.

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this SKILL.md; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Proven: linear gradients fading to transparent, arcs, filled and stroked paths, many small seeded shapes, text in a loaded font, all captured with alpha.
- Untested here: `drawImage` and images, `getImageData` and pixel access, `globalCompositeOperation` modes, filters, `OffscreenCanvas`, `devicePixelRatio` above 1, system fonts.
- Canvas text is invisible to `vcr lint` unless the scene exposes `textBounds()` (see the scene contract in the `start` skill); without it lint reports *unable to assess*. Record a box for each string as you draw it.
- No scene graph or easing: you write the maths. For generative sketches with helpers use `p5-js`; for DOM or SVG elements use `anime-js` or `web-animations-api`.

## Capability map
- `HTMLCanvasElement` creates the surface; `getContext("2d")` exposes `CanvasRenderingContext2D`. Major documented areas include paths and shapes, text, images, gradients/patterns, compositing, transforms, and pixel access (`ImageData`) ([MDN Canvas API](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API), [2D context](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D)). `OffscreenCanvas` is a separate worker-capable surface.
- VCR evidence covers a 2D context redrawn from time and a fixed seed: gradients, arcs, paths, loaded-font text, and alpha capture with shuffled frames. Images/`drawImage`, `ImageData`, compositing modes, `OffscreenCanvas`, high device-pixel ratios, and system fonts remain untested here.

## Install and doctor
Nothing to install beyond the capture browser: `vcr setup capture --yes` once per machine, then `vcr doctor`. Evidence is tied to the Chromium version that ran.

## Smoke test
```text
examples/canvas2d-capture/run.sh
# expect: canvas2d-capture: OK (<n> fps)
examples/canvas2d-count-up/run.sh
# expect: canvas2d-count-up: OK (<n> fps)
```
Each script captures 90 alpha frames at 1280x720 and diffs a summary against `expected/`. Only the fps figure varies with host and load (the recorded runs measured 8.9 and 18). The recorded results: shuffled order matches sequential, frame 45 alpha min 0 and max 1; the count-up also counts 0 to 1250 monotonically, lands exactly on 1250 from 2.0 s, and keeps x and width stable on every four-digit frame. Both need `magick` and `jq` on the path. To capture your own scene by hand: `vcr capture <scene.html> --width 1280 --height 720 --fps 30 --verify`.

Examples (macOS arm64, Chromium 156.0.8078.4, Playwright 1.64.1; both run on that host only): `examples/canvas2d-capture` (gradient, arc, path, loaded-font text, seeded PRNG) and `examples/canvas2d-count-up` (digits in fixed cells counting from `t`, with `textBounds()`).

## Technique and rules
- Technique `count-up` (`vcr techniques info count-up`), route `canvas-text`: the `canvas2d-count-up` fixture runs it. The value is computed from `t` alone (clamped ease-out, value clamped to the target) and each digit is drawn in its own fixed cell. It shows what `DATA-COUNTUP-MONOTONIC`, `DATA-COUNTUP-LAND` and `DATA-NO-OVERSHOOT` ask for; it does not test separators, units, decimals, other fonts or non-linear time bases.
- Techniques `carousel`, `time-lapse` and `typewriter-reveal` list a canvas route (`canvas-redraw`, `canvas-clock`) that no fixture exercises: documented only here, untested.
- Read thresholds with `vcr rules info <ID>`, for example `TYPO-HOLD` for how long the settled figure rests. The rules are advisory and the fixture's checks do not apply their thresholds.

## Scene contract
```js
function drawFrame(t) {
  const random = createSeededRandom(SEED);   // recreated every frame: same sequence whatever came before
  context.clearRect(0, 0, canvas.width, canvas.height);
  // … draw everything from t and random()
}
async function start() {
  const font = new FontFace(FONT_FAMILY, "url(./fonts/Face.ttf)", { weight: "700" });
  document.fonts.add(await font.load());
  await document.fonts.ready;
  if (!document.fonts.check(`700 64px "${FONT_FAMILY}"`)) throw new Error("font did not load");
  window.__scene = { duration: DURATION, seek: drawFrame };
}
start();
```
- Clear and redraw everything on every seek; never draw incrementally on top of the previous frame.
- Create the PRNG inside the draw function with a fixed seed. A shared PRNG, or `Math.random`, makes the frame depend on history: swapping in `Math.random` made all 90 frames mismatch.
- Expose `window.__scene` only after the font has loaded and `document.fonts.check` confirms it. Whether capture fails without the wait was not tested; keep it.
- Size the canvas from the viewport once, before the first draw. Leave the background unpainted for alpha.

## Seeded randomness
The fixture uses mulberry32; any small seeded generator works as long as it is recreated per frame. See `createSeededRandom` in `examples/canvas2d-capture/scene.html`.

For layout iteration, show stills with `vcr preview <scene.html> --width W --height H --fps F --marker <ids>` (or `--at <seconds>`); keep `capture --verify` for after the person approves the layout, or for motion review.

## Troubleshooting
- `--verify` reports a shuffled mismatch: check for a PRNG or other state that survives between draws, then see [Determinism pitfalls](../start/references/determinism.md).
- Text renders in a fallback face in early frames: `window.__scene` was exposed before the font loaded.
- Fonts: commit only fonts whose licence allows redistribution, with the licence beside them (the fixture keeps `fonts/OFL.txt`).

## Official docs
- Canvas API: https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API
- CanvasRenderingContext2D: https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D
- FontFace: https://developer.mozilla.org/en-US/docs/Web/API/FontFace
