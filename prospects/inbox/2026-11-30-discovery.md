---
type: discovery-digest
run_date: 2026-11-30
iso_week: 2026-W49
topics: [beat-tracking, colorblindness, fbx, pmtiles, ios-simulator, offline-translation, cloth-simulation, map-poster]
seeds: []
searches_used: 37
---
# Discovery leads — 2026-11-30

Summary line: 11 leads (0 in new categories).

This is the first W49 run. No `discovery/` PR is open; the W48 digests are merged. About 196 leads are already in the inbox, so every name below was grepped (case-insensitive) against every `catalog/tools` record, every `catalog/retired` file and every inbox digest, and only names with zero hits were kept. Leads come from two sources: a GitHub topic sweep (eight topics, pushed after June 2026) and a zero-hit check of a longer list of known tools in the gap areas (localisation, maps, device capture, accessibility, review players, 3D interchange). Repository metadata comes from the GitHub search API. Versions come from PyPI, crates.io and Homebrew, and the claims about each tool come from its README.

## Leads

### Beat This! (`beat-this`) — strong candidate
- [x] triage: assess
  MIT code and weights (README), PyPI 1.1.0 2026-04-14, CLI writes beats and downbeats. Fills the downbeat gap in aubio and librosa and the essentia beat-tick failure.
- URL: https://github.com/CPJKU/beat_this
- Role: neural beat and downbeat tracker (ISMIR 2024) with a `beat_this` CLI that writes a `.beats` TSV (Sonic Visualiser format) for a file or a whole directory, and a Python `File2Beats` API.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `essentia`'s VCR fixture got BPM right, but its RhythmExtractor2013 beat ticks failed the ±30 ms rule (catalogue evidence, 2026-11-24). `aubio` and `librosa` track beats but not downbeats. Beat This gives beats and downbeats together and needs no DBN post-processing, which fits cutting motion to the bar.
- Route: native-cli-or-scripting (`beat_this in.wav -o out.beats`; also a Python library)
- Licence: MIT (code). The licence of the pretrained checkpoints (downloaded automatically from a JKU cloud share) is unverified.
- Version: `beat-this` 1.1.0, 2026-04-14 (PyPI)
- Stars: 503 · Last push: 2026-05-28
- Install: `uv pip install beat-this` plus PyTorch; the optional `--dbn` mode needs madmom from git
- Caveats: needs PyTorch; runs on CPU with `--gpu=-1` (Apple MPS use is unverified). Whether CPU reruns give bit-identical output is unverified. The models are downloaded on first run, so pin the checkpoint name (`--model final0`) and cache the files.
- Found via: GitHub topic search (beat-tracking) leading to a zero-hit check

### freestiler (`freestiler`) — strong candidate
- [x] triage: defer
  MIT AND ISC, 0.3.0 (2026-10-02), 158 stars; tippecanoe already builds PMTiles from GeoJSON and no Python-only tiling job exists yet. Revisit when freestiler reaches 1.0 or a map scene needs in-process tiling from Python.
- URL: https://github.com/walkerke/freestiler (docs: https://walker-data.com/freestiler)
- Role: writes a single `.pmtiles` vector tileset in-process from an sf object, a file on disk or a DuckDB SQL query, from Python or R, with a Rust tiling engine and nothing else to install.
- Category: A11. Maps and geodata
- Gap vs neighbours: `tippecanoe` is a separate C++ CLI and `mapshaper` simplifies but does not tile to PMTiles. freestiler tiles from a pip wheel inside a Python data pipeline (GeoParquet and DuckDB are built in), so map scenes can build their own tiles for `maplibre-native` or `chiitiler` without a system install.
- Route: library-or-runtime (`freestile(data, "out.pmtiles", layer_name=...)`)
- Licence: MIT AND ISC (PyPI); the GitHub API reports NOASSERTION.
- Version: `freestiler` 0.3.0, 2026-10-02 (PyPI); also on CRAN
- Stars: 158 · Last push: 2026-11-09
- Install: `uv pip install freestiler` (wheels for Python 3.9–3.14; macOS arm64 wheel availability unverified)
- Caveats: it is young (0.x). Whether tile bytes are deterministic across runs is unverified. DuckDB streaming is documented for macOS and Linux.
- Found via: zero-hit check (maps and PMTiles gap) after the pmtiles topic sweep

### Argos Translate (`argos-translate`) — strong candidate
- [x] triage: defer
  Code MIT or CC0, 1.11.0 (2026-02-02), active. The argospm index carries no licence field, so model package terms are unverified. Revisit when the licence of the en-de, en-fr and en-ja packages is confirmed from their metadata.
