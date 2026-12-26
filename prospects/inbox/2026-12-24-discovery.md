---
type: discovery-digest
run_date: 2026-12-24
iso_week: 2026-W52
topics: [audio-watermarking, simulator-recording, osm-renderer, music-visualizer, offline-rendering, public-domain, parallax, whiteboard-animation]
seeds: []
searches_used: 11
---
# Discovery leads — 2026-12-24

Summary line: 9 leads (0 in new categories).

All nine leads came from checking established tools by name against the catalogue and inbox. Eight topic searches and Show HN for the past eight days gave no lead. No lead is revisited.

## Leads

### node-web-audio-api (`node-web-audio-api`) — strong candidate
- [x] triage: assess
  BSD-3-Clause, 2.3.0, macOS arm64 binary. Renders a Web Audio graph offline inside Node; `web-audio` and `tone-js` need a browser page.
- URL: https://github.com/ircam-ismm/node-web-audio-api
- Role: Web Audio API for Node, from IRCAM, as Node bindings to a Rust implementation. The package ships `OfflineAudioContext` with `startRendering()`, so a Web Audio graph can be rendered to a buffer in Node, with no browser and no sound card. A polyfill entry point (`node-web-audio-api/polyfill.js`) puts the classes on `globalThis` for browser-oriented libraries; the repository has a Tone.js example.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `web-audio` and `tone-js` are browser routes, so rendering their audio to a file means driving a page. This runs the same API in the Node process that assembles the video. `csound`, `supercollider` and `pure-data` render offline but in their own languages.
- Route: library-or-runtime
- Licence: BSD-3-Clause
- Version: 2.3.0, 2026-11-23 (npm)
- Stars: 271
- Last push: 2026-12-01
- Install: `pnpm add node-web-audio-api` (prebuilt binary for macOS aarch64 per the README)
- Caveats: whether two offline renders of the same graph are identical byte for byte was not tested (unverified). How much of the Web Audio specification is covered was not read; the package includes `AudioWorkletNode` and `ConvolverNode` files. Writing the rendered buffer to a WAV needs a separate step.
- Found via: by-name check against the catalogue and inbox

### AudioSeal (`audioseal`) — worth cataloguing
- [x] triage: assess
  MIT for code and weights, 0.2.1. Marks synthetic speech in the signal itself; `trustmark` covers images only and C2PA manifests can be stripped from a file.
- URL: https://github.com/facebookresearch/audioseal
- Role: Python library from Meta that adds an inaudible watermark to speech audio and detects it later. The generator returns a watermark signal to add to the waveform, optionally carrying a 16-bit message; the detector gives a probability per sample that the watermark is present, and reads the message back.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `c2patool` and `c2pa-ts` attach signed manifests to a file, which are lost when the audio is re-encoded or cut out. A watermark stays in the signal. The inbox has image and video watermark leads (TrustMark, Video Seal) but nothing for audio.
- Route: library-or-runtime
- Licence: MIT, including the model weights per the README (since 2024-04-02). PyPI lists no licence field.
- Version: 0.2.1, 2026-11-03 (PyPI)
- Stars: 818
- Last push: 2026-12-22
- Install: `uv add audioseal` (needs PyTorch; checkpoints download from Hugging Face on first use)
- Caveats: made for speech. The README says the default model works well at 16 kHz and 24 kHz and, at 48 kHz, for most speech; music and mixed soundtracks are not covered by that statement. Behaviour on Apple silicon and survival of a platform re-encode were not tested (unverified).
- Found via: by-name check against the catalogue and inbox

### DCP-o-matic (`dcp-o-matic`) — worth cataloguing
- [x] triage: defer
  GPL-2.0. Makes cinema packages, but no VCR delivery profile targets cinemas and its command-line docs were unreachable. Revisit when a delivery profile or the roadmap names DCP.
- URL: https://dcpomatic.com (source https://github.com/cth103/dcpomatic)
- Role: makes a Digital Cinema Package, the format cinemas play, from video, audio and subtitle files. The suite also has a player, a verifier and a KDM creator.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `ffmpeg` can encode JPEG 2000 and `gpac` packages for streaming, but nothing in the catalogue or inbox writes or checks a DCP. This is the delivery route for a festival or cinema screening.
- Route: native-cli-or-scripting
- Licence: GPL-2.0 (flag: GPL)
- Version: 2.18.53, 2026-12-05 (stable, per dcpomatic.com). The Homebrew cask reports 2.19.4, which the repository describes as the test branch.
- Stars: 174
- Last push: 2026-12-19
- Install: `brew install --cask dcp-o-matic`
- Caveats: the names and flags of the command-line tools were not confirmed this run (unverified); the manual's command-line chapter could not be fetched. Whether the cask installs those tools on the path, and whether encoding is repeatable byte for byte, are also unverified. JPEG 2000 encoding of a feature is slow on a laptop.
- Found via: by-name check against the catalogue and inbox

