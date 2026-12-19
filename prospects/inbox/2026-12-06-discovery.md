---
type: discovery-digest
run_date: 2026-12-06
iso_week: 2026-W49
topics: [bar-chart-race, boids, flocking, verlet, tonemapping, chroma-key, motion-blur, flight-animation, streamlines, app-store-screenshots, contour-lines, text-shaping, readability, open-access-museum-api, environment-pinning]
seeds: []
searches_used: 38
---
# Discovery leads — 2026-12-06

Summary line: 12 leads (0 in new categories).

This is the sixth W49 run. PR #301 (`discovery/2026-W49-20261201`) was still open, so this digest is added to that branch instead of a new PR. Every name below was grepped (case-insensitive) against all 284 `catalog/tools` records, `catalog/retired`, and every inbox digest on `main` and on the open branch (2026-11-01 to 2026-12-05). Only names with zero hits were kept. The GitHub topic sweep returned almost nothing new (see Method notes), so most leads come from a zero-hit check of a list of known tools in the gap areas, then verification through GitHub repository search, npm, PyPI, Homebrew and each README.

## Leads

### Koubou (`koubou`) — strong candidate
- [x] triage: defer
  Code MIT, PyPI 0.22.1 (2026-12-14), but the provenance and terms of its 100+ device-frame images are unverified and Apple bezels carry Apple's terms. Revisit when the repository documents the frame assets' licence.
- URL: https://github.com/bitomule/Koubou
- Role: CLI (`kou`) that turns a YAML config into App Store–style screenshots: device frame, background, text, with an HTML-template mode rendered in Playwright Chromium.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `baguette` and `scrcpy` capture the raw screen, and `frames-cli` puts one frame around one image. Koubou composes a whole marketing set from a config. It has more than 100 device frames (iPhone, iPad, Mac, Watch, foldables), `--parallel-workers`, and `kou inspect-frame … --output json`, which exposes screen geometry for layout. `kou generate --output json` returns layout paths, which helps an agent check the result. This fills the app-preview gap.
- Route: native-cli-or-scripting (`kou generate config.yaml`)
- Licence: MIT (code). Where the device-frame images come from, and under what terms they are shipped, is unverified. Apple's own product bezels carry Apple's marketing terms.
- Version: `koubou` 0.21.0, 2026-10-12 (PyPI)
- Stars: 223 · Last push: 2026-10-12
- Install: `brew install bitomule/tap/koubou` or `uv pip install koubou` (Python ≥ 3.9); HTML mode fetches Playwright Chromium on first use (`kou setup-html`)
- Caveats: stills only, no motion. HTML mode depends on Chromium font rendering, so pin fonts. Byte-identical reruns are unverified.
- Found via: zero-hit check (app-preview, device-frames), GitHub repository search

### harfbuzzjs (`harfbuzzjs`) — strong candidate
- [x] triage: assess
  MIT (npm), 1.6.4 (2026-10-22), pushed 2026-12-16, official HarfBuzz org. In-process complex-script shaping for Node and browser scenes; catalogued harfbuzz is the native CLI and opentype-js layout is limited.
- URL: https://github.com/harfbuzz/harfbuzzjs
- Role: official WebAssembly build of the HarfBuzz shaping engine for Node and the browser. It loads a font, shapes a buffer, and returns glyph ids, advances and offsets, plus glyph outlines.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: the catalogued `harfbuzz` entry covers the native `hb-shape` and `hb-view` utilities, which run as a separate process. `opentype-js` does only basic OpenType layout, so complex scripts (Arabic joining, Indic reordering, mark positioning) can come out wrong. harfbuzzjs gives in-process, correct shaping to canvas, SVG or WebGL scenes. That matters for localised on-screen text (`pseudo-localization`, the adaptation pillar).
- Route: library-or-runtime
- Licence: MIT (npm). Upstream HarfBuzz is "Old MIT".
- Version: `harfbuzzjs` 1.6.4, 2026-10-22 (npm)
- Stars: 299 · Last push: 2026-11-21
- Install: `pnpm add harfbuzzjs`
- Caveats: shaping only. Line breaking, bidi run splitting and font fallback are left to the caller. Shaping is deterministic for a pinned font and a pinned wasm build.
- Found via: zero-hit check (text shaping, localisation of on-screen text), GitHub repository search

