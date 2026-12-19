---
type: discovery-digest
run_date: 2026-12-10
iso_week: 2026-W50
topics: [image-editing, terminal-recording, subtitles, taichi, wgsl, gaussian-splatting, vector-tiles, parametric-design, particles, exif, screen-recording, asciinema, color-grading, lut, svg-animation, generative-art, dithering, timelapse, webgpu-simulation, openstreetmap, hdr, audio-description, device-frames]
seeds: [opentype-js]
searches_used: 38
---
# Discovery leads — 2026-12-10

Summary line: 7 leads (0 in new categories).

## Leads

### HDRify (`hdrify`) — worth cataloguing
- [x] triage: assess
  MIT, hdrify and hdrify-cli 2.2.0 on npm (2026-11-10); pure-JS EXR, Radiance HDR and gain-map JPEG read/write with tone mapping, no native build. Gives Node scenes in-process EXR access that sharp lacks; openexr and oiiotool need native installs.
- URL: https://github.com/bhouston/hdrify
- Role: pure-JavaScript library and `hdrify` CLI that read and write OpenEXR, Radiance HDR and JPEG gain-map (Ultra HDR) images, with resize, colour-space conversion and ACES, AgX, Khronos Neutral and Reinhard tone mapping.
- Category: A6. Image processing and colour
- Gap vs neighbours: `openexr` and `openimageio-oiiotool` are native builds and `libultrahdr` covers gain maps only; HDRify does EXR, HDR and gain-map JPEG in one pnpm-installable package with no native bindings, so a Node scene pipeline can read a render's EXR and write a tone-mapped still in-process.
- Route: library-or-runtime
- Licence: MIT
- Version: 2.2.0 (npm `hdrify` and `hdrify-cli`, 2026-11-10)
- Stars: 45 · Last push: 2026-11-10
- Install: `pnpm add hdrify`; CLI `pnpm add -g hdrify-cli`, then `hdrify convert input.exr output.jpg`
- Caveats: small project; the README also names JPEG XL but which directions are supported is unverified. Tone-mapping output should be compared against `openimageio-oiiotool` before it is trusted for delivery.
- Found via: GitHub topic search `hdr`, README, npm registry

### TabRetake (`tabretake`) — worth cataloguing
- [x] triage: defer
  MIT, now 0.7.1 (npm 2026-12-16, up from 0.5.11 in two weeks); records a live app in real time, so frames are not seeked or reproducible, like demoted mediarecorder. Revisit when it reaches 1.0 or documents a deterministic render-from-timeline mode.
- URL: https://github.com/gnawbit/tabretake
- Role: CLI that records a web app walkthrough as an editable JSON story, replays it with Playwright and renders a 16:9 GIF/MP4 and a 9:16 MP4 with click zooms, cursor ripples and captions.
- Category: A5. Video, capture and delivery (app-preview and device capture gap)
- Gap vs neighbours: `playwright` captures frames but has no story format or demo framing; `vhs` does the same job for terminals only. TabRetake keeps the steps in a file, so a demo clip can be re-recorded after a UI change, and re-rendered from the saved `record.json` timeline without touching the browser again.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 0.5.11 (npm `@gnawbit/tabretake`, 2026-12-04)
- Stars: 92 · Last push: 2026-12-04
- Install: `npm install --global --include=optional @gnawbit/tabretake` (Node 22 or 24; uses local Chrome or Edge, or Playwright Chromium; bundles Sharp and FFmpeg binaries, falling back to those on PATH)
- Caveats: this is a real-time screen recording of a live app, not a seeked render, so frames are not reproducible bit for bit; repeatability depends on resettable demo data. Pre-1.0 and changing quickly.
- Found via: GitHub topic search `screen-recording`, README, npm registry

### TypeGPU Kit (`typegpu-kit`) — worth cataloguing
- [x] triage: defer
  MIT, now 0.2.0 (npm 2026-12-17); 2026-12-03 digest deferred it at 0.1.1. Still 0.x, and seeking to an arbitrary time and running under dawn-node-webgpu are undocumented. Revisit when a 1.0 release ships or time-seeking is documented.