- URL: https://github.com/argosopentech/argos-translate
- Role: offline neural machine translation (OpenNMT/CTranslate2) as a Python library and the `argos-translate` CLI. It installs per-language `.argosmodel` packages and pivots through an intermediate language when no direct pair is installed.
- Category: A4. Vector, typography, diagrams and stills (next to `pseudo-localization`)
- Gap vs neighbours: `pseudo-localization` stretches strings to test layout but does not translate them. Argos gives a local, scriptable first-pass translation for on-screen text, so a version set can be checked for text expansion with real target-language strings before a human translator signs off. This is the lower-priority "localisation of on-screen text" gap.
- Route: native-cli-or-scripting (CLI and Python library)
- Licence: MIT (code). Each language model package has its own licence, listed in the argospm index; flag this before use.
- Version: `argostranslate` 1.11.0, 2026-02-02 (PyPI)
- Stars: 6,700 · Last push: 2026-11-28
- Install: `uv pip install argostranslate`, then `argospm install translate-en-de` (the package-manager command name is from memory and unverified)
- Caveats: machine translation quality varies, and pivoted pairs lose quality, so treat the output as a draft, never as deliverable copy. First use may download sentence-splitting resources; prepare them in advance for offline runs. Whether output is deterministic across CTranslate2 versions is unverified. It is not long-tail by stars, but it fills a named gap.
- Found via: zero-hit check (localisation gap)

### svgpathtools (`svgpathtools`) — worth cataloguing
- [x] triage: assess
  MIT, PyPI 1.8.0 (2026-09-05), commits to 2026-10-07. Arc length and inverse arc length for Python scenes, which drawsvg lacks; svg-path-commander is JS only.
- URL: https://github.com/mathandy/svgpathtools
- Role: Python library for SVG path and Bézier geometry: parse paths, evaluate `point(T)`, arc length and inverse arc length, intersections, offsets and splitting, and write SVG back out.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `svg-path-commander` does this job in JS, and `drawsvg` writes SVG from Python but has no curve maths. Inverse arc length lets a Python scene move an object along a path at constant speed, or draw a stroke by distance, without a browser.
- Route: library-or-runtime
- Licence: MIT
- Version: 1.8.0, 2026-09-05 (PyPI)
- Stars: 643 · Last push: 2026-10-07
- Install: `uv pip install svgpathtools`
- Caveats: arc length is computed numerically, so results depend on its error tolerance. It does not handle transforms on nested groups beyond what its parser documents (unverified).
- Found via: zero-hit check (vector geometry)

### Assimp (`assimp`) — worth cataloguing
- [x] triage: assess
  BSD-3-Clause, v6.0.6 tagged 2026-11-09, in homebrew-core, assimp export and info verbs in source. No catalogued tool converts FBX or DAE to glTF from a CLI.
- URL: https://github.com/assimp/assimp
- Role: Open Asset Import Library, which loads 40+ 3D formats (FBX, OBJ, DAE, 3DS, PLY and more). Its `assimp` command-line tool exports to glTF/GLB and other formats (`assimp export in.fbx out.glb`) and reports what a file contains (`assimp info`).
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `gltf-transform` optimises glTF but does not import FBX or DAE. `mayo` converts CAD formats through OpenCascade, and `trimesh` reads meshes in Python. Assimp is the brew-installable route for getting legacy DCC and stock-asset formats into glTF without opening Blender.
- Route: native-cli-or-scripting
- Licence: BSD-3-Clause, with bundled code under several permissive licences (the Homebrew licence field lists CC-PDDC, MIT, BSL-1.0, Unlicense and Zlib)
- Version: 6.0.6 (Homebrew stable; release date unverified)
- Stars: 13,348 · Last push: 2026-11-29
- Install: `brew install assimp`
- Caveats: how well materials, skinning and animation survive conversion varies by format, so check the result with `gltf-transform inspect` or `f3d`. The export flags of the `assimp` CLI are as remembered and unverified. It is not long-tail by stars, but it fills an interchange gap.
- Found via: zero-hit check after the fbx topic sweep

### MapToPoster (`maptoposter`) — worth cataloguing
- [x] triage: defer
  MIT, one tag (v0.2), last commit 2026-03-01; fetches live OSM data at run time, so output drifts, and osm-static-maps covers map stills. Revisit when a location title-card job is on the roadmap.