### Newton (`newton-physics`) — strong candidate
- [x] triage: assess
  Apache-2.0, PyPI 1.9.0 (2026-12-10), 6k stars. VBD and Style3D cloth, soft bodies and MPM in one Python API; rapier, box2d and splishsplash do not cover deformables. macOS is CPU only.
- URL: https://github.com/newton-physics/newton
- Role: Linux Foundation physics engine built on NVIDIA Warp, with MuJoCo Warp as its main backend. Its examples cover rigid bodies, cloth, soft bodies, cables (VBD) and MPM granular material, plus recording and replay, and OpenUSD in and out.
- Category: A8. Physics and simulation
- Gap vs neighbours: `nvidia-warp` is the kernel language under it, with no solvers. `rapier`, `box2d` and `jolt-physics-js` cover rigid bodies only. `splishsplash` and `phiflow` cover fluids. Newton puts cloth, soft-body and MPM solvers in one Python API, with a recording example that can bake per-frame state. This fills the simulation-beyond-rigid-bodies gap.
- Route: library-or-runtime (`python -m newton.examples <name>`; Python API)
- Licence: Apache-2.0 (code), CC-BY-4.0 (docs); third-party licences are bundled in `newton/licenses`
- Version: `newton` 1.8.0, 2026-11-11 (PyPI)
- Stars: 6053 · Last push: 2026-12-04
- Install: `uv pip install "newton[examples]"` (Python ≥ 3.10 on PyPI; the README says 3.11+)
- Caveats: per the README, macOS runs on CPU only, and the GPU path needs an NVIDIA GPU with CUDA 13. CPU speed for cloth or MPM at production sizes is unverified, as is bit-for-bit repeatability from run to run (GPU atomics can reorder sums). The project targets robotics, so creative examples are few.
- Found via: zero-hit check (soft-body, cloth-simulation), GitHub repository search

### maplibre-contour (`maplibre-contour`) — strong candidate
- [x] triage: defer
  BSD-3-Clause (npm), 0.2.0 (2026-11-22). Runs as a maplibre-gl-js protocol in a browser; maplibre-gl-js is not catalogued and gdal_contour covers offline contours. Revisit when it is shown working with maplibre-native or chiitiler.
- URL: https://github.com/onthegomap/maplibre-contour
- Role: computes contour lines on the fly from raster-DEM tiles (Terrarium or Mapbox RGB) and serves them as a vector-tile protocol (`dem-contour://…`) in maplibre-gl-js, with thresholds per zoom and labelled index lines.
- Category: A11. Maps and geodata
- Gap vs neighbours: `gdal` (`gdal_contour`) and `elevation-eio` make contours offline as files. `chiitiler` and `maplibre-native` render styles but have no contour source. This adds styleable contour layers to a browser map scene straight from DEM tiles, without a preprocessing step.
- Route: library-or-runtime (browser; registers a MapLibre protocol)
- Licence: BSD-3-Clause (npm; GitHub reports NOASSERTION)
- Version: `maplibre-contour` 0.2.0, 2026-11-22 (npm)
- Stars: 296 · Last push: 2026-11-22
- Install: `pnpm add maplibre-contour maplibre-gl`
- Caveats: lines are computed asynchronously, in a worker by default, so a capture must wait for the map's idle state before each frame. Whether it works under `maplibre-native` or `chiitiler` in Node is unverified. DEM tile sources carry their own licences.
- Found via: zero-hit check (map animation, vector tiles), GitHub repository search

### pixi (`pixi`) — strong candidate
- [x] triage: defer
  BSD-3-Clause, 8k stars, Homebrew 0.86.0. Environment infrastructure, not a render tool; it may belong in vcr doctor guidance rather than the catalogue. Revisit when the roadmap or an ADR names a conda-forge environment-pinning step.
