---
type: discovery-digest
run_date: 2026-12-22
iso_week: 2026-W52
topics: [raytracing, demoscene, computational-geometry, geometry-processing, particle-simulation, turtle-graphics, oscilloscope, charts, gcode, a11y, screenshots]
seeds: [typst, vtracer]
searches_used: 36
---
# Discovery leads — 2026-12-22

Summary line: 10 leads (0 in new categories).

Most leads this run came from checking established tools by name against the catalogue and inbox, with a few from a keyword search limited to repositories created after 2026-11-15. The eleven new topic searches returned almost nothing in scope. No lead is revisited.

## Leads

### Pretext (`pretext`) — strong candidate
- [x] triage: assess
  MIT, 1.0.0. Line breaks and widths per line for native browser canvas and SVG scenes; `canvaskit-skia` and `skia-canvas` wrap text only inside their own renderers.
- URL: https://github.com/chenglou/pretext (demos https://chenglou.me/pretext/)
- Role: JavaScript library that measures and lays out multi-line text without the DOM. `prepare(text, font)` segments the text and measures the segments once; `layout(prepared, width, lineHeight)` then returns the height and line count by arithmetic alone, and other calls return the lines themselves for drawing to Canvas, SVG or the DOM. Handles mixed scripts and emoji.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `opentype-js` and `harfbuzz` give glyphs and advances for one run of text, and `satori` and `plutobook` lay out whole HTML. Nothing in the catalogue gives line breaks for a paragraph at a given width to a `canvas-2d`, `skia-canvas` or `svg` scene, which is what a caption block or a text-fitting check needs for every frame.
- Route: library-or-runtime
- Licence: MIT per npm (GitHub reports no recognised licence file)
- Version: 1.0.0, 2026-10-14 (npm `@chenglou/pretext`)
- Stars: 51224
- Last push: 2026-11-25
- Install: `pnpm add @chenglou/pretext`
- Caveats: it needs Canvas 2D text measurement. Per the README, in Node or Bun `prepare()` throws unless a global `OffscreenCanvas` with a `measureText` is supplied first; whether `skia-canvas` can stand in for that was not tested. It gives no bidi visual order, and widths follow the browser that measured them, so line breaks can differ between engines. Far above the usual 3000-star range; kept because it is missing from the catalogue and inbox.
- Found via: by-name check against the catalogue and inbox

### searoute-py (`searoute`) — strong candidate
- [x] triage: defer
  Code is Apache-2.0, but the bundled lane network derives from Eurostat's EUPL-1.2 project and older data, with no licence stated for it. Revisit when the project states a licence for its network and port data.
- URL: https://github.com/genthalili/searoute-py
- Role: Python package that returns the shortest sea route between two coordinates as a GeoJSON LineString with its length, over a bundled network of shipping lanes. Passages such as Suez or Panama can be excluded, and a custom network or port list can be supplied.
- Category: A11. Maps and geodata
- Gap vs neighbours: `three-globe` and `flowmap-gl` draw arcs between two points, which cut across land. This gives a line that stays at sea for a shipping or supply-chain map, ready for `mapshaper`, `d3` or `maplibre-native`. The README says it was written for visualisation and is not for navigation.
- Route: library-or-runtime
- Licence: Apache-2.0
- Version: 1.7.1, 2026-12-21 (PyPI `searoute`)
- Stars: 171
- Last push: 2026-12-21
- Install: `uv pip install searoute` (Python ≥ 3.9)
- Caveats: routes follow a fixed lane network, so they look plausible and are not real vessel tracks. Whether the same inputs always give the same coordinates across the networkx and igraph backends is unverified.
- Found via: by-name check against the catalogue and inbox

### Art Institute of Chicago API (`artic-api`) — worth cataloguing
- [x] triage: assess
  Artwork data is CC0 except descriptions (CC BY 4.0), with a public-domain flag per artwork. Its IIIF links return a crop or chosen width, which the catalogued Met record does not offer. Live docs unreachable this run.
