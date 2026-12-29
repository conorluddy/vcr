---
type: discovery-digest
run_date: 2026-12-29
iso_week: 2026-W53
topics: [epilepsy, audio-description-generator, accessibility-testing, photogrammetry, exif, provenance, vector-tiles, openstreetmap, fluid-simulation, soft-body, particles, webgpu, app-store-screenshots, device-mockup, colorimetry, harfbuzz, knitting, plotting-library, ios-automation, presentation-as-code, map-styles, pixel-sorting, graph-visualization, csg, bezier-curve, animated-svg, audio-effects, vst3, color-picker, slides, gpx-viewer, webassembly-video, libav, cgal, motion-capture, saliency, overture-maps, sequence-diagram, infographic, icc]
seeds: []
searches_used: 46
---
# Discovery leads — 2026-12-29

Summary line: 8 leads (0 in new categories).

One lead is in the maps gap area (overturemaps), two are effects libraries that can be seeked (00GameDevs VFX, NixieFX), and one is in the capture gap area (Peekaboo). The accessibility and provenance searches gave no lead. No lead is revisited.

## Leads

### overturemaps (`overturemaps`) — strong candidate
- [x] triage: assess
  MIT, 2.2.0. Fetches buildings, roads, places or boundaries for one area as GeoJSON, which the catalogued map renderers need as input. Data releases stay public for 60 days at most, so the file must be kept.
- URL: https://github.com/OvertureMaps/overturemaps-py (data docs: https://docs.overturemaps.org)
- Role: the Overture Maps Foundation's own command for downloading open map data (buildings, roads, places, boundaries) for one area. `overturemaps download --bbox=<west,south,east,north> -f geojson --type=building -o boston.geojson` writes a file, and `--within <division id>` clips to a town or region boundary.
- Category: A11. Maps and geodata
- Gap vs neighbours: `mapshaper`, `gdal`, `tippecanoe` and `deck-gl` all need a data file first. This fetches one for a named area, without a full OpenStreetMap extract, and its GeoJSON output feeds them.
- Route: native-cli-or-scripting
- Licence: MIT for the tool. The data has its own terms (flag): the base, buildings and divisions themes are ODbL, and some sources are CDLA Permissive 2.0, so attribution is needed.
- Version: 2.2.0, 2026-12-18 (PyPI)
- Stars: 287
- Last push: 2026-12-22
- Install: `brew install overturemaps` or `uvx overturemaps`
- Caveats: needs the network, and the default is the latest Overture release, so a repeated download can differ. Set `--release` and keep the downloaded file with the scene. How long old releases stay available is unverified.
- Found via: Homebrew formula list and GitHub topic `overture-maps`

### iccDEV (`iccdev`) — strong candidate
- [x] triage: assess
  BSD-3-Clause, 2.4.2.6. Checks profiles against the ICC specification and embeds them in stills; no catalogued card covers that check. Its `.cube` output is unusable in this release: the source writes the table in the wrong order.
- URL: https://github.com/InternationalColorConsortium/iccDEV
- Role: the International Color Consortium's own command-line tools for ICC colour profiles. They validate a profile (`iccDumpProfile -v`), read or replace the profile embedded in a PNG or JPEG (`iccPngDump`, `iccJpegDump`), apply profiles to TIFF images, and turn a chain of profiles into a `.cube` LUT (`iccApplyToLink`).
- Category: A6. Image processing and colour
- Gap vs neighbours: `opencolorio` works from OCIO configs, and `colour-science` and `color-js` convert colour values. `imagemagick` can apply a profile but does not validate one. This checks that a still carries the right, valid profile and makes a LUT for `ffmpeg` from profiles.
- Route: native-cli-or-scripting
- Licence: BSD-3-Clause
- Version: 2.4.2.6, 2026-11-16 (date of the tagged commit; Homebrew has the same version)
- Stars: 195
- Last push: 2026-12-28
- Install: `brew install iccdev`
- Caveats: profiles are applied to TIFF only, so PNG frames need converting first. The npm and PyPI packages are older (2.3.x), and release binaries are attached to a rolling latest build, so pin the Homebrew version. Whether FFmpeg reads the `.cube` output unchanged was not tested (unverified).
- Found via: GitHub topics `colorimetry` and `icc`

