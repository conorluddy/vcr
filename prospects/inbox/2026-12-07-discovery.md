---
type: discovery-digest
run_date: 2026-12-07
iso_week: 2026-W50
topics: [photosensitivity, content-credentials, pmtiles, soft-body, ios-simulator, sdf, typesetting, gltf, contact-sheet, video-stabilization, photosensitive-epilepsy, seizure, colorblindness, position-based-dynamics, material-point-method, xpbd]
seeds: [svgo, fogleman-sdf, three-globe]
searches_used: 46
---
# Discovery leads — 2026-12-07

Summary line: 10 leads (0 in new categories).

First W50 run. No `discovery/` PR was open. Every name below was grepped (case-insensitive) against all 284 `catalog/tools` records, `catalog/retired`, and every inbox digest on `main` (2026-11-01 to 2026-12-06); only names with zero hits were kept. The GitHub topic sweep was mostly noise again (see Method notes), so most leads come from a zero-hit check of known long-tail tools around the seeds and gap areas, then verification through GitHub repository search, crates.io, npm, PyPI, the Go module proxy, Homebrew and each README.

## Leads

### OXVG (`oxvg`) — strong candidate
- [x] triage: defer
  MIT, crates.io 0.0.10 (2026-11-26); same job as validated svgo, SVGO plugin parity and output stability undocumented at 0.0.x. Revisit when OXVG reaches 0.1 or later with documented SVGO-config parity.
- URL: https://github.com/noahbald/oxvg
- Role: Rust SVG toolchain with an SVGO-style optimiser, a linter and transformation "actions", usable as a CLI, from Node (`@oxvg/napi`), as Wasm or as a Rust crate.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `svgo` is the catalogued optimiser and runs in Node. OXVG offers the same job as a single native binary with an SVGO-like config, plus linting, which suits a scripted clean-up of large generated SVG frame sets. It is a candidate replacement or a faster path next to `svgo`, not a new capability.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 0.0.10, 2026-11-26 (crates.io; `@oxvg/napi` 0.0.10 on npm the same day)
- Stars: 645 · Last push: 2026-12-05
- Install: `brew install oxvg` (Homebrew 0.0.10) or `pnpm add @oxvg/napi`
- Caveats: pre-1.0 (0.0.x), so output and config can change between releases; pin the version. Parity with SVGO's plugin set and byte-for-byte output is unverified.
- Found via: zero-hit check around seed `svgo`, GitHub repository search, crates.io, Homebrew API

### COBE (`cobe`) — strong candidate
- [x] triage: assess
  MIT, npm 2.2.1 (2026-12-15), 6.1k stars, pushed 2026-12-15. One-call dot globe with arcs, arc progress and globe-to-flat transition via update(); three-globe needs a full Three.js scene. Seeking from onRender is unverified.
- URL: https://github.com/shuding/cobe
- Role: zero-dependency WebGL globe of about 6 KB: dotted land map, markers, arcs between locations, a 0–1 `flatten` setting from globe to flat map, and DOM elements bound to markers.
- Category: A11. Maps and geodata
- Gap vs neighbours: `three-globe` needs a full Three.js scene. COBE draws a styled "dot globe" with arcs from one call and plain parameters (`phi`, `theta`, `scale`, colours), which is the common explainer look for "where in the world" beats. Fills part of the maps and geo-motion gap.
- Route: browser-platform-api
- Licence: MIT
- Version: 2.1.0, 2026-12-02 (npm)
- Stars: 6111 · Last push: 2026-12-02
- Install: `pnpm add cobe`
- Caveats: the README drives motion from `onRender`, which runs on every animation frame; deterministic capture would need the parameters set from the seeked time inside that callback and the frame forced, which is unverified. Land is a fixed dot sample (`mapSamples`), not real geodata, so it is not a cartographic map. DOM-bound markers would need DOM capture, not canvas readback.
- Found via: zero-hit check around seed `three-globe`, GitHub repository search, npm

### Fidget (`fidget`) — worth cataloguing
- [x] triage: defer
  MPL-2.0, crates.io 0.5.1 (2026-09-27). Library first; the CLI is a demo with no documented install, and validated fogleman-sdf already covers SDF meshing. Revisit when Fidget publishes a supported CLI or Python package.