### Internet Archive CLI (`internetarchive`) — worth cataloguing
- [x] triage: assess
  AGPL-3.0, 5.13.0. Searches and downloads archive film and old recordings with item metadata; no catalogued source supplies film footage. Rights need checking per item. Install from PyPI, not Homebrew.
- URL: https://github.com/jjjake/internetarchive
- Role: Python library and `ia` command for archive.org: search items, read their metadata and download their files. Archive.org holds public-domain film, newsreels, audio and scanned print.
- Category: A13. Reference data and asset sources
- Gap vs neighbours: `openverse-api` and the museum APIs supply stills. Nothing in the catalogue or inbox supplies archive film footage or old audio recordings.
- Route: native-cli-or-scripting
- Licence: AGPL-3.0 for the client (flag: AGPL). Rights differ per item on archive.org.
- Version: 5.13.0, 2026-11-16 (PyPI; Homebrew is also 5.13.0)
- Stars: 1,941
- Last push: 2026-12-08
- Install: `brew install internetarchive`
- Caveats: an item's rights are stated by whoever uploaded it and are not checked by the archive, so each item's licence field and source need reading before use. No search was run this run. Keep the item metadata with each download.
- Found via: by-name check against the catalogue and inbox

### Library of Congress API (`loc-gov-api`) — worth cataloguing
- [x] triage: defer
  Rights are set per item, and the rights and rate-limit pages could not be reached to verify them. `openverse-api` and `met-open-access-api` supply stills meanwhile. Revisit when those loc.gov pages can be read.
- URL: https://www.loc.gov/apis/json-and-yaml/
- Role: adding `?fo=json` to a loc.gov search or item address returns it as JSON, with no key. It covers photographs, prints, maps, film and audio. The Free to Use and Reuse sets (`https://www.loc.gov/free-to-use/`) are groups the Library has picked as free of known restrictions.
- Category: A13. Reference data and asset sources
- Gap vs neighbours: `openverse-api`, `met-open-access-api` and yesterday's Cleveland lead cover art and openly licensed photographs. This adds historical photographs, posters and maps, with curated sets that are stated to be free to use.
- Route: remote-api
- Licence: no licence for the API itself was read. Rights are per item.
- Version: unverified (the API reports no version)
- Stars: not applicable
- Last push: not applicable
- Install: none (`curl "https://www.loc.gov/photos/?q=lighthouse&fo=json&c=1"`)
- Caveats: checked this run: that call returned 1,437 matches, and the first record had an `image_url` and `access_restricted: True`, so a search result is not by itself cleared for use. The rights statement is on the item record and was not read. Rate limits were not read (unverified).
- Found via: by-name check against the catalogue and inbox

### Map Machine (`map-machine`) — worth cataloguing
- [x] triage: defer
  MIT, but installed only from Git, and the project calls itself a playground for experiments. `osmnx` and `prettymapp` already draw OSM data. Revisit when a release is published to PyPI.
- URL: https://github.com/enzet/map-machine
- Role: Python renderer that draws a detailed static SVG map from OpenStreetMap data for a bounding box or a centre point (`map-machine render -b 2.284,48.860,2.290,48.865`). It has its own icon set, can draw road lanes and trees, and has an isometric building mode (`--buildings isometric`).
- Category: A11. Maps and geodata
- Gap vs neighbours: `mapnik`, `maplibre-native` and `osm-static-maps` give raster maps from a style. This gives vector output at street scale, which `svg`, `svgo` and `vpype` can then restyle or animate.
- Route: native-cli-or-scripting
- Licence: MIT. OpenStreetMap data is ODbL and needs attribution.
- Version: v0.3.0 is the latest tag; its date is unverified. The package was not found on PyPI under `map-machine`.
- Stars: 574
- Last push: 2026-05-26
- Install: `brew install cairo geos`, then `uv pip install git+https://github.com/enzet/map-machine` (the README asks for Python 3.10)
- Caveats: by default it downloads data from the OSM and Overpass APIs, so a repeatable render needs a saved `.osm` file as input; the flag for that was not read (unverified). The README calls the project a playground for experiments.
- Found via: by-name check against the catalogue and inbox