### 00GameDevs VFX Library (`gamedevs-vfx`) — worth cataloguing
- [x] triage: assess
  MIT, 1.0.0. 107 finished Three.js effects driven by `update(dt)`; `three-quarks` needs each effect designed. Only 30 declare `seek`, so fixed-step replay needs testing first.
- URL: https://github.com/00vchannel/00GameDevs-VFX-Library (gallery: https://00gamedevs.com/en/)
- Role: 107 ready-made 3D effects for Three.js (fire, smoke, explosions, beams, fireworks, vortices), written as code with no texture or model files. A small command copies one effect into a project.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `three-quarks` is an engine for building particle effects, and `postprocessing` works on the finished image. This supplies finished effects. The README lists `update(dt)`, `seek()` and `reset()` on each effect and says none starts its own animation loop, which suits frame-by-frame rendering.
- Route: library-or-runtime
- Licence: MIT for the published modules; the website, its brand and its images are excluded (NOTICE.md)
- Version: 1.0.0, 2026-12-21 (date of the tagged commit)
- Stars: 248
- Last push: 2026-12-26
- Install: `npm i github:00vchannel/00GameDevs-VFX-Library` (not found on npm; needs Three.js 0.186 or later)
- Caveats: about two months old. The shared runtime picks a new random seed with `Math.random` for some effects (`billowing-airburst` is one), so those differ between runs; whether a caller can fix that seed was not found. Repeatable output and accurate seeking were not tested for any effect (unverified). The style is fantasy games, so many effects will not suit a brief.
- Found via: GitHub topic `particles`

### NixieFX (`nixiefx`) — worth cataloguing
- [x] triage: defer
  MIT, 0.1.26, 55 stars. Seeded and seekable, but its peer range stops below three 0.186, which VCR uses, and effects are tuned by eye in a web editor. `three-quarks` covers Three.js. Revisit when its peer range accepts three 0.186.
- URL: https://github.com/azakhary/nixie-fx (site: https://nixiefx.com)
- Role: a particle-effect runtime with one simulation and two renderers, PixiJS and Three.js. `createEffect(effect, { seed: 42 })` starts an effect, and effect instances have a `seek(timeSeconds)` method.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `three-quarks` covers Three.js only. No catalogued tool plays the same particle effect file in both `pixijs` and `three-js`.
- Route: library-or-runtime (with a CLI that creates, validates and exports effects)
- Licence: MIT for the runtime. Whether the web editor is open source is unverified.
- Version: 0.1.26, 2026-12-24 (npm)
- Stars: 55
- Last push: 2026-12-24
- Install: `pnpm add nixie-fx three` or `pnpm add nixie-fx pixi.js`
- Caveats: about four months old and pre-1.0. The README calls the CPU simulation deterministic; not tested here (unverified). Seeking clears trail history, so a trail on a moving object must be replayed from time zero. The optional GPU simulation is a separate path and should be avoided until checked. Assess it with 00GameDevs VFX, because both fill the same need.
- Found via: GitHub topic `particles`

### JSCAD (`jscad`) — worth cataloguing
- [x] triage: defer
  MIT, modeling 2.13.0. `occt-wasm` and `manifold` already build solids in Node and `openscad` has a parametric CLI. No glTF writer among its serializers. Revisit when it ships glTF output or a brief supplies JSCAD designs.
