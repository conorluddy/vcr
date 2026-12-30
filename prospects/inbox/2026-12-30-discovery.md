---
type: discovery-digest
run_date: 2026-12-30
iso_week: 2026-W53
topics: [color-vision, descriptive-video, subtitle-conversion, webvtt, metadata-extractor, synthid, deck-gl, great-circle-map, geovisualization, mvt, fluid, cloth, molecular-dynamics, screen-capture, app-store, screenshot-automation, avfoundation, videotoolbox, gstreamer, mlt, colorgrading, opencascade, step-file, lsystem, accessible-colors, audio-descriptions, xmp-metadata, map-visualization, dggs, fluid-solver, physics-engine-3d, deterministic-rendering, video-composition, swift-video, abc-notation, exploded-view, hand-drawn, text-effects, 3d-text]
seeds: []
searches_used: 50
---
# Discovery leads — 2026-12-30

Summary line: 5 leads (0 in new categories).

Two leads render video on macOS (Dormer, Kadr), two are in the maps gap area (A5, maplibre-three-plugin) and one is a very small speech engine (Kanti Tiny). The accessibility, provenance and simulation searches gave no lead. No lead is revisited.

## Leads

### Kadr (`kadr`) — worth cataloguing
- [x] triage: defer
  Needs macOS, Xcode 26 and a small Swift program per scene. Its licence could not be checked from this run. No VCR job draws SwiftUI yet; `hyperframes` covers code-drawn scenes. Revisit when the roadmap or a brief names SwiftUI or Swift Charts footage.
- URL: https://github.com/SteliyanH/kadr (docs: https://steliyanh.github.io/kadr/)
- Role: Swift library that describes a video in code (clips, transitions, keyframed transforms, text, audio) and exports it. `ViewClip` draws any SwiftUI view, including Swift Charts, once per frame from a time and progress value.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `ffmpeg`, `mlt-melt` and `gstreamer` assemble clips but cannot draw SwiftUI. `hyperframes` and `revideo` render web scenes. This is a route from native Apple interface code to video frames.
- Route: library-or-runtime
- Licence: Apache-2.0. It uses Apple's AVFoundation, which is proprietary and part of macOS (flag).
- Version: 1.6.1, 2026-12-28 (project changelog)
- Stars: 64
- Last push: 2026-12-29
- Install: Swift package, `.package(url: "https://github.com/SteliyanH/kadr.git", from: "1.6.1")`; needs Xcode 26 and macOS 14 or later
- Caveats: macOS only, and there is no command, so a scene needs a small Swift program. The README lists `exportFrames(to:)` for one image per frame and HEVC with alpha, and says the exact exported bytes are not promised to stay the same. Whether it runs without a logged-in desktop is unverified.
- Found via: GitHub topic `avfoundation`

### Dormer (`dormer`) — worth cataloguing
- [x] triage: defer
  The scout read it as one week old and early alpha, with no confirmed release; none of that could be rechecked in this run. `hyperframes` and `playwright` cover HTML to video. Revisit when a tagged release documents Canvas, WebGL and SVG support.
- URL: https://github.com/danielwh2/dormer (site: https://dormer.dev)
- Role: renders a local HTML animation to MP4 without Chromium. `dormer render index.html demo.mp4 --frames 120 --fps 30 --audio voice.wav` samples the page at exact frame times from a clock the tool controls.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `playwright` and `hyperframes` drive Chromium, and the page must be made seekable first. Dormer's own page engine, called Scene, owns the clock, so ordinary `setTimeout` code can be stepped.
- Route: native-cli-or-scripting (with C, Swift, Node and Python clients)
- Licence: MIT
- Version: unverified (the README says early alpha; the releases page could not be read)
- Stars: 491
- Last push: 2026-12-28
- Install: `make` from a clone, which needs Apple's Command Line Tools, Rust and the Blood 0.0.19 toolchain. A packaged SDK is mentioned; where to download it is unverified.
- Caveats: the repository is one week old. Video rendering needs an Apple Silicon Mac with macOS 14 or later. Scene supports only part of CSS and the browser APIs, accepts trusted local files only and allows 3,600 frames per call. Canvas, WebGL and SVG support is unverified, and that decides whether existing scenes would run. Its own benchmarks have Chromium up to 1.8 times faster for H.264 above 1080p.
- Found via: GitHub topics `avfoundation` and `videotoolbox`

### A5 (`a5`) — niche-keep-in-mind
- [x] triage: assess
  Apache-2.0, `a5-js` 1.0.0. Every cell at a resolution has the same area, the case where the `h3-js` record says not to use H3. Pure functions in Node, so an agent can drive it.
- URL: https://github.com/felixpalmer/a5 (docs: https://a5geo.org)
- Role: divides the globe into pentagonal cells of equal area. It finds the cell for a point, the cells that cover a region, and the parents and neighbours of a cell.
- Category: A11. Maps and geodata
- Gap vs neighbours: `h3-js` does the same with hexagons, but their area varies across the globe. At any A5 resolution all cells have the same area, so a density map is not skewed by cell size. The docs list a `deck-gl` integration.
- Route: library-or-runtime
- Licence: Apache-2.0
- Version: `a5-js` 1.0.0, 2026-10-15 (npm); `pya5` 1.0.0, same date (PyPI)
- Stars: 365
- Last push: 2026-12-07
- Install: `pnpm add a5-js` or `uv pip install pya5`
- Caveats: it calculates cells and draws nothing. `h3-js` is enough for most city or country maps; the difference matters for world-scale density. Repeatable output was not tested (unverified).
- Found via: GitHub topics `deck-gl` and `dggs`