### projectM (`projectm`) — niche-keep-in-mind
- [x] triage: defer
  LGPL-2.1. The GStreamer plugin that renders to a file has no tagged release and must be built from source; preset licences are mixed. Revisit when gst-projectm tags a release.
- URL: https://github.com/projectM-visualizer/projectm (GStreamer plugin https://github.com/projectM-visualizer/gst-projectm)
- Role: open-source library that plays MilkDrop music-visualiser presets. The `gst-projectm` plugin puts it in a GStreamer pipeline, so an audio file goes in and a visualiser video comes out through `gst-launch-1.0`, with preset folder, preset duration, mesh size and frame rate as properties.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `gstreamer` is catalogued, and audio-reactive visuals can be written by hand with `glslviewer` or `three-js` on top of `librosa` data. This gives the large MilkDrop preset library as a ready look, rendered from a file and not in real time.
- Route: native-cli-or-scripting
- Licence: LGPL-2.1 for both repositories
- Version: projectM v4.1.8 is the latest tag (date unverified). Homebrew's `projectm` formula is 3.1.12. `gst-projectm` has no tags.
- Stars: 4,658 (library), 21 (plugin)
- Last push: 2026-12-23 (both)
- Install: the plugin is built from source on macOS (CMake, Homebrew and GStreamer 1.16 or later, per `docs/OSX.md`); the ready-made audio-to-video script in the README runs in Docker
- Caveats: whether two renders of the same audio and preset match was not tested (unverified), and presets may use random values. The plugin needs an OpenGL context. Preset collections have mixed or unstated licences.
- Found via: by-name check against the catalogue and inbox

### stable-diffusion.cpp (`stable-diffusion-cpp`) — niche-keep-in-mind
- [x] triage: defer
  MIT code, rolling builds without version numbers, and model weights with their own terms. `comfyui` covers generated images. Revisit when a numbered release ships and the roadmap names generated imagery.
- URL: https://github.com/leejet/stable-diffusion.cpp
- Role: C and C++ program that runs image and video generation models (Stable Diffusion, Flux, Wan and others per the README) from one command, `sd-cli -m model.safetensors -p "prompt"`, with a Metal backend listed.
- Category: A6. Image processing and colour
- Gap vs neighbours: `comfyui` needs a running server and a workflow file, and yesterday's MFLUX lead is a Python package for Flux on MLX. This is one binary with no Python environment, and it also covers video models.
- Route: native-cli-or-scripting
- Licence: MIT for the code. Each model has its own weight terms, some non-commercial (flag: model-weight terms).
- Version: rolling builds tagged `master-<commit>`; no numbered release
- Stars: 8,445
- Last push: 2026-12-23
- Install: build with CMake, or take a release binary; no Homebrew formula
- Caveats: the same seed is not guaranteed to give the same image across backends or builds (not tested, unverified). Whether release binaries exist for macOS arm64 was not confirmed. Weights are several gigabytes.
- Found via: by-name check against the catalogue and inbox

### Capsize (`capsize`) — niche-keep-in-mind
- [x] triage: defer
  MIT, core 4.1.4. Trims browser text to cap height, a small sum over metrics that `opentype-js` and `fonttools` already read. Revisit when a typography rule requires cap-height alignment.
- URL: https://github.com/seek-oss/capsize
- Role: JavaScript packages that size and trim text by the font's own metrics. `@capsizecss/core` returns the CSS that makes a line of text exactly as tall as its capitals, with a chosen gap between lines; `@capsizecss/metrics` holds the metrics for Google and system fonts.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `opentype-js` and `fonttools` can read the same metrics, but the sums that turn them into CSS are left to the scene. This is the ready-made step for browser scenes where a title has to sit on a grid line or align with a shape.
- Route: library-or-runtime
- Licence: MIT
- Version: `@capsizecss/core` 4.1.4, 2026-12-17; `@capsizecss/metrics` 4.5.0, 2026-11-17 (npm)
- Stars: 1,741
- Last push: 2026-12-17
- Install: `pnpm add @capsizecss/core @capsizecss/metrics`
- Caveats: small in scope, and only for text laid out by the browser. Results depend on the browser loading the same font file the metrics describe.
- Found via: by-name check against the catalogue and inbox