- URL: https://github.com/jscad/OpenJSCAD.org (site: https://openjscad.xyz)
- Role: parametric 2D and 3D solid modelling in JavaScript. `jscad mydesign.js --width 20 -o out.stl` runs a design file with parameters and writes the model.
- Category: A7. Native applications and procedural tools
- Gap vs neighbours: `openscad` has its own language, `build123d` is Python, and `occt-wasm` is a lower-level CAD kernel. `makerjs` is JavaScript but 2D only. JSCAD builds 3D shapes in the language VCR scenes already use.
- Route: library-or-runtime (with a CLI)
- Licence: MIT
- Version: `@jscad/modeling` 2.13.0 and `@jscad/cli` 2.3.8, both 2026-02-22 (npm)
- Stars: 3,304
- Last push: 2026-12-27
- Install: `pnpm add @jscad/modeling`, or `npm install -g @jscad/cli` for the command
- Caveats: the last release is ten months old. Shapes are meshes, not exact CAD surfaces, so curves need a segment count. The CLI documentation shows STL and AMF output, and glTF output was not seen, so a Three.js scene needs a conversion step (unverified).
- Found via: GitHub topic `csg`

### IFClite (`ifc-lite`) — niche-keep-in-mind
- [x] triage: defer
  MPL-2.0, CLI 0.58.0. Exports IFC building models to GLB from one command, but no VCR job uses IFC input. Revisit when the roadmap or a brief names an architecture model.
- URL: https://github.com/LTplus-AG/ifc-lite (docs: https://ifclite.dev/docs/)
- Role: reads building models in the IFC format and exports them. `ifc-lite export model.ifc --format glb --out model.glb` makes a file that a 3D scene can load; OBJ and USD are also listed.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `gltf-transform`, `trimesh` and `blender-background` have no built-in IFC import. IfcOpenShell was passed over in an earlier digest as engineering interchange; this is an npm command whose GLB can name each building element, so a scene can animate walls or floors separately.
- Route: native-cli-or-scripting
- Licence: MPL-2.0 (changes to its own files must stay under MPL)
- Version: `@ifc-lite/cli` 0.58.0, 2026-12-26 (npm)
- Stars: 558
- Last push: 2026-12-29
- Install: `npm install -g @ifc-lite/cli` (Node 22 or later)
- Caveats: useful only for architecture or construction briefs. It is pre-1.0 and releases often, so pin the version. How well materials and colours survive the GLB export was not checked (unverified).
- Found via: GitHub topic `webgpu`

### AniDiagram (`anidiagram`) — niche-keep-in-mind
- [x] triage: defer
  MIT, 0.2.0, 61 stars, installed from a clone. No seek route is documented, and the HTML output loads GSAP, which is retired. `d2` with a scene covers the job. Revisit when a PyPI release or a frame-at-time export ships.
- URL: https://github.com/coolbat/anidiagram (gallery: https://coolbat.github.io/anidiagram/gallery/)
- Role: turns a JSON plan of a software architecture into an animated diagram, with data moving along the links. It lists SVG, HTML, PNG, GIF, MP4 and Lottie output, and a quality report that flags overlaps and label collisions.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `d2`, `mermaid-cli`, `graphviz` and `penrose` are used for still diagrams here. This produces the animated version from one source file.
- Route: native-cli-or-scripting
- Licence: MIT. Its HTML output uses GSAP, which VCR has retired (flag). The default exporter for PNG, GIF, MP4 and Lottie is a separate Python renderer; `--export-renderer browser` records the GSAP page instead.
- Version: 0.2.0, 2026-07-29 (date of the tagged commit)
- Stars: 61
- Last push: 2026-10-14
- Install: from a clone, `python3 -m pip install -e ".[raster]"` (no PyPI or Homebrew route given)
- Caveats: use the default Python renderer to stay clear of GSAP; how its motion compares with the browser version was not checked (unverified). No frame-by-frame seek command was seen.
- Found via: GitHub topic `animated-svg`

### Peekaboo (`peekaboo`) — niche-keep-in-mind
- [x] triage: defer
  MIT, 4.11.1. Needs macOS 15, a logged-in desktop and Screen Recording permission; live capture samples at 15 fps at most, so it suits stills only. Revisit when the roadmap names a native Mac app capture job.
