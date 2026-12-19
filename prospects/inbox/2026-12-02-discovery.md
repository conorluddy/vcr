---
type: discovery-digest
run_date: 2026-12-02
iso_week: 2026-W49
topics: [glsl, creative-coding, image-editing, openstreetmap, closed-captions, webgpu-simulation, parametric-design, shaders, exif, mockup, ffmpeg]
seeds: []
searches_used: 21
---
# Discovery leads — 2026-12-02

Summary line: 9 leads (0 in new categories).

This is the third W49 run. PR #301 (the 2026-12-01 digest, branch `discovery/2026-W49-20261201`) was still open, so this digest was added to that branch and PR instead of opening a second one. The topic sweeps returned almost nothing new: of eleven topics, only two repositories reached the rejected list and none became a lead. All nine leads come from a zero-hit check, where about 330 known tool names were grepped (case-insensitive) against every `catalog/tools` record, every `catalog/retired` file and every inbox digest, including the open 2026-12-01 one. The leads are therefore established tools the catalogue has missed, not new releases. Repository metadata comes from the GitHub search API. Versions come from Homebrew, PyPI and npm, and the claims about each tool come from its README or documentation unless marked otherwise.

## Leads

### MediaConch (`mediaconch`) — strong candidate
- [x] triage: assess
  BSD-2-Clause (LICENSE); 25.04 (2025-05-05) added JSON reports. Turns a delivery spec into a per-rule pass or fail, which mediainfo and ffprobe do not. Record written; install route unverified.