- URL: https://api.artic.edu/docs/
- Role: keyless JSON API for the Art Institute of Chicago's collection. Each artwork record carries `is_public_domain` and an `image_id`; the image is then fetched from the museum's IIIF server at a chosen size or crop.
- Category: A13. Reference data and asset sources
- Gap vs neighbours: `openverse-api` searches mixed sources, and the catalogue's Met Museum record covers one museum. This adds a second large collection with a per-record public-domain flag, and its IIIF URLs return a region or a set width directly, so a crop needs no download of the full image.
- Route: remote-api
- Licence: data is CC0 except the `description` field, which is CC BY 4.0 (from the API's own `info` block); images are usable when `is_public_domain` is true
- Version: API 1.17 (from the response; no release date)
- Stars: not applicable
- Last push: not applicable
- Install: none (`curl "https://api.artic.edu/api/v1/artworks/27992?fields=id,title,is_public_domain,image_id"`)
- Caveats: checked this run: that call returned `is_public_domain: true`, and `https://www.artic.edu/iiif/2/<image_id>/full/843,/0/default.jpg` returned a JPEG. Rate limits and the largest image size allowed were not read (unverified). Keep the record JSON with each downloaded image.
- Found via: by-name check against the catalogue and inbox

### rocketbox-threejs (`rocketbox-threejs`) — worth cataloguing
- [x] triage: assess
  MIT, 0.3.0; avatars are Microsoft Rocketbox, also MIT. 115 clothed, rigged people with face shapes and clips; `three-vrm` ships no avatars and `mannequin-js` is a dummy.
- URL: https://github.com/ch-bas/rocketbox-threejs (demo https://ch-bas.github.io/rocketbox-threejs/)
- Role: the 115 rigged human avatars of Microsoft Rocketbox, converted from FBX to `.glb` at four detail levels (about 0.5 to 3 MB each), with face blendshapes and visemes, 25 shared animation clips, and a small loader for three.js. The files are released as zips with an `index.json` of sizes and sha256 sums.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `three-vrm` loads VRM avatars but ships none, `mannequin-js` is a jointed dummy, and `mpfb` builds humans inside Blender. This is a ready set of clothed, rigged adults and children under MIT that loads with the stock `GLTFLoader` in `three-js` or `react-three-fiber`, with clips that `bvh-mocap` does not need to supply.
- Route: library-or-runtime
- Licence: MIT for the loader; the avatars are Microsoft Rocketbox, also MIT (the zips carry `LICENSE-ROCKETBOX.md`)
- Version: 0.2.1, 2026-12-21 (npm `rocketbox-threejs`)
- Stars: 138
- Last push: 2026-12-21
- Install: `pnpm add rocketbox-threejs three`, plus the avatar zips from the releases page
- Caveats: the repository is ten days old (created 2026-12-12) with one author. The files use `EXT_meshopt_compression` and WebP textures, so the loader needs three's meshopt decoder. The upstream Microsoft repository is archived. Clips were not played this run.
- Found via: keyword search "glTF" limited to repositories created after 2026-11-15

### open-diagram (`open-diagram`) — worth cataloguing
- [x] triage: defer
  MIT, 0.6.2; bundled cloud icons have their own terms. Names overlaps and crossed boxes, but `reladraw` already reports both and has evidence and a guide. Revisit when a diagram must be built from JSON or Mermaid and fail on layout faults.
- URL: https://github.com/lukendeasy/open-diagram (site https://open-diagram.dev)
- Role: Python package and CLI for architecture diagrams made of panels, tiles, lines and groups. It measures each label from the font file, places the blocks, and fails the build by name when two panels collide or a line runs through a panel. Writes SVG always, and PNG when a Chromium browser is present. Also reads JSON and Mermaid, and has a Rust CLI said to give the same bytes.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `d2`, `graphviz`, `mermaid-cli` and `pikchr` place boxes and return whatever fits; none reports that a label overflows or a connector crosses a box. That check is a measured result an agent can act on before a frame is rendered.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 0.6.2, 2026-11-25 (PyPI `open-diagram`)
- Stars: 489
- Last push: 2026-12-20
- Install: `uv pip install open-diagram` (Python ≥ 3.10; depends on fontTools and the MCP toolkit)
- Caveats: five weeks old (created 2026-11-18) with a fast-rising star count. The byte-for-byte claim between the Python and Rust builds is the README's and was not run. The house style is dense software diagrams, which may not suit a motion piece without restyling.
- Found via: keyword search "svg" limited to repositories created after 2026-11-15

### Rasterio (`rasterio`) — worth cataloguing
- [x] triage: assess
  BSD-3-Clause, 1.5.2, arm64 wheels for macOS 15 or later. Reads GeoTIFF heightmaps and imagery straight into numpy; `gdal` and `elevation-eio` work file to file.
- URL: https://github.com/rasterio/rasterio (docs https://rasterio.readthedocs.io)
- Role: Python library that reads and writes geospatial rasters (GeoTIFF and the other GDAL formats) as numpy arrays, with windowed reads, reprojection, masking by a shape and resampling. Ships the `rio` command.
- Category: A11. Maps and geodata
- Gap vs neighbours: `gdal` does this from the shell, file to file, and `elevation-eio` fetches elevation tiles. Rasterio puts the pixels in a numpy array, so a heightmap or a satellite band goes straight into `pyvista`, `trimesh` or a frame loop without an intermediate file.
- Route: library-or-runtime
- Licence: BSD-3-Clause
- Version: 1.5.2, 2026-09-30 (PyPI)
- Stars: 2608
- Last push: 2026-12-14
- Install: `uv pip install rasterio` (Python ≥ 3.12; an arm64 macOS wheel is published)
- Caveats: the wheel bundles its own GDAL, which can differ from a Homebrew `gdal` on the same machine; resampled values depend on that version.
- Found via: by-name check against the catalogue and inbox

### PyElastica (`pyelastica`) — niche-keep-in-mind
- [x] triage: defer
  MIT, 1.0.0. Simulates flexible rods, which no catalogued tool covers, but no VCR job needs rope or cable physics yet. Revisit when the roadmap names a rope, cable or filament scene.
- URL: https://github.com/GazzolaLab/PyElastica (site https://www.cosseratrods.org)
- Role: Python simulator for slender flexible rods (Cosserat rod theory): bending, twisting, stretching, contact and muscle-like forcing, stepped at a fixed timestep with positions collected per step.
- Category: A8. Physics and simulation
- Gap vs neighbours: `pymunk`, `rapier` and `jolt-physics-js` are rigid-body engines, and `splishsplash` and `phiflow` are fluids. Ropes, cables, tentacles and filaments have no tool in the catalogue. The baked centre lines can be drawn as tubes in `pyvista` or strokes in `drawsvg`.
- Route: library-or-runtime
- Licence: MIT
- Version: 1.0.0, 2026-06-22 (PyPI)
- Stars: 370
- Last push: 2026-12-18
- Install: `uv pip install pyelastica` (Python ≥ 3.10 per PyPI; the README says 3.11+)
- Caveats: a research code: timesteps must be small for stability and pure-Python runs are slow for many rods. It is not a cloth or volume solver. Repeatability across machines was not checked.
- Found via: by-name check against the catalogue and inbox

### Valhalla, Python bindings (`valhalla`) — niche-keep-in-mind
- [x] triage: defer
  MIT, 3.9.3. Computes street routes, but `osmnx` already does so without building a routing graph first. Revisit when the roadmap names isochrones or matching GPS traces to roads.
- URL: https://github.com/valhalla/valhalla (bindings in `src/bindings/python`)
- Role: open-source routing engine for OpenStreetMap data. Given a local graph built from an OSM extract, it returns road, cycling or walking routes, isochrones and map-matched GPS traces. The `pyvalhalla` wheel includes the Python API and the executables that build the graph.
- Category: A11. Maps and geodata
- Gap vs neighbours: `osm-static-maps` and `maplibre-native` draw a route they are given; nothing in the catalogue computes one. This yields real street geometry for a route animation with no remote service.
- Route: library-or-runtime
- Licence: MIT per PyPI (GitHub reports no single recognised licence)
- Version: 3.9.3, 2026-11-17 (PyPI `pyvalhalla`)
- Stars: 6588
- Last push: 2026-12-21
- Install: `uv pip install pyvalhalla` (Python ≥ 3.12 for the binary wheel; macOS arm64 is published)
- Caveats: a graph must be built from an OSM extract before any route can be asked for, which takes time and disk space even for one city; that step was not run. Routes change when the OSM extract changes, so pin the extract. OSM data is ODbL and needs attribution. Above the usual star range.
- Found via: by-name check against the catalogue and inbox

### wgpu-shadertoy (`wgpu-shadertoy`) — niche-keep-in-mind
- [x] triage: defer
  BSD-2-Clause, but the last PyPI release, 0.2.0, dates from 2025-06-08. `glslviewer` and `webgl` already render shaders by time. Revisit when a release after 0.2.0 reaches PyPI.
- URL: https://github.com/pygfx/shadertoy
- Role: Python package that runs Shadertoy-format fragment shaders (GLSL pasted as is, or WGSL) on wgpu. With `offscreen=True`, `snapshot(time_float=…, frame=…)` returns one frame for a chosen time; up to four texture channels are supported. Has a CLI.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `glslviewer` exports a sequence from a GLSL file with its own uniform names. This accepts Shadertoy's `mainImage` and `iTime` conventions unchanged and is addressed by time from Python, next to `pygfx` from the same organisation.
- Route: library-or-runtime
- Licence: BSD-2-Clause
- Version: 0.2.0, 2025-06-08 (PyPI)
- Stars: 43
- Last push: 2026-12-04
- Install: `uv pip install wgpu-shadertoy` (Python ≥ 3.9)
- Caveats: the PyPI release is 18 months old, outside the 12-month window, though the repository had commits this month. Below the 50-star floor. `iChannelTime` is listed as not yet supported, and how far multi-pass buffers are supported was not read. GPU output can differ between machines. Shaders copied from Shadertoy carry their own licences.
- Found via: by-name check against the catalogue and inbox

### macosrec (`macosrec`) — niche-keep-in-mind
- [x] triage: retire
  GPL-3.0. Records a macOS window in real time and needs a display and screen-recording permission, so it has no headless route and its frames are not repeatable.
- URL: https://github.com/xenodium/macosrec
- Role: macOS command-line tool that lists windows with their numbers, takes a screenshot of one window, or records one window to `.mov` or `.gif` (`--record <n> --mov`, then `--save` from another call).
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `baguette` captures the iOS Simulator, `scrcpy` an Android device and `playwright` a browser page. A native macOS application window has no capture tool in the catalogue.
- Route: native-cli-or-scripting
- Licence: GPL-3.0 (flag: GPL)
- Version: 0.8.1 (git tag; release date unverified)
- Stars: 152
- Last push: 2025-12-31
- Install: `brew tap xenodium/macosrec && brew install macosrec`
- Caveats: the last push is just under twelve months ago. Recording runs in real time and needs the screen-recording permission, so it cannot run on a headless machine and frames are not repeatable. Frame rate and size options were not found in the README.
- Found via: by-name check against the catalogue and inbox

## Seen but rejected
- Supergif (Show HN this week, 180 points) — GIF encoder in Rust claiming 26–32% smaller files; four days old and no licence file reported. Revisit if it gains a licence; `gifski` and `gifsicle` cover the job today
- Subtle (0xpratzyy/subtle) — local animated captions CLI and agent skill; no recognised licence, five weeks old
- Rustorizer — MIT raster-to-SVG tracer; v0.0.1, three weeks old; `vtracer`, `potrace` and `autotrace` cover it
- sparrow (JeroenGar/sparrow) — MIT 2D irregular nesting solver in Rust; a time-limited optimiser run from a cargo checkout, with no use in production found beyond packing shapes
- GNU Rocket (rocket/rocket) — demoscene sync tracker; an interactive editor with a client library, and `theatre-js` covers saved keyframes
- animated-sog — a file format for animated Gaussian splat clips; a specification with one encoder, too early
- mesh-repair-mcp — STL check and repair over MCP; three weeks old, and `trimesh` and `manifold` cover repair
- sculta (wrong-nebula/sculta) and sculta-rattle — a three-week-old "alternative to headless Blender" showing 35,000 stars; the star count is not credible and it was not opened
- PolyFEM, IPC Toolkit — finite-element and contact libraries; the PolyFEM Python package on PyPI dates from 2019, and IPC Toolkit is a building block, not a simulator
- geojson-vt, supercluster — tile slicing and point clustering in the browser; `tippecanoe` covers offline tiling
- mutagen — GPL-2.0 audio tag library; `exiftool` and `mediainfo` cover reading tags
- svg-term-cli, tex-linebreak — last push 2024 for the first; no licence on the second
- NASA Image and Video Library API — keyless and it answered a search this run, but media rights vary per item with no licence field in the part of the response read; left for a later run to check properly
- lagrange, libigl bindings, Easy3D, DGtal, iOverlay, martinez, rbush, flatbush — geometry libraries that overlap `trimesh`, `open3d`, `manifold` and `clipper2`
- three-gpu-pathtracer, LuxCore, tinybvh, c-ray — path tracers and BVH libraries; `mitsuba-3`, `pov-ray` and `blender-background` cover offline rendering, and three-gpu-pathtracer's React wrapper is already retired
- pa11y-ci, sa11y, a11y-dialog and the other `a11y` results — web-page accessibility checkers and UI components, not video
- scope-tui, bytebeat-composer — real-time terminal or browser tools with no offline render
- mozjpeg, librsvg, scour, soundtouch, timidity, colorthief, video2x, pyrender, decord — missing from the catalogue by name, but each is covered by a catalogued tool (`sharp`, `resvg`, `svgo`, `rubber-band`, `fluidsynth`, `imagemagick`, `real-esrgan`, `pygfx`, `node-av`) or is unmaintained
- typst-as-lib, plakat and other reverse dependencies of `typst` and `vtracer` on crates.io — wrappers; kuva and mathlikeanim-rs are already in the inbox
- Many repositories created 2026-12-13 to 2026-12-17 and named after commercial products (Red Giant, RealFlow, Toon Boom, Avid, EmberGen and similar, all "Rust", about 190–400 stars each) — these look like spam or malware lures and were not opened, as on 2026-12-21

## Method notes
- Searches: 11 GitHub topic searches (stars 50–3000, pushed after 2026-09-22), 16 keyword searches limited to repositories created after 2026-11-15, 4 repository-metadata searches, 2 Hacker News (Algolia) queries, 2 crates.io reverse-dependency lookups and 1 live API check: 36 against a budget of about 40. Registry lookups (PyPI, npm), raw README fetches and `git ls-remote` for tags are not counted.
- The topic route is close to exhausted: 589 topics had been used before this run, and the eleven new ones gave no lead. `particle-simulation` and `turtle-graphics` returned two and one repositories. Seven of ten leads came from the by-name check.
- Seeds: reverse dependencies of `typst` and `vtracer` on crates.io only. Stargazer overlap was skipped, since per-repository GitHub endpoints are refused outside this session's repository scope.
- Homebrew new formulae and Changelog Nightly were not checked.
- Show HN for the past eight days (47 posts above 15 points) gave one item in scope, Supergif; TabRetake is already in the inbox.
- Unverified: release dates for macosrec (git tag only); the Art Institute API's rate limits; Pretext under Node with a substitute canvas; licences that GitHub reports as unrecognised (Pretext, Valhalla) are taken from the package registry.
- Star counts for open-diagram and rocketbox-threejs rose quickly for their age; they are reported as GitHub gives them.
- Dedupe: every lead name was searched case-insensitively across `catalog/tools`, `catalog/retired` and all 48 inbox digests. No `discovery/` pull request was open at the start of the run. The branch `discovery/2026-W52` already exists from yesterday's merged run, so this run uses `discovery/2026-W52-20261222`.
- `routines/SCOUT.md` on main includes a "Merge it" step; this run's prompt said never to merge, so the pull request is left open.