- URL: https://github.com/openclaw/Peekaboo (site: https://peekaboo.sh)
- Role: macOS command for capturing a chosen app window or screen region and for clicking and typing in native apps. `peekaboo capture video` takes an existing video and returns selected frames, a contact sheet and a JSON summary.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `playwright` captures web pages, `baguette` the iOS Simulator and `scrcpy` Android. None can operate a native Mac app and capture its window. `claude-real-video` already picks key frames from a video.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 4.11.1, 2026-12-23 (date of the tagged commit)
- Stars: 5,694
- Last push: 2026-12-25
- Install: `brew install peekaboo`
- Caveats: needs macOS 15, a logged-in display, and the Screen Recording permission, plus Accessibility to click and type. Live capture samples at no more than 15 frames a second, so use it for stills of an app, not footage. It controls the real desktop. Two earlier macOS window recorders were deferred for having no headless route, and the same limit applies here. Its built-in agent needs a model provider, but capture does not.
- Found via: Homebrew formula list

## Seen but rejected
- crater — MIT mesh Booleans in Rust and WASM; first published a week ago, and `manifold` covers the use
- openclare — GPL-3.0 quad remesher; in beta, and its macOS builds have not been run in Blender by the author
- svg-sequence-diagram — LGPL sequence diagrams from text; last npm release 2023-03, and `mermaid-cli` and `d2` cover the use
- msc-generator — AGPL signalling charts; `mermaid-cli` and `d2` cover the use
- luxpy — GPL-3.0 lighting and colour science; `colour-science` covers the use
- pyrosm — reads OpenStreetMap files into Python; osmium (inbox) covers this step
- Parcels — particle tracking in ocean currents; needs ocean-model data that no VCR job uses
- pose2sim — markerless motion capture; made for biomechanics with several calibrated cameras
- BYOMocap, AnyMove — motion capture from generated video; weeks old, and model-weight terms were not read
- light-ocr — text recognition for Node; no rendering use, and the `ocr` topic was covered earlier
- mcp-server-chart — AntV charts through an agent server; its rendering route was not checked, and `vl-convert` and `d3` cover charts
- ButterKit, Shotluma — App Store screenshot tools built around an editor; ADR 0002 excludes an editor
- netpbm, hqx — old image utilities; `imagemagick` covers the first, and hqx has had no recent release
- live-photo-conv — splits phone live photos; no VCR job needs it
- Reevee — Metal renderer for Blender from Show HN; new, and `blender-background` already has two renderers
- VideoShell — terminal session to MP4 from Show HN; `vhs` and `agg` cover the use
- Repositories that present commercial products as free Windows downloads (Embergen, RealityCapture, Red Giant and others) — unofficial copies under unrelated accounts, possibly malicious; do not install

## Method notes
- Searches: 40 GitHub topic searches, 1 GitHub repository-metadata search and 5 Hacker News (Algolia) requests, one of which returned unreadable data: 46 against a budget of about 40. Registry lookups and page reads are not counted.
- Topics with no result: `epilepsy`, `audio-description-generator`, `presentation-as-code`, `map-styles`, `gpx-viewer` and `webassembly-video`. `provenance` mostly returned audit tools for AI agents, and `saliency` returned nothing on viewer attention.
- The Homebrew list was filtered by keyword and compared with the catalogue and inbox. It shows formulae not seen before, not only those added this week.
- Seeds: none. The reverse-dependency and stargazer-overlap routes were skipped, because per-repository GitHub API endpoints are outside this session's repository scope. Changelog Nightly was not checked.
- Details come from project READMEs, documentation and source, npm, PyPI, crates.io, Homebrew and git tags. Four release dates are the dates of tagged commits.
- Nothing was installed or run. Capabilities are as stated by each project.
- Dedupe: names were compared with `catalog/tools`, `catalog/retired`, `catalog/LEADS.md`, `catalog/CANDIDATES.md` and every inbox digest on main. No discovery pull request was open.