- URL: https://github.com/mkeeter/fidget
- Role: Rust library for fast implicit-surface (SDF) evaluation with a JIT for aarch64 and x86_64: 2D bitmap rendering, 3D heightmap and normal rendering, and meshing with Manifold Dual Contouring. Scripting through Rhai in the demos; Python bindings exist as a third-party project (`alexneufeld/fidgetpy`).
- Category: A7. Native applications and procedural tools
- Gap vs neighbours: `fogleman-sdf` meshes SDFs in Python and is slow on complex fields; `openscad` and `manifold` are mesh/CSG based. Fidget evaluates and renders closed-form implicit surfaces directly, with an aarch64 JIT that targets Apple silicon, and meshes them for a GLB route.
- Route: library-or-runtime
- Licence: MPL-2.0 (file-level copyleft; fine to depend on, changes to its files stay open)
- Version: 0.5.1, 2026-09-27 (crates.io)
- Stars: 530 · Last push: 2026-12-06
- Install: `cargo add fidget`; the demo CLI is built from the repository's `demos/` folder (exact command unverified). Not on Homebrew.
- Caveats: library first; the CLI is a demo, not a supported tool. JIT and interpreter output equality, and repeatability of meshes across versions, are unverified. `fidgetpy` activity and licence are unverified.
- Found via: zero-hit check around seed `fogleman-sdf`, GitHub repository search, crates.io, README

### Caire (`caire`) — worth cataloguing
- [x] triage: assess
  MIT, Go proxy v1.6.1 (2026-11-24), 10.9k stars. Headless CLI with -preview=false; face- and text-protected seam carving changes a still's aspect ratio where imagemagick and libvips can only crop or scale.
- URL: https://github.com/esimov/caire
- Role: Go CLI and library for content-aware image resizing (seam carving), shrinking or enlarging in either direction, with optional face detection (Pigo, embedded) and, from v1.6.0, text detection to protect those regions, plus protective and removal masks.
- Category: A6. Image processing and colour
- Gap vs neighbours: `imagemagick` and `libvips` crop or scale; seam carving lets a still change aspect ratio while keeping faces and text intact. Useful to the adaptation pillar (aspect-ratio versions of a master still) when a crop would cut the subject.
- Route: native-cli-or-scripting (`caire -in in.jpg -out out.jpg -width=… -height=… -preview=false`)
- Licence: MIT
- Version: 1.6.1, 2026-11-24 (Go module proxy; Homebrew 1.6.1)
- Stars: 10935 · Last push: 2026-11-25
- Install: `brew install caire`
- Caveats: stills only; seam carving on a video frame sequence would not be temporally stable. The preview GUI is on by default for single files, so headless runs must pass `-preview=false`. Byte-identical reruns, and how face and text detection affect determinism, are unverified. Seam carving visibly distorts geometry and straight lines, so it needs art-direction review.
- Found via: zero-hit check (localisation and adaptation, lower-priority area), GitHub repository search, Go proxy, Homebrew API, README

### Basemapkit (`basemapkit`) — worth cataloguing
- [x] triage: defer
  MIT, npm 0.5.3 (2026-11-11), 83 stars, single maintainer; whether its styles render the same in maplibre-native or chiitiler is undocumented. Revisit when it reaches 1.0 or documents MapLibre Native support.
- URL: https://github.com/jonathanlurie/basemapkit
- Role: TypeScript library that generates MapLibre GL styles for the Protomaps planet schema (`getStyle("avenue", { pmtiles, sprite, … })`), with named styles and variants (night, bright, vintage, black-and-white, blueprint, terrain and others) and colour and language options.
- Category: A11. Maps and geodata
- Gap vs neighbours: `maplibre-native` and `chiitiler` render a style but do not author one; writing a full MapLibre style by hand is a large job. Basemapkit produces a complete, consistent style from a `.pmtiles` source in a few lines, so a map scene can be art-directed (palette variants) without hand-editing style JSON.
- Route: library-or-runtime
- Licence: MIT (code); the Protomaps basemap data and any fonts or sprites carry their own terms (OpenStreetMap data is ODbL, attribution required)
- Version: 0.5.3, 2026-11-11 (npm)
- Stars: 82 · Last push: 2026-11-11
- Install: `pnpm add basemapkit pmtiles`
- Caveats: pre-1.0. Whether the generated style renders the same in `maplibre-native` or `chiitiler` as in MapLibre GL JS is unverified. Small single-maintainer project.
- Found via: GitHub topic search (`pmtiles`), npm, README

### Lets-Plot (`lets-plot`) — worth cataloguing
- [x] triage: defer
  MIT, PyPI 4.11.0 (2026-06-30). Static SVG charts only; validated vl-convert already gives deterministic static chart SVG, so it is a second API for the same job. Revisit when a brief needs a Python ggplot route that vl-convert cannot express.