- URL: https://github.com/software-mansion/typegpu-kit
- Role: set of WebGPU modules built on TypeGPU for lit 3D scenes, post-processing (bloom, finishing), particles, text, glTF models and simulations, where the caller owns the frame loop and pass order.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `typegpu` gives typed shaders and buffers but no ready-made passes; `postprocessing` and `three-quarks` need Three.js. The kit supplies bloom, particles and text directly on WebGPU, and its frame module documents clocks with fixed steps.
- Route: library-or-runtime
- Licence: MIT
- Version: 0.1.3 (npm `@typegpu/kit`, 2026-12-04)
- Stars: 124 · Last push: 2026-12-04
- Install: `pnpm add @typegpu/kit typegpu @typegpu/noise @typegpu/color` (plus `unplugin-typegpu` for the bundler)
- Caveats: 0.1.x, so the API is likely to change. Needs a WebGPU browser for capture; whether a scene can be seeked to an arbitrary time rather than stepped forward is unverified, as is running under `dawn-node-webgpu`.
- Found via: GitHub topic searches `wgsl` and `webgpu` + `simulation`, README, npm registry

### GSS, GPU Style Sheets (`gss-lang`) — niche, keep in mind
- [x] triage: defer
  Apache-2.0 but 0.0.8 (npm 2026-11-18), 144 stars; rejected as early on 2026-11-18. Explicit time control for frame capture and seeded random() are undocumented. Revisit when a 0.1+ release documents setting scene time.
- URL: https://github.com/LukyVj/GSS
- Role: CSS-like language for 3D scenes (selectors, cascade, `@keyframes`, materials) that compiles to one raymarched shader for WebGL2 and WebGPU.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `fogleman-sdf` builds SDF meshes in Python and the inbox lead `shader-park-core` writes SDF scenes in JavaScript; GSS describes the scene and its motion in CSS syntax, which an agent already writes well, and needs no mesh pipeline.
- Route: library-or-runtime
- Licence: Apache-2.0
- Version: 0.0.8 (npm `gss-lang`, 2026-11-18)
- Stars: 143 · Last push: 2026-11-16
- Install: `npm install gss-lang@0.0.8`
- Caveats: very early (0.0.x). Animations follow CSS timing, and the language has a `random()` function; whether time can be set explicitly for frame capture and whether `random()` can be seeded are both unverified.
- Found via: GitHub topic search `wgsl`, README, npm registry

### go-staticmaps (`go-staticmaps`) — niche, keep in mind
- [x] triage: retire
  MIT, active, but no tagged release, raster tiles fetched live from public servers, and its py-staticmaps sibling was rejected 2026-11-28. osm-static-maps and chiitiler already render marker and path stills. Adds nothing over osm-static-maps.
- URL: https://github.com/flopp/go-staticmaps
- Role: Go library and `create-static-map` CLI that render a PNG map from raster tiles with markers, image markers, paths (including GPX tracks), areas and circles drawn on top.
- Category: A11. Maps and geodata
- Gap vs neighbours: `osm-static-maps` needs a headless browser and `chiitiler` needs a MapLibre style; this is one static binary driven by flags, and it reads a GPX file directly, which suits a quick route still.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: no tagged releases; Go proxy pseudo-version v0.0.0-20261012204737-8cdef9842aeb (2026-10-12)
- Stars: 383 · Last push: 2026-12-09
- Install: `go install github.com/flopp/go-staticmaps/create-static-map@latest` (the README still shows `go get`; `go install` form unverified)
- Caveats: fetches tiles over the network from public tile servers, so output changes as the map data changes and each provider's tile usage policy applies; raster tiles only, so labels do not scale with output size. A Python sibling, py-staticmaps, has a similar interface.
- Found via: GitHub topic search `openstreetmap` + `render`, README, Go module proxy

### photoc (`photoc`) — niche, keep in mind
- [x] triage: retire
  MIT, 138 stars, JPEG and Sony ARW only; metadata and stripping are exiftool/exiv2, contact sheets are imagemagick montage, and the blur score is a hint by its own README. Adds nothing over exiftool plus imagemagick.
- URL: https://github.com/ahmetomerv/photoc
- Role: CLI for a folder of JPEG and Sony ARW photos: metadata as JSON, blur detection, exact-duplicate finding, paged contact sheets, and copies with GPS or private fields removed.
- Category: A6. Image processing and colour
- Gap vs neighbours: `exiftool` and `exiv2` read and strip metadata but do not judge the image; photoc adds a focus score and contact sheets, useful for sorting a batch of supplied source photos before they enter a project.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: unverified (GitHub releases not readable from this run)
- Stars: 138 · Last push: 2026-12-01
- Install: `brew install ahmetomerv/photoc/photoc`
- Caveats: JPEG and Sony ARW only (no HEIC, PNG or other RAW formats). The README says the blur score is affected by subject and intentional blur, so it is a hint, not a measurement.
- Found via: GitHub topic search `exif` + `cli`, README

