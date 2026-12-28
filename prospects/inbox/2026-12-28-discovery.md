---
type: discovery-digest
run_date: 2026-12-28
iso_week: 2026-W53
topics: [photosensitivity, c2pa, pmtiles, ios-simulator, screen-recording, audio-description, wcag, maplibre, globe, musicxml, vtk, openscad, cadquery, asciidoc, tikz, penplotter, isometric, image-compression, sprites, wgpu, webcodecs, canvas, skia, cairo, ass-subtitles, tts, music-generation]
seeds: []
searches_used: 32
---
# Discovery leads — 2026-12-28

Summary line: 8 leads (0 in new categories).

Two leads are in the maps gap area (ezu, mapcast), and Partio is a file utility for baked particles. The accessibility, provenance and device-capture searches gave no lead. No lead is revisited.

## Leads

### ezu (`ezu`) — strong candidate
- [x] triage: assess
  MIT or Apache-2.0, 0.15.0. Paints vector tiles as watercolour or pencil maps from a CPU-only CLI; no catalogued map renderer has a brush engine. For stills, not continuous zoom.
- URL: https://github.com/reearth/ezu (docs: https://reearth.github.io/ezu/)
- Role: renders MVT and PMTiles vector tiles as painted maps (watercolour, ink wash, pencil) on the CPU. `ezu bbox --style style.json --bbox <min_lng,min_lat,max_lng,max_lat> --zoom 12 --out map.png` stitches an area into one image, and `ezu translate` converts a MapLibre style.
- Category: A11. Maps and geodata
- Gap vs neighbours: `maplibre-native`, `mapnik` and `chiitiler` draw conventional layer styles, and `prettymapp` draws flat poster maps. None has a brush engine. It reads the `.pmtiles` files that `tippecanoe` builds.
- Route: native-cli-or-scripting
- Licence: MIT OR Apache-2.0 (README)
- Version: 0.15.0, 2026-11-10 (changelog and crates.io `ezu-cli`)
- Stars: 23
- Last push: 2026-12-06
- Install: `brew install reearth/tap/ezu` or `cargo install ezu-cli`
- Caveats: seven months old and pre-1.0, and a minor version may break styles. The docs say brush dabs and labels are deterministic in world space; not tested here (unverified). `ezu bbox` works at a fixed zoom level, and the docs say it does not suit continuous zooming, so use it for stills and move the camera over them. Map data keeps its own licence and attribution.
- Found via: GitHub topic `pmtiles`

### mapcast (`mapcast`) — strong candidate
- [x] triage: assess
  MIT, 0.1.1. One command turns a JSON scene into a country-highlight, choropleth or globe clip; `three-globe`, `deck-gl` and `flowmap-gl` need a scene written around them. Two months old, so evidence must come first.
- URL: https://github.com/21prnv/mapcast
- Role: renders animated map explainers from a JSON scene: highlighted countries and states, choropleths, a globe dive and flights between countries. `npx mapcast render scene.json -o out.mp4` makes the video, and `--at 1.2` renders the frame at that time.
- Category: A11. Maps and geodata
- Gap vs neighbours: `three-globe`, `flowmap-gl` and `deck-gl` are layers that need a scene written around them, and `osm-static-maps` makes stills. This is one command from a scene file to an MP4, with a published JSON Schema.
- Route: native-cli-or-scripting
- Licence: MIT. Imagery closer than zoom 8 is Sentinel-2 cloudless 2016 under CC BY 4.0, which needs a credit line (flag); the tool prints it.
- Version: 0.1.1, 2026-10-31 (npm)
- Stars: 39
- Last push: 2026-11-02
- Install: `pnpm dlx mapcast` (needs FFmpeg; downloads Chromium on first run)
- Caveats: two months old, with no push since 2026-11-02. Borders, flags and imagery are downloaded on first use and then cached, so a first run needs the network. Disputed borders follow the highlighted country's official view unless the neutral view is requested; check this for each brief. Repeatable output was not tested (unverified).
- Found via: GitHub topic `globe`

