---
name: troika-three-text
description: Load when Three.js scenes need crisp, dynamically typeset SDF text meshes. This guide covers text sync and glyph layout; rendering is evidenced only for one local font and Latin uppercase text. Not for flat 2D or HTML text (use typography with canvas-2d or the browser), extruded letterforms (use three-js TextGeometry) or prebuilt glyph atlases (use msdfgen).
---

# Troika Three Text

`troika-three-text` creates text meshes for Three.js. In VCR, use it when text belongs in the 3D scene and must be laid out from a font at runtime. The fixture demonstrates synchronization and layout, plus one repeatable software-WebGL render.

## Use cases and limits

- Use a `Text` mesh for dynamic text, camera-dependent sizing, and scene-integrated labels.
- Use Three.js `TextGeometry` for extruded letterforms, or `msdfgen` when a prebuilt glyph atlas is preferred.
- Evidence is Troika 0.53.1 with Three.js 0.187.0 on macOS 26.6 arm64 (Node 22.19.0, headless Chromium 156.0.8078.4), one local OFL font, and `VCRTOOLS`. It does not establish other OSes, fonts, complex scripts, animation, integrations, or physical-GPU output.
- Text rules that apply when the text is on screen come from the typography pillar (`vcr rules info TYPO-FONT-SHIP`, `TYPO-FONT-READY`); this guide does not restate their thresholds.

## Capability map

- **Text layout and styling:** `Text` properties cover text, font, anchors, alignment, color, outline, stroke, curve, and per-range styles. The fixture exercises local font loading, anchors, font size, color, sync, glyph bounds, caret positions, and block/visible bounds. See the [Troika Three Text README](https://github.com/protectwise/troika/blob/main/packages/troika-three-text/README.md).
- **Batching and font preloading:** `BatchedText` and `preloadFont` are documented upstream but untested here.
- **Evidence boundary:** the screenshot uses Three.js WebGL on ANGLE SwiftShader in headless Chromium. It is not a general rendering or GPU-compatibility claim.

## Install and doctor

Install as a project dependency with `pnpm add troika-three-text`. This is a JavaScript library, not a machine executable; `vcr doctor` does not establish that the project can resolve it. Check from the project with:

```sh
pnpm list troika-three-text
```

The fixture pins Troika 0.53.1, Three.js 0.187.0 and Playwright 1.64.1 in its own lockfile.

## Smoke test

```sh
(cd examples/troika-three-text-sync && npm ci)
examples/troika-three-text-sync/run.sh
# expect: OK: troika-three-text-sync
```

The script exits with that line only if its output matches the committed `expected/summary.json`: 8 glyphs, 32 glyph-bound and 32 caret values, and a repeated 640x360 PNG with the recorded SHA-256 `eb52d454b08412850ff2f85f7f7f5591443e4b2b49b479c520f86acc50d68058`. The hash is for this macOS arm64 and SwiftShader setup only.

The fixture waits for `Text.sync()`, checks the glyph and caret arrays, verifies nonempty bounds, and compares repeated PNG hashes, on Chromium 156.0.8078.4 and SwiftShader.

## Sync and render

Call `sync(callback)` after changing text or layout properties before reading `textRenderInfo` or rendering. Sync is asynchronous because layout work may run in a worker. For VCR capture, provide a deterministic scene seek and render after sync completes; the fixture itself is static and uses a one-second scene.

## Recipe: per-glyph stagger (untested)

The technique record [`kinetic-type-stagger`](../../catalog/techniques/kinetic-type-stagger.json) lists a `troika-meshes` route that uses this tool. Nothing here has staggered glyphs: documentation only, no fixture.

- Evidenced: after `sync()`, `textRenderInfo.glyphBounds` holds one rectangle per glyph (4 floats each; 8 glyphs gave 32 values), so per-glyph positions are readable from the laid-out text.
- Untested: addressing a single glyph, or a word, as its own mesh, and driving its entrance from `t`. If the scene needs that, the technique's `waapi-seek` route (`web-animations-api`) has a fixture that staggers seven words of one line as DOM elements, and its `anime-timeline` route (`anime-js`) staggers dots, not text. Use Troika only when the text must live in the 3D scene.
- Rules: onset offsets quantise to frame boundaries (`TYPO-STAGGER-QUANT`) and stay even (`MOTION-CHOR-001`, a provisional candidate rule); look both up with `vcr rules info <ID>` rather than copying values. Keep the face local and shipped with the project (`TYPO-FONT-SHIP`) and confirm it loaded before the scene reports ready (`TYPO-FONT-READY`).

## Troubleshooting

- **No `textRenderInfo` yet:** wait for the `sync()` callback before measuring or rendering.
- **Blank or unstable render:** check that the local font path loads and WebGL is available; the validated fixture uses Chromium SwiftShader and does not cover hardware GPUs.
- **Font/network differences:** keep the font local and licensed; this fixture makes no external font requests.

## Official docs

- [Troika Three Text README](https://github.com/protectwise/troika/blob/main/packages/troika-three-text/README.md)
- [Troika repository](https://github.com/protectwise/troika)
