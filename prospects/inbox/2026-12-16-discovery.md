---
type: discovery-digest
run_date: 2026-12-16
iso_week: 2026-W51
topics: [caustics, rigging, blend-shapes, geoparquet, route-animation, snow-simulation, c2pa-rs, sdh, image-denoising, font-rendering, video-upscaling, lens-flare, jumbf, cawg, finite-element, vortex-method, geoarrow, xcuitest, status-bar, webvtt-parser, sprite-font, vector-animation, morphing, headless-rendering, bidi, line-breaking, rope-simulation, ferrofluid, mobile-automation, keyframes, text-layout, motion-path, vector-field-visualization, geodesic, shape-grammar, wasm-audio]
seeds: [libass, opentype-js, gltf-transform]
searches_used: 58
---
# Discovery leads — 2026-12-16

Summary line: 6 leads (0 in new categories).

## Leads

### JASSUB (`jassub`) — strong candidate
- [x] triage: assess
  MIT wrapper; npm 2.5.38 (2026-11-16) declares LGPL-2.1-or-later and other free licences for the WASM build, which pass the gate. `manualRender({mediaTime})` gives a browser route for ASS that `libass` (native) and `imscjs` (TTML) lack.
- URL: https://github.com/ThaUnknown/jassub
- Role: libass compiled to WASM, running in a web worker and drawing ASS/SSA subtitles to a canvas through WebGL (falling back to WebGL1 or Canvas 2D). It can follow a `<video>` element, or be used with a canvas alone, where the caller sets the time with `manualRender({ mediaTime, width, height, ... })`.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `libass` is catalogued as the native renderer for burning ASS into frames outside the browser; `imscjs` draws IMSC/TTML in the browser but not ASS; `pysubs2` writes ASS but does not draw it. JASSUB lets a browser scene captured with `playwright` draw a styled ASS track at the requested time on its own canvas, with the same rendering engine as the native path.
- Route: library-or-runtime
- Licence: MIT wrapper (GitHub). The npm package declares a compound licence for the bundled WASM: LGPL-2.1-or-later (libass and others), FTL or GPL-2.0-or-later (FreeType), MIT, ISC, Zlib, BSL-1.0 and others. Shipping the LGPL parts needs review.
- Version: 2.5.38 (npm, 2026-11-16)
- Stars: 218 · Last push: 2026-11-18
- Install: `pnpm add jassub`
- Caveats: rendering happens in a worker and is asynchronous ("renders when available, not in order of execution", per the README), so a capture has to await the render for each requested `mediaTime` before taking the frame. Needs OffscreenCanvas, Web Workers and WASM in the capture browser. Whether output matches native `libass` pixel for pixel, and whether it is identical across GPUs, is unverified.
- Found via: npm keyword search `libass` (neighbours of seed `libass`), README

### FrameProof (`frameproof`) — worth cataloguing
- [x] triage: defer
  MIT, PyPI 0.9.2 (2026-12-16), 33 stars, about two weeks of releases; aimed at screen recordings, and its installer writes skills into every agent environment. Revisit when plugin PRD P3 review pages start and need frame-citation checks.
- URL: https://github.com/edvardgrishin27/frameproof
- Role: Python CLI and MCP server that indexes a local video (or YouTube, Loom and similar) for an agent: extracts a frame at each clear change on screen and at least every 15 seconds, reports gaps with no frame, makes speech and on-screen text (OCR) searchable, and `frameproof verify` checks the `[mm:ss / fNNNN]` frame citations in an agent's answer against the index without calling a model.
- Category: A5. Video, capture and delivery (agent-facing visual review)
- Gap vs neighbours: `claude-real-video` pulls one keyframe per detected shot and `pyscenedetect` finds cuts; neither bounds the longest stretch without a frame or checks that an agent's claim cites a frame that exists. For VCR's review layer, `verify` is a way to make reviewer findings cite real frames of a render.
- Route: native-cli-or-scripting
- Licence: MIT (README badge; PyPI metadata has no licence field)
- Version: 0.9.1 (PyPI, 2026-12-05)
- Stars: 33 · Last push: 2026-12-05
- Install: `uv tool install frameproof` (needs Python 3.10+ and `ffmpeg`; extras `[net,mcp]` for downloads and the MCP server). `frameproof doctor` checks the setup.
- Caveats: aimed at screen recordings and lectures, not rendered motion graphics; frame selection depends on a change threshold, so very fast animation may need a shorter interval than the 15-second default (whether that is configurable is unverified). OCR uses the OS engine on macOS. Its `install --for auto` writes skills and agents into every agent environment it finds; VCR would want to install only the CLI. Small, young project.
- Found via: GitHub topic search `keyframes`, English README, PyPI