### MuTracer (`mutracer`) — worth cataloguing
- [x] triage: assess
  MIT, 0.4.0. Path traces a Three.js scene with standard materials in the browser; `blender`, `mitsuba-3` and `pov-ray` need it rebuilt or exported. Headless speed is unknown, and the retired `react-three-gpu-pathtracer` sets the bar.
- URL: https://github.com/pissang/mutracer (site: https://mutracer.meimu-studio.com)
- Role: physically based path tracer for the browser. It converts a Three.js scene, follows its edits, and refines each frame with `converge()`. It supports OpenPBR materials, MaterialX import, depth of field, transparent backgrounds and PNG export.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `three-js` and `babylon-js` rasterise. `mitsuba-3` and `blender-background` path trace, but need the scene rebuilt outside the browser. The retired `react-three-gpu-pathtracer` covered similar ground for React Three Fiber only; this has its own engine and a denoiser.
- Route: library-or-runtime
- Licence: MIT; the optional Open Image Denoise weights are Apache-2.0
- Version: 0.4.0, 2026-11-18 (npm `@meimu/mutracer`)
- Stars: 287
- Last push: 2026-12-28
- Install: `pnpm add @meimu/mutracer three`
- Caveats: under three months old, and 0.4 has a breaking import change. The README calls `converge()` deterministic; not tested here (unverified). Denoising each frame separately can flicker in motion. Speed and WebGPU support in headless Chromium are unverified; there is a WebGL 2 fallback.
- Found via: GitHub topic `wgpu`

### FrameVelo (`framevelo`) — worth cataloguing
- [x] triage: defer
  Apache-2.0, 0.6.0, not on npm. Capture depends on `drawElementImage`, a Chrome Origin Trial API, and Linux runs only its unit tests. `playwright` already covers capture. Revisit when `drawElementImage` ships in stable Chrome without a trial.
- URL: https://github.com/gnipbao/framevelo
- Role: faster capture for HTML, Canvas and WebGL pages that expose `seek(t)`. Frames stay on the GPU and go to the hardware encoder through WebCodecs. `framevelo render project/ -o film.mp4` also takes HyperFrames projects.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `hyperframes` and `playwright` capture by screenshot. This replaces that step and checks intervals against a native screenshot, falling back to screenshots when they differ.
- Route: native-cli-or-scripting
- Licence: Apache-2.0, with portions derived from HyperFrames
- Version: 0.6.0 (`package.json` and git tag); release date unverified
- Stars: 40
- Last push: 2026-11-11
- Install: `npm install -g github:gnipbao/framevelo`, then `framevelo browser install` (not on npm; needs Node 22.18 or later and FFmpeg)
- Caveats: it depends on `drawElementImage`, a Chrome Origin Trial API that runs through Chrome 160, so it may stop working. The README reports 3.8 times the speed of `hyperframes render` at 4K; that is the author's own benchmark (unverified). Hardware encoding gives larger files and may differ between machines, so it suits previews better than masters.
- Found via: GitHub topic `webcodecs`

### ply2d (`ply2d`) — worth cataloguing
- [x] triage: assess
  MIT, 0.1.1. Turns a GLB, OBJ or voxel model into rotatable pixel art and turntable sheets; `pixelbolt` draws flat sprites only. Eleven days old on npm, and 0.1.1 imports models mirrored (fixed on main).
