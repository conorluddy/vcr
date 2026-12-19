---
type: discovery-digest
run_date: 2026-12-08
iso_week: 2026-W50
topics: [maplibre, map-animation, fluid-simulation, cloth-simulation, xmp, pen-plotter, ios-simulator, mockup-generator, lottie, motion-graphics, wcag, audio-visualization]
seeds: [vpype, fonttools, demucs, vapoursynth, rawtherapee-cli, csound, plutobook, build123d, elevation-eio]
searches_used: 31
---
# Discovery leads — 2026-12-08

Summary line: 10 leads (0 in new categories).

Second W50 run. The first W50 digest (2026-12-07) merged as #327, so this run goes on its own `discovery/2026-W50-20261208` branch, as earlier same-week runs did. No `discovery/` PR was open. Every name below was grepped (case-insensitive) against all 284 `catalog/tools` records, `catalog/retired`, and every inbox digest on `main` (2026-11-01 to 2026-12-07); only names with zero hits were kept. GitHub topic sweeps were mostly noise again (see Method notes), so most leads come from a zero-hit check of long-tail tools next to the seeds, then verification through GitHub repository search, npm, PyPI, crates.io, Homebrew and each README.

## Leads

### thi.ng/umbrella (`thi-ng-umbrella`) — strong candidate
- [x] triage: assess
  Apache-2.0, @thi.ng/geom 8.3.41 and hiccup-svg 5.6.26 on npm (2026-12-16), 3.8k stars. DOM-free Node geometry, colour and SVG serialisation, so a frame can be SVG text from t for resvg or vpype. Record scoped to geom, hiccup-svg and color.
- URL: https://github.com/thi-ng/umbrella
- Role: monorepo of ~215 small TypeScript packages for computational design: `@thi.ng/geom` (2D/3D shapes, sampling, offsets, clipping), `@thi.ng/hiccup-svg` (data-to-SVG), `@thi.ng/color` and `@thi.ng/color-palettes`, `@thi.ng/pixel` (typed raster buffers), `@thi.ng/axidraw` (declarative AxiDraw controller), `@thi.ng/dsp-io-wav`.
- Category: A1. Creative coding and 2D
- Gap vs neighbours: `paper-js`, `two-js` and `p5-js` are scene or canvas libraries; `clipper2` and `makerjs` cover one geometry job each. Umbrella gives pure-function geometry, colour and SVG serialisation that runs in Node with no DOM, so a frame can be a function of `t` that returns SVG text for `resvg`, or plotter paths for `vpype`.
- Route: library-or-runtime
- Licence: Apache-2.0
- Version: `@thi.ng/geom` 8.3.39, 2026-12-07 (npm; packages version independently)
- Stars: 3842 · Last push: 2026-12-07
- Install: `pnpm add @thi.ng/geom @thi.ng/hiccup-svg @thi.ng/color`
- Caveats: very broad surface; a catalogue record should scope to a few named packages. Randomness goes through `@thi.ng/random`, which takes explicit seeds; determinism of each package is unverified.
- Found via: zero-hit check around seeds `vpype` and `fonttools`, GitHub repository search, npm, README

### fontspector (`fontspector`) — strong candidate
- [x] triage: assess
  Apache-2.0, crates.io 1.9.3 (2026-12-04); install guide documents aarch64-apple-darwin release binaries. fonttools edits fonts but does not judge them; a font QA check fits the typography pillar's font-acceptance step.
- URL: https://github.com/fonttools/fontspector
- Role: font QA CLI, a Rust port and successor of fontbakery, with built-in OpenType, Universal and Google Fonts profiles.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `fonttools` reads, subsets and edits fonts but does not judge them. fontspector checks a font before it is used in a scene (missing glyphs, metrics, naming, licence fields), which suits the typography pillar's font-acceptance step.
- Route: native-cli-or-scripting
- Licence: Apache-2.0
- Version: 1.9.3, 2026-12-04 (crates.io; binary `fontspector`)
- Stars: 124 · Last push: 2026-12-07
- Install: `cargo install fontspector` (no Homebrew formula found)
- Caveats: aimed at font producers; many checks matter only for distribution, so a VCR profile would need a chosen subset. Some profiles load at runtime; the Python `fontbakery-bridge` is optional.
- Found via: zero-hit check around seed `fonttools`, GitHub repository search, crates.io, README

