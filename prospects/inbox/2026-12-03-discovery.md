---
type: discovery-digest
run_date: 2026-12-03
iso_week: 2026-W49
topics: [wgsl, taichi, c2pa, photosensitivity, flash-detection, device-frames, app-preview, kinetic-typography, reaction-diffusion, video-processing, svg-cli, spectrogram, point-cloud, geojson, hillshade, lip-sync, texture-packer, variable-fonts, maplibre, gaussian-splatting, cad, data-visualization, ascii-art, color-palette, noise, usd, ios-screenshots, webvtt, audio-description, color-blindness, xmp, sph, mpm, timecode, hdr]
seeds: []
searches_used: 44
---
# Discovery leads — 2026-12-03

Summary line: 11 leads (0 in new categories).

This is the fourth W49 run. PR #301 (branch `discovery/2026-W49-20261201`) was still open, so this digest was added to that branch and PR instead of opening a second one. Every lead had zero hits across `catalog/tools`, `catalog/retired` and all earlier inbox digests, including the open 2026-12-01 and 2026-12-02 ones. Gap-area topics (photosensitivity, flash-detection, device-frames, app-preview, audio-description) returned no repositories at all in the 50 to 3000 star band, so the leads come mostly from CAD, captions, vector and audio sweeps.

## Leads

### Draftwright (`draftwright`) — strong candidate
- [x] triage: defer
  AGPL-3.0-only, 0.6.1 (2026-11-19) with an arm64 wheel, but the Rust rewrite is two months old with alpha tags, and no blueprint scene is on the roadmap. Revisit when it tags a 1.0 release.
- URL: https://github.com/pzfreo/draftwright (site: https://draftwright.io)
- Role: turns a STEP model into a dimensioned engineering drawing (chosen views, sections, dimensions, title block on a standard sheet) as SVG, PDF or editable DXF, from one command.
- Category: A7. Native applications and procedural tools
- Gap vs neighbours: `build123d` and `occt-wasm` make the solid and can project plain outlines to SVG; `mayo` converts formats. None lays out a dimensioned multi-view drawing. Draftwright takes the STEP file that `build123d` already exports and returns a vector sheet, which is a ready source for blueprint-style scenes.
- Route: native-cli-or-scripting (`draftwright my_part.step --format pdf,dxf`; also `svg`, `all`)
- Licence: AGPL-3.0 (flag: copyleft, network clause)
- Version: 0.6.1, 2026-11-19 (PyPI; from 0.6.0 the PyPI package installs the Rust CLI)
- Stars: 55 (Rust repository, created 2026-10-07); 109 on the retired Python repository `pzfreo/draftwright-python` · Last push: 2026-12-03
- Install: `uv tool install draftwright` (installs `draftwright` and `draftwright-mcp`) or `cargo install draftwright`. Whether a macOS arm64 wheel exists is unverified; the README lists five wheel platforms that were not read in full.
- Caveats: two months old in its Rust form and moving fast (0.6.0-alpha tags appear in the README). The earlier Python implementation is no longer developed. Output determinism is unverified. The README mentions a hosted MCP service; only the local CLI matters here.
- Found via: GitHub topic search (cad, Python), then the successor notice in the Python repository's README

### OpenSKP (`openskp`) — strong candidate
- [x] triage: defer
  MIT, 1.11.0 (2026-12-16; lead said 1.7.0), reverse-engineered .skp reader with fidelity on real files unverified. No VCR brief supplies SketchUp files. Revisit when a production needs a .skp model as a GLB.
- URL: https://github.com/iamahsanmehmood/openskp (site: https://openskp.com)
- Role: reads, writes and converts SketchUp `.skp` files without SketchUp or its SDK; exports GLB, OBJ, STL, PLY, DXF, IFC4 and JSON metadata.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `trimesh`, `gltf-transform` and `mayo` do not read `.skp`, and neither does Assimp (inbox lead `assimp`). SketchUp's 3D Warehouse models and architects' files otherwise need the desktop application to convert. OpenSKP makes them a GLB in two lines of Python, after which `gltf-transform` and `blender-background` apply.
- Route: library-or-runtime (`from openskp.export import glb; glb.export(skp, "house.glb")`)
- Licence: MIT
- Version: 1.7.0, 2026-11-25 (PyPI and npm, same version)
- Stars: 217 · Last push: 2026-12-02
- Install: `uv pip install openskp` (Python ≥ 3.10) or `pnpm add openskp`
- Caveats: the format was reverse engineered and the project is not affiliated with Trimble, so fidelity on arbitrary files (materials, textures, nested components) is unverified. A CLI (`openskp info`, `convert`) exists on `main` only, not in the 1.7.0 release. The licence of any model converted is the model owner's.
- Found via: GitHub topic search (cad, Python)