- URL: https://github.com/danielwh2/ply2d (site: https://sprite-stacking.dev)
- Role: turns 3D models into stacked-slice pixel art. `npx ply2d convert model.glb -o out --resolution 36 --colors 32 --sheet 16` writes slices, a manifest and a 16-direction turntable sprite sheet, and the library draws them on a plain 2D canvas.
- Category: A1. Creative coding and 2D
- Gap vs neighbours: `pixelbolt` draws flat sprites from a recipe, and `heerich` and `isometric-js` build scenes from blocks. None converts a GLB, OBJ, MagicaVoxel or Aseprite file into rotatable pixel art.
- Route: library-or-runtime (with a conversion CLI)
- Licence: MIT
- Version: 0.1.1, 2026-12-17 (npm)
- Stars: 3,224
- Last push: 2026-12-26
- Install: `pnpm add ply2d` (Node 20 or later)
- Caveats: five weeks old. The README on the main branch lists import and colour changes made after 0.1.1, so results can change at the next release. `autoSpin` and `createLoop` run in real time; a VCR scene must set the angle from its own clock, and that route was not tested (unverified).
- Found via: GitHub topic `isometric`

### fcvvdp (`fcvvdp`) — worth cataloguing
- [x] triage: defer
  Apache-2.0, 0.4.1. Same metric as the catalogued `colorvideovdp`, without PyTorch, but it must be built from source with Zig 0.17. Revisit when a Homebrew formula or macOS binary is released.
- URL: https://github.com/halidecx/fcvvdp
- Role: C version of the ColorVideoVDP perceptual quality metric. `fcvvdp -m fhd -j reference.y4m distorted.y4m` compares two videos or stills for a chosen display, including HDR displays, and prints JSON.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `vmaf` has no display model, and `dssim` and `odiff` compare stills. ColorVideoVDP itself (inbox, 2026-12-05) needs Python and PyTorch; this is one native binary.
- Route: native-cli-or-scripting
- Licence: Apache-2.0
- Version: 0.4.1, 2026-10-20 (date of the tagged commit)
- Stars: 74
- Last push: 2026-10-21
- Install: build from source with Zig 0.17: `zig build --release=fast`. No Homebrew formula was found, and prebuilt macOS binaries are unverified.
- Caveats: input is sRGB PNG, PNM, QOI or Y4M, so an MP4 must be decoded first. The README reports lower memory use than the reference version; agreement between the two scores was not checked (unverified). Assess it with ColorVideoVDP, not separately.
- Found via: GitHub topic `image-compression`

### GEGL (`gegl`) — worth cataloguing
- [x] triage: defer
  LGPL and GPL, 0.4.72 in Homebrew. `gimp-batch`, `g-mic` and `imagemagick` already cover scripted filters; a saved XML graph is the main addition. Revisit when a brief or the roadmap names a GEGL-only operation.
- URL: https://www.gegl.org/ (repository: https://gitlab.gnome.org/GNOME/gegl)
- Role: the image-processing engine inside GIMP, with its own command. `gegl composition.xml -o composition.png` renders a saved graph, and `gegl in.png -o out.png -- <operation> property=value` applies filters in a chain.
- Category: A6. Image processing and colour
- Gap vs neighbours: `gimp-batch` starts GIMP and its version-specific scripting to reach these filters. `imagemagick`, `g-mic` and `libvips` have their own filter sets, but not a saved XML graph that GIMP's engine also uses.
- Route: native-cli-or-scripting
- Licence: the library is LGPL-3.0-or-later and parts are GPL-3.0-or-later (flag; Homebrew lists both)
- Version: 0.4.72, 2026-09-07 (download.gimp.org)
- Stars: 90 (GitHub mirror)
- Last push: 2026-12-24 (GitHub mirror)
- Install: `brew install gegl`
- Caveats: the project's command-line page warns that it may be incomplete. Which operations the Homebrew build includes is unverified. Noise operations need a fixed seed, and repeatability was not tested (unverified).
- Found via: Homebrew formula list

### Partio (`partio`) — niche-keep-in-mind
- [x] triage: defer
  BSD-3-Clause style licence, 1.20.0. Converts particle caches between formats, but no VCR job moves baked particles between tools yet. Revisit when the roadmap names particle-cache interchange.