### audio-separator (`audio-separator`) — worth cataloguing
- [x] triage: defer
  Code MIT, PyPI 0.49.1 (2026-12-01), but the UVR-family weights it downloads carry their own, often unstated or non-commercial terms; validated demucs covers separation. Revisit when a named model with a free licence is confirmed in its model list.
- URL: https://github.com/nomadkaraoke/python-audio-separator
- Role: Python CLI and library that splits a mix into stems (vocals, instrumental, drums and so on) with a large set of pretrained UVR-family models (MDX-Net, VR, Demucs, MDXC/Roformer), PTH or ONNX.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `demucs` gives one model family. audio-separator wraps many, with model download and selection from one CLI, which helps when Demucs leaves bleed on vocals or when only an instrumental is needed under narration.
- Route: native-cli-or-scripting
- Licence: MIT for the code. Model weights carry their own terms, often unstated or non-commercial; check per model before a commercial deliverable.
- Version: 0.49.1, 2026-12-01 (PyPI; Python >=3.10, excludes 3.14.1)
- Stars: 1541 · Last push: 2026-12-01
- Install: `uv tool install audio-separator` (README documents a macOS arm64 CoreML/MPS path; the exact extra is unverified)
- Caveats: GPU and CPU outputs can differ; downloads models at first run, so pin the model file and its hash.
- Found via: zero-hit check around seed `demucs`, GitHub repository search, PyPI, README

### markmap (`markmap`) — worth cataloguing
- [x] triage: assess
  MIT, 13.4k stars; README now documents `markmap notes.md --svg` or `--png` from Node (@markmap/cli 1.1.2, 2026-12-01). Draws a tree mind map from a Markdown outline, a look mermaid-cli and d2 do not give.
- URL: https://github.com/markmap/markmap
- Role: turns a Markdown outline into an interactive SVG mind map; `markmap-cli` writes a self-contained HTML page, and `markmap-lib` plus `markmap-view` render it in a page.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `d2`, `mermaid-cli` and `graphviz` lay out graphs; none draw a radial or tree mind map from an outline with built-in expand and collapse transitions, a common explainer beat.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: `markmap-cli` 0.18.13, 2026-11-06 (npm; Node >=18)
- Stars: 13347 · Last push: 2026-12-03
- Install: `pnpm add -D markmap-cli` (no Homebrew formula found)
- Caveats: output is an HTML page with D3 transitions on real time; capture needs transitions disabled or driven by a seeked clock. Static SVG export from the CLI is unverified.
- Found via: zero-hit check of diagram tools around seed `d2`, GitHub repository search, npm

### BestSource (`bestsource`) — worth cataloguing
- [x] triage: defer
  MIT, but release version unverified, no Homebrew formula, and the README build needs an FFmpeg master build plus meson. Revisit when a tagged release builds against released FFmpeg on macOS or a Homebrew formula appears.