- URL: https://github.com/originalankur/maptoposter
- Role: Python CLI that renders a minimalist city map poster from OpenStreetMap data (`create_map_poster.py --city … --country … --distance … --width …`), with named themes such as blueprint, japanese_ink and neon_cyberpunk.
- Category: A11. Maps and geodata
- Gap vs neighbours: `osm-static-maps` and `chiitiler` render tiles or styled maps. MapToPoster produces a typographic poster layout (streets by class, city name and coordinates) in one command, which is useful for location stills and title cards. The browser port `map-to-poster` was already listed (2026-11-12); this is the original Python CLI.
- Route: native-cli-or-scripting
- Licence: MIT (code). Output is derived from OSM data, so ODbL attribution is required.
- Version: no tagged release found (unverified) · Last push: 2026-08-06
- Stars: 14,354
- Install: `uv run ./create_map_poster.py --city "Paris" --country "France"` from a clone (lockfile included)
- Caveats: it fetches live OSM data at run time (geocoding and street network), so output changes as the map changes and the tool needs a network connection. Cache the fetched data for reproducible renders. It makes stills only.
- Found via: GitHub topic search (map-poster) leading to a zero-hit check

### pymobiledevice3 (`pymobiledevice3`) — worth cataloguing
- [x] triage: defer
  GPL-3.0-or-later, 11.78.1 (2026-12-18), active, but needs a paired physical iPhone in developer mode and capture is not frame-controlled; baguette covers the Simulator. Revisit when the roadmap names physical-device capture.
- URL: https://github.com/doronz88/pymobiledevice3
- Role: pure-Python implementation of the iOS device protocols. It gives access to developer services without Xcode, including screenshots, location simulation and DDI mounting, over a tunnel that needs no root on iOS 17+, on macOS, Linux and Windows.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `baguette` drives simulators and, per its description, real iPhones, but it is a Swift/macOS tool. pymobiledevice3 is a scriptable Python route for capturing stills from a physical device, for example on a Linux CI host. `frames-cli` frames the result.
- Route: native-cli-or-scripting (CLI and Python library)
- Licence: GPL-3.0-or-later. Flag this if anything links it into distributed code; running it as a CLI is the safe pattern.
- Version: 11.67.1, 2026-11-29 (PyPI)
- Stars: 3,115 · Last push: 2026-11-29
- Install: `uv tool install pymobiledevice3`
- Caveats: it needs a physical device that is paired and has developer mode on, which suits only some runs. Screen video recording is not mentioned in the README (unverified). Capture timing is not frame-controlled.
- Found via: zero-hit check (device capture gap)

### mrv2 (`mrv2`) — niche, keep in mind
- [x] triage: retire
  BSD-3-Clause, v1.8.9, active, but a GUI review player with no documented headless or batch route; omakase-player covers browser review for VCR's review pages.
- URL: https://github.com/ggarra13/mrv2
- Role: open-source, frame-accurate review player for VFX and animation (built on tlRender). It handles EXR, OTIO and `.otioz` bundles and annotations with PDF export, and has an embedded Python 3 API and plugin system. Signed and notarised macOS arm64 builds are available.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `omakase-player` is a browser review player. mrv2 is a native player for the lower-priority "frame-accurate review players" gap, so a person can review renders, image sequences and OTIO timelines with annotations.
- Route: native-cli-or-scripting (Python API inside the app)
- Licence: BSD-3-Clause per the README badge; the GitHub API reports NOASSERTION.
- Version: unverified (no Homebrew formula or cask found; the releases API was not reachable from this session)
- Stars: 422 · Last push: 2026-11-29
- Install: `.dmg` from GitHub releases
- Caveats: it is GUI-first; whether its Python API runs headless or from a batch command line is unverified. It is a tool for the person reviewing, not for the pipeline.
- Found via: zero-hit check (review-player gap)

### SimulatorCamera (`simulatorcamera`) — niche, keep in mind
- [x] triage: defer
  MIT, v1.1.0, 70 stars, single maintainer; setup needs a System Settings approval and an injection library, so it is not headless. Revisit when an app-preview job needs a camera feed and a scripted install is documented.
- URL: https://github.com/dautovri/SimulatorCamera
- Role: a CMIOExtension virtual camera that feeds the Mac webcam, a looping MP4/MOV/HEVC file or a generated QR code into the iOS Simulator's `AVCaptureDevice`, scripted with the `simcamctl` CLI (`simcamctl set-source --qr "TOKEN"`).
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `baguette` captures the Simulator screen, but a camera app shows nothing in the Simulator. SimulatorCamera lets an app preview of a camera, scanner or AR feature show a controlled, repeatable video feed.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: unverified · Stars: 70 · Last push: 2026-10-29
- Install: `brew install --cask dautovri/tap/simulatorcamera`, then approve the extension in System Settings
- Caveats: it needs macOS 14+ and Xcode 16+. A one-time approval in System Settings and an injection library loaded into the Simulator app mean setup is not headless. It runs at 30 fps, 1280×720 per the README. It is young and has a single maintainer.
- Found via: GitHub topic search (simulator + ios)