### HeadTTS (`headtts`) — worth cataloguing
- [x] triage: defer
  Code MIT (LICENSE), npm 1.4.0 (2026-11-28). The timestamped Kokoro ONNX weights' licence could not be checked (huggingface.co blocked), and the route is a long-running server. Revisit when the model card's licence is confirmed.
- URL: https://github.com/met4citizen/HeadTTS
- Role: Kokoro text to speech that returns word timestamps and visemes with the audio, in the browser (WebGPU or WASM) or from a local Node.js WebSocket/REST server.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `kokoro-onnx` and `piper` give audio only; `rhubarb-lip-sync` derives mouth shapes afterwards from the audio, and `whisperx` or `echogarden` recover word times. HeadTTS returns speech, word times and visemes from one synthesis call, so caption timing and lip-sync need no alignment pass.
- Route: library-or-runtime
- Licence: MIT (code). The README names `onnx-community/Kokoro-82M-v1.0-ONNX-timestamped` as Apache-2.0 (model-weight terms; not re-checked at the model page)
- Version: `@met4citizen/headtts` 1.4.0, 2026-11-28 (npm)
- Stars: 187 · Last push: 2026-12-02
- Install: `pnpm add @met4citizen/headtts` (Node.js ≥ 20 for the server)
- Caveats: English only, per the README. The model downloads on first use. Whether the same text and voice give identical audio across runs is unverified. The server route means a long-running local process, not a one-shot CLI.
- Found via: GitHub topic search (lip-sync)

### Overtone captions (`overtone-captions`) — worth cataloguing
- [x] triage: defer
  MIT, 0.1.0 (2026-10-29) is the only release; the package depends on the OpenAI and Anthropic SDKs for transcribe, and recut is unverified offline. Revisit when a second release ships with recut documented as dependency-free.
- URL: https://github.com/lonthq/overtone-captions (site: https://overtone.lont.ai)
- Role: stores each spoken word once with its time and speaker, then cuts caption lines separately for each picture shape (16:9 and 9:16 by default); a CLI recuts existing SRT files, validates, burns in and exports WebVTT or SRT per cut.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `pysubs2` and `ttconv` convert finished cues, and `caption-checker` checks them. None re-breaks lines for a different aspect ratio. This is the caption half of a version set: one word-timed file, one cut per ratio.
- Route: native-cli-or-scripting (`npx overtone-captions recut TOS-en.srt`)
- Licence: MIT
- Version: 0.1.0, 2026-10-29 (npm)
- Stars: 62 · Last push: 2026-11-26
- Install: `pnpm add -g overtone-captions` (Node.js ≥ 22.12)
- Caveats: one month old, first release. `recut` is documented as offline with no API key and no ffmpeg; `transcribe` needs ffmpeg and provider API keys (OpenAI and Azure AI Speech by default), which is the remote, non-deterministic part and can be skipped. `.overtone.json` is the project's own format. The line-breaking rules have language detection only for some languages.
- Found via: GitHub topic search (webvtt)

### OpenVector (`openvector`) — worth cataloguing
- [x] triage: retire
  AGPL-3.0-only, 0.2.1 (2026-12-14), seven weeks old. VCR scenes consume SVG, which vtracer (validated) and potrace already trace; its extra DXF, EPS and AI exports have no VCR job.
- URL: https://github.com/Microck/openvector (site: https://openvector.app)
- Role: traces PNG, JPEG, BMP, GIF and TIFF images to vectors from a CLI or Node API, with SVG, PDF, EPS, AI, DXF and EMF export and a batch mode.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `vtracer`, `potrace` and `autotrace` each write SVG (and a few other formats) from one tracer. OpenVector adds a Node API and direct DXF, EPS and PDF output from one package. Whether its tracing quality beats `vtracer` on colour art is unverified.
- Route: native-cli-or-scripting (`npx openvector vectorize logo.png --output logo.svg`; `openvector batch a.png b.jpg --format svg --output-dir vectors`)
- Licence: AGPL-3.0-only (flag: copyleft, network clause)
- Version: 0.1.8, 2026-12-01 (npm)
- Stars: 672 · Last push: 2026-12-02
- Install: `pnpm add openvector` (prebuilt native addon, no Rust needed per the README; macOS arm64 prebuild unverified)
- Caveats: five weeks old (created 2026-10-29) with fast releases. The desktop app and web editor are separate and not needed. Determinism of output is unverified; the repository has a `docs/verification.md` that was not read.
- Found via: GitHub topic search (svg + cli)