- URL: https://github.com/JetBrains/lets-plot
- Role: JetBrains' grammar-of-graphics plotting library (ggplot2 API) for Python and Kotlin, with `ggsave` export to SVG, HTML and raster.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `vl-convert` renders Vega-Lite JSON and `d3` is a browser toolkit. Lets-Plot gives a Python-native, ggplot-style route to static SVG charts, closer to how data people already write plots, and pairs with the data-visualisation pillar for still chart frames.
- Route: library-or-runtime
- Licence: MIT
- Version: 4.11.0, 2026-06-30 (PyPI)
- Stars: 1778 · Last push: 2026-07-02
- Install: `uv pip install lets-plot`
- Caveats: static frames only; there is no seekable animation API, so motion means rendering one SVG per data state. How PNG export is implemented on macOS arm64 in 4.11, and whether SVG output is byte-stable across runs, are unverified.
- Found via: zero-hit check (data-visualization topic), GitHub repository search, PyPI

### termsvg (`termsvg`) — worth cataloguing
- [x] triage: defer
  GPL-3.0 CLI, Go proxy v0.13.0 (2026-11-09), 397 stars. Animated SVG uses CSS animation, so frames need a seeked browser; validated agg and vhs already turn casts into video. Revisit when a brief needs vector terminal output.
- URL: https://github.com/MrMarble/termsvg
- Role: Go CLI that records a terminal session (`termsvg rec`), replays it (`termsvg play`) and exports an asciicast (v2 and v3) to animated SVG, with GIF and WebM export in recent releases (`termsvg export -i file.cast -o out.svg`).
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `agg` turns a cast into a GIF and `vhs` scripts a recording to video; `freeze` makes a still. termsvg produces a scalable animated SVG from the same asciicast format, which keeps text crisp at any output size and can be embedded or rasterised by `resvg`.
- Route: native-cli-or-scripting
- Licence: **GPL-3.0-only** (fine as a separately invoked CLI; check before bundling)
- Version: 0.13.0, 2026-11-09 (Go module proxy; Homebrew 0.13.0)
- Stars: 397 · Last push: 2026-11-09
- Install: `brew install termsvg`
- Caveats: the animated SVG uses CSS animation, so rasterising a given frame needs a seekable renderer (a browser with animations paused at a time); `resvg` alone draws one static state. Font choice inside the SVG depends on the viewer unless fonts are pinned or embedded (unverified).
- Found via: zero-hit check (terminal-recording topic), GitHub repository search, Go proxy, Homebrew API, README

### gnuplot (`gnuplot`) — worth cataloguing
- [x] triage: defer
  Copyright file allows modified source to be distributed only as patches, not OSI-approved; the free-software gate needs a maintainer ruling. Release date unverified (gnuplot.info unreachable). Revisit when a maintainer rules on the gnuplot licence.
- URL: http://www.gnuplot.info/
- Role: long-standing command-line plotting program with a script language and many output terminals (SVG, PNG via cairo, PDF, and others).
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: not catalogued despite being a standard scriptable plotter; a `gnuplot` script plus a loop over data states gives deterministic SVG chart frames with no Node or Python stack. Neighbours `vl-convert` and `lets-plot` (above).
- Route: native-cli-or-scripting
- Licence: gnuplot licence (free to use and redistribute; modified versions may only be distributed as patches). Not OSI-approved; flag for review.
- Version: 6.0.6 (Homebrew stable); release date unverified
- Stars: n/a (SourceForge-hosted; GitHub mirror not checked) · Last release: unverified beyond Homebrew carrying 6.0.6
- Install: `brew install gnuplot`
- Caveats: default typography and styling look dated and need explicit fonts and palette; output differs by terminal (cairo vs SVG). Not long-tail, but a real catalogue gap.
- Found via: zero-hit check (data-visualization topic), Homebrew API

### xmp-toolkit-rs (`xmp-toolkit-rs`) — niche-keep-in-mind
- [x] triage: retire
  Rust library only, no CLI (crates.io xmp_toolkit 2.0.0, 2026-12-14); VCR has no Rust export code and exiftool and exiv2 already write XMP rights and credit fields from the shell.
