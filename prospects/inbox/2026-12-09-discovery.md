---
type: discovery-digest
run_date: 2026-12-09
iso_week: 2026-W50
topics: [frame-interpolation, optical-flow, video-matting, wave-function-collapse, texture-synthesis, loudness, cartography, lattice-boltzmann, iptc, alt-text, halftone, procedural-textures, pmtiles, device-frames, contact-sheet, cea-608, ttml, audio-description, flash-detection, seizure]
seeds: [resvg, mitsuba-3, pov-ray, exiftool, osm-static-maps]
searches_used: 40
---
# Discovery leads — 2026-12-09

Summary line: 8 leads (0 in new categories).

Third W50 run. The 2026-12-07 (#327) and 2026-12-08 (#336) digests have merged and no `discovery/` PR was open, so this run goes on its own `discovery/2026-W50-20261209` branch, as earlier same-week runs did. Every name below was grepped (case-insensitive) against all 284 `catalog/tools` records, `catalog/retired`, and every inbox digest on `main` (2026-11-01 to 2026-12-08); only names with zero hits were kept. Most leads come from a zero-hit check of long-tail tools next to the seeds, then verification through GitHub repository search, Homebrew, PyPI, the Julia General registry and each README.

## Leads

### Intel Open Image Denoise (`open-image-denoise`) — strong candidate
- [x] triage: assess
  Apache-2.0 code and weights (oidn-weights repo); 2.5.1 in Homebrew, push 2026-12-04; oidnDenoise CLI denoises PFM beauty with albedo/normal AOVs. No catalogued tool removes Monte Carlo noise from mitsuba-3, pov-ray or Blender renders.
- URL: https://github.com/RenderKit/oidn (site: https://openimagedenoise.github.io)
- Role: denoiser for path-traced renders; the `oidnDenoise` CLI and the C API take a noisy beauty pass plus optional albedo and normal AOVs and return a clean image, so a render can stop at far fewer samples.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `mitsuba-3`, `pov-ray` and Blender's Cycles produce noisy low-sample frames; nothing in the catalogue denoises a render after the fact. `g-mic` and `imagemagick` denoise photographs, not Monte Carlo noise with AOV guides.
- Route: native-cli-or-scripting
- Licence: Apache-2.0 (bundled trained weights ship under the same licence in the source release; worth a check at assessment)
- Version: 2.5.1 (Homebrew stable); release date unverified
- Stars: 2136 · Last push: 2026-12-04
- Install: `brew install open-image-denoise` (formula builds with `OIDN_APPS` on, which installs `oidnDenoise`; Metal device is off in that build, so CPU only)
- Caveats: `oidnDenoise` reads and writes PFM, so frames need an EXR/PNG ↔ PFM step (`openimageio-oiiotool`). Output is deterministic on one device, but CPU and GPU devices may differ bit-for-bit; a per-frame denoise can shimmer across a sequence (temporal stability is not claimed).
- Found via: zero-hit check around seeds `mitsuba-3` and `pov-ray`, GitHub repository search, Homebrew formula source, `CMakeLists.txt`

### Makie.jl (`makie`) — worth cataloguing
- [x] triage: defer
  MIT, 0.24.17, active, but it brings the Julia runtime and long first-run compile into a catalogue with no Julia tools; d3, vizzu, vl-convert, manim-community and pyvista cover charts and 3D plots. Revisit when the roadmap names a scientific-plot animation job those tools cannot do.
- URL: https://github.com/MakieOrg/Makie.jl
- Role: Julia plotting and data-visualisation system whose `record(fig, "out.mp4", frames) do i … end` writes animations frame by frame from observables; CairoMakie renders headless vector or raster output, GLMakie adds 3D.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `d3`, `vizzu` and `vl-convert` cover JavaScript and Vega charts; `manim-community` covers Python explainer animation. Makie gives a Julia route for scientific plots, 3D surfaces and volume data with frame-indexed animation built in.
- Route: library-or-runtime
- Licence: MIT
- Version: 0.24.17 (latest in the Julia General registry); release date unverified
- Stars: 2844 · Last push: 2026-12-08
- Install: `brew install juliaup` then `julia -e 'using Pkg; Pkg.add("CairoMakie")'`
- Caveats: Julia's first-run compile time is long. `record` drives frames by index, so it is seekable if the update function is a pure function of the index; GLMakie needs a GPU context, so headless capture should use CairoMakie. `record` encodes through a bundled FFmpeg.
- Found via: zero-hit check around seed `vizzu`/data-visualisation, GitHub repository search, Julia General registry

### FFglitch (`ffglitch`) — worth cataloguing
- [x] triage: defer
  Core fork (ramiropolla/ffglitch-core) carries FFmpeg's LGPL-2.1+ LICENSE.md, but it is absent from GitHub search and binaries come only from ffglitch.org, which this run could not reach. Revisit when a verifiable release channel (GitHub release or Homebrew) with a stated licence exists.
- URL: https://ffglitch.org (source: https://github.com/ramiropolla/ffglitch-core, branch `ffedit-0.10`)
- Role: bitstream-level glitch tools built on FFmpeg; `ffedit` exports and re-applies codec data (motion vectors, quantised DCT coefficients) as JSON, and JavaScript scripts edit them, giving scripted datamosh and motion-vector effects.
- Category: A6. Image processing and colour
- Gap vs neighbours: `pixelsort`, `ntsc-rs` and `frei0r` treat decoded pixels; nothing in the catalogue edits compressed-domain data, which is what real datamosh looks need.
- Route: native-cli-or-scripting
- Licence: unverified (an FFmpeg fork, so likely LGPL/GPL; the site does not state it)
- Version: 0.10.2 (download page); release date unverified
- Stars: core repository not returned by GitHub search; `ramiropolla/ffglitch-scripts` 62 stars, last push 2025-11-02
- Install: macOS aarch64 binary zip from https://ffglitch.org/pub/bin/macos-aarch64/ (no Homebrew formula)
- Caveats: output depends on the source encode (codec, GOP, motion search), so the input must be pinned and re-encoded with fixed settings; given a fixed input and script, `ffedit` is deterministic. Seeking into a moshed clip only works after it is re-encoded. Activity of the core repository is unverified.
- Found via: zero-hit check around the `datamosh` topic from earlier runs, GitHub repository search, ffglitch.org

### prettymapp (`prettymapp`) — worth cataloguing
- [x] triage: assess
  MIT, 0.7.0 on PyPI (2026-07-08), 2856 stars; Python API turns a place or radius into a styled OSM poster map via matplotlib. Fills the print-style map title card job that osm-static-maps, maplibre-native and mapnik need a full style for.
- URL: https://github.com/chrieke/prettymapp
- Role: Python package (and Streamlit app) that downloads OpenStreetMap geometries for an area and plots a styled poster-like map with matplotlib, with four preset styles and editable layer colours.
- Category: A11. Maps and geodata
- Gap vs neighbours: `osm-static-maps` and `maplibre-native` render tile maps; `mapnik` needs a full style stack. prettymapp turns a place name or radius into a print-style still in a few lines of Python, a fast route to map title cards and establishing shots.
- Route: library-or-runtime
- Licence: MIT
- Version: 0.7.0, 2026-07-08 (PyPI)
- Stars: 2856 · Last push: 2026-07-08
- Install: `uv pip install prettymapp`
- Caveats: fetches live OSM data through Overpass, so output changes as OSM changes; cache the geometries to pin a frame. Stills only; motion would need a separate pass. Data is ODbL, so map output needs OSM attribution.
- Found via: GitHub topic search `cartography`, PyPI, README

### Devbox (`devbox`) — worth cataloguing
- [x] triage: defer
  Apache-2.0 and active, but it pins environments through Nix rather than producing media, so it is workspace tooling, not a catalogue tool, and Nix is a large macOS change. Revisit when the roadmap names toolchain pinning for renders as a job.
- URL: https://github.com/jetify-com/devbox
- Role: CLI that pins a project's tool versions in `devbox.json` (backed by Nix packages and a lockfile) and runs commands inside that shell, so render tools such as FFmpeg, ImageMagick or Inkscape resolve to the same build on every machine.
- Category: A7. Native applications and procedural tools
- Gap vs neighbours: the catalogue records install commands per tool but has no way to pin a whole render toolchain; this is the "reproducible environment pinning" gap. `vcr doctor` reports what is installed but does not pin it.
- Route: native-cli-or-scripting
- Licence: Apache-2.0
- Version: unverified (no Homebrew core formula; install script from jetify.com)
- Stars: 12506 · Last push: 2026-12-08
- Install: `curl -fsSL https://get.jetify.com/devbox | bash` (installs Nix if missing)
- Caveats: requires Nix on macOS, which is a large system change; GUI app bundles (Blender, Inkscape.app) are not always available from Nix on macOS arm64. Not a render tool itself, so it may belong in docs or the workspace rather than `catalog/tools`.
- Found via: zero-hit check for the lower-priority environment-pinning area, GitHub repository search

### Mosaic (`mosaic-video`) — niche, keep in mind
- [x] triage: retire
  MIT but 22 stars and no readable release; evenly spaced contact sheets are an ffmpeg tile/drawtext filter, and claude-real-video and pyscenedetect cover agent review frames. Adds nothing over ffmpeg-ffprobe.
- URL: https://github.com/mosaicvideo/mosaic
- Role: desktop app plus `mosaic-cli` that runs FFmpeg to make timestamped contact sheets, evenly spaced screenshots, animated previews and animated contact sheets for a folder of videos.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `claude-real-video` and `pyscenedetect` pick shot-start frames; Mosaic makes an evenly sampled grid with a file-details header, which suits agent-facing visual review of a whole render at once.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: unverified (GitHub release page not readable from this run)
- Stars: 20 · Last push: 2026-11-15
- Install: README's install script or a `mosaic-cli-*` release binary checked against `SHA256SUMS`; on macOS it expects `brew install ffmpeg-full media-info`
- Caveats: very young and small; output layout depends on the installed FFmpeg build's drawtext and fonts. A short `ffmpeg` tile filter does the basic job, so the value is the header and batch handling.
- Found via: GitHub repository search `video contact sheet cli`, README

### Exempi (`exempi`) — niche, keep in mind
- [x] triage: retire
  BSD-3-Clause, 2.6.6 in Homebrew, but it reads and writes XMP that exiftool and exiv2 already handle; a second-implementation cross-check is not a VCR job today. Adds nothing over exiftool.
- URL: https://libopenraw.freedesktop.org/exempi/
- Role: C library and `exempi` CLI over Adobe's XMP Toolkit for reading, writing and dumping XMP packets in media files.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `exiftool` and `exiv2` already write XMP; Exempi uses Adobe's own XMP SDK, so it can serve as a second implementation to check that rights and credit fields written by those tools parse the way Adobe apps will read them.
- Route: native-cli-or-scripting
- Licence: BSD-3-Clause
- Version: 2.6.6 (Homebrew stable); release date unverified
- Stars: unverified (hosted on freedesktop GitLab) · Last push: unverified
- Install: `brew install exempi`
- Caveats: overlaps heavily with catalogued neighbours; only worth a record if a cross-check of XMP output is wanted.
- Found via: zero-hit check around seed `exiftool`, Homebrew formula API

### Gaseous Giganticus (`gaseous-giganticus`) — niche, keep in mind
- [x] triage: defer
  GPL-2.0, 138 stars, push 2026-11-01, but no tagged release, a make-from-source build untested on macOS arm64, and seed control unverified. Revisit when a tagged release or Homebrew formula exists and a space-scene brief needs planet textures.
- URL: https://github.com/smcameron/gaseous-giganticus
- Role: CLI that simulates particle flow over a noise field on a sphere to produce six cubemap faces of a gas-giant planet texture from one small colour-gradient PNG.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `three-globe` textures Earth from data and `fogleman-sdf` makes geometry; nothing in the catalogue generates procedural planet surfaces for space scenes.
- Route: native-cli-or-scripting
- Licence: GPL-2.0 (affects redistribution of the tool, not of the textures it outputs)
- Version: no tagged releases (build from source)
- Stars: 136 · Last push: 2026-11-01
- Install: `git clone … && make` (needs libpng; macOS arm64 build unverified)
- Caveats: seed control and determinism unverified; the simulation can be run for a set number of iterations, and multithreaded runs may not be bit-identical.
- Found via: GitHub topic search `texture-synthesis`, README

## Seen but rejected

- describealign — aligns an audio-description track to a video (accessibility gap), but README documents only a GUI; headless route unverified.
- CairoSVG — active (2.9.1, 2026-09-07) but `resvg` already covers SVG rasterising.
- whisper-timestamped — AGPL-3.0/GPLv3 and `whisperx` plus `echogarden` already cover word timings.
- DualSPHysics — last push 2025-04-16 (over 12 months); CUDA-first.
- svgelements, Javis.jl, videogrep, yocto-gl — no push or release since 2024.
- truck (Rust CAD kernel) — crate releases stopped in 2024 and `build123d`/`manifold` cover the need.
- Weavon (Show HN) — document converter, outside motion/stills scope.
- pmtiles-rs, ImmersiveMap, agentic-emulator — library-only duplicates of catalogued or inbox PMTiles routes, Swift-only, or under 20 stars.
- Frame-interpolation, optical-flow and video-matting topic results — mostly ComfyUI node packs, Windows players or unlicensed repos.

## Method notes

- Repository-scoped GitHub API calls (`repos/{owner}/{repo}/…`) are refused for repositories outside this session's scope, so stargazer overlap for `resvg` could not run, and release dates could not be read from GitHub releases. Search API calls worked; versions came from Homebrew, PyPI and the Julia registry instead. Release dates marked "unverified" are for that reason.
- Homebrew new formulae from 2026-11-25 onward had nothing relevant (songrec, xnec2c and others outside scope).
- Show HN since 2026-11-28 (hn.algolia.com) was thin for this scope; only Weavon and a few web demos came up.
- Topic searches for `flash detection`, `seizure`, `particle simulation bake` and `xmp sidecar` returned nothing new; the accessibility and simulation gap areas remain thin after several runs.