### Free Texture Packer (`free-tex-packer`) — worth cataloguing
- [x] triage: defer
  MIT, CLI 0.4.1 (2026-11-24, 26 stars); core depends on tinify (TinyPNG) and wraps maxrects-packer, which with sharp already builds sheets. Revisit when a production needs a PixiJS or engine atlas file.
- URL: https://github.com/odrick/free-tex-packer (core: https://github.com/odrick/free-tex-packer-core, CLI: https://github.com/odrick/free-tex-packer-cli)
- Role: packs a folder of images into sprite sheets with rotation, trimming and multipacking, and writes the atlas description for PixiJS, Phaser, Godot, cocos2d, CSS, JSON or XML.
- Category: A6. Image processing and colour
- Gap vs neighbours: `maxrects-packer` computes rectangle positions only; the caller still has to composite the sheet and write the atlas file. This does all three, and its pixi.js exporter feeds `pixijs` sprite animation directly.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: `free-tex-packer-cli` 0.4.1 and `free-tex-packer-core` 0.5.0, both 2026-11-24 (npm)
- Stars: 1295 (application repository; core 151, CLI 26) · Last push: 2026-11-24
- Install: `pnpm add -g free-tex-packer-cli`, or `pnpm add free-tex-packer-core` for the Node API
- Caveats: the main repository is a web and desktop application; only the core and CLI packages are headless. CLI flags were not read in this run. The README mentions optional TinyPNG compression, which is a remote paid service and should stay off. Whether packing order is stable across runs is unverified.
- Found via: GitHub topic search (texture-packer)

### excalidraw-cli (`excalidraw-cli`) — worth cataloguing
- [x] triage: defer
  MIT, npm 1.7.0 (2026-12-05); independent CLI, render route uses jsdom and resvg-js, seed stability unverified. d2 --sketch already gives hand-drawn laid-out diagrams. Revisit when a brief asks for diagrams a person edits in Excalidraw.
- URL: https://github.com/swiftlysingh/excalidraw-cli
- Role: writes editable Excalidraw diagrams from a short text DSL or JSON and exports them to PNG or SVG, with dark mode, background, scale and padding options.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `d2`, `mermaid-cli`, `graphviz` and `pikchr` give clean machine-drawn diagrams. `rough-js` gives the hand-drawn stroke but no layout. This gives laid-out diagrams in the Excalidraw hand-drawn style, and the `.excalidraw` file stays editable by a person.
- Route: native-cli-or-scripting (`npx --yes @swiftlysingh/excalidraw-cli create --inline "[A] -> [B]" -o diagram.excalidraw`)
- Licence: MIT
- Version: `@swiftlysingh/excalidraw-cli` 1.6.0, 2026-12-01 (npm)
- Stars: 322 · Last push: 2026-12-02
- Install: `brew install swiftlysingh/tap/excalidraw-cli` or `pnpm add -g @swiftlysingh/excalidraw-cli`
- Caveats: an independent package, not the official Excalidraw CLI. How PNG and SVG export is rendered (headless browser or not) is unverified. Excalidraw's hand-drawn strokes are seeded per element; whether the CLI fixes those seeds, and so whether output is reproducible, is unverified.
- Found via: GitHub topic search (svg + cli)

### markvis (`markvis`) — worth cataloguing
- [x] triage: retire
  MIT, 2.2.1 (2026-10-22). Static SVG charts from a text block; vl-convert (validated) already renders hand-written chart specs to SVG and d3 covers custom charts. Also rejected in the 2026-11-15 digest.