### SheenBidi (`sheenbidi`) — worth cataloguing
- [x] triage: retire
  Apache-2.0 C library with no CLI or official Python/Node binding, so no agent-drivable route without writing a native wrapper; browser layout, libraqm and the `harfbuzz` stack already cover RTL captions.
- URL: https://github.com/Tehreer/SheenBidi
- Role: C implementation of the Unicode Bidirectional Algorithm (UAX #9): splits mixed left-to-right and right-to-left text into paragraphs, levels and visual runs, from UTF-8, UTF-16 or UTF-32.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `harfbuzz` shapes one run but does not reorder a mixed-direction line; `opentype-js` and `palt-typesetting` do neither for Arabic or Hebrew mixed with Latin. The inbox lead `pmndrs-glyph` (2026-12-15) does bidi inside its own GPU text engine. SheenBidi is the small standalone piece (used by libraqm, SFML, JUCE and the Rive runtime) for a custom text pipeline that has to lay out localised RTL captions or titles.
- Route: library-or-runtime
- Licence: Apache-2.0
- Version: 3.1.0 (Homebrew core formula); release date unverified
- Stars: 231 · Last push: 2026-12-09
- Install: `brew install sheenbidi`
- Caveats: a C library with no CLI and no official Python or Node binding, so using it needs a small native wrapper; most VCR scenes would get bidi from the browser or from libraqm instead. Deterministic by design (pure algorithm over Unicode data); its Unicode version should be pinned with the rest of the text stack.
- Found via: GitHub topic search `bidi`, README, Homebrew formula API

### WebSR (`websr`) — niche, keep in mind
- [x] triage: defer
  MIT code, npm 0.2.0 (2026-12-18), but the bundled model weights' licence is unstated and `real-esrgan` remains unproven for the same job. Revisit when the websr repository states a free licence for its weights.
- URL: https://github.com/sb2702/websr
- Role: browser library that upscales video frames or images with small CNN and Real-ESRGAN-style models on WebGPU compute shaders, with a WebGL2 sibling package (`@websr/webgl`) for the same models.
- Category: A6. Image processing and colour
- Gap vs neighbours: `real-esrgan` is catalogued as an unproven native model route; WebSR runs inside a browser scene, so an upscale can happen within a `playwright` capture without a Python or Vulkan install.
- Route: library-or-runtime
- Licence: MIT (code). Licence of the bundled model weights unverified.
- Version: 0.1.1 (npm `@websr/websr`, 2026-11-13)
- Stars: 198 · Last push: 2026-11-15
- Install: `pnpm add @websr/websr`
- Caveats: `precision: 'auto'` uses f16 when the GPU offers `shader-f16`, so output can differ between machines; pin `f32` for repeatable frames. Model-based upscaling invents detail, which matters for review evidence. Needs WebGPU in the capture browser.
- Found via: GitHub topic search `video-upscaling`, README, npm

### glb-diff (`glb-diff`) — niche, keep in mind
- [x] triage: defer
  Apache-2.0, a single npm release 0.1.0 (2026-09-11) inside the fast-moving three.ws monorepo; float-noise handling and output format are undocumented. Revisit when @three-ws/glb-diff publishes a second release.
- URL: https://github.com/nirholas/three.ws (npm `@three-ws/glb-diff`)
- Role: structural diff of two glTF/GLB files (geometry, materials, textures, skeletons, animations) with rename and move detection, as a library and a CI-oriented CLI.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `gltf-transform` inspects and edits one asset; nothing catalogued reports what changed between two versions of an asset, which a review of a revised 3D scene could use alongside pixel diffs from `odiff`.
- Route: native-cli-or-scripting
- Licence: Apache-2.0
- Version: 0.1.0 (npm, 2026-09-11)
- Stars: 309 for the whole three.ws monorepo · Last push: 2026-12-16
- Install: `pnpm add -D @three-ws/glb-diff` (CLI binary name unverified)
- Caveats: one package inside a larger, fast-moving monorepo; a single release three months old. Output format stability and how it treats floating-point noise are unverified.
- Found via: npm keyword search `gltf-transform` (neighbours of seed `gltf-transform`)

### go-ios (`go-ios`) — niche, keep in mind
- [x] triage: defer
  MIT, npm 1.3.2 (2026-08-11), mature; but physical-device capture is not seekable, `baguette` covers simulator frames, and the pymobiledevice3 lead (2026-11-30) covers the same job. Revisit when the pymobiledevice3 lead is decided and a roadmap job needs physical-device capture.
- URL: https://github.com/danielpaulus/go-ios
- Role: cross-platform Go CLI for physical iOS devices over USB: `ios screenshot` captures a still or streams MJPEG, plus app install and launch, developer image mounting and WebDriverAgent setup, without Xcode on Linux and Windows.
- Category: A5. Video, capture and delivery (app-preview and device capture gap)
- Gap vs neighbours: `baguette` captures iOS Simulator frames and `scrcpy` records Android. The inbox lead pymobiledevice3 (2026-11-30) already covers stills from a physical iPhone in Python; go-ios is a single-binary alternative with an MJPEG stream.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 1.3.2 (npm `go-ios`, 2026-08-11); GitHub release dates unverified
- Stars: 2381 · Last push: 2026-11-20
- Install: `npm install -g go-ios` (no Homebrew formula)
- Caveats: needs a paired physical device with Developer Mode; capture timing follows the device, so frames are not deterministic or seekable. Overlaps the pymobiledevice3 lead; catalogue at most one.
- Found via: GitHub topic search `xcuitest`, README, npm

## Seen but rejected
- gpq (planetlabs) — GeoParquet ⇄ GeoJSON CLI; data preparation that `gdal` already covers through its Parquet driver.
- geoarrow-rs, deck.gl-geoarrow, lonboard — GeoArrow data plumbing and an interactive Jupyter viewer; no gain over `deck-gl` and `gdal` for rendered map scenes.
- iphone-control (Derrors) — real-iPhone agent control over MCP (v0.5.1, 2026-12-12); aimed at driving apps, not capture, and overlaps the `mobile-mcp` and pymobiledevice3 inbox leads.
- Droidline — Android automation without ADB, version 0.1; `scrcpy` already covers capture.
- @hermoso/video-captions — word-by-word caption burn-in over ffmpeg and libass; 0.1.0 and 27 stars, adds little over `libass` plus `pysubs2`.
- akarisub, @aimessoft/liberika-web — other libass-in-the-browser wrappers; `jassub` is the maintained one with a manual-time render path.
- VEFontCache — single-header C GPU font cache for game engines; no headless route.
- clearwater — single-file WebGL2 water demo, not a library.
- Pynite, geomstats, cinolib — engineering FEM, manifold statistics and a C++ mesh library; outside motion-graphics production.

## Method notes
- Searches: 36 GitHub topic searches through the search API (stars 30–4000, pushed after 2026-08-01 or 2026-09-15), 12 hn.algolia.com Show HN queries for the past 8 days, 5 npm keyword searches (`resvg`, `libass`, `opentype`, `gltf-transform`, `bidi`) and 5 multi-repository metadata searches: 58 against a budget of about 40. Registry lookups (npm, PyPI, Homebrew API) and raw README fetches are not counted.
- Many gap-area topics returned nothing (`jumbf`, `cawg`, `c2pa-rs`, `snow-simulation`, `rope-simulation`, `ferrofluid`, `lens-flare`, `blend-shapes`, `sprite-font`, `shape-grammar`, `wasm-audio`); provenance and soft-body simulation produced no new leads this run.
- Show HN this week surfaced only items already in the inbox (`tabretake`, Workpiece) or not tool-shaped.
- The per-repository GitHub REST API (repos, releases, stargazers) was refused for repositories outside this session's scope, and github.com HTML pages returned 403, so stargazer overlap and "used by" reverse dependencies were not run, and release dates come from npm, PyPI or Homebrew where noted. SheenBidi's release date, go-ios's GitHub release, the WebSR weight licence, the glb-diff CLI name and FrameProof's interval setting are unverified.
- Homebrew new formulae and Changelog Nightly were not checked.
