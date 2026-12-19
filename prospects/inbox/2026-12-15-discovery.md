---
type: discovery-digest
run_date: 2026-12-15
iso_week: 2026-W51
topics: [physarum, differential-growth, strange-attractors, wave-simulation, apca, dyslexia, protomaps, flatgeobuf, og-image, piano-roll, convolution-reverb, blue-noise, openvdb, h3, spline, metaballs, depth-of-field, lens-distortion, video-transitions, midi-visualizer, impulse-response, text-to-svg, lottie-player, tilemap, hex-grid, 360-video, anaglyph, subdivision, remeshing, uv-unwrapping, colormap, gradients, particle-system, geospatial-visualization, raster-tiles, text-rendering, product-demo, audio-ducking, video-accessibility, metadata-extraction, stereoscopic, volumetric-rendering]
seeds: []
searches_used: 56
---
# Discovery leads — 2026-12-15

Summary line: 7 leads (0 in new categories).

## Leads

### Dolly (`dolly`) — strong candidate
- [x] triage: assess
  MIT (LICENSE), tags v0.2.0–v0.3.1, Homebrew tap and macOS arm64 archive; README documents headless `dolly render` on a virtual clock via CGL. Fills the app-preview camera-move gap no catalogued tool covers. Very young: project format may change.
- URL: https://github.com/0xBreadguy/dolly
- Role: native CLI (Zig, OpenGL) that mounts UI screenshots or short screen recordings on a virtual display and films them with a keyframed camera: shallow depth of field, LCD/OLED subpixels, glass sheen, bloom and grading. `dolly render <dir>` renders stills or video headlessly from a `stage.json` project on a virtual clock (`--4k`, `--codec h264|hevc10|prores4444|png-seq`, `--transparent`); `dolly bounce` writes a 48 kHz soundtrack with an EBU R128 report; `dolly capture` grabs `@4x` frames from a URL; `dolly mcp` exposes it to agents.
- Category: A5. Video, capture and delivery (app-preview and device capture gap)
- Gap vs neighbours: `frames-cli` puts a flat device frame around a screenshot and `baguette`/`scrcpy` capture the screen; nothing catalogued turns those captures into a camera move over the UI. Today that is a hand-built `three-js` or `blender-background` scene. Inbox leads `iris-recorder`, `tabretake` and `wkframes` record apps but do not restage the result in 3D.
- Route: native-cli-or-scripting
- Licence: MIT (bundled fonts and vendored code listed in `THIRD_PARTY_NOTICES.md`, not reviewed)
- Version: 0.3.1 (Homebrew tap formula; releases page dates it 8 December, year not shown, repository created 2026-12-06)
- Stars: 71 · Last push: 2026-12-08
- Install: `brew install 0xBreadguy/tap/dolly` (Apple Silicon, macOS 15+; depends on `ffmpeg`). Intel Macs build from source with Zig.
- Caveats: the README calls render and bounce deterministic and exposes `--seed`, `--frame` and `--still`, but byte-level repeatability across machines and GPUs is unverified. Renders on the local GPU through OpenGL 4.1, which Apple has deprecated. Nine days old; expect the project format to change. Ships its own agent skill; VCR would want its own guide.
- Found via: GitHub topic search `depth-of-field` (also `product-demo`), README, packaging notes, Homebrew tap formula

### Glyph (`pmndrs-glyph`) — worth cataloguing
- [x] triage: defer
  MIT, npm 0.1.0 (2026-09-18) with 0.2 canaries and a documented breaking migration; Three.js support is WebGPURenderer only; `troika-three-text` covers SDF text today. Revisit when @pmndrs/glyph 0.2.0 is published as latest on npm.