### realcolor (`realcolor`) — niche, keep in mind
- [x] triage: defer
  MIT, 0.4.0 (2026-10-31), 28 stars, simulation model undocumented; works on Python chart objects only, not frames. Revisit when it reaches 1.0 or a Python chart-to-video job appears in the roadmap.
- URL: https://github.com/y-sunflower/realcolor
- Role: Python package that renders a matplotlib, seaborn, plotnine or plotly figure as seen with deuteranopia, protanopia and tritanopia, plus a desaturated version, in one call (`simulate_colorblindness(fig)`).
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: DaltonLens (listed 2026-11-20) simulates colour-vision deficiency on images. realcolor works on the chart object itself, which fits a `data-visualisation` check of a Python-made chart before it is animated.
- Route: library-or-runtime
- Licence: MIT
- Version: 0.4.0, 2026-10-31 (PyPI)
- Stars: 28 · Last push: 2026-10-31
- Install: `uv pip install realcolor` (Python 3.10–3.15)
- Caveats: it is very young, and the simulation model it uses is unverified. It covers Python charting libraries only, not rendered frames.
- Found via: GitHub topic search (colorblindness)

### Svgbob (`svgbob`) — niche, keep in mind
- [x] triage: assess
  Apache-2.0, 0.7.6 (2025-01-27), commits to 2026-03-12, homebrew-core arm64 bottles. Exact-layout ASCII to SVG, unlike the layout languages d2, pikchr and mermaid-cli.
- URL: https://github.com/ivanceras/svgbob
- Role: Rust CLI and library that converts ASCII-art diagrams into clean SVG (`svgbob_cli in.bob -o out.svg`).
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `d2`, `pikchr` and `mermaid-cli` lay out diagrams from a language. Svgbob keeps the author's exact hand layout, which suits terminal-flavoured explainer graphics and diagrams that an agent sketches in plain text.
- Route: native-cli-or-scripting
- Licence: Apache-2.0
- Version: `svgbob_cli` 0.7.6, 2025-01-27 (crates.io)
- Stars: 4,237 · Last push: 2026-04-22
- Install: `cargo install svgbob_cli`
- Caveats: the last release is about 22 months old, though commits continue. The output style is fixed (styling is through CSS on the SVG). Output should be deterministic, but that is unverified.
- Found via: zero-hit check (diagrams)

## Seen but rejected
- All-In-One Music Structure Analyzer (mir-aidj/all-in-one) — last push 2024-05-09, outside the 12-month window.
- FBX2glTF (godotengine fork) — last push 2024-11-29, outside the 12-month window; `assimp` covers the job.
- Basic Pitch (spotify/basic-pitch) — last push 2025-11-13, just outside the 12-month window; revisit if it is updated.
- ufbx — single-file C FBX loader with no CLI; only useful inside a native importer, and `assimp` covers the pipeline need.
- librosa.cpp (olilarkin) — young C++/WASM port of the already catalogued `librosa`, and its README warns "YMMV".
- overture-tiles — build scripts for producing PMTiles from Overture data at scale; infrastructure rather than a scene tool (README not read in detail).
- maplibre-agent-skills — agent skill files for MapLibre GL JS, not a tool; may be worth reading when the maplibre guides are written.
- WeasyPrint — paged HTML/CSS to PDF; `plutobook` already covers HTML to PDF and stills for VCR purposes.
- RecordHTML (Show HN) — appears to be a hosted service; open-source status unverified.

## Method notes
- GitHub REST calls on repositories outside conorluddy/vcr (`repos/…`, `releases/latest`) are blocked in this session. Metadata came from a single search call with OR'd `repo:` qualifiers, so latest-release dates on GitHub were not available and were taken from PyPI, crates.io or Homebrew where possible.
- The Show HN sweep (hn.algolia.com, six terms, past week) was reachable but found nothing relevant.
- No stargazer-overlap or reverse-dependency pass was run this week: those need per-repository GitHub API calls, which are blocked. Homebrew new-formulae and Changelog Nightly were not checked.
- READMEs were read as data only. Statements marked "unverified" were not confirmed from a primary source.