- URL: https://github.com/prefix-dev/pixi
- Role: Rust package and environment manager over conda-forge and PyPI. It writes a per-project lockfile (`pixi.lock`) for macOS arm64, Linux and Windows, and runs tasks inside that environment.
- Category: A7. Native applications and procedural tools (nearest existing category; this is infrastructure)
- Gap vs neighbours: several catalogued tools are native libraries that are hard to pin with uv or Homebrew: `gdal`, `openimageio-oiiotool`, `colmap`, `opencolorio`. The `elevation-eio` guide already asks for a conda-forge GDAL environment. pixi pins those builds by hash in one lockfile next to the project, which addresses the "reproducible environment pinning for render tools" item.
- Route: native-cli-or-scripting (`pixi add gdal`, `pixi run …`)
- Licence: BSD-3-Clause
- Version: 0.86.0 (Homebrew); release date unverified
- Stars: 8039 · Last push: 2026-12-04
- Install: `brew install pixi`
- Caveats: infrastructure rather than a render tool, so it may belong in docs or `vcr doctor` guidance rather than as a catalogue record. conda-forge builds differ from Homebrew builds (codecs, GPU flags), so evidence recorded under one does not carry over to the other.
- Found via: zero-hit check (lower-priority area: environment pinning), GitHub repository search

### CesiumJS (`cesiumjs`) — worth cataloguing
- [x] triage: assess
  Apache-2.0, npm 1.148.1 (2026-12-02), 16k stars. Terrain, 3D Tiles and a settable scene clock for geo fly-throughs that three-globe and deck-gl lack. Cesium ion data needs a token; offline needs self-hosted tiles.
- URL: https://github.com/CesiumGS/cesium
- Role: WebGL virtual globe and map engine with 3D Tiles, terrain, time-dynamic CZML entities and a scene clock.
- Category: A11. Maps and geodata
- Gap vs neighbours: `three-globe` is a stylised globe and `deck-gl` does data layers. 3DTilesRendererJS (already in the inbox) streams tiles into Three.js. Cesium adds terrain with real ellipsoid geodesy, camera fly-tos, and a `viewer.clock` whose `currentTime` can be set for each frame, which suits flight paths and geo fly-throughs.
- Route: library-or-runtime (browser)
- Licence: Apache-2.0. The default imagery and terrain come from Cesium ion, which needs an access token and has its own terms. Offline use needs self-hosted imagery (for example OSM raster or PMTiles) and an ellipsoid or self-hosted terrain.
- Version: `cesium` 1.148.1, 2026-12-02 (npm)
- Stars: 16017 · Last push: 2026-12-04
- Install: `pnpm add cesium`
- Caveats: tiles load progressively, so each frame must wait for `scene.globe.tilesLoaded` and for the 3D Tiles load events. Set `shouldAnimate = false` and drive the clock by hand. The bundle is large. Not long-tail, but it fills the geo-motion gap that the inbox's globe leads leave open.
- Found via: zero-hit check (globe, map animation), GitHub repository search

### OpenVDB tools (`openvdb`) — worth cataloguing
- [x] triage: defer
  Apache-2.0, Homebrew 14.0.0, active ASWF project, but only vdb_print is confirmed in the bottle and no catalogued VCR workflow writes or checks VDB caches yet. Revisit when a catalogued simulation or Blender job hands off a VDB cache.
- URL: https://github.com/AcademySoftwareFoundation/openvdb
- Role: the ASWF sparse volume format and library for smoke, fire, fog and level sets, with command-line tools; the Homebrew test runs `vdb_print -m`.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `blender-background` reads and renders VDB, `splishsplash` and `newton-physics` produce particle or grid data, and `openexr` covers image interchange. Nothing in the catalogue checks or converts volume caches. OpenVDB is the interchange step between a simulation and a renderer, and also a Python library (`openvdb` module) for writing grids from a script.
- Route: native-cli-or-scripting
- Licence: Apache-2.0 (MPL-2.0 before version 10)
- Version: 14.0.0 (Homebrew); release date unverified
- Stars: 3576 · Last push: 2026-12-01
- Install: `brew install openvdb`
- Caveats: only `vdb_print` is confirmed in the Homebrew build. Whether `vdb_render`, `vdb_lod` and `vdb_tool` are included is unverified. Python bindings through Homebrew are unverified (conda-forge `openvdb` is a likely route).
- Found via: zero-hit check (simulation output, bakeable caches), GitHub repository search

### fontkit (`fontkit`) — worth cataloguing
- [x] triage: assess
  MIT, npm 3.1.1 (2026-12-15), pushed 2026-12-18. Named in the adaptation knowledge base for cmap locale checks; adds WOFF2, AAT and variable-font instancing over opentype-js in Node.
