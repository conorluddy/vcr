---
type: discovery-digest
run_date: 2026-11-29
iso_week: 2026-W48
topics: [image-diff, dxf, watermarking, hls, open-access, terrain-tiles]
seeds: []
searches_used: 30
---
# Discovery leads — 2026-11-29

Summary line: 12 leads (0 in new categories).

This is the seventh W48 run. The earlier W48 digests are merged and no `discovery/` PR is open. As in the last three runs, most leads come from a list of established tools in the gap areas (provenance, maps, device capture, delivery, agent-facing review). Each name was grepped against every `catalog/tools` record, every `catalog/retired` file and every inbox digest, and only names with zero hits were kept. A small GitHub topic sweep (topics not used by earlier digests) added Video Seal and confirmed TrustMark, and a Show HN pass for the past week found one young lead, listed under rejected. Several leads are larger than long-tail size; each is listed because it fills a named gap.

## Leads

### Takumi (`takumi`) — strong candidate
- [x] triage: assess
  MIT OR Apache-2.0 on npm; takumi-js and @takumi-rs/core 2.23.2 released 2026-12-12; pushed 2026-12-19. Raster, SVG and @keyframes animation from one tree without a browser, past satori plus resvg.
- URL: https://github.com/kane50613/takumi (docs: https://takumi.kane.tw)
- Role: Rust layout engine that renders JSX, HTML and CSS to PNG, JPEG, WebP, SVG, PDF or a paint tree without a headless browser. It also renders CSS `@keyframes` or timed scenes to animated WebP, APNG, GIF or a frame sequence (`renderAnimation({ fps, scenes })`).
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `satori` produces SVG only and needs `resvg` for raster. Takumi gives raster, SVG and PDF from one tree, with grid and table layout, HarfRust shaping, bidi, Arabic and CJK text. It ships a satori migration guide. `plutobook` covers HTML/CSS to PDF and images but has no animation output. `playwright` stays the route when a scene needs scripts or full browser CSS.
- Route: library-or-runtime (Node napi `@takumi-rs/core`, WASM `@takumi-rs/wasm`, Rust crate `takumi`, plus `takumi-cli`)
- Licence: MIT OR Apache-2.0 (npm); the GitHub API reports Apache-2.0. Bundled third-party code is listed in THIRD-PARTY-NOTICES.md.
- Version: `@takumi-rs/core` 2.22.1, 2026-11-20 (npm)
- Stars: 3,228 · Last push: 2026-11-29
- Install: `pnpm add @takumi-rs/core` (prebuilt binaries for macOS arm64 listed)
- Caveats: it supports a subset of browser CSS and runs no page scripts. In PDF output, `blur()`, `drop-shadow()` and `backdrop-filter` are not drawn. Whether the frames from `renderAnimation` are seekable by time (render frame N alone) is unverified. Byte-identical output across runs is unverified.
- Found via: zero-hit check of satori alternatives

### TrustMark (`trustmark`) — strong candidate
- [x] triage: assess
  LICENSE is MIT, README says it covers code and model files; PyPI 0.9.2 (2026-09-08); pushed 2026-11-11; CPU shown. No catalogued tool watermarks pixels; complements c2patool after metadata is stripped.
- URL: https://github.com/adobe/trustmark
- Role: invisible watermark for images of any resolution, from Adobe. It encodes and decodes a 100-bit payload with configurable BCH error correction, and can remove the watermark. It also has an example of declaring the watermark in a C2PA manifest, as a durable link back to the manifest after metadata is stripped.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `c2patool` and `c2pa-ts` write and read manifests in metadata, which re-encoding or social upload strips. TrustMark puts a recoverable identifier in the pixels. No catalogued tool does invisible watermarking.
- Route: library-or-runtime (Python `trustmark`. ONNX ports: a JS decoder, a Rust implementation and a C++ runner)
- Licence: MIT. The README says this covers the code and the model files downloaded on first use. The GitHub API reports NOASSERTION, so confirm against the LICENSE file.
- Version: 0.9.2, 2026-09-08 (PyPI); no GitHub releases
- Stars: 191 · Last push: 2026-11-11
- Install: `uv pip install trustmark` (pulls PyTorch; Python ≥ 3.8.5)
- Caveats: model checkpoints are downloaded at first use (the host moved to S3 in April 2026), so pin the files. Encoding is neural, so bit-exact output across CPU builds or library versions is unverified. The README documents no CLI. Robustness to video re-encode frame by frame is unverified.
- Found via: GitHub topic `watermarking`; zero-hit check of provenance tools