- URL: https://github.com/pmndrs/glyph
- Role: typography engine for GPU scenes: Unicode shaping (complex scripts, ligatures, bidirectional text), paragraph layout and batched text rendering as bitmap, MSDF or Slug glyphs, with adapters for Three.js, React Three Fiber, TresJS, PixiJS 3D and raw WebGPU. A `glyph bake` CLI turns a TTF into a `.font.glb` (optionally a subset, and with outlines kept).
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `troika-three-text` renders SDF text in Three.js with its own layout and no offline bake step; `msdfgen` bakes atlases but does not shape or lay out; `harfbuzz` and `opentype-js` shape but do not draw. Glyph joins the three, and pre-baked fonts remove a runtime step that can vary between captures.
- Route: library-or-runtime
- Licence: MIT
- Version: 0.1.0 (npm `@pmndrs/glyph`, 2026-09-18); 0.2.0 canary builds published 2026-12-15, and the README already documents a 0.2 migration
- Stars: 421 · Last push: 2026-12-15
- Install: `pnpm add @pmndrs/glyph three`
- Caveats: Three.js support is through `WebGPURenderer` only (WebGPU or its WebGL2 fallback); the classic `WebGLRenderer` is not supported. Whether layout and bake output are identical across runs and machines is unverified. API is moving between 0.1 and 0.2.
- Found via: GitHub topic search `text-rendering`, README, npm registry

### three-openvdb and webvdb (`three-openvdb`) — worth cataloguing
- [x] triage: defer
  MIT, npm 0.32.0 (2026-11-28); the author calls .wvdb a live proposal, frame seeking is unverified and no roadmap job needs volumes in a browser scene. Revisit when a roadmap item needs VDB volumes in a three-js scene or .wvdb reaches 1.0.
- URL: https://github.com/mjurczyk/openvdb
- Role: JavaScript port of the OpenVDB file format in three packages: `openvdb` (reader and grids, no renderer), `three-openvdb` (Three.js loaders and volume rendering for fog volumes, level sets and points, including animated sequences) and `webvdb` (a Node CLI, `wvdb`, that converts `.vdb` files or folders into compact streaming `.wvdb` files).
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `three-js` has no VDB loader, so smoke, fire and cloud caches from `blender-background`, Houdini or EmberGen cannot reach a browser scene today. The inbox lead `openvdb` (2026-12 digest) covers the C++ tools for checking caches; this is the step that displays them.
- Route: library-or-runtime
- Licence: MIT
- Version: 0.32.0 (npm `openvdb`, `three-openvdb` and `webvdb`, all 2026-11-28)
- Stars: 235 · Last push: 2026-12-01
- Install: `pnpm add three-openvdb three`; converter with `npx webvdb <input.vdb>` (Node 18 or newer)
- Caveats: the `.wvdb` format is described by its author as a live proposal that can change. A volume sequence is frame-addressed in principle, but seeking to an exact frame and capture stability are unverified. Large volumes are limited by browser memory. Which Three.js renderers are supported is unverified.
- Found via: GitHub topic search `openvdb`, README, `src/wvdb/README.md`, npm registry

### foil (`foil-uv`) — worth cataloguing
- [x] triage: defer
  MIT, but no git tag or release, not on crates.io (the `foil` crate is unrelated, 0.0.1 from 2021), repository about two weeks old, OBJ only. Revisit when foil has a tagged release or a published crate.
