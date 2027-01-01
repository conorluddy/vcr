---
type: discovery-digest
run_date: 2027-01-01
iso_week: 2026-W53
topics: [color-blind, seizure, subtitles-generator, dfxp, watermark-image, gainmap, choropleth, terrain-rendering, cartogram, voxel, cloth, position-based-dynamics, n-body, lightning, screenshot-tool, demo-video, wgsl, shadertoy, parametric-design, text-layout, image-metadata, jpeg-xl, map-rendering, sdf-rendering, particle-system, volumetric-rendering, mesh-deformation, music-synthesis, glyphs, text-rendering, line-art, stippling, video-compositing, chromakey, timelapse, frame-interpolation]
seeds: []
searches_used: 62
---
# Discovery leads — 2027-01-01

Summary line: 5 leads (0 in new categories).

Marbler makes seeded ink-marbling patterns as SVG, VoxCity builds voxel models of real places, SnapshotPreviews renders Xcode previews to PNG, Swirly draws marble diagrams and MMS Player animates a signing avatar. VoxCity and MMS Player carry licence flags to settle first. No lead is revisited.

## Leads

### Marbler (`paper-marbling`) — worth cataloguing
- [x] triage: defer
  Apache-2.0, part derived from `pst-marble` (LPPL 1.3c). Seeded SVG marbling with no catalogued neighbour, but first committed 2026-11-01, no stars, and no tag or package to pin. Revisit when a tagged release or an npm package ships.
- URL: https://github.com/funkhouserw/paper-marbling (demo: https://marbler.corporateshill.com)
- Role: simulates ink marbling (drops, rakes, combs, stylus, vortex) from short JavaScript scripts and exports SVG or PNG, with seamless repeats.
- Category: A1. Creative coding and 2D
- Gap vs neighbours: `p5-brush` adds drawn media and `halftone-converter` treats a finished still. Neither simulates marbling. The ink here is vector outlines that deform step by step, so a pattern forming could be a shot as well as a texture.
- Route: library-or-runtime
- Licence: Apache-2.0. Part of the engine derives from `pst-marble` (LPPL 1.3c), and the NOTICE file sets conditions on reusing that code (flag)
- Version: 1.0.0 in `package.json`, marked private; no tags and not published as a package, release date unverified
- Stars: 0
- Last push: 2026-12-28
- Install: clone it, then import `engine.js`; its header says "no DOM, usable from the browser or Node". The editor needs its own build.
- Caveats: zero stars and under two months old, so upkeep is unknown. The engine has a `step()` method with a default `dt` of 1/30 s, a seed and `toSVG()`; the project's own `scripts/golden.mjs` uses them in Node with resvg. Stepping forward is supported; seeking backward means replaying. An unset script seed picks a random one. The Marangoni Fluid simulator uses WebGL2. Scripts run as real JavaScript, so use only trusted ones. Repeatable output was not tested (unverified).
- Found via: Show HN

### VoxCity (`voxcity`) — worth cataloguing
- [x] triage: assess
  MIT, 1.9.0 on PyPI, with a CLI. Builds one voxel model of a real place and exports OBJ or `.vox`; `overturemaps`, `osmnx` and `elevation-eio` supply only the data. Default terrain is often non-commercial, so the source must be set.
- URL: https://github.com/kunifujiwara/VoxCity
- Role: Python library that turns a latitude and longitude rectangle into one voxel model of buildings, trees, land cover and terrain, and exports OBJ, MagicaVoxel `.vox` or GeoTIFF.
- Category: A11. Maps and geodata
- Gap vs neighbours: `overturemaps` and `osmnx` fetch map features and `elevation-eio` fetches terrain, but each leaves the 3D model to you. This joins them, and its files can go to `vengi` or `blender-background`.
- Route: library-or-runtime
- Licence: MIT for code. Each data source has its own terms. FABDEM, which the README lists as CC BY-NC-SA 4.0 (non-commercial), is the default terrain source in the automatic-selection code for most places outside Japan and the US, so set `dem_source` yourself for commercial work (flag)
- Version: 1.9.0, 2026-10-31 (PyPI)
- Stars: 663
- Last push: 2026-11-26
- Install: `uv pip install voxcity` (Python 3.10 to 3.13); macOS arm64 install unverified
- Caveats: it downloads live data, so keep the generated model with the project instead of regenerating it. The dependency list is long and includes Earth Engine and Jupyter packages, though the README says an Earth Engine account is optional. It makes geometry and does not animate. Building heights vary in quality by region.
- Found via: GitHub topic `voxel`

### SnapshotPreviews (`snapshot-previews`) — worth cataloguing
- [x] triage: assess
  MIT, 0.20.0. `xcodebuild test` writes every Xcode preview to PNG with no navigation; `baguette` and `axe-simulator` capture a running app instead. Needs the app source and Xcode.
- URL: https://github.com/getsentry/SnapshotPreviews
- Role: renders every SwiftUI or UIKit Xcode preview in an app to a PNG with a JSON sidecar, through `xcodebuild test`.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `baguette` drives a whole app in an iOS Simulator. This captures single views and states without navigating to them, as stills for `frames-cli` or `open-assets`.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 0.20.0, 2026-10-08 (date of the tagged commit)
- Stars: 634
- Last push: 2026-12-03
- Install: add the Swift package to an Xcode project and link the test target to `SnapshottingTests`; set `TEST_RUNNER_SNAPSHOTS_EXPORT_DIR` to choose the output folder
- Caveats: needs the app's source, Xcode and a small test class, so it does not work on a finished app. Stills only. Output depends on the simulator and OS version. The export is designed for Sentry's service, but the README says any visual diffing service can use the files. Repeatable pixels were not tested (unverified).
- Found via: GitHub search for "map animation" (an unrelated match)

