---
name: jassub
description: Draw a styled ASS/SSA caption track inside a seeked browser scene with JASSUB (libass in WASM), awaiting its worker before each captured frame. Load once JASSUB has been chosen; use libass or ffmpeg to burn ASS into finished video.
---

# JASSUB

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Puts ASS captions on a transparent canvas in a browser scene, at the time you ask for.
- Burning ASS into rendered frames: `libass` or `ffmpeg`. TTML: `imscjs`. Writing ASS: `pysubs2`.
- **`vcr capture` and `captureFrames` do not wait for it.** You need the capture loop below.
- VCR evidence covers one Latin track, 2.5.41, in Chromium 159 on Linux x86_64. Not macOS.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| `manualRender` on a canvas | [README](https://github.com/ThaUnknown/jassub#using-only-with-canvas) | tested |
| `\pos`, `\move`, `\fad`, `\an`, `\1c`, `\p` drawings | [libass](https://github.com/libass/libass) | tested |
| `fonts`, `defaultFont`, `queryFonts: false` | [README](https://github.com/ThaUnknown/jassub#understanding-font-management) | tested |
| Borders, blur, karaoke, clips | libass | untested |
| `availableFonts`, remote fonts, video sync, threads | README | untested |

## Install and doctor
```sh
pnpm add jassub@2.5.41 && pnpm add -D esbuild
```
Project-local, so `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/jassub-seeked-captions && ./run.sh
# expect: jassub-seeked-captions: OK
```
Needs an FFmpeg built with libass, for the comparison only.

## Scene contract
Bundle the scene and `jassub/dist/worker/worker.js` with esbuild, and pass the bundled worker as `workerUrl`. Serve the WASM and its loader from `node_modules/jassub/dist/wasm/` through the four `wasmUrl` options (see the example's `scene.ts`). No isolation headers are needed; it then runs on one thread.
```js
const render = (t) => captions.manualRender({ expectedDisplayTime: 0, mediaTime: t, width, height });
await captions.ready;
await render(timeWithInk);
await inkVisible(canvas); // poll drawImage(canvas) until pixels appear
let settled = Promise.resolve();
window.__scene = {
  duration,
  seek(t) { settled = settled.then(() => render(t)); },
  whenSettled: () => settled,
};
```
- Draw once at load and wait until the page can see it. Otherwise the first caption can be captured blank, even after its promise resolves.
- Queue renders. A `manualRender` made while another is running resolves before its frame is drawn.
- Size the canvas with CSS: the drawing follows its CSS size, not the `width` and `height` you pass (read from the source).

## Recipe: capture loop
```ts
const scene = await openScenePage({ sceneFile, width, height });
for (let frame = 0; frame < total; frame++) {
  await scene.page.evaluate(async (t) => { window.__scene.seek(t); await window.__scene.whenSettled(); }, frame / fps);
  await settleFrame(scene.page);
  await scene.page.screenshot({ path: join(outputDirectory, frameFilename(frame)) });
}
await scene.close();
```
The helpers come from `@vcr/capture`. Repeat some frames in shuffled order and compare.

## Fonts
- Pass the font file in `fonts`, name the same family in `defaultFont`, and set `queryFonts: false`. A missing font then draws nothing instead of a substitute. `ready` waits for `fonts` (`TYPO-FONT-READY`).
- A failed font download only logs a warning (read from the source), so check that text appears.
- A Fontsource `.woff2` works as it is.

## Troubleshooting
- Old caption in the frame: the capture did not await `whenSettled()`.
- First caption missing: no warm-up draw.
- Pixels differ from native libass: expected on glyph edges. Compare ink boxes.

## Licences
Rendered frames are unaffected. Before publishing a page or bundle, get a review: the WASM includes LGPL code whose text is not shipped, and the `rvfc-polyfill` dependency is GPL-3.0.

## Official docs
- [JASSUB README](https://github.com/ThaUnknown/jassub#readme)
- [ASS tags, Aegisub manual](https://aegisub.org/docs/latest/ass_tags/)