- URL: https://github.com/foliojs/fontkit
- Role: JS font engine for Node and the browser. It reads TrueType, OpenType, WOFF, WOFF2, TTC and DFONT; does OpenType and AAT layout and variable-font instancing; and returns glyph paths and metrics.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `opentype-js` gives glyph paths but limited GSUB/GPOS and no AAT. `fonttools` is Python. The adaptation knowledge base already names fontkit for reading cmap tables to check locale coverage. A 3.0.0 major landed in November 2026.
- Route: library-or-runtime
- Licence: MIT
- Version: `fontkit` 3.0.0, 2026-11-11 (npm)
- Stars: 1690 · Last push: 2026-12-02
- Install: `pnpm add fontkit`
- Caveats: what changed in 3.0.0 (API or module format) is unverified. Layout quality for complex scripts trails HarfBuzz, so prefer `harfbuzzjs` for shaping and use fontkit for inspection and outlines.
- Found via: zero-hit check (typesetting, font tools)

### The Met Collection API (`met-open-access-api`) — worth cataloguing
- [x] triage: assess
  Dataset CC0-1.0 per the official openaccess README, pushed 2026-12-14; public-domain flag per object. Single-institution CC0 artwork source beside openverse-api. API host unreachable here, shape unverified.
- URL: https://metmuseum.github.io/ (data dump: https://github.com/metmuseum/openaccess)
- Role: keyless JSON API for The Metropolitan Museum of Art's collection. Each object record carries `isPublicDomain` and links to full-resolution images. A CSV dump of the whole collection is also kept on GitHub.
- Category: A13. Reference data and asset sources
- Gap vs neighbours: `openverse-api` aggregates many sources with mixed licences, and `ambientcg-api` and `physically-based-api` cover materials. The Met gives museum-grade, CC0 public-domain artwork and photographs, with the public-domain flag on each record, for collage, editorial and history pieces.
- Route: remote-api (`https://collectionapi.metmuseum.org/public/collection/v1/objects/<id>`; checked: object 436535 returned `isPublicDomain: true`)
- Licence: CC0 for Open Access images and data (the repository is tagged CC0-1.0). Objects with `isPublicDomain: false` are not covered.
- Version: no versioned API; dump repository last pushed 2026-11-30
- Stars: 1475 (dump repository) · Last push: 2026-11-30
- Install: none (HTTP)
- Caveats: the Met asks for no more than 80 requests per second. Records and image URLs can change, so download once, hash the file and keep the record JSON as the licence source, as the `ambientcg-api` pattern does.
- Found via: zero-hit check (lower-priority area: openly licensed asset APIs)

### racing-bars (`racing-bars`) — worth cataloguing
- [x] triage: defer
  MIT, npm 0.5.1 (2026-06-25), 133 stars. Driven by D3 transitions on wall-clock time; programmatic seek to a time is undocumented, and d3 or vizzu can build a seekable race. Revisit when a release documents seeking to an arbitrary time.
- URL: https://github.com/hatemhosny/racing-bars
- Role: JS bar-chart-race library on D3, with date counter, titles, data transforms (cumulative sums, gap filling), loop and play/pause/skip controls, and React, Vue and Svelte wrappers.
- Category: A4. Vector, typography, diagrams and stills (data visualisation)
- Gap vs neighbours: `d3` and `vizzu` can build a bar-chart race by hand. This packages the common form (ranking, interpolated values, date ticker) with data preparation built in.
- Route: library-or-runtime (browser)
- Licence: MIT
- Version: `racing-bars` 0.5.1, 2026-06-25 (npm)
- Stars: 133 · Last push: 2026-06-25
- Install: `pnpm add racing-bars`
- Caveats: timing is driven by D3 transitions on wall-clock time. The README lists play, pause and skip controls, but a programmatic seek to a fractional time is unverified, so frame-accurate capture may need a virtual clock. Check the data-visualisation pillar's object-constancy rules before using it.
- Found via: GitHub keyword search ("bar chart race")

### textstat (`textstat`) — niche, keep in mind
- [x] triage: assess
  MIT, PyPI 0.7.13 (2026-02-18), 1.4k stars, pushed 2026-10-26. Measured reading level and reading time for narration and on-screen copy, which caption-checker does not give; English-tuned.