- URL: https://github.com/codepawl/foil
- Role: automatic UV unwrapping in Rust, as a library, a CLI (`foil --input mesh.obj --output out.obj`) and a 331 KB WebAssembly module with no JavaScript dependencies. Chooses seams, flattens charts and packs one atlas; accepts triangle soups and non-manifold meshes, forced seams and polygon groups.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: procedural meshes from `build123d`, `manifold`, `openscad` or `fogleman-sdf` arrive without UVs, so they cannot take a texture or a baked map. The catalogued route is a `blender-background` Smart UV script; `gltf-transform` is understood to offer an xatlas-based unwrap (unverified here). xatlas itself was rejected on 2026-11-27 as unmaintained. The README reports tighter atlases and half the time of xatlas 0.0.11 on twelve meshes (author's own benchmark).
- Route: native-cli-or-scripting
- Licence: MIT
- Version: no tagged release found; not on crates.io (the crate named `foil` there is an unrelated project)
- Stars: 199 · Last push: 2026-12-11
- Install: build from source: `git clone`, then `cargo build --release` (binary at `target/release/foil`). No Homebrew formula.
- Caveats: one week old (repository created 2026-12-07). The CLI reads and writes OBJ only, so glTF needs a conversion step. Whether the same mesh always yields the same atlas is unverified.
- Found via: GitHub topic search `uv-unwrapping`, README, `Cargo.toml`, crates.io

### deck.gl-raster (`deck-gl-raster`) — worth cataloguing
- [x] triage: defer
  MIT, npm 0.10.0 (2026-11-09) from Development Seed; async tile loading needs settling before capture, and `gdal` to PNG plus a deck-gl bitmap layer covers rendered raster maps. Revisit when a roadmap map job needs in-browser band maths or COG reads.
- URL: https://github.com/developmentseed/deck.gl-raster
- Role: deck.gl layers that read GeoTIFF, Cloud-Optimized GeoTIFF and Zarr directly in the browser and render them on the GPU (band maths, false-colour composites, colour maps), with no tile server.
- Category: A11. Maps and geodata
- Gap vs neighbours: `deck-gl` draws vector and tiled layers but needs raster data pre-cut into image tiles; `gdal` and `elevation-eio` prepare rasters and `maplibre-native` renders styled tiles. Nothing catalogued puts satellite, land-cover or climate rasters straight into a `deck-gl` scene for a geo motion piece.
- Route: library-or-runtime
- Licence: MIT
- Version: 0.10.0 (npm `@developmentseed/deck.gl-raster` and `@developmentseed/deck.gl-geotiff`, 2026-11-09)
- Stars: 245 · Last push: 2026-12-07
- Install: `pnpm add @developmentseed/deck.gl-raster @developmentseed/deck.gl-geotiff`
- Caveats: tiles load asynchronously, usually over the network, so a capture must wait for the layer to settle and should read a local, pinned file for repeatable frames. WebGL2 only. Licence of the imagery is a separate question.
- Found via: GitHub topic search `geospatial-visualization`, README, npm registry

### h3-js (`h3-js`) — worth cataloguing
- [x] triage: assess
  Apache-2.0, npm 4.5.0 (2026-07-01), tag v4.5.0, mature since 2018; pure deterministic functions. Produces the H3 cell ids that `deck-gl` H3 layers need and nothing catalogued generates.
- URL: https://github.com/uber/h3-js
- Role: JavaScript build of Uber's H3 hexagonal grid: convert a lat/lon to a cell, a cell to its boundary polygon, fill a polygon with cells, walk neighbours and rings, change resolution. Runs in Node and the browser.
- Category: A11. Maps and geodata
- Gap vs neighbours: `deck-gl`'s H3 layers expect H3 cell ids as input, and nothing catalogued produces them. `d3` hexbins work in screen space, not on the globe, and `mapshaper` has no hex grid. H3 gives equal-area-ish aggregation cells that stay stable across zoom levels, for hex maps on `three-globe`, `deck-gl` or `maplibre-native`.
- Route: library-or-runtime
- Licence: Apache-2.0
- Version: 4.5.0 (npm, 2026-07-01); Python equivalent `h3` 4.5.1 on PyPI (2026-11-18)
- Stars: 1105 · Last push: 2026-11-18
- Install: `pnpm add h3-js` (or `uv pip install h3`)
- Caveats: pure functions of their inputs, so deterministic. Cells are not exactly equal in area and twelve cells per resolution are pentagons, which shows at global scale.
- Found via: GitHub topic search `h3`, README, npm and PyPI registries

### ultra-text (`ultra-text`) — niche-keep-in-mind
- [x] triage: defer
  MIT, npm 1.6.0 (2026-12-14) but first published 2026-11-13; needs WebGPU and browser layout, and rebuild timing vs a seeked frame is unverified; `troika-three-text` covers 3D text. Revisit when it has six months of releases and documents a seek-safe update.
- URL: https://github.com/Makio64/ultra-text
- Role: turns marked HTML or a CSS-styled string into 3D text for the Three.js `WebGPURenderer` and TSL (also React Three Fiber, TresJS and a Three.js-free build). The browser does the layout, so web fonts, CSS layout, colour emoji, right-to-left and CJK text carry over; glyphs draw as runtime SDF or analytic outlines.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `troika-three-text` and the lead `pmndrs-glyph` do their own shaping from font files; this reuses the browser's, so 3D text matches a 2D DOM title exactly. Pairs with `three-js-shading-language`.
- Route: library-or-runtime
- Licence: MIT
- Version: 1.6.0 (npm, 2026-12-14)
- Stars: 97 · Last push: 2026-12-14
- Install: `pnpm add ultra-text three`
- Caveats: needs a WebGPU browser. Layout depends on the browser version and on fonts having loaded, so a capture must pin both; rebuilds are triggered by observers, which may not line up with a seeked frame (unverified). Seven weeks old with frequent releases.
- Found via: GitHub topic search `text-rendering`, README, npm registry

## Seen but rejected
- TabRetake — already a lead (2026-12-10). Now 0.6.1 (npm, 2026-12-15) and on Show HN this week; nothing material changed.
- ShaderFlow, aidemo, explainroo, VMPrint, pyacvd, csgrs, pmp-library, gradient-rs, tileserver-rs, exiftool-vendored, remocn, spectrometry_public — all in earlier digests.
- workpiece.dev (Show HN, "open-source CAD for AI agents") — noted 2026-12-14; licence and repository still not verified.
- mazznoer/colorgrad-rs — colour-scale library behind the already rejected gradient-rs; `color-js` and `colour-science` cover interpolation.
- Traverse-Research/vdb-rs — Rust OpenVDB reader; last crates.io release 2024-01-04.
- leap71/PicoGK — voxel geometry kernel for engineering parts in C#/.NET; outside the motion and stills scope, and `build123d` and `manifold` cover modelling.
- soufianekhiat/qaws — C11 curve and surface library with no package or CLI; `svg-path-commander` and `makerjs` cover curve work.
- pradeep-pyro/tinynurbs, BIMCoderLiang/LNLib — C++ NURBS libraries without a CLI.
- LottieFiles/dotlottie-rs and platform players, thorvg/thorvg.web — `dotlottie` and `thorvg` are catalogued.
- svycal/og-image — Elixir service for Open Graph images; `satori` and `plutobook` do this without a server.
- artembobkin/ImmersiveMap — SwiftUI map view, not headless.
- kevinraymond/fosfora — real-time audio visualiser and VJ engine; no offline render found.
- pelicanmapping/rocky, Prograda/Skybolt — C++ terrain applications, heavy builds, no scripted render path verified.
- mcychan/nQuantCpp — GPL-3.0 colour quantiser built for Visual C++.
- kasper93/mpv360, marlam/bino and other 360-degree players — interactive playback only.
- nota, Gridline, OpenDaw, Orfeo, rawl — DAWs and piano-roll apps, GUI-first.
- ratwolfzero/hopalong_python — single-attractor script, not a tool.
- CurioMesh, unfoldry-uv — GPL Blender add-ons.
- Show HN this week (RDUI reaction-diffusion sandbox, Box2D v3 fluids in WASM, TabUI tablature renderer) — web demos; no repository or licence verified.

## Method notes
- Searches: 42 GitHub topic searches through the search API (stars 40–4000, pushed after 2026-09-15), 2 multi-repository metadata searches and 12 hn.algolia.com Show HN queries: 56 against a budget of about 40. Registry lookups (npm, PyPI, crates.io), raw README or source fetches and one releases-page fetch are not counted.
- Topics that returned nothing new or nothing at all: physarum, differential-growth, wave-simulation, flatgeobuf, convolution-reverb, lens-distortion, hex-grid, anaglyph, audio-ducking, video-accessibility, stereoscopic. The accessibility (apca, dyslexia, video-accessibility) and provenance (metadata-extraction) gap topics produced no qualifying lead this run; the gap-area leads are `dolly` (app preview) and `deck-gl-raster` and `h3-js` (maps).
- Reverse dependencies and stargazer overlap were not run: those calls are repository-scoped and refused outside `conorluddy/vcr`. That is why `seeds` is empty.
- Homebrew new formulae were not checked: the homebrew-core commit feed is refused for the same reason. Changelog Nightly was not checked.
- Per-repository release data was not available through the API, so versions and dates come from npm, PyPI, crates.io, a Homebrew tap formula and one releases page. Unverified items are marked in each lead: Dolly's release year and cross-machine determinism, foil's version and repeatability, the `gltf-transform` unwrap comparison, three-openvdb's renderer support and frame seeking, and Glyph's layout repeatability.
- Stars and push dates are from the GitHub search API on 2026-12-15.
- Branch is `discovery/2026-W51-20261215` because `discovery/2026-W51` was already merged (#352) on 2026-12-14.