### Shaka Packager (`shaka-packager`) — strong candidate
- [x] triage: retire
  BSD-3-Clause, pushed 2026-11-04, but it adds nothing over the catalogued gpac (MP4Box), which already packages DASH and HLS from VCR masters; streaming ladders are outside VCR's usual delivery.
- URL: https://github.com/shaka-project/shaka-packager
- Role: CLI that packages encoded media into DASH and HLS (CMAF, fMP4, TS, WebM), with multiple renditions, subtitle tracks (WebVTT, TTML) and optional encryption. A companion `mpd_generator` builds manifests.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `ffmpeg` can mux HLS but has limited DASH and CMAF manifest control. `gpac` (MP4Box) is the closest neighbour. Shaka Packager is a single static binary aimed only at streaming packaging, and the common choice for producing streaming-ready ladders from VCR masters.
- Route: native-cli-or-scripting
- Licence: BSD-3-Clause (LICENSE file; the GitHub API reports NOASSERTION)
- Version: v3.9.3, 2026-07-27
- Stars: 2,674 · Last push: 2026-11-04
- Install: release binary `packager-osx-arm64` (no Homebrew formula found)
- Caveats: packaging is stream copy and should be deterministic, but segment timestamps follow the input. Byte-identical manifests across runs are unverified.
- Found via: zero-hit check of delivery and packaging tools

### Mapterhorn (`mapterhorn`) — strong candidate
- [x] triage: defer
  Code BSD-3-Clause; terrain data licences are listed only at mapterhorn.com/attribution, which was unreachable, and no versioned release exists. Revisit when the per-source data terms are read and a terrain map scene is planned.
- URL: https://github.com/mapterhorn/mapterhorn (site: https://mapterhorn.com)
- Role: public global terrain tiles, built from 151 open elevation sources. Served as Terrarium-encoded 512 px WebP at `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp`, a drop-in replacement for the AWS/Tilezen elevation tiles. The repo holds the build pipelines and source catalogue, and per-source tarballs are downloadable.
- Category: A13. Reference data and asset sources
- Gap vs neighbours: `elevation-eio` clips raw DEM GeoTIFFs and needs GDAL. Mapterhorn gives ready-made `raster-dem` tiles that `maplibre-native` or `chiitiler` can use for hillshade and 3D terrain in map motion, with no preprocessing.
- Route: remote-api
- Licence: code BSD-3-Clause. Data: mixed per source (`attribution.json` lists CC BY 4.0 ×40+, US Government public domain ×34, Licence Ouverte 2.0 ×21, Datenlizenz Deutschland, GSI Japan terms, CC0 and others). Attribution is required, and some terms (e.g. GSI Japan) need a careful read.
- Version: unverified (no GitHub releases; CHANGELOG.md exists)
- Stars: 454 · Last push: 2026-11-23
- Install: none; fetch tiles over HTTPS, or the bulk files listed on the site's Data Access page (unverified)
- Caveats: a remote tile service can change under a render, so cache tiles per job for reproducibility. Whether PMTiles bulk downloads are offered is unverified.
- Found via: GitHub search `topic:terrain-tiles` (empty) → zero-hit check of terrain sources

### fastlane frameit (`fastlane-frameit`) — strong candidate
- [x] triage: defer
  fastlane is MIT, but frameit downloads device frames from fastlane/frameit-frames and Apple Design Resources with unstated terms; frames-cli already frames stills. Revisit when the frame images' licence is confirmed free for redistribution.