- URL: https://github.com/textstat/textstat
- Role: Python readability statistics (Flesch reading ease, grade levels, syllable counts, reading time) with language settings for several languages.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `caption-checker` checks cue timing and line length but not reading level. textstat could give a measured reading-level figure for narration scripts and on-screen text, alongside the accessibility pillar's plain-language guidance.
- Route: library-or-runtime
- Licence: MIT
- Version: `textstat` 0.7.13, 2026-02-18 (PyPI)
- Stars: 1395 · Last push: 2026-10-26
- Install: `uv pip install textstat`
- Caveats: formulas are tuned for English prose and are unreliable on short captions. Readability scores are a measure, not a judgement of accessibility (ADR 0012).
- Found via: zero-hit check (accessibility, caption standards)

### ZzFX (`zzfx`) — niche, keep in mind
- [x] triage: defer
  MIT, npm 1.4.0 (2026-10-01). Overlaps the untriaged 2026-12-02 jsfxr lead for parameter-array UI sounds; randomness uses Math.random unless set to 0. Revisit when the jsfxr lead is decided, so only one procedural SFX tool is catalogued.
- URL: https://github.com/KilledByAPixel/ZzFX
- Role: tiny JS procedural sound-effect synthesiser. A short array of parameters makes one sound, and samples can be built without playing them and saved as WAV.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `tone-js` is a full synthesis framework. jsfxr (already in the inbox) is the closest neighbour. ZzFX is far smaller, and each sound is a single parameter array that can be stored in the scene's data, which suits UI blips, whooshes and pickups.
- Route: library-or-runtime
- Licence: MIT
- Version: `zzfx` 1.4.0, 2026-10-01 (npm)
- Stars: 822 · Last push: 2026-11-03
- Install: `pnpm add zzfx`
- Caveats: the `randomness` parameter calls `Math.random`, so set it to 0 (or patch in a seeded generator) to get identical output each time. Its sound is lo-fi and game-like.
- Found via: zero-hit check (sound design, SFX)

## Seen but rejected
- Elementary (elemaudio/elementary) — offline renderer for audio graphs in Node, but no npm release since 2024-12-21 (core 4.0.1, offline-renderer 4.0.3).
- mise (jdx/mise) — general-purpose dev tool version manager; it cannot pin native libraries the way `pixi` can, so it adds little for render tools.
- parley (linebender/parley) — Rust-only rich text layout library with no CLI or bindings; it matters only if `vello` work moves to Rust.
- allmaps (allmaps/allmaps) — georeferencing of IIIF historical maps; the `@allmaps/cli` is still `1.0.0-beta.54` and the use is narrow. Revisit if historical basemaps come up.
- racing-bars alternatives: dexplo/bar_chart_race (Python) — stale.
- clainstone/cbirds — terminal boids toy, not a production tool.
- Sam1983Aing/ticket-tear — Verlet paper demo, no licence.
- Homebrew new formulae (2026-11-28 to 12-06): nothing relevant (`ghostty-shaders` is terminal theming).

## Method notes
- GitHub topic search (stars 50..3000, pushed after 2026-09-06) returned 0–2 repositories each for `bar-chart-race`, `boids`, `flocking` and `verlet`. Multi-word keyword searches (tonemapping CLI, chroma key CLI, motion blur, flight animation, streamlines) returned nothing. Topic sweeps are close to exhausted after six runs this week. Leads came mainly from a zero-hit check of candidate names drawn from the gap areas.
- Per-repository GitHub REST calls (releases, contents) outside `conorluddy/vcr` returned 403, so release dates come from npm, PyPI and Homebrew. pixi and OpenVDB release dates are unverified.
- No reverse-dependency or stargazer-overlap pass: both need per-repository API access.
- hn.algolia.com returned non-JSON again, so there was no Show HN sweep. Homebrew new formulae came from a `search/issues` query on homebrew-core PR titles.
- Unverified: Koubou's device-frame provenance, Newton's CPU performance and repeatability on macOS, maplibre-contour under maplibre-native, which OpenVDB CLIs are in the Homebrew bottle, fontkit 3.0.0 changes, and racing-bars' programmatic seek.
- READMEs and web pages were read as data only.