## Seen but rejected
- PyonFX — LGPL-3.0 Python library for karaoke effects in ASS subtitles; last push 2025-08-31, outside the 12-month window
- timecut, timeweb, timesnap — BSD-3-Clause virtual-time capture of web pages; last pushes in 2023
- seewav — Unlicense waveform video from audio; last push 2025-03-07, outside the 12-month window
- MMAudio — adds sound to a silent video; MIT code but CC-BY-NC 4.0 checkpoints, and behaviour on macOS was not confirmed
- serve-sim — Apache-2.0, streams a booted iOS Simulator to a browser for interactive use (0.1.50, Apple silicon only); it is for driving a simulator by hand or by agent, and `baguette` covers capture
- ios-simulator-mcp — MIT MCP server for the iOS Simulator; `baguette` covers capture
- Krita, Pixelorama, Goxel — painting, pixel-art and voxel editors with a command-line export; each exports a file drawn by hand in the application, and `gimp-batch`, `pixelbolt` and `heerich` cover the scripted cases
- diagrams (mingrammer) — MIT cloud-architecture diagrams from Python through Graphviz; last PyPI release 0.25.1 on 2025-11-22, and `graphviz` and `d2` cover the use
- asdcplib — the library under DCP tools; DCP-o-matic is the usable route
- alda, Hydrogen — a music language and a drum machine with command-line export; `csound`, `supercollider`, `music21` and `fluidsynth` cover the use
- Depth Pro, Marigold, TRELLIS, TripoSR, Hunyuan3D, SF3D, MatAnyone, ProPainter, LivePortrait, Wav2Lip — research models for depth, image-to-3D, matting, inpainting and lip sync; not opened this run, and most need CUDA or carry non-commercial terms
- Meshroom, OpenSfM, OpenMVS — photogrammetry; `colmap` covers it
- AudioCraft, Stable Audio tools — music generation; weight terms are non-commercial or a community licence
- gmsh, rhino3dm, IfcOpenShell, PyChrono, IPC Toolkit — engineering meshing, CAD interchange and simulation libraries; outside the motion-graphics scope
- Glaxnimate, OpenToonz, Tahoma2D, Bonzomatic, SHADERed, Astrofox — desktop applications with no confirmed headless route (Astrofox is already in the inbox)
- QuickChart, pygal, visx, nivo, Sigma, graphology, JSXGraph, Mafs — chart and graph libraries; `d3`, `vizzu` and `vl-convert` cover the use
- apngasm, basisu, astcenc, zopfli, QOI — encoders that `ffmpeg`, `ktx-software` and `oxipng` cover
- draw.io, tldraw, Structurizr, ditaa, goat, Typograms — diagram tools; `d2`, `mermaid-cli`, `graphviz` and `pikchr` cover the use
- OSM2World, Context Free — both already in the inbox (2026-11-11); nothing material has changed
- libosmscout — C++ offline map rendering and routing library with no command-line renderer found; `mapnik` covers it
- marble-drop-mv, cs-board, khan-explainer and similar — single-purpose video generators and agent skills from the topic searches, not tools

## Method notes
- Searches: 8 GitHub topic searches, 2 repository-metadata searches and 1 Hacker News (Algolia) query: 11 against a budget of about 40. Registry lookups (npm, PyPI, Homebrew), raw README fetches, `git ls-remote` for tags and two live calls to loc.gov are not counted.
- Topics were chosen from those not among the 600 already used. `audio-watermarking`, `simulator-recording` and `osm-renderer` returned nothing in the star range; the other five returned only catalogued tools, applications and single-purpose generators.
- About 900 established tool names were checked against the catalogue and inbox by case-insensitive text search; the leads come from the names that were missing.
- Seeds: none. Reverse-dependency and stargazer-overlap routes were skipped; per-repository GitHub endpoints are refused outside this session's repository scope, and yesterday's three crates.io lookups gave no lead.
- Homebrew new formulae and Changelog Nightly were not checked. Homebrew was used only to look up named formulae and casks.
- Show HN for the past eight days gave nothing new in scope.
- Unverified: byte-identical offline renders in node-web-audio-api; AudioSeal on Apple silicon and after re-encoding; DCP-o-matic's command-line tool names and whether the cask installs them; rate limits and per-item rights for the Library of Congress API; Map Machine's v0.3.0 date and offline-input flag; projectM's v4.1.8 date and render repeatability; stable-diffusion.cpp macOS binaries.
- Dedupe: every lead name was searched case-insensitively across `catalog/tools`, `catalog/retired` and all 50 inbox digests on main and on the open branch. Pull request #370 (`discovery/2026-W52-20261223`) was open at the start of the run and is this week's, so this digest was added to its branch.
- `routines/SCOUT.md` on main includes a "Merge it" step; this run's prompt said never to merge, so the pull request is left open.