- URL: https://docs.fastlane.tools/actions/frameit/ (repo: https://github.com/fastlane/fastlane)
- Role: puts device frames around iOS, macOS and Android screenshots. A `Framefile.json` sets a background, padding and localised title and keyword text, per screenshot by filename filter.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `frames-cli` frames stills; frameit adds App Store-style title and background layout and `.strings` localisation, which fits a localised app-preview set. It works on output from `baguette`/`simctl` capture.
- Route: native-cli-or-scripting (`fastlane frameit`, `fastlane run frame_screenshots`)
- Licence: fastlane is MIT. The device frame images download from the `fastlane/frameit-frames` repo; newer ones come from Apple Design Resources. Their terms are not stated on the docs page, so flag them for review before shipping frames in a deliverable.
- Version: fastlane 2.242.0 (Homebrew); release date unverified
- Stars: 42,538 (whole fastlane repo) · Last push: 2026-11-28
- Install: `brew install fastlane` (needs ImageMagick)
- Caveats: still images only. Text rendering depends on the ImageMagick fonts on the system, so pin fonts. The frames download on first run, so pin `device_frame_version`. Devices listed go up to iPhone 17 Pro Max; iPhone Air is not listed.
- Found via: zero-hit check of app-preview and device-frame tools

### osmium-tool (`osmium-tool`) — worth cataloguing
- [x] triage: defer
  GPL-3.0 CLI, Homebrew 1.19.1, pushed 2026-12-13. Needs a local .osm.pbf extract; osmnx (assessed 2026-11-28) fetches one city's features directly. Revisit when a map job needs a region or offline extract that Overpass cannot serve.
- URL: https://github.com/osmcode/osmium-tool (docs: https://osmcode.org/osmium-tool/)
- Role: fast CLI for OpenStreetMap data. It extracts a bounding box or polygon from a planet or regional `.osm.pbf`, filters by tag, converts to GeoJSON or OPL, and merges or applies change files.
- Category: A11. Maps and geodata
- Gap vs neighbours: `tippecanoe` and `mapshaper` take GeoJSON in, and `gdal` reads OSM slowly. osmium is the standard first step from a Geofabrik extract to the small GeoJSON a map scene needs (roads, coastline, buildings for one city).
- Route: native-cli-or-scripting
- Licence: GPL-3.0-or-later (CLI use only, nothing linked into VCR)
- Version: 1.19.1 (Homebrew); release date unverified
- Stars: 722 · Last push: 2026-11-01
- Install: `brew install osmium-tool`
- Caveats: output is deterministic for a fixed input extract; pin the extract date, because OSM data changes daily. ODbL attribution applies to the data.
- Found via: zero-hit check of OSM tooling

### c2pa-python (`c2pa-python`) — worth cataloguing
- [x] triage: defer
  MIT OR Apache-2.0; PyPI 0.39.2 (2026-12-18), pre-1.0 with fast minor bumps; 113 stars. c2patool already signs from any pipeline as a CLI. Revisit when a 1.0 ships or a Python step cannot shell out to c2patool.
- URL: https://github.com/contentauth/c2pa-python
- Role: official Python binding for `c2pa-rs`. It reads, validates, builds and signs C2PA manifests from a Python pipeline.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `c2patool` is the CLI and `c2pa-ts` reads in Node. This is the in-process signing route for Python render steps (Blender, build123d, drawsvg) without shelling out.
- Route: library-or-runtime
- Licence: MIT OR Apache-2.0
- Version: 0.39.0, 2026-11-12 (PyPI)
- Stars: 110 · Last push: 2026-11-28
- Install: `uv pip install c2pa-python` (Python ≥ 3.10)
- Caveats: pre-1.0 and changing fast (0.x minor bumps). Signatures include timestamps, so signed bytes differ per run by design.
- Found via: zero-hit check of provenance tools

### pixelmatch (`pixelmatch`) — worth cataloguing
- [x] triage: defer
  ISC; npm 8.0.0 (2026-10-06). odiff already gives pixel diffs with anti-aliasing tolerance for VCR checks; pixelmatch's edge is running in a browser. Revisit when the P3 review pages need an in-browser frame diff.