### maplibre-three-plugin (`maplibre-three-plugin`) — niche-keep-in-mind
- [x] triage: defer
  Apache-2.0, 1.7.1. Its peer range is three ^0.178.0, which excludes the 0.186 VCR examples use. `deck-gl`, `cesiumjs` and `three-globe` cover 3D on maps. Revisit when its peer range accepts three 0.186.
- URL: https://github.com/dvt3d/maplibre-three-plugin
- Role: places Three.js objects on a MapLibre GL JS map at a longitude and latitude, sharing the map's camera. Its examples cover glTF models, sunlight, 3D Tiles, Gaussian splats and heat maps.
- Category: A11. Maps and geodata
- Gap vs neighbours: `three-globe` and `cesiumjs` draw a globe, and `deck-gl` has its own layers. This puts a normal `three-js` scene on a flat or tilted street map.
- Route: library-or-runtime
- Licence: Apache-2.0
- Version: 1.7.1, 2026-07-26 (npm)
- Stars: 104
- Last push: 2026-12-27
- Install: `npm install @dvt3d/maplibre-three-plugin`
- Caveats: its npm peer range is `three` `^0.178.0`, which excludes 0.186, the version most VCR examples pin. NixieFX was deferred for a similar limit. A custom `renderLoop` can replace the default one, but frame-by-frame capture was not tested (unverified). Map tiles must finish loading before each frame.
- Found via: GitHub topic `mvt`

### Kanti Tiny (`kanti-tts`) — niche-keep-in-mind
- [x] triage: defer
  Apache-2.0, 1.0.0, released 2026-12-29. `piper`, `kokoro-onnx` and `pocket-tts` already narrate English locally; small size is the main gain. Revisit when a later release ships or the roadmap names a speech fixture with no model download.
- URL: https://github.com/kantiai/kanti-tts (site: https://kantiai.com)
- Role: English text to speech in 254 KB, with the voice, engine and dictionary included. `./kanti "Your coffee is ready." kanti.wav` writes a 24 kHz mono WAV.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `piper`, `kokoro-onnx` and `pocket-tts` need separate model files and should sound better. This needs no model download, and its test compares 50 sentences with stored checksums, so it suits a small repeatable fixture or a scratch narration track.
- Route: native-cli-or-scripting (with Python and npm packages)
- Licence: Apache-2.0 for code and weights. The CMU dictionary licence and NOTICE file must be shipped with it. The training speech was generated with another model, Ming-3.0-tts-0.5B, which the README lists as MIT (flag).
- Version: 1.0.0, 2026-12-29 (PyPI and npm)
- Stars: 214
- Last push: 2026-12-29
- Install: `pip install kanti-tts` (has a macOS arm64 wheel), `npm install kanti-tts`, or `make kanti` from a clone
- Caveats: three days old, English only, and made for microcontrollers. The README says about 1 in 5 rare words and more than 1 in 3 rare names came out wrong in its tests. No word timings were seen. Voice quality was not judged (unverified).
- Found via: Show HN

## Seen but rejected
- Cota3D — MIT exploded views and technical drawings from 3D models; a desktop application, and no command-line route was seen
- BestSource — already in the 2026-12-08 digest
- WhisperKit CLI — MIT speech recognition for Apple Silicon; `whisper-cpp` and `whisperx` cover transcription and word timings
- LibreDub — video dubbing and lip-sync; needs an NVIDIA GPU with 16 GB or more
- Pronunciada — scores a speaker's pronunciation; made for language learners
- roughMaps — hand-drawn map stills; a browser app, with no library or command in its README
- react-rough-fiber — hand-drawn SVG in React; built on `rough-js`, which is catalogued
- VideoAlchemy — FFmpeg jobs from YAML; `typed-ffmpeg` and plain `ffmpeg` cover the use
- MediaToolSwift — MPL-2.0 media conversion for Apple platforms; `ffmpeg` covers the use
- L-Py — Python L-systems; no macOS install route was checked, and its licence needs reading
- raster2dggs, dggal, xdggs — grid tools for data analysis; `h3-js` covers map scenes
- libWetHair — liquid and hair simulation; research code with no packaged route seen
- Shotcut MCP, OrcaEdit — agent control of a video editor; `mlt-melt` covers scripted rendering
- Oak Video Editor, Proofsheet, Stylus — editors from Show HN; ADR 0002 excludes an editor
- DeSynth — removes provenance watermarks; works against the provenance goal
- Repositories that present commercial products as free Windows downloads (CyberLink, Snagit, Dxtory and others) — unofficial copies under unrelated accounts, possibly malicious; do not install

## Method notes
- Searches: 39 GitHub topic searches, 1 GitHub repository-metadata search and 10 Hacker News (Algolia) requests, five of which returned unreadable data: 50 against a budget of about 40. Registry lookups and page reads are not counted.
- Topics with no result: `color-vision`, `descriptive-video`, `great-circle-map`, `accessible-colors`, `audio-descriptions`, `physics-engine-3d` and `swift-video`. `synthid` returned watermark removal, and `app-store` returned mostly app catalogues.
- Nearly all the listed topics were used by earlier runs, so new ones are narrow and return few tools.
- The Homebrew list was filtered by keyword and compared with the catalogue and inbox. It gave no lead.
- Seeds: none. The reverse-dependency and stargazer-overlap routes were skipped, because per-repository GitHub API endpoints are outside this session's repository scope. Changelog Nightly was not checked.
- GitHub release pages returned 403, so Dormer's version is unverified. Other versions come from npm, PyPI and the Kadr changelog.
- Nothing was installed or run. Capabilities are as stated by each project. Most rejected entries were judged from their short descriptions.
- Dedupe: names were compared with `catalog/tools`, `catalog/retired`, `catalog/LEADS.md`, `catalog/CANDIDATES.md` and every inbox digest on main. No discovery pull request was open.