### Swirly (`swirly`) — niche-keep-in-mind
- [x] triage: assess
  MIT, 0.22.0 on npm. One command turns a text spec into a marble diagram as SVG; `d2`, `mermaid-cli` and `railroad-diagrams` have no event-stream form.
- URL: https://github.com/timdp/swirly
- Role: turns a text description of event streams into a marble diagram, as SVG or PNG. `swirly diagram.txt diagram.svg`
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `mermaid-cli`, `d2` and `railroad-diagrams` cover other diagram types. This draws values over time on parallel tracks, the usual picture for explaining RxJS-style operators.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 0.22.0, 2026-11-19 (npm)
- Stars: 126
- Last push: 2026-11-19
- Install: `pnpm add -g swirly`; needs Node 22 or later
- Caveats: one narrow subject. It draws stills, so motion would mean animating the SVG elsewhere. PNG goes through a separate rasteriser; prefer SVG with `resvg`. Repeatable output was not tested (unverified).
- Found via: GitHub search for "marbling"

### MMS Player (`mms-player`) — niche-keep-in-mind
- [x] triage: defer
  GPL-3.0 code, but the sign dictionary it needs is a separate download with no stated licence, and the README calls it a research prototype not ready for quality-approved signing. Revisit when the dictionary carries a free licence.
- URL: https://github.com/DFKI-SignLanguage/MMS-Player
- Role: reads a table of signs with timing and inflection, and drives a 3D avatar in headless Blender to make MP4, FBX, BVH or JSON animation data.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `caption-checker` and `ttconv` handle written captions. Nothing in the catalogue produces signing. The BVH output could also feed `bvh-mocap`.
- Route: native-cli-or-scripting
- Licence: GPL-3.0 (flag). The dictionary of signs is a separate download; its terms are unverified
- Version: 0.5.1, 2026-10-14 (date of the tagged commit)
- Stars: 26
- Last push: 2026-12-08
- Install: clone it, install Blender 4.2.23 LTS and download the dictionary, then run `Blender --background --python main.py -- …` as the README shows
- Caveats: the README calls it a research prototype that is not ready for "intelligible and quality approved sign language videos", and says facial animation still needs work. Do not use it as an access feature without review by fluent signers. It does not translate text. Headless MP4 export is documented; repeatable output was not tested (unverified).
- Found via: GitHub search for "sign language" animation

## Seen but rejected
- gainmap-js — gain map images for Three.js; `libultrahdr` covers encoding, and Three.js has its own UltraHDR loader
- Summoner — VST3, Audio Unit and CLAP plugin host in Rust; it has an offline render mode, but the host program must be built from source and `pedalboard` is the simpler route
- Imprint GLSL — projects label artwork onto tracked product footage; a worked example built around five supplied shots, with no licence detected
- anyvfx — effect clips rebuilt as Shadertoy shaders; a collection, not a tool
- c2patxt — C2PA marks for plain text; VCR delivers images and video, which `c2patool` covers
- refract — AVIF, JPEG XL and WebP conversion guided by a person's yes or no answers, so it cannot run unattended
- jxl-oxide — JPEG XL decoder; an earlier digest deferred JPEG XL until a delivery target requires it
- Takt — text-based music language, in Homebrew; the last release is from January 2016
- Batik — Java SVG toolkit; `resvg` covers rasterising
- heyoka.py — ODE integration; heyoka was rejected earlier and `rebound` covers orbits
- shader-doodle — web component for Shadertoy-style shaders; `glslviewer` and `twgl` cover the role
- kiln-render — WebGPU viewer for very large volume data; no production use seen
- TsubuNova — browser-based effects editor; ADR 0002 excludes an editor
- mesh-avatar-studio — 2D mesh avatars made with a local editor; same reason
- TimeLapseBuilder-Swift — joins JPEGs into a movie; `ffmpeg` covers it
- openClothSim — real-time cloth for game clothing, days old; `newton-physics` covers baked cloth
- NativeScreen, Avora — recorder apps; no headless route seen
- Embergen Belelan, Lossless Scaling (mahansao), Topaz Video Kajalen, Autodesk CFD Premium, Snagit Baceron, Mimolive (cachehighhub) — repositories that use the names of commercial products; possibly unofficial or malicious, do not install

## Method notes
- Searches: 36 GitHub topic searches, 6 GitHub keyword searches and 20 Hacker News (Algolia) requests: 62 against a budget of about 40. Ten of the Hacker News requests failed on a badly encoded URL and were repeated. One more GitHub search read star counts and push dates; registry lookups and page reads are not counted.
- Topics with no result in the star range: `color-blind`, `seizure`, `dfxp`, `map-rendering`, `sdf-rendering`, `stippling` and `chromakey`. `lightning` returned mostly payment software.
- Topic results were cut at about 14 to 20 unseen repositories each, so `voxel`, `wgsl`, `screenshot-tool` and `frame-interpolation` were not read to the end.
- The Homebrew list was filtered by keyword over all formulae, not only new ones.
- Seeds: none. Reverse-dependency and stargazer routes were skipped because per-repository GitHub API endpoints are outside this session's scope. Changelog Nightly was not checked.
- Nothing was run or installed. Capabilities are as stated by each project; READMEs of all five leads were read from shallow clones, along with parts of Marbler's and VoxCity's source. Most rejected entries were judged from short descriptions.
- Dedupe: names were compared with `catalog/tools`, `catalog/retired`, the Markdown files in `catalog/` and every file under `prospects/` on main. No discovery pull request was open.