- URL: https://github.com/mapbox/pixelmatch
- Role: small pixel-level image comparison library with anti-aliasing detection. It writes a diff image and returns the mismatched pixel count, and a `pixelmatch` CLI is included.
- Category: A6. Image processing and colour
- Gap vs neighbours: `odiff` is a native binary and `dssim` is perceptual. pixelmatch is pure JS with no dependencies, so it runs inside a Node or browser check for render regression and determinism tests, with a tunable threshold and anti-aliasing tolerance.
- Route: library-or-runtime
- Licence: ISC
- Version: 8.0.0, 2026-10-06 (npm)
- Stars: 7,036 · Last push: 2026-11-24
- Install: `pnpm add pixelmatch` (images must be decoded to RGBA first, e.g. with `pngjs`)
- Caveats: the two images must be the same size; no alpha-aware perceptual weighting.
- Found via: GitHub topic `image-diff`; zero-hit check

### ezdxf (`ezdxf`) — worth cataloguing
- [x] triage: defer
  MIT; PyPI 1.4.5 (2026-10-16); pushed 2026-12-19. Plausible DXF-to-SVG import, but no brief, example or roadmap item brings client DXF yet. Revisit when a brief supplies DXF or CAD drawings as input.
- URL: https://github.com/mozman/ezdxf
- Role: Python library to read, write and render DXF. Its drawing add-on exports SVG, PDF or PNG from DXF, and it includes an `ezdxf draw` CLI.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `build123d` exports DXF and `vpype` reads SVG, but nothing catalogued reads DXF supplied by a client (floor plans, CAD drawings) to turn it into SVG for a scene or plot.
- Route: library-or-runtime
- Licence: MIT
- Version: 1.4.5, 2026-10-16 (PyPI)
- Stars: 1,548 · Last push: 2026-11-26
- Install: `uv pip install ezdxf` (optional `matplotlib` or `PyMuPDF` backends for raster or PDF)
- Caveats: the drawing add-on approximates some entities (hatches, complex linetypes); test SVG output for determinism.
- Found via: GitHub topic `dxf`; zero-hit check

### pycaption (`pycaption`) — worth cataloguing
- [x] triage: defer
  Apache-2.0; PyPI 2.3.17 (2026-11-17). ttconv already covers SCC, TTML and SRT and pysubs2 covers WebVTT; the addition is SAMI. Revisit when a delivery spec asks for SAMI or ttconv's SCC output fails a check.
- URL: https://github.com/pbs/pycaption
- Role: PBS's Python library to read and write caption formats: SCC (CEA-608), DFXP/TTML, SAMI, SRT and WebVTT, with positioning and styling carried across where the formats allow.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `ttconv` covers TTML, IMSC, SCC and SRT; `pysubs2` covers ASS, SRT and WebVTT. pycaption adds SAMI and is a second route to SCC, written by a broadcaster that uses it for delivery. It is useful when a broadcaster asks for SCC or SAMI sidecars.
- Route: library-or-runtime
- Licence: Apache-2.0
- Version: 2.3.17, 2026-11-17 (PyPI)
- Stars: 272 · Last push: 2026-11-17
- Install: `uv pip install pycaption` (Python ≥ 3.10)
- Caveats: some styling is lost converting between formats; how faithful its SCC writer is to the 608 spec is unverified against a reference decoder.
- Found via: zero-hit check of caption tooling

### Tectonic (`tectonic`) — worth cataloguing
- [x] triage: defer
  MIT; crates.io 0.17.0 (2026-07-27); pushed 2026-08-01; fetches its package bundle over the network on first use. mathjax and typst cover current needs. Revisit when a brief brings LaTeX or TikZ source to render.