- URL: https://github.com/vapoursynth/bestsource
- Role: library and VapourSynth source plugin wrapping FFmpeg for always frame- and sample-accurate access to video and audio, with an index cache.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `vapoursynth` is catalogued but needs a source filter; `ffmpeg` seeking can land off-frame on long-GOP input. BestSource gives the frame-exact random access that review contact sheets and frame-accurate comparisons need (lower-priority gap: frame-accurate review).
- Route: library-or-runtime
- Licence: MIT (links FFmpeg; the FFmpeg build's licence also applies)
- Version: unverified (release tags not reachable from this session)
- Stars: 153 · Last push: 2026-11-10
- Install: build from source with meson against FFmpeg 9.0+ and xxHash (no Homebrew formula found)
- Caveats: README notes poor seeking on MPEG-TS/VOB and some lossy audio (AAC); GPU decode needs an FFmpeg master build. First open of a file builds an index, which is slow on long files.
- Found via: zero-hit check around seed `vapoursynth`, GitHub repository search, README

### darktable-cli (`darktable-cli`) — worth cataloguing
- [x] triage: defer
  GPL-3.0, active (pushed 2026-12-19), but validated rawtherapee-cli already does headless raw development, and the CLI path inside the cask is unverified. Revisit when a brief needs XMP-sidecar raw edits rawtherapee-cli cannot do.
- URL: https://github.com/darktable-org/darktable
- Role: raw photo developer whose `darktable-cli` applies an XMP sidecar edit to a raw or image file and exports it, headless.
- Category: A6. Image processing and colour
- Gap vs neighbours: `rawtherapee-cli` is the catalogued raw route. darktable's scene-referred pipeline (filmic/sigmoid, colour calibration) and XMP-sidecar edits are a second route, and the sidecar is a reviewable text record of the look.
- Route: native-cli-or-scripting
- Licence: GPL-3.0
- Version: 5.6.2 (Homebrew cask); release date unverified
- Stars: 13579 · Last push: 2026-12-08
- Install: `brew install --cask darktable`; the CLI path inside the app bundle is unverified
- Caveats: OpenCL on or off can change output; pin `--core --disable-opencl` and the config directory for repeatable exports. Not long-tail by stars, but absent from catalogue and inbox.
- Found via: zero-hit check around seed `rawtherapee-cli`, GitHub repository search, Homebrew API

### BlenderGIS (`blendergis`) — worth cataloguing
- [x] triage: defer
  GPL-3.0, last push 2025-12-20, no tagged release found; headless use and Blender 5.x support are undocumented. Revisit when a release states Blender 5.x support and a background-mode import.
- URL: https://github.com/domlysz/BlenderGIS
- Role: Blender add-on that imports Shapefile, GeoTIFF DEM, raster and OpenStreetMap data, fetches SRTM elevation and web basemaps, and georeferences the scene.
- Category: A11. Maps and geodata
- Gap vs neighbours: `elevation-eio` and `gdal` fetch and cut data; `blender-background` renders. BlenderGIS is the join between them, turning DEM and OSM data into meshes for 3D terrain and city flyovers (gap area: maps and geo motion).
- Route: library-or-runtime
- Licence: GPL-3.0
- Version: unverified (no recent tagged release found); README states Blender >= 2.83
- Stars: 9815 · Last push: 2025-12-20
- Install: download the repository ZIP and install it as a Blender add-on; headless use through `blender --background --python` with the add-on enabled is unverified
- Caveats: web basemap and SRTM fetches depend on third-party servers and their terms; cache inputs and record sources. Last push is near the 12-month activity limit; compatibility with Blender 5.x is unverified.
- Found via: GitHub repository search for maps gap, zero-hit check around seed `elevation-eio`

### Cmajor (`cmajor`) — niche, keep in mind
- [x] triage: defer
  Dual GPL-3.0-or-later/commercial (LICENSE.md), version unverified; offline render-to-WAV is unverified, and csound and supercollider already render DSP offline. Revisit when its CLI documents an offline render and a brief needs one patch for browser and mix.
- URL: https://github.com/cmajor-lang/cmajor
- Role: C-like language for audio DSP with a JIT, command-line tools, and export to C++, CLAP/VST plug-ins and WebAssembly.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `csound` and `supercollider` already render synthesis offline; Cmajor adds typed DSP code that also exports to a browser (WebAssembly) and to a CLAP plug-in, so one patch could serve both a scene and a mix.
- Route: native-cli-or-scripting
- Licence: dual GPL-3.0-or-later / commercial (repository LICENSE.md); generated C++ from your own code is yours
- Version: unverified · Stars: 769 · Last push: 2026-12-07
- Install: pre-built CLI from cmajor.dev or a CMake build (needs recent Xcode); no Homebrew formula found
- Caveats: an offline render-to-WAV command exists in the CLI per the docs index but is unverified here; GPL applies to the engine when embedded.
- Found via: zero-hit check around seed `csound`, GitHub repository search, LICENSE.md, README

### hayro (`hayro`) — niche, keep in mind
- [x] triage: defer
  Apache-2.0 OR MIT, crates.io 0.10.0 (2026-12-07); library crates only (hayro, hayro-svg), no CLI, and typst already renders PNG and SVG directly. Revisit when hayro publishes a CLI or a brief supplies PDF pages as frames.
- URL: https://github.com/LaurenzV/hayro
- Role: pure-Rust crates for parsing, interpreting and rendering PDF pages to raster or SVG.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `typst` and `plutobook` produce PDFs; turning a PDF page into a frame today goes through a browser, Inkscape or poppler. hayro is a headless, Rust-native rasteriser for that step.
- Route: library-or-runtime
- Licence: Apache-2.0 OR MIT
- Version: 0.10.0, 2026-12-07 (crates.io)
- Stars: 908 · Last push: 2026-12-07
- Install: `cargo add hayro` (no CLI binary published on crates.io)
- Caveats: library only, so a small wrapper binary is needed; pre-1.0. README claims near-parity with PDFium and pdf.js; not tested here.
- Found via: zero-hit check around seed `plutobook`, GitHub repository search, crates.io, README

### SolveSpace (`solvespace`) — niche, keep in mind
- [x] triage: defer
  GPL-3.0, active (pushed 2026-12-17); authoring is GUI-only and whether the cask ships solvespace-cli is unverified; build123d and openscad cover code-first CAD. Revisit when a brief supplies a .slvs model to export.
- URL: https://github.com/solvespace/solvespace
- Role: parametric 2D/3D constraint-based CAD with a `solvespace-cli` that exports views, meshes and thumbnails from a saved model.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `build123d` and `openscad` are code-first; SolveSpace is a GUI-authored model with a scriptable export, useful when a person supplies a `.slvs` part.
- Route: native-cli-or-scripting
- Licence: GPL-3.0
- Version: 3.3 (Homebrew cask); release date unverified
- Stars: 4286 · Last push: 2026-11-23
- Install: `brew install --cask solvespace`; whether the cask ships `solvespace-cli` is unverified
- Caveats: authoring is manual; only export is headless.
- Found via: zero-hit check around seed `build123d`, GitHub repository search, Homebrew API

## Seen but rejected
- saxi (nornagon/saxi) — AxiDraw driver; last push 2025-02, outside the 12-month window; AGPL-3.0.
- occult (LoicGoulefert/occult) — vpype hidden-line plug-in; last push 2025-10-20, just outside 12 months.
- xcparse (ChargePoint/xcparse) — extracts screenshots from xcresult bundles; last push 2024-10.
- polygonjs — node-based WebGL editor; editor-first, last push 2026-08, headless export unverified.
- kroki — diagram server wrapping already-catalogued engines (d2, mermaid, graphviz); adds a server, not a capability.
- cosmic-text — Rust text layout library; overlaps `harfbuzz` and `vello` stack, no CLI.
- momentumjs (barium3/momentumjs) — drives After Effects, which is retired as proprietary.
- dotlottie-rs — Rust core behind the catalogued `dotlottie` player; no separate CLI.
- multiprecision/sph_opengl, sph_vulkan — SPH demos, not reusable tools.
- conorluddy/xc-mcp — maintainer's own Xcode/simulator MCP; already known to the maintainer.
- Agent "make videos" skill repos from the motion-graphics topic (take-one, motionboard, mografy and similar) — wrappers over catalogued engines, not tools.

## Method notes
- GitHub REST access to repositories outside `conorluddy/vcr` is refused in this session, so repository metadata came from `search/repositories` with `repo:` qualifiers, and READMEs from raw.githubusercontent.com. Release tags and dates were not reachable; where no registry carries a version it is marked unverified.
- hn.algolia.com returned a non-JSON response, so the Show HN feed was skipped. Homebrew new-formula and Changelog Nightly feeds were not checked this run. Stargazer overlap was not run.
- Gap-area searches (photosensitivity, flash detection, webgpu fluid, map animation, device frames, XMP sidecar CLIs) returned nothing new that passed the filter; only the maps gap gained a lead (BlenderGIS). Topic sweeps were dominated by apps and agent-skill repos.
- Stars and push dates are from GitHub search on 2026-12-08.