- URL: https://github.com/wdas/partio (site: https://www.disneyanimation.com/open-source/partio/)
- Role: C++ library from Walt Disney Animation Studios, with Python bindings, that reads and writes particle files. `partconvert` changes the format and `partinfo` lists the contents.
- Category: A8. Physics and simulation
- Gap vs neighbours: `splishsplash` and `nvidia-warp` compute particles, but no catalogued tool converts particle caches between formats such as BGEO, PDB, PTC and PRT.
- Route: library-or-runtime
- Licence: BSD-3-Clause according to Homebrew; GitHub does not recognise the licence file, so read it first
- Version: 1.20.0, 2025-11-18 (date of the tagged commit)
- Stars: 503
- Last push: 2026-04-22
- Install: `brew install partio`
- Caveats: the last release is 13 months old, but there was a commit in April 2026. Useful only when a baked simulation moves between tools. Whether the Homebrew build includes the Python bindings is unverified.
- Found via: Homebrew formula list

## Seen but rejected
- oidn-webgpu — MIT port of Open Image Denoise to WebGPU; Open Image Denoise is already in the inbox, and MuTracer uses this port
- ScriptForge — MIT handwritten notebook pages with a seed; its command-line tool manages notes, and no headless export was seen
- Pixel Grove — CC0 animated pixel sprites drawn by JavaScript; one week old, with export through a web catalogue
- iso-topology — Apache-2.0 flat and isometric network diagrams; `d2`, `isometric-js` and LikeC4 (inbox) are close enough
- Dojo Video Engine — MIT scene to MP4 in the browser; ADR 0001 keeps composition in-house
- stuntcam — Apache-2.0 fake camera feed for the iOS Simulator; a testing tool, not capture
- devicehubctl, iosef, simfast and other simulator controllers — `baguette` covers simulator capture
- credentio — Google's C++ C2PA libraries; five weeks old, and `c2patool` and `c2pa-ts` cover the use
- C2PA and metadata removers (about 20) — they strip provenance, which is the opposite of the need
- web-splat — Gaussian splat renderer; `spark-splats` covers the use
- astc-encoder — texture compression; `ktx-software` covers the use
- Magics — ECMWF weather plotting; `mapnik` and `gdal` are enough without meteorological data
- slimdeer, caesium-clt, optimize-images — image compression; `oxipng`, `pngquant` and `libwebp` cover the use
- anicraft-cli — now in Homebrew at 0.3.0; AniCraft was rejected on 2026-12-25 as early alpha, and that was not rechecked
- MapLibre wrappers for React, Vue, Svelte, Angular and Flutter — bindings with no rendering route of their own
- MOSS-TTS, VieNeu-TTS, Genie-TTS — speech models; `kokoro-onnx` and `piper` cover the use, and model terms were not read
- Oak video editor, Clypra, WeftCut — editors with an interface; ADR 0002 excludes an editor

## Method notes
- Searches: 27 GitHub topic searches, 1 GitHub repository-metadata search and 4 Hacker News (Algolia) requests: 32 against a budget of about 40. Registry lookups and page reads are not counted.
- Topics with no useful result: `photosensitivity` returned nothing, and `audio-description` returned five small projects. `cairo` mostly returned the Starknet language, and `penplotter` returned one repository.
- The Homebrew list was filtered by keyword and compared with the catalogue and inbox. It shows formulae not seen before, not only those added this week.
- Seeds: none. The reverse-dependency and stargazer-overlap routes were skipped, because per-repository GitHub API endpoints are outside this session's repository scope. Changelog Nightly was not checked.
- Details come from project READMEs and documentation, npm, crates.io, Homebrew and git tags. GitHub release feeds returned nothing, so two release dates are commit dates and one is unverified.
- Nothing was installed or run. Capabilities are as stated by each project.
- Dedupe: names were compared with `catalog/tools`, `catalog/retired`, `catalog/LEADS.md`, `catalog/CANDIDATES.md` and every inbox digest on main. No discovery pull request was open.