- URL: https://github.com/tectonic-typesetting/tectonic
- Role: self-contained TeX/LaTeX engine (XeTeX-based) that downloads only the packages a document needs. It compiles to PDF in one command with no TeX Live install.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `mathjax` covers maths only and `typst` is a different language. Tectonic is the light route for LaTeX-only sources: TikZ or PGFPlots figures, `chemfig`, or a client's existing `.tex`, turned to PDF and then to SVG (via `pdftocairo` or Inkscape).
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 0.17.0 (Homebrew); release date unverified
- Stars: 5,269 · Last push: 2026-08-01
- Install: `brew install tectonic`
- Caveats: the package bundle is fetched over the network on first use, so pin the bundle URL or cache it for reproducible builds. Commit activity has slowed (last push August 2026).
- Found via: zero-hit check of typesetting engines

### Video Seal (`videoseal`) — niche-keep-in-mind
- [x] triage: defer
  MIT code and models per README; PyPI 1.0.1 dates from 2025-07-21; docs pin torch 2.4.0 with CUDA 12.1 and do not document CPU or MPS. Revisit when CPU or Apple-silicon inference is documented.
- URL: https://github.com/facebookresearch/videoseal
- Role: Meta's neural invisible watermarking for video and images, with audio and video embedding from one video file (`inference_av.py`). Newer PixelSeal and ChunkySeal models were added in December 2025.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: it extends `trustmark` (above) from stills to video, made to survive re-encoding.
- Route: library-or-runtime
- Licence: MIT. The README says models, training code and evaluation tools are MIT; confirm the weights' terms on the model cards.
- Version: PyPI 1.0.1, 2025-07-21; no GitHub releases; repo pushed 2026-11-10
- Stars: 829 · Last push: 2026-11-10
- Install: unverified on macOS arm64; the docs pin torch 2.4.0 with CUDA 12.1, and CPU or MPS use is not documented
- Caveats: loads the whole video into memory; GPU-centric; not deterministic by design.
- Found via: GitHub topic `watermarking`

## Seen but rejected
- Riffsheet (riffkit/riffsheet) — agent skill that breaks a short video down shot by shot with cuts, captions, loudness and word times (MIT). Relevant to agent-facing review next to `claude-real-video`, but created 2026-11-27 with 7 stars; revisit in a few weeks.
- libcaption (szatmary/libcaption) — CEA-608/708 encoder and decoder, MIT; last push 2025-07-29, outside the 12-month activity window.
- Bento4 — MP4, DASH and HLS toolkit; GPL-2.0 (with a commercial option) and overlaps `gpac` and Shaka Packager above.
- jpegli (google/jpegli) — improved JPEG encoder, BSD-3; no Homebrew formula found and the install route on macOS arm64 is unverified this run.
- WhiteboxTools (jblindsay/whitebox-tools) — geospatial terrain analysis, MIT; Python wrapper last released 2025-02 and the binary install route is unverified.
- PyMeshLab — GPL-3.0, last release 2026-01; `trimesh`, `open3d` and `meshoptimizer` already cover VCR mesh work.
- datashader — general big-data rasteriser for charts; outside VCR's chart scale, and `d3` and `vl-convert` cover it.
- sdfx (deadsy/sdfx) — Go SDF CAD; `fogleman-sdf` and `manifold` cover it.
- three-edge-projection — edge projection for three.js meshes; too narrow for now.
- mp4-muxer and webm-muxer — superseded by `mediabunny` (same author).
- streamtop — live-stream monitoring, not production.

## Method notes
- Per-repository GitHub REST calls (`repos/<owner>/<name>`, `/releases/latest`) are blocked by session scope; stars, push dates and licences came from `search/repositories` with `repo:` qualifiers. Versions came from PyPI, npm and formulae.brew.sh, plus the Shaka Packager releases page.
- GitHub redirects for `/releases/latest` did not resolve through the proxy, so Homebrew versions for osmium-tool, fastlane and tectonic have no release date.
- The first Show HN query failed because of URL encoding and the second worked; the past week's Show HN posts held almost nothing in scope.
- Reverse-dependency, stargazer-overlap, Homebrew new-formulae and Changelog Nightly passes were not run this time; the budget went to verification.
- `seeds: []` because no seed-neighbour or stargazer pass ran.