- URL: https://github.com/adobe/xmp-toolkit-rs
- Role: Adobe's Rust bindings to the XMP Toolkit SDK: parse, inspect, modify and embed XMP metadata in many file formats.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `exiftool` and `exiv2` are CLIs; `c2patool` handles C2PA manifests. This is the in-process library route for a Rust tool that must write XMP rights and credit fields at export, and is the XMP layer Adobe's own provenance tooling builds on. Fills part of the provenance and metadata gap, but only for a Rust pipeline.
- Route: library-or-runtime
- Licence: MIT OR Apache-2.0 (crates.io); the bundled Adobe XMP Toolkit C++ SDK has its own BSD-style licence (unverified)
- Version: 1.12.1, 2026-03-19 (crates.io)
- Stars: 48 · Last push: 2026-12-06
- Install: `cargo add xmp_toolkit` (builds the C++ SDK; needs Rust 1.96.0+ per README)
- Caveats: implements a subset of XMP per the README; no CLI. Useful only if VCR grows Rust export code; otherwise `exiftool` covers the job.
- Found via: zero-hit check (provenance gap: xmp), GitHub repository search, crates.io, README

### svgdx (`svgdx`) — niche-keep-in-mind
- [x] triage: defer
  MIT, crates.io 0.34.1 (2026-11-14), 24 stars, single maintainer, format still moving; binary name unverified. Revisit when svgdx reaches 1.0 or a brief needs hand-placed SVG with connectors that d2 and pikchr cannot lay out.
- URL: https://github.com/codedstructure/svgdx
- Role: diagrams-as-code format that extends SVG with relative positioning, connectors and reuse, plus a Rust library and CLI that compile it to plain SVG.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `d2`, `graphviz`, `mermaid-cli` and `pikchr` lay diagrams out automatically from a restricted vocabulary. svgdx keeps arbitrary SVG authoring but adds layout helpers, which suits hand-placed explainer diagrams that later animate element by element.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 0.34.1, 2026-11-14 (crates.io)
- Stars: 24 · Last push: 2026-11-30
- Install: `cargo install svgdx` (binary name and Homebrew availability unverified)
- Caveats: small single-maintainer project; format still moving (0.x). Output stability across versions unverified.
- Found via: zero-hit check around diagram tools, GitHub repository search, crates.io, README

## Seen but rejected
- Fornjot — archived; README says no longer in development.
- all-in-one (mir-aidj, music structure analysis) — last push 2024-05-09.
- Vship (GPU SSIMULACRA2/Butteraugli) — repository archived, and its GPU route targets CUDA/HIP, not macOS.
- obj2gltf (CesiumGS) — last push 2025-11-19; `gltf-transform` and `assimp`-based routes already cover OBJ to glTF.
- geo-three — last npm release 2024-10-13 (0.1.15); last push 2026-04-05; `three-globe` and `maplibre-native` cover most uses. Revisit only if tiled 3D terrain in Three.js comes up.
- subfont — subsets web fonts by crawling an HTML site; `fonttools` (pyftsubset) covers subsetting for scene pages.
- blend2d — capable C++ 2D rasteriser but library-only, no Homebrew formula and no CLI; `skia-canvas`, `vello` and `thorvg` cover the role.
- kurbo, lyon — Rust curve and tessellation libraries; useful only inside Rust code, and `vello` already pulls in kurbo.
- loaders.gl — data loaders for the vis.gl stack; arrives as a dependency of `deck-gl` rather than a tool of its own.
- lampmaker/ShadyTracer — 32 stars, browser app with a scene builder, no headless route found.
- THREE-XPBD — 66 stars, demo-grade XPBD in Three.js; no release or package found.
- Topic results for `ios-simulator` — many newly created, near-identical repositories with ~114 stars, no licence and marketing descriptions ("2026"), which look like spam; nothing kept.
- `photosensitivity`, `photosensitive-epilepsy`, `seizure`, `content-credentials`, `video-stabilization`, `contact-sheet` topic searches — nothing in scope (text watermarking, desktop colour-blindness filters, a geospatial trajectory tool).
- PositionBasedDynamics, apic2d, MPM research codes, simuverse — already reported in 2026-11-21 and 2026-11-22; nothing material changed.

## Method notes
- GitHub `repos/{owner}/{repo}` and releases endpoints are not reachable from this session for repositories outside its scope; star counts, licences and push dates come from `search/repositories` with `repo:` qualifiers. Versions come from registries (crates.io, npm, PyPI, Go module proxy, Homebrew API), not GitHub releases.
- Accessibility gap: no new tool qualified this week. Colour-blindness and photosensitivity topic searches returned desktop utilities and design plugins only.
- Simulation and app-preview gaps: no new tool qualified; the strongest finds (Newton, PositionBasedDynamics, AXe, Koubou) are already in earlier digests.
- Unverified: Fidget's demo CLI install command; termsvg font embedding; COBE seeking from `onRender`; Lets-Plot PNG export route; gnuplot release date; svgdx binary name.
- Stargazer overlap, reverse-dependency, Homebrew new-formulae, Show HN and Changelog Nightly passes were not run this week (budget spent on verification).