### FormFrame (`formframe`) — niche, keep in mind
- [x] triage: defer
  AGPL-3.0 (GitHub), single author, 208 stars; only a Windows binary is shipped and the macOS arm64 build and bit-identical render claim are unverified. blender-background covers headless 3D. Revisit when a macOS release binary or tagged release exists.
- URL: https://github.com/sungkue/FormFrame
- Role: headless 3D CLI in Rust with a JSON interface for procedural modelling, rigged-character inspection and PBR or ink-wash renders to stills and MP4 through FFmpeg.
- Category: A7. Native applications and procedural tools
- Gap vs neighbours: `blender-background` is the catalogue's headless 3D renderer and needs a Blender install and Python; FormFrame is one binary built with no external crates, and its README claims bit-identical CPU renders across thread counts.
- Route: native-cli-or-scripting
- Licence: AGPL-3.0-or-later, with a separate commercial licence (flag: AGPL)
- Version: unverified (GitHub releases not readable from this run)
- Stars: 132 · Last push: 2026-12-10
- Install: `cargo build --release --offline` from a clone (no Homebrew formula; a prebuilt binary is shipped for Windows only); needs `ffmpeg` and `ffprobe` on PATH
- Caveats: single-author project with a very broad feature list; every capability and the determinism claim are the author's and unverified. Procedural modelling on macOS needs a separate Forma CLI. The macOS arm64 build is untested here.
- Found via: GitHub topic search `gltf` + `cli`, README

## Seen but rejected

- Pixel Refiner — pixel-art clean-up runs only as a web app; no CLI or library route documented.
- petiglyph — turns images and video into terminal font glyphs; a novelty outside production scope, and last released 2026-06.
- open-display-transform — GPL-3.0 display transforms shipped as DCTL, Nuke and Resolve tools; no headless route, and `opencolorio` covers the need.
- colorjs/color-space — colour-space conversions already covered by `color-js`.
- undither (GPL-3.0), structure-aware-dithering — narrow single-purpose dithering tools; `imagemagick` and `libvips` cover dithering.
- asciinema avt, encase, wgsl_to_wgpu, wgsl-bindgen — Rust building blocks, not tools a scene would call.
- silicate — composites Procreate files only.
- sverchok, extrudo, Oblikovati, repath-studio — GUI or Blender-node CAD and vector editors with no documented headless route (and GPL or AGPL).
- Clipy, reelbird, Plays (Show HN) — desktop recorder and player apps, not scriptable.
- webgpu-water, Sundown, NullGraph — real-time demos and game engines with no fixed-step or bake route documented.
- Mage, BluePixel, MiniMax-H3-Image and the other `image-editing` topic results — generative model repos, ComfyUI node packs and desktop workbenches; outside deterministic production scope or carrying model-weight terms.
- Subtitle topic results (MioSub, WhisperSubTranslate, auto-caption and others) — desktop transcription or translation apps; `whisper-cpp`, `whisperx` and `pysubs2` cover the scripted route.
- Several `color-grading` and `image-editing` results with product names in the repository name and no licence (for example "davinci-resolve-…", "lightroom-classic-…") look like spam pages and were ignored.

## Method notes

- After 36 earlier digests, broad topic searches return almost nothing new; most of this run's leads came from pairing a topic with `cli` or a second term. The topics `terminal-recording`, `taichi`, `gaussian-splatting` + `cli`, `audio-visualization` + `cli` and `point-cloud` + `cli` returned nothing new at all.
- Accessibility gap: searches for audio description and caption validation returned one unrelated result. Device-frame search returned nothing new. These gap areas remain thin.
- Repository-scoped GitHub API calls and release feeds for repositories outside this session's scope are not readable, so stargazer overlap could not run and release versions came from npm and the Go module proxy. Versions for photoc and FormFrame are "unverified" for that reason. Stars and last-push dates are from the GitHub search API on 2026-12-10.
- Reverse dependencies: one search around seed `opentype-js` (text-to-path CLIs) returned only unrelated repositories; no dependents listing was reachable.
- Homebrew new formulae since 2026-12-02 (songrec, revdiff, arti, xnec2c and others) had nothing in scope.
- Show HN for the past 8 days (hn.algolia.com) had nothing that qualified: Weavon was already rejected, Plays is a GUI player, and the rest were web demos. Changelog Nightly was not checked.
- Nothing was installed or run; every lead is described from its README and registry metadata only.
