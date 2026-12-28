---
name: cobe
description: Draw a dotted WebGL globe with markers and arcs, and unroll it to a flat map, from seek time with cobe. Load when a scene needs a stylised "where in the world" globe without Three.js.
---

# cobe

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- A turning dotted globe with city markers, arcs drawing on, and a globe-to-map unroll.
- Evidence: 2.2.1, Chromium 159 with software WebGL, Linux x86_64, 960x540. macOS and GPUs untested.
- Land is a fixed dot pattern without inland seas or lakes. For real maps use `maplibre-native`; for data layers inside a Three.js scene, `three-globe`.
- Rules: `DATA-NO-3D`, `DATA-MAP-CAMERA`, `DATA-DIRECT-LABEL`, `DATA-SOURCE-LINE`.

## Capability map
- **Tested**: `phi`, `theta`, `markers`, `arcs` with `progress`, `flatten`, `shading: 0`, `devicePixelRatio`, `offset`, `id` anchors, `context`.
- **Seen, not measured**: lit style (`shading: 1`, `dark`, `glowColor`), partly flattened frames.
- **Documented, untested**: `mapFade`, `markerSurface: 1`, `scale`, `opacity`. Full list: the package's `dist/index.d.ts`.

## Install and doctor
```text
pnpm add cobe@2.2.1
node -e "import('cobe').then(()=>console.log('ok'))"
```
`vcr doctor` reports capture readiness.

## Smoke test
```text
examples/cobe-seeked-globe/run.sh
# expect: cobe-seeked-globe: OK
```

## Scene contract
Ignore the README's `onRender`: 2.2.1 never calls it, so that snippet shows a still globe. `update()` draws before it returns.
```js
import { createLoadedGlobe, viewCentredOn } from "./globe.js"; // copy from the example
const globe = await createLoadedGlobe(canvas, options);        // then set window.__scene
window.__scene = { duration: 3, seek: (t) => globe.update({ ...viewCentredOn(-95 + 25 * t, 20), arcs: arcsAt(t) }) };
```
- **Wait for land.** `createGlobe` returns with a bare sphere; the land image loads later with no signal. `createLoadedGlobe` waits for it.
- **Aim.** To centre a longitude and latitude (radians): `phi = 1.5 * Math.PI - longitude`, `theta = latitude`.
- Compute `phi` from `t`. Stepping it per call fails the shuffled check.
- Plain `vcr capture` works.

## Markers, arcs and labels
- `location` is `[latitude, longitude]`. Swapped values give wrong places and no error.
- `size: 0.1` was 26 px wide on a 540 px high canvas, and 14 px once flat. `arcWidth: 2` was about 6 px.
- With `markerElevation: 0.02`, markers just past the horizon still show.
- Resend `arcs` with a new `progress` each frame, clamped to 0..1: 1.2 runs past the destination.
- Keep `arcHeight` fixed. In `update()` it applies one call late, even with `arcs`, so frames depend on order.
- Very long arcs cut through the globe: at `arcHeight: 0.3`, 80 degrees cleared it and 144 did not.
- DOM labels: give the marker an `id`, then `position-anchor: --cobe-<id>` and `opacity: var(--cobe-visible-<id>, 0)`. Leave out the README's CSS transition; it runs on the page clock. Labels are in screenshots, not in canvas pixels.

## Canvas size and readback
- The canvas becomes `width` x `devicePixelRatio`, so pass CSS pixels. The ratio cannot be changed by `update()`.
- `offset: [100, 0]` moved the globe 50 px.
- To read the canvas after the frame, pass `context: { preserveDrawingBuffer: true }`; otherwise read it in the same task as `update()`.

## Troubleshooting
- Globe never moves: motion is in `onRender`; use `update()`.
- Blank sphere: land was not awaited.
- Blank canvas copy: the buffer was already cleared; see above.
- `Cannot read properties of null (reading 'x')`: an arc with an `id` joins exactly opposite points.

## Official docs
https://github.com/shuding/cobe · https://cobe.vercel.app