- URL: https://github.com/geekplux/markvis (site: https://markvis.js.org)
- Role: draws charts from a small text block (type, title, x, y, series and comma-separated rows) as plain SVG with no dependencies; `markvis bake` writes the picture next to a Markdown file and `markvis check` validates every block.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `vl-convert` needs a full Vega-Lite spec, `d3` needs code, and `vizzu` needs a browser. markvis is the smallest route from a table of numbers to a styled SVG chart, with seven named themes, and it refuses bad numbers instead of drawing them.
- Route: native-cli-or-scripting (`npx markvis bake README.md`)
- Licence: MIT
- Version: 2.2.1, 2026-10-22 (npm; 2.x replaced the old d3 renderer)
- Stars: 1599 · Last push: 2026-10-26
- Install: `pnpm add markvis`
- Caveats: static charts only, so motion would come from `svg` or `d3` on top. The image format that `bake` writes was not confirmed (the README says "plain SVG" for the renderer). Chart types are limited to the documented list, which was not read in full.
- Found via: GitHub topic search (svg + cli)

### mesh2cad (`mesh2cad`) — niche, keep in mind
- [x] triage: defer
  MIT, 0.43.0 (2026-12-11; lead said 0.35.0), about ten weeks old and limited to simple mechanical parts. No VCR job turns a found mesh into a parametric script. Revisit when a roadmap item needs editing a supplied mesh as CAD.
- URL: https://github.com/emirmrkaljevic/mesh2cad
- Role: converts an STL, OBJ or PLY mesh of a simple mechanical part into a STEP solid plus a parametric CadQuery, OpenSCAD or FreeCAD script with named dimensions.
- Category: A7. Native applications and procedural tools
- Gap vs neighbours: `build123d`, `openscad` and `occt-wasm` go from parameters to a solid; `trimesh` and `manifold` stay in mesh space. Nothing in the catalogue goes back from a found mesh to an editable parametric script.
- Route: native-cli-or-scripting (`mesh2cad convert plate.stl --cadquery plate.py`)
- Licence: MIT
- Version: 0.35.0, 2026-12-02 (PyPI)
- Stars: 177 · Last push: 2026-12-02
- Install: `uv pip install mesh2cad` (Python ≥ 3.10)
- Caveats: the README limits it to simple parts: plates, brackets and boxes with holes, slots, bosses and fillets. Organic meshes are out of scope. Seven weeks old. It emits CadQuery, not build123d, scripts.
- Found via: GitHub topic search (cad, Python)

### NURBS-Python (`geomdl`) — niche, keep in mind
- [x] triage: defer
  MIT, 5.5.1 (2026-11-15) after a 2021 to 2025 gap. svg-path-commander, bezier-easing and build123d cover the curve and surface jobs VCR has. Revisit when a scene needs NURBS motion paths or surfaces they cannot express.
- URL: https://github.com/orbingol/NURBS-Python (docs: https://nurbs-python.readthedocs.io)
- Role: pure-Python B-spline and NURBS curves, surfaces and volumes: evaluation, derivatives, knot insertion and removal, degree elevation, and fitting by interpolation or least squares.
- Category: A7. Native applications and procedural tools
- Gap vs neighbours: `build123d` reaches splines only through the OCCT kernel, and `svg-path-commander` and `bezier-easing` handle Béziers. geomdl gives direct, dependency-free control of NURBS for sampled motion paths or lofted surfaces that a scene then draws.
- Route: library-or-runtime
- Licence: MIT
- Version: `geomdl` 5.5.1, 2026-11-15 (PyPI)
- Stars: 770 · Last push: 2026-11-15
- Install: `uv pip install geomdl` (Python ≥ 3.11)
- Caveats: pure Python, so slow on dense surfaces. It evaluates geometry and does not render; its optional visualisation uses Matplotlib, Plotly or VTK. Mesh export formats were not checked.
- Found via: GitHub topic search (cad, Python)

### hubble.gl (`hubble-gl`) — niche, keep in mind
- [x] triage: defer
  MIT, but the last npm release 1.4.0 is 2025-02-07 and the README calls it experimental; deck-gl with playwright capture is validated. Revisit when a new npm release supports the current deck.gl major.
