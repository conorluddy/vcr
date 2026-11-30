---
name: p5-js
description: Generative and procedural 2D and WebGL visuals with p5.js, written as a pure function of time and seed so they capture deterministically. Use for backgrounds, particle fields, noise textures, data-driven abstracts and sketch-style motion. Not for text layout or vector output (use svg or typography), nor for 3D scenes (use three-js).
---

# p5.js

Creative-coding library. In VCR a sketch never runs its own loop: `noLoop()`, then the harness asks for time t and the sketch draws exactly that frame.


`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this SKILL.md; inside the VCR repository it is `pnpm vcr`. Run it from the workspace (the directory holding `vcr.json`).
## Use cases and limits
- Procedural backgrounds, particles, flow fields, noise-driven shapes, quick 2D experiments, simple WebGL.
- Over Pts or canvas-sketch when you want the broadest API and the most examples; over Three.js only when the 3D is incidental.
- Not for text layout, vector export or complex scene graphs. SVG output needs the p5.svg community renderer, unverified here.
- Licence LGPL-2.1: linking from an app is fine; modifying p5 itself carries obligations.

## Capability map
The p5.js reference groups its public surface into core sketch lifecycle and environment, 2D canvas drawing and shape primitives, colour, typography, image and pixel operations, input/events, math and random, curves, DOM helpers, and WebGL geometry, camera, lights and materials. The full [reference](https://p5js.org/reference/) and [WebGL reference](https://p5js.org/reference/#WebGL) describe these entrypoint families; availability and details can vary by release.

VCR fixture evidence covers a noLoop/redraw sketch using canvas drawing, seeded `noise()`/randomness and transparent capture. Other reference groups—including input, DOM, typography, image loading, and WebGL—are documented discovery surfaces, not tested VCR support.

## Install and doctor
```text
npm install p5
ls node_modules/p5/lib/p5.min.js   # the UMD bundle; the exports map hides it from require.resolve
```
Evidence covers p5 2.3.4 via `examples/p5-capture`, on two hosts: macOS arm64 with Chromium 156 (2026-10-26), and a Linux x86_64 container with a Chrome for Testing 153 stand-in (2026-11-04). Nothing here is validated on Windows or on another p5 major version. Check with `vcr doctor`; it does not say p5 is installed.

## Smoke test
```text
examples/p5-capture/run.sh
# expect: alpha min=0 max=1, then "p5-capture: OK (<n> fps)"; expected/summary.json matches: 90 frames, 1280x720, shuffled_matches_sequential true
# fps is an observed capture rate and varies by machine; it is not a target.
```
The script runs the capture, diffs `output/summary.json` against `expected/summary.json` and prints the alpha range of frame 30. The Linux run printed the alpha line but did not assert it. Running the pieces by hand (needs `vcr setup capture --yes` once per machine):
```text
npm install --prefix examples/p5-capture
vcr capture examples/p5-capture/scene.html --width 1280 --height 720 --fps 30 --verify
```

## Draw loop and seeding
```js
new p5((sketch) => {
  sketch.setup = () => { sketch.createCanvas(1280, 720); sketch.pixelDensity(1); sketch.noLoop();
    window.__scene = { duration: 3, seek: (t) => requestAnimationFrame(() => sketch.redraw(t)) }; };
  sketch.redraw = (t) => { window.__sceneTime = t; sketch.draw(); };
  sketch.draw = () => { const t = window.__sceneTime; sketch.clear(); sketch.noiseSeed(7); sketch.randomSeed(7); /* draw from t */ };
});
```
- `noLoop()` in setup; `pixelDensity(1)` so output size equals canvas size.
- Reset `noiseSeed` and `randomSeed` at the top of every draw. Then any frame is the same whether reached in order or by jumping.
- `frameCount`, `millis()` and `deltaTime` are forbidden in VCR scenes: they are clocks.
- Schedule the draw on `requestAnimationFrame` from `seek`; a synchronous canvas draw inside the harness's evaluate can block on the compositor.

## 2D drawing
- `clear()` keeps the canvas transparent; `background()` fills it. VCR scenes clear, so alpha survives to ProRes 4444.
- `push()`/`pop()` around every transform; `translate` then `rotate` then `scale`, in that order, for predictable results.
- Colour with `colorMode(HSB, 360, 100, 100, 100)` when sweeping hue over time; keep alpha in the fourth argument.

## WebGL mode
- `createCanvas(w, h, WEBGL)` moves the origin to the centre; wrap 2D drawing in `translate(-width/2, -height/2)`.
- Lights and materials are per draw: set them every frame, since every frame starts from nothing.
- WebGL text needs `loadFont` with a file shipped in the project; system fonts do not load in WEBGL mode.

## Noise
- `noise(x, y, t)` with a seeded `noiseSeed` is the deterministic motion source of choice; scale inputs (`i * 0.13`) rather than outputs.
- `noiseDetail(octaves, falloff)` changes the character globally; set it once in setup and record it in the scene's parameters.
- Loops: sample noise around a circle (`cos(a) * r, sin(a) * r`) so the last frame meets the first.

## Line boil (untested recipe)
Technique: `line-boil` (route `generative-sketch`); rules `FX-BOIL-STEPPED`, `FX-SEED-DECLARED`, `FX-NO-WALLCLOCK` (`vcr rules info <ID>`; the rules own the thresholds). Documentation only: the fixture does not step a seed.
```js
// in draw(): the seed changes only on step frames, so lines hold between steps
const step = Math.floor(t * fps / k);          // k and fps declared in the scene's parameters
sketch.randomSeed(7 + step); sketch.noiseSeed(7 + step);
```
Keep the wobble amplitude constant across steps and record `k` and the base seed with the scene. Any frame must still match whether reached in order or by jumping; check with `--verify`.

## Capture
`vcr capture <scene.html> … --verify` (the harness serves the scene's directory, so `<script src="./node_modules/p5/lib/p5.min.js">` resolves). Screenshot mode; 1280x720 runs at roughly 12 frames per second including the determinism re-run.

## Troubleshooting
- Blank frames: `noLoop()` missing so the harness and p5's loop fight, or `background()` with alpha 0 instead of `clear()`.
- Frames differ between orders: a seed is set in setup instead of draw, or `random()` is called before the seed.
- `require.resolve("p5/lib/...")` throws: the package exports map; reference the file by path or serve it.

## Official docs
https://p5js.org/reference/ · https://p5js.org/reference/p5/noiseSeed/ · https://p5js.org/reference/p5/noLoop/