- URL: https://github.com/MediaArea/MediaConch_SourceCode (site: https://mediaarea.net/MediaConch/)
- Role: checks a media file against a written policy (an XML list of rules such as codec, frame rate, dimensions, colour primaries or audio layout) and reports pass or fail for each rule. It also checks Matroska, FFV1 and LPCM files against their specifications.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `mediainfo` reports what a file contains, and `ffmpeg` (ffprobe) does the same. Neither says whether the file meets a delivery specification. MediaConch, from the same authors as MediaInfo, turns a specification into a policy file and gives a machine-readable verdict for each deliverable, which suits a delivery gate.
- Route: native-cli-or-scripting (`mediaconch -p my_policy.xml file.mp4`, from the project's How To Use page)
- Licence: BSD-2-Clause
- Version: 25.04 (Homebrew formula `mediaconch`; release date unverified)
- Stars: 40 · Last push: 2026-11-29
- Install: `brew install mediaconch` (arm64 bottle)
- Caveats: policies are written in MediaConch's own XML, and public policies target archive formats more than web delivery, so VCR would write its own. The README describes a GUI and a web version as well; only the CLI matters here. Output formats (text, XML, HTML) were not checked in this run.
- Found via: zero-hit check (delivery inspection)

### PyGMT (`pygmt`) — strong candidate
- [x] triage: defer
  BSD-3-Clause, 0.19.0 (2026-07-07), but needs a system GMT whose pip pairing with Homebrew is unverified and fetches data from a GMT server. Cartopy (assessed) covers projected maps from a wheel. Revisit when Cartopy's fixture shows a shaded-relief gap it cannot fill.
- URL: https://github.com/GenericMappingTools/pygmt (docs: https://www.pygmt.org)
- Role: a Python interface to the Generic Mapping Tools. It draws publication-style maps (coastlines, shaded relief, contours, great-circle lines, many projections) to PNG, PDF or SVG without a browser.
- Category: A11. Maps and geodata
- Gap vs neighbours: `maplibre-native`, `chiitiler` and `mapnik` render styled tile maps. `gdal` transforms data and `elevation-eio` fetches heights. None of them draws a finished projected map with relief shading and annotated frames from one script. PyGMT does, one figure per call, so a camera or data change between frames is a loop in Python.
- Route: library-or-runtime
- Licence: BSD-3-Clause (PyGMT). GMT itself is LGPL-3.0-or-later.
- Version: `pygmt` 0.19.0, 2026-07-07 (PyPI). GMT 6.7.0 (Homebrew)
- Stars: 884 · Last push: 2026-12-02
- Install: `brew install gmt` then `uv pip install pygmt` (Python ≥ 3.12). Whether the PyPI package finds the Homebrew GMT library without extra configuration is unverified; the project documents conda-forge as its main route.
- Caveats: built-in datasets (earth relief, coastlines) are downloaded from a GMT data server on first use, so cache them before offline runs. Raster output goes through Ghostscript. Whether output is byte-identical across runs is unverified.
- Found via: zero-hit check (maps gap)

### ffmpeg-quality-metrics (`ffmpeg-quality-metrics`) — worth cataloguing
- [x] triage: assess
  MIT, PyPI 3.14.2 (2026-12-16, newer than the lead's 3.13.0). Per-frame PSNR, SSIM and VMAF JSON with input scaling and offset in one command; vmaf alone gives VMAF only. Record written.
- URL: https://github.com/slhck/ffmpeg-quality-metrics
- Role: runs FFmpeg's PSNR, SSIM, VIF, MSAD and VMAF filters on a distorted file against its reference and writes per-frame values and global statistics as JSON or CSV. It scales the distorted file to the reference and can trim a time offset.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `vmaf` scores one metric and needs the filtergraph written by hand. `ab-av1` searches for a CRF, and `dssim` and `odiff` compare stills. This tool gives per-frame numbers for several metrics from one command, which makes it easy to find the worst frames of an encode.
- Route: native-cli-or-scripting (`ffmpeg-quality-metrics distorted.mp4 reference.y4m -of json`; also a Python API)
- Licence: MIT
- Version: `ffmpeg-quality-metrics` 3.13.0, 2026-10-14 (PyPI)
- Stars: 567 · Last push: 2026-11-29
- Install: `uvx ffmpeg-quality-metrics` (Python ≥ 3.10, FFmpeg ≥ 7.1 on the PATH)
- Caveats: VMAF needs an FFmpeg built with libvmaf, and the newer v1 models need libvmaf 3.2.1 or later (README). The package bundles VMAF model files. It is a wrapper, so results depend on the FFmpeg build.
- Found via: zero-hit check (delivery quality)

### dvisvgm (`dvisvgm`) — worth cataloguing
- [x] triage: defer
  GPL-3.0-or-later (COPYING), separate command. DVI input needs a full TeX install; mathjax and typst cover maths and inkscape converts PDF and EPS to SVG. Revisit when a brief supplies existing LaTeX or TikZ artwork to animate.
- URL: https://github.com/mgieseki/dvisvgm (site: https://dvisvgm.de)
- Role: converts DVI, EPS and PDF files to SVG, with fonts turned into paths on request. It is the usual last step from LaTeX to SVG.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `mathjax` and `typst` typeset maths without TeX, and `manim-community` calls dvisvgm internally. Nothing catalogued turns existing LaTeX, TikZ or EPS artwork into SVG paths that `resvg`, `svgo` or a scene can use directly.
- Route: native-cli-or-scripting
- Licence: GPL-3.0-or-later (flag: used as a separate command, so it does not affect VCR's own code, but note it)
- Version: 3.6.1 (Homebrew formula `dvisvgm`; release date unverified)
- Stars: 375 · Last push: 2026-11-07
- Install: `brew install dvisvgm` (arm64 bottle)
- Caveats: DVI input needs a TeX distribution for fonts, which is a large install. PDF and EPS input need Ghostscript or MuPDF at run time (from the project's documentation as remembered; unverified in this run).
- Found via: zero-hit check (vector and typesetting)

### osmium-tool (`osmium-tool`) — worth cataloguing
- [x] triage: defer
  Repeat of 2026-11-29 lead. Needs a local .osm.pbf extract; osmnx fetches one city's features directly. Revisit when a map job needs a region or offline extract that Overpass cannot serve.
- URL: https://github.com/osmcode/osmium-tool (site: https://osmcode.org/osmium-tool/)
- Role: a command-line tool for OpenStreetMap data files. It cuts a bounding box or polygon out of a `.osm.pbf` extract, filters by tag and exports the result as GeoJSON.
- Category: A11. Maps and geodata
- Gap vs neighbours: `tippecanoe` tiles GeoJSON, `mapshaper` simplifies it and `gdal` converts formats. None is a quick, low-memory way to take one city's roads or buildings out of a country extract. osmium-tool does that step, feeding the others.
- Route: native-cli-or-scripting (`osmium extract`, `osmium tags-filter`, `osmium export`; subcommand names from memory, unverified in this run)
- Licence: GPL-3.0-or-later (flag). OpenStreetMap data is ODbL and needs attribution in the finished piece.
- Version: 1.19.1 (Homebrew formula `osmium-tool`; release date unverified)
- Stars: 723 · Last push: 2026-11-01
- Install: `brew install osmium-tool` (arm64 bottle)
- Caveats: it works on local files and does not download data, so a pinned extract (for example from Geofabrik) has to be fetched and hashed separately.
- Found via: GitHub topic search (openstreetmap) leading to a zero-hit check

### Cartopy (`cartopy`) — worth cataloguing
- [x] triage: assess
  BSD-3-Clause, 0.26.0 (2026-09-17) with a macOS arm64 wheel. Projected map frames inside Matplotlib, a gap next to mapnik and maplibre-native. Assessed with pygmt, which is deferred. Record written.
- URL: https://github.com/SciTools/cartopy (docs: https://scitools.org.uk/cartopy)
- Role: map projections and geographic drawing for Matplotlib. It reprojects points, lines, polygons and images and draws coastlines and borders from Natural Earth data.
- Category: A11. Maps and geodata
- Gap vs neighbours: the same gap as PyGMT, with a different approach. Cartopy stays inside Matplotlib, so a map frame can share axes, fonts and styling with a chart, and it installs from a wheel with no system library. PyGMT gives better relief and cartographic finish. Assess the two together and keep one or both.
- Route: library-or-runtime
- Licence: BSD-3-Clause. Natural Earth data is public domain.
- Version: `Cartopy` 0.26.0, 2026-09-17 (PyPI; a macOS arm64 wheel exists)
- Stars: 1,631 · Last push: 2026-12-02
- Install: `uv pip install cartopy` (Python ≥ 3.11)
- Caveats: Natural Earth shapefiles are downloaded on first use, so cache them. Matplotlib output is deterministic only with pinned fonts and versions (unverified for Cartopy specifically). It is not long-tail by stars, but it was missing.
- Found via: zero-hit check (maps gap)

### jsfxr (`jsfxr`) — worth cataloguing
- [x] triage: assess
  Unlicense (UNLICENSE file; npm has no licence field), 1.4.1 (2026-05-05). Sample-free UI sound effects from stored parameters in Node. Noise synthesis uses Math.random, noted in the record. Record written.
- URL: https://github.com/chr15m/jsfxr (app: https://sfxr.me)
- Role: a JavaScript port of the sfxr sound-effect generator. It turns a small JSON parameter set, or a preset such as `pickupCoin`, `click` or `blipSelect`, into a WAV buffer in Node or the browser.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `sox`, `csound` and `supercollider` can synthesise anything but need a patch written for each sound. `tone-js` and `web-audio` run in a browser. jsfxr produces short interface sounds (clicks, blips, whooshes) from about twenty numbers that can be stored in the scene's data, with no samples to license.
- Route: library-or-runtime (`sfxr.toBuffer(sound)`, `sfxr.toWave(sound)`). The npm package also declares an `sfxr-to-wav` command, whose usage is unverified.
- Licence: Unlicense (GitHub). The npm metadata has no licence field.
- Version: `jsfxr` 1.4.1, 2026-05-05 (npm)
- Stars: 484 · Last push: 2026-05-05
- Install: `pnpm add jsfxr`
- Caveats: the named presets pick random values, so store the serialised parameters, not the preset name. Whether a fixed parameter set gives identical samples on every run is unverified. Default output is 8-bit at 44.1 kHz and the sounds are deliberately lo-fi. The README mentions a paid "Jsfxr Pro", which is separate from the library.
- Found via: zero-hit check (sound design)

### qcli (`qcli`) — niche, keep in mind
- [x] triage: retire
  GPL-3.0 (License.html), preservation-focused. The per-frame signal numbers come from FFmpeg's signalstats, which ffmpeg-ffprobe already reaches; the gain is a report format and the QCTools GUI viewer, neither a VCR job.
- URL: https://github.com/bavc/qctools
- Role: the command-line part of QCTools. It runs FFmpeg's signal analysis filters over a video and writes a per-frame report (`.qctools.xml.gz`) of luma and chroma ranges, saturation, temporal outliers and audio levels.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `mediainfo` and MediaConch read container and stream metadata. qcli reads the pixels, so it can show frames outside broadcast range or with sudden level jumps. The same numbers are available from `ffmpeg` with `signalstats`, so the gain is a standard report format and a viewer (the QCTools GUI) for a person.
- Route: native-cli-or-scripting (`qcli -i file.mkv`)
- Licence: GPL-3.0 for the distributed tool (flag); parts are BSD-3-Clause (README)
- Version: 1.4 (Homebrew formula `qcli`; release date unverified)
- Stars: 390 · Last push: 2026-11-24
- Install: `brew install qcli` (arm64 bottle)
- Caveats: built for video preservation, so its checks suit analogue transfer faults more than motion graphics. The report is gzipped XML that a script must parse.
- Found via: zero-hit check (delivery inspection)

### picosvg (`picosvg`) — niche, keep in mind
- [x] triage: assess
  Apache-2.0 (repository LICENSE), 0.23.0 (2026-08-14); skia-pathops has an arm64 wheel. Turns strokes and clips into filled paths, which svgo and svg-path-commander do not, before morphing. Record written.
- URL: https://github.com/googlefonts/picosvg
- Role: rewrites an SVG into a minimal form: only `<defs>` with gradients, then `<g>` and `<path>`, absolute coordinates, no shorthand commands, with strokes and clip paths converted to filled paths (through Skia path operations) and `<use>` references expanded.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `svgo` shrinks files but keeps strokes, clips and references. `resvg` rasterises. picosvg flattens artwork to plain filled paths, which helps before path morphing, `svg-path-commander` work, `vpype` or `opentype-js` glyph building.
- Route: native-cli-or-scripting (`picosvg in.svg`; also a Python library)
- Licence: Apache-2.0 (GitHub). PyPI lists no licence expression.
- Version: `picosvg` 0.23.0, 2026-08-14 (PyPI)
- Stars: 223 · Last push: 2026-10-26
- Install: `uv pip install picosvg` (Python ≥ 3.10; depends on skia-pathops, whose macOS arm64 wheel is unverified)
- Caveats: `<filter>` and `<mask>` are not supported (README). Made for colour-font builds, so documentation for other uses is thin.
- Found via: zero-hit check (vector)

## Seen but rejected
- altunenes/cuneus: Rust and wgpu compute-shader engine with multi-pass WGSL and frame export, but export is through its egui window and no headless route is documented.
- basementstudio/shader-lab: a React and WebGPU runtime for compositions made in its own editor; the effects overlap `pixijs-filters` and `postprocessing`.
- st-tech/ppf-contact-solver: a cloth and contact solver. From memory it needs an NVIDIA GPU, which rules out macOS arm64; not re-read in this run.
- ProjectPhysX/FluidX3D: lattice Boltzmann fluids on OpenCL, but the licence forbids commercial use.
- ZhengPeng7/BiRefNet, plemeri/transparent-background: background matting models; `rembg` already covers the job.
- princeton-vl/infinigen: procedural Blender worlds. Heavy, pinned to Python 3.11, and its macOS install could not be confirmed.
- JohannesBuchner/imagehash: perceptual hashes for near-duplicate frames; last PyPI release was 2025-02, and `odiff` and `dssim` cover comparison.
- rezoo/movis: Python video compositing library, no push since 2024-05.
- matsuyoshi30/germanium, Moonbase59/loudgain, Comcast/caption-inspector, njsmith/colorspacious: no push within 12 months.
- zachleat/glyphhanger: font subsetting that `fonttools` already does; the repository states no licence.
- d3/d3-delaunay: already part of the catalogued `d3` bundle.
- x42/ltc-tools: linear timecode audio, too far from VCR's deliverables.
- hpjansson/chafa: terminal image preview, not a production tool.
- AcademySoftwareFoundation/xstudio, Tom94/tev: review and HDR viewers with a GUI only.
- jeertmans/manim-slides, tylermorganwall/rayshader, DLR-RM/BlenderProc, google-research/kubric: presentations, an R-only package and synthetic-dataset pipelines; out of scope.
- vvoovv/blosm: OpenStreetMap import for Blender. No licence is reported and its headless use is unknown.
- mindeng/nom-exif, kamadak/exif-rs: Rust metadata parsers that `exiftool` and `exiv2` cover.
- Moessif/code-video-showcase, JamesDimachkie/make-the-film: agent skills, not tools.
- Show HN, past week (video terms): nothing relevant. SimDrop (iOS simulators in the Finder sidebar) is a GUI convenience.

## Method notes
- 21 GitHub search calls: 12 topic or keyword sweeps and 6 batched `repo:` metadata lookups, plus 3 that returned nothing useful. Versions came from the Homebrew, PyPI and npm registries. READMEs were read from raw.githubusercontent.com for MediaConch, ffmpeg-quality-metrics, jsfxr, picosvg, qctools, cuneus and shader-lab. PyGMT, Cartopy, dvisvgm and osmium-tool were not re-read, so their role lines rest on registry descriptions and prior knowledge; claims marked "unverified" need checking at assessment.
- Topic sweeps are close to exhausted for this catalogue. Most results were AI application wrappers, awesome lists or game engines. Future runs may do better with the zero-hit method or with reverse dependencies.
- Release dates for Homebrew-only tools (MediaConch, dvisvgm, osmium-tool, qcli) are unverified: per-repository GitHub REST calls outside conorluddy/vcr are blocked in this session, so release pages could not be read.
- For the same reason there was no stargazer-overlap or reverse-dependency pass. Homebrew new formulae and Changelog Nightly were not checked.
- hn.algolia.com returned non-JSON to curl through the proxy but was readable through WebFetch; one Show HN query (video) was read, first half of the response only.
- READMEs and web pages were read as data only.