- URL: https://github.com/visgl/hubble.gl (site: https://hubble.gl)
- Role: maps keyframed parameters to a deck.gl or kepler.gl visualisation and encodes the result to MP4, PNG or GIF in the browser.
- Category: A11. Maps and geodata
- Gap vs neighbours: `deck-gl` is validated in VCR only as a seek-driven layer captured by `playwright`. hubble.gl is the vis.gl project's own keyframe and camera animation layer for deck.gl, and may be a better source of camera and layer keyframes than hand-written view states.
- Route: browser-platform-api
- Licence: MIT
- Version: 1.4.0, 2025-02-07 (npm)
- Stars: 186 · Last push: 2026-10-23
- Install: `pnpm add hubble.gl`
- Caveats: the last npm release is 22 months old; the repository was pushed in 2026-10 but whether those commits are substantive is unverified. The README calls the project experimental. Encoding runs client-side, so VCR would more likely use its keyframes and keep `playwright` capture. Compatibility with the current deck.gl major is unverified.
- Found via: GitHub topic search (data-visualization + animation)

## Seen but rejected
- mazznoer/gradient-rs: a CLI that samples colour gradients (presets, CSS colours, GIMP `.ggr`) to hex or RGB lists; `color-js` and `colour-science` already cover interpolation.
- software-mansion/typegpu-kit: lighting, particles, text and post-processing modules on `typegpu`; created 2026-11-19 and at 0.1.1, too young to assess. Revisit when it has a stable release.
- brendan-duncan/wgsl_reflect: WGSL parser and reflection library; developer tooling with no rendered output.
- axaril/silicate: wgpu compositor for Procreate files; a GUI and web viewer with no documented CLI export.
- deusjin/subforge: Rust CLI for transcribing, translating and burning subtitles; source install only, no push since 2026-09-02, and `whisperx`, `whisper-cpp`, `pysubs2` and `ffmpeg` cover the steps.
- ParthJadhav/ios-marketing-capture: an agent skill and shell script that captures App Store screenshots per locale; it edits the SwiftUI app under test and is a workflow, not a tool. The inbox lead `appshots` covers the same job.
- rxliuli/sim-drop (Show HN): drops files into iOS simulators from the Finder sidebar; a GUI convenience under GPL-3.0, and `xcrun simctl addmedia` does it from a script.
- piqnt/svgexport, mayuso/PNGToSVG: SVG to PNG through a headless browser, and PNG to SVG tracing; `resvg` and `vtracer` already cover both.
- BrokenSource/ShaderFlow, protomaps/basemaps, markaren/threepp: already in earlier digests.
- tautcony/ChapterTool: chapter-file conversion, GPL-3.0; outside VCR's delivery needs.
- drewnoakes/metadata-extractor, evanoberholster/imagemeta: read-only metadata libraries for Java and Go; `exiftool` and `exiv2` cover reading and writing.
- pavelsevecek/OpenSPH, sphexa-org/sphexa, Yihao-Shi/GeoTaichi: astrophysics and geophysics solvers; no bakeable route for motion graphics was evident, and `splishsplash` and `phiflow` cover fluids.
- hikaku-io/hikaku-extension: a browser extension that flags AI-generated media; not scriptable. mertizci/noai-watermark: removes provenance marks, the opposite of what the provenance gap needs.
- The kinetic-typography, lip-sync and maplibre topics were otherwise agent-skill bundles, avatar chat applications and framework wrappers for interactive maps.

## Method notes
- 36 GitHub repository searches (unauthenticated `api.github.com/search/repositories`, topic plus `stars:50..3000 pushed:>2026-09-01`), 4 Show HN queries on hn.algolia.com (svg, shader, video, animation; past week) and 4 batched `repo:` metadata lookups. Results were filtered against a text corpus of every catalogue record, retired record and inbox digest before reading.
- Per-repository GitHub REST calls (`/repos/<owner>/<repo>`, releases) returned 403 in this session, so GitHub release pages were not read. Versions and dates come from npm and PyPI. crates.io was unreachable, so the `draftwright` crate version is unverified; its PyPI version is given instead.
- READMEs were read from raw.githubusercontent.com as targeted excerpts (install, licence, CLI and format lines), not in full. Claims marked "unverified" need checking at assessment.
- Zero results for topics photosensitivity, flash-detection, device-frames, app-preview, audio-description, reaction-diffusion, hillshade and point-cloud + cli. Accessibility and device-capture gaps are unlikely to be filled by topic search in this star band.
- No seed pass: stargazer and dependents listings need per-repository API calls, which are blocked. Homebrew's formula API was reachable but carries no "added" date, so new formulae could not be isolated. Changelog Nightly was not checked.
- READMEs and web pages were read as data only.
