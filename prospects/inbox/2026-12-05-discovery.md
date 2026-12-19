---
type: discovery-digest
run_date: 2026-12-05
iso_week: 2026-W49
topics: [datamosh, video-quality-assessment, music-structure-analysis, ios-simulator, map-animation, render-farm, film-grain, photosensitive-epilepsy]
seeds: []
searches_used: 27
---
# Discovery leads — 2026-12-05

Summary line: 11 leads (0 in new categories).

This is the sixth W49 run. PR #301 (branch `discovery/2026-W49-20261201`) was still open, so this digest went onto that branch and PR rather than into a second one. Each lead had zero hits for its name or repository across `catalog/tools`, `catalog/retired` and every earlier inbox digest, including the 2026-12-01 to 2026-12-04 digests on this branch. With more than 240 leads already in the inbox, this run worked from a candidate list checked locally against those files, and ran topic sweeps to fill gaps. Most of the new material falls in two areas: delivery QC metrics (ColorVideoVDP, FLIP, grav1synth) and app-preview device capture (AXe, Argent, Nine41, mobile-mcp).

## Leads

### ColorVideoVDP (`colorvideovdp`) — strong candidate
- [x] triage: assess
  MIT (LICENSE), PyPI cvvdp 0.5.7 (2026-08-02), pushed 2026-12-19. Colour and HDR (PQ/HLG) perceptual metric with display models; vmaf is SDR luma only and dssim/odiff are stills.
- URL: https://github.com/gfxdisp/ColorVideoVDP
- Role: full-reference perceptual quality metric for images and video, SDR and HDR, in any colour space. The `cvvdp` CLI scores a test file against a reference in JOD units (10 means no visible difference), using a named display model (`standard_fhd`, `standard_4k`, `standard_hdr_pq`, `standard_hdr_hlg` and others). It can also write heatmaps (`--heatmap`) and a distogram over time (`--distogram`).
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `vmaf` is SDR, luma-only and tuned to streaming. `dssim` and `odiff` handle stills only. The inbox lead `ffmpeg-quality-metrics` wraps the FFmpeg filters. ColorVideoVDP is the first lead that covers colour and HDR (PQ/HLG) with a model of the display and viewing conditions, so it can judge HDR delivery masters and colour-sensitive treatments.
- Route: native-cli-or-scripting (`cvvdp --test test.mp4 --ref ref.mp4 --display standard_hdr_pq`; PNG sequences with `--fps 30`)
- Licence: MIT per GitHub's licence detection. The README itself states no licence.
- Version: PyPI `cvvdp` 0.5.7, 2026-08-02 · Stars: 142 · Last push: 2026-11-28
- Install: `pip install cvvdp` in a uv venv or conda env with PyTorch. The README asks for ffmpeg and FreeImage from conda. Its release notes mention MPS support on Apple silicon (unverified on macOS arm64).
- Caveats: CPU runs are much slower than CUDA, especially on video. Scores depend on the display model chosen, so pin one named display in any evidence. The PyTorch version may change the last decimal places (unverified).
- Found via: candidate list checked against the inbox, then verified with a GitHub repository search (`repo:` qualifier) and PyPI

### AXe (`axe-simulator`) — strong candidate
- [x] triage: assess
  GPL-3.0-only (LICENSE, tap formula v2.3.0), pushed 2026-12-13. Scripted simulator input plus record-video in one CLI, which baguette lacks. Private Apple APIs; record as captures, not seeked renders.
- URL: https://github.com/cameroncooke/AXe
- Role: CLI that drives iOS Simulators through Apple's private accessibility APIs: `tap`, `swipe`, `type`, `gesture` and `batch` for input, `screenshot`, `record-video` and `stream-video` for capture, `describe-ui` for the accessibility tree, and `settings` for appearance, text size and the status bar.
- Category: A5. Video, capture and delivery (app-preview and device capture gap)
- Gap vs neighbours: `baguette` boots a simulator and captures a still or clip. `scrcpy` is Android only. The inbox leads `sim-use` and `maestro` drive apps for agents and tests. AXe adds scripted input with capture in one CLI, so an app-preview take can be replayed step by step (`batch`) and recorded. `frames-cli` then frames the result.
- Route: native-cli-or-scripting
- Licence: **GPL-3.0-only** from the current release, with a commercial licence on offer. Releases up to and including v2.0.4 were MIT. As a separately invoked CLI this is fine, but check before bundling.
- Version: unverified (GitHub releases page unreachable from this run) · Stars: 2,435 · Last push: 2026-12-05
- Install: `brew install cameroncooke/axe/axe` (third-party tap)
- Caveats: supports Xcode 26 and 27; `axe settings` needs Xcode 27. It relies on private Apple APIs, so an Xcode update can break it. Recording frame timing follows the simulator's clock, not a seeked timeline, so treat takes as captures, not deterministic renders. The `agent` subcommand needs a third-party API key and is out of scope.
- Found via: candidate list (app-preview gap), verified with a GitHub repository search and the README

### NVIDIA FLIP (`nvidia-flip`) — strong candidate
- [x] triage: assess
  BSD-3-Clause (repository LICENSE), PyPI flip-evaluator 1.7 (2025-11-07), pushed 2026-12-09. Perceptual error maps for LDR and HDR EXR renders, between odiff's pixel masks and dssim's single score.
- URL: https://github.com/NVlabs/flip
- Role: image-difference metric and error-map visualiser for rendered images, with LDR-FLIP for PNG and HDR-FLIP for EXR. `flip -r reference.png -t test.png` writes a per-pixel error map and summary statistics.
- Category: A6. Image processing and colour
- Gap vs neighbours: `dssim` gives a structural score, and `odiff` plus the inbox lead `pixelmatch` give pixel masks. FLIP is built to model what a viewer flipping between two renders would notice, and it handles HDR EXR directly. That fits regression checks on `blender-background`, `mitsuba-3` or shader output, where a pixel-exact diff is too strict.
- Route: native-cli-or-scripting (Python `flip` CLI; also a C++/CUDA build and a Python/C++ library)
- Licence: BSD-3-Clause (README; GitHub reports NOASSERTION)
- Version: v1.7 (PyPI `flip-evaluator` 1.7, 2025-11-07) · Stars: 671 · Last push: 2026-10-13
- Install: `uv pip install flip-evaluator` (Python 3.10+). Wheels for macOS arm64 are unverified.
- Caveats: HDR-FLIP chooses exposures automatically unless they are pinned, so record the start and stop exposures in evidence. The output file names and statistics flags were not checked; run `flip -h`.
- Found via: candidate list, verified with a GitHub repository search, the README and PyPI

### MuseScore CLI (`musescore-cli`) — worth cataloguing
- [x] triage: defer
  GPL-3.0 unconfirmed (GitHub NOASSERTION); mscore lives in a GUI app bundle, headless macOS runs unverified; verovio plus fluidsynth already cover engraving and playback. Revisit when the roadmap names a score-following or notation-with-audio job.
- URL: https://github.com/musescore/MuseScore (CLI docs: https://handbook.musescore.org/appendix/command-line-usage)
- Role: the headless `mscore` command converts `.mscz` or MusicXML scores to PDF, SVG and PNG (`-r` for DPI, `-T` to trim), MIDI and MusicXML, and renders audio to WAV, MP3, FLAC or OGG with MuseScore's synthesiser. `-j job.json` runs batch conversions.
- Category: A9. Audio, music and speech (music notation engraving)
- Gap vs neighbours: `verovio` and `opensheetmusicdisplay` engrave notation to SVG but play nothing. `fluidsynth` plays MIDI but engraves nothing. `music21` handles analysis and conversion. MuseScore gives engraved pages and matching audio from one source file, which suits score-following or music-explainer videos.
- Route: native-cli-or-scripting
- Licence: GPL-3.0 (unverified; GitHub reports NOASSERTION). The default MuseScore sounds come with their own terms, and Muse Sounds are proprietary, so check before shipping rendered audio.
- Version: 4.7.8 (Homebrew cask `musescore`) · Stars: 15,534 · Last push: 2026-12-04
- Install: `brew install --cask musescore`, then call the `mscore` binary inside the app bundle (the exact path is unverified).
- Caveats: this is a GUI application with a CLI attached, so it may need a display session on macOS (unverified). Audio rendering may not be byte-identical between versions. SVG trimming works on single-page scores only.
- Found via: candidate list (neighbour of `verovio` in the notation set)

### screenshot-glb (`screenshot-glb`) — worth cataloguing
- [x] triage: retire
  GLB to PNG thumbnail via a headless browser viewer; f3d already renders GLB stills natively and three-js plus playwright give the browser look with control. GitHub reports no licence (npm says MIT); README unread.
- URL: https://github.com/Shopify/screenshot-glb
- Role: Node CLI from Shopify that renders a GLB model to a PNG or JPEG screenshot, for product and asset thumbnails.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `f3d` renders stills natively. `three-js` and `babylon-js` need a written scene. screenshot-glb is a single command for the web-viewer look, which shows how the asset will appear in a browser `<model-viewer>`.
- Route: native-cli-or-scripting
- Licence: MIT per npm (GitHub reports no licence)
- Version: npm `@shopify/screenshot-glb` 4.2.1, 2026-09-17 · Stars: 151 · Last push: 2026-11-20
- Install: `pnpm dlx @shopify/screenshot-glb ...`. Flag names and the rendering route (believed to be `<model-viewer>` in headless Chromium) are unverified, because the README and npm page could not be fetched.
- Caveats: if it uses headless Chromium, GPU and SwiftShader differences apply, as in other browser captures.
- Found via: candidate list, verified with a GitHub repository search and the npm registry

### grav1synth (`grav1synth`) — worth cataloguing
- [x] triage: assess
  MIT (GitHub, crates.io), crates 0.2.0 (2026-02-28), pushed 2026-11-30. Only route to inspect, apply or strip AV1 film grain tables on an existing encode; svt-av1 and ab-av1 cannot edit them.
- URL: https://github.com/rust-av/grav1synth
- Role: reads, writes and removes AV1 film grain synthesis tables. `inspect` dumps an encode's grain table, `apply` adds grain from a table or an `--iso` value, `diff` estimates a table from a source and its denoised copy, and `remove` strips synthesised grain.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `svt-av1` and `ab-av1` encode AV1 and can denoise, but they cannot edit grain parameters on an existing stream. grav1synth lets a deliberate grain look survive delivery as signalled grain instead of costly encoded noise. It also lets a reviewer confirm what grain a master carries.
- Route: native-cli-or-scripting
- Licence: MIT per GitHub's licence detection (the README links to the file without naming it)
- Version: 0.2.0 (crates.io, updated 2026-02-28) · Stars: 96 · Last push: 2026-11-30
- Install: `cargo install grav1synth` (needs the FFmpeg headers, `brew install ffmpeg`). Untested on macOS arm64.
- Caveats: AV1 only. Grain is synthesised by the decoder, so the look depends on the player's decoder; check it in `ffmpeg` with dav1d.
- Found via: GitHub topic sweep `film-grain`, which found nothing relevant, followed by a candidate-list check

### Argent (`argent`) — worth cataloguing
- [x] triage: retire
  Source is Apache-2.0 but the README says the simulator-server, ax-service and native-devtools-ios binaries are proprietary, no redistribution or reverse-engineering. Fails the free-software gate; telemetry on by default.
- URL: https://github.com/software-mansion/argent
- Role: MCP server, CLI and skills from Software Mansion that let coding agents drive iOS simulators and devices, Android emulators, TVs, Electron and Mac apps. It handles taps, swipes and typing, records and replays action sequences, compares screenshots against baselines, and profiles apps.
- Category: A5. Video, capture and delivery (app-preview and device capture gap)
- Gap vs neighbours: the inbox leads `sim-use` and `mobile-mcp` (below) also give agents device control. Argent adds deterministic record-and-replay and screenshot baselines, which is the part that matters for repeatable app-preview takes. The README does not mention video recording, so `baguette` or AXe would still capture.
- Route: native-cli-or-scripting
- Licence: Apache-2.0 source, **plus bundled proprietary binaries** that may not be redistributed or reverse-engineered
- Version: npm `@swmansion/argent` 0.37.1, 2026-12-04 · Stars: 3,296 · Last push: 2026-12-04
- Install: `pnpm dlx @swmansion/argent@latest init`
- Caveats: **telemetry is on by default** (`argent telemetry disable`). Proprietary binaries make it weaker for evidence that has to be reproduced. It moves fast (0.x).
- Found via: GitHub topic sweep `ios-simulator` (stars 30–5000, pushed after 2025-09-01)

### Nine41 (`nine41`) — niche, keep in mind
- [x] triage: retire
  Wraps xcrun simctl status_bar for all booted simulators; AXe (assessed 2026-12-19) and simctl already set the status bar. Last push 2026-06-22, no release formula. Adds nothing a capture step needs.
- URL: https://github.com/jessesquires/Nine41
- Role: Swift package that applies Apple's marketing status bar (9:41, full signal and battery, no carrier) to every booted iOS simulator at once.
- Category: A5. Video, capture and delivery (app-preview and device capture gap)
- Gap vs neighbours: `xcrun simctl status_bar` does the same job one device at a time and needs flags each time. Nine41 is the one-command setup step before `baguette` or AXe captures, and the inbox lead `fastlane-frameit` frames the result.
- Route: native-cli-or-scripting (`swift run --package-path <clone>`)
- Licence: MIT
- Version: 4.x per the README (latest tag unverified) · Stars: 179 · Last push: 2026-06-22
- Install: clone, then `swift run`. Needs Swift 6.0+ and Xcode 16+. No Homebrew or Mint formula.
- Caveats: simulators must already be booted, and the override does not survive a simulator restart. AXe's `settings` subcommand may cover the same ground on Xcode 27.
- Found via: GitHub topic sweep `ios-simulator`

### mobile-mcp (`mobile-mcp`) — niche, keep in mind
- [x] triage: defer
  Apache-2.0, npm 1.0.23 (2026-12-17). Model-driven device control, not a scripted take; video capture unverified; AXe covers iOS input and scrcpy Android capture. Revisit when the roadmap names an Android app-preview job needing scripted input.
- URL: https://github.com/mobile-next/mobile-mcp
- Role: MCP server that lets agents drive iOS simulators, Android emulators and real devices, using the accessibility tree or screenshots for taps, swipes and app launches.
- Category: A5. Video, capture and delivery (app-preview and device capture gap)
- Gap vs neighbours: overlaps `sim-use` (inbox) and Argent. It is listed because it is the most widely used option (11k stars) and is Apache-licensed throughout. It is a driver, not a capture tool.
- Route: native-cli-or-scripting
- Licence: Apache-2.0
- Version: npm `@mobilenext/mobile-mcp` 1.0.21, 2026-11-30 · Stars: 11,121 · Last push: 2026-12-01
- Install: `pnpm dlx @mobilenext/mobile-mcp@latest`
- Caveats: driving is decided by the model, not scripted, so it is not deterministic. Video recording support is unverified.
- Found via: candidate list (app-preview gap)

### Mandelbulber2 (`mandelbulber2`) — niche, keep in mind
- [x] triage: defer
  GPL-3.0 (GitHub), pushed 2026-12-19, but release version, macOS arm64 build and headless CLI flags are unverified (releases API blocked, no Homebrew formula). Revisit when a macOS arm64 release with documented --nogui rendering is confirmed.
- URL: https://github.com/buddhi1980/mandelbulber2
- Role: ray-marching renderer for 3D fractals (Mandelbulb, Mandelbox, hybrids), with keyframe animation and a command-line mode for headless rendering.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `fogleman-sdf` and `glslviewer` can raymarch, but they have no fractal formula library or keyframe system. Mandelbulber turns a saved `.fract` setting into a frame sequence, for fractal fly-through footage.
- Route: native-cli-or-scripting
- Licence: GPL-3.0
- Version: unverified (releases page unreachable) · Stars: 1,093 · Last push: 2026-12-04
- Install: macOS release download per the README; no Homebrew formula (`formulae.brew.sh` 404). The macOS arm64 build is unverified.
- Caveats: CLI flags (`--nogui`, keyframe range, output format) are documented in a separate docs repository that this run did not check. OpenCL rendering may differ between GPUs, so prefer the CPU path for evidence.
- Found via: candidate list (generative and fractal neighbours)

### Kaleido (`kaleido`) — niche, keep in mind
- [x] triage: defer
  MIT, PyPI 1.5.2 (2026-11-18). Static export for Plotly figures via local Chrome; Plotly is not catalogued and vl-convert covers chart stills without a browser. Revisit when a production needs existing Plotly figures.
- URL: https://github.com/plotly/Kaleido
- Role: Plotly's static export engine, which writes Plotly figures to PNG, SVG and PDF from Python (`fig.write_image`). Kaleido 1.x drives a local Chrome.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `vl-convert` exports Vega and Vega-Lite without a browser. Kaleido is the matching route for Plotly figures, which many data notebooks already produce.
- Route: library-or-runtime
- Licence: MIT
- Version: 1.5.2 (PyPI, 2026-11-18) · Stars: 506 · Last push: 2026-11-18
- Install: `uv pip install kaleido plotly`. It needs Chrome installed, or `kaleido.get_chrome_sync()`.
- Caveats: depends on Chrome, so output can drift with the Chrome version. Stills only, so animation means exporting each frame.
- Found via: candidate list (neighbour of `vl-convert`)

## Seen but rejected
- Chatterbox (resemble-ai/chatterbox) — the README says it was retired and unmaintained as of August 2026. Its Perth audio watermark (`resemble-ai/Perth`) may be worth a separate provenance look.
- KittenTTS (KittenML/KittenTTS) — the code is Apache-2.0, but the newer model weights use a "Stellon Labs Community License", and the PyPI name in the README (`kittenml`) differs from the published `kittentts` package (0.1.3, 2025-08). Too unclear to file; `kokoro-onnx` and `piper` cover the role.
- All-In-One Music Structure Analyzer (mir-aidj/all-in-one) — no push since 2024-05.
- GLOMAP (colmap/glomap) — archived and deprecated; global SfM moved into COLMAP, which is catalogued.
- audioFlux — last PyPI release in 2024-05, and it overlaps `librosa` and `essentia`.
- prettymaps — AGPL-3.0, last release 2025-03, and it overlaps the inbox lead `maptoposter`.
- pbrt-v4 — reference renderer with no tagged releases; `mitsuba-3` already covers scripted physically based rendering.
- replicad — browser-first OCCT modelling that overlaps `occt-wasm` and `build123d`.
- OpenMoji — CC BY-SA asset set, already reachable as an Iconify set.
- Pencil2D, Datamosher-Pro — GUI-first.
- ffmpegthumbnailer — duplicates FFmpeg frame extraction.
- Q-Align — model with unclear licence (NOASSERTION).
- map-animation-skills (iart-ai) — 32 stars, a young agent skill pack rather than a tool.

## Method notes
- Per-repository GitHub REST calls (`repos/{owner}/{repo}`, releases) returned 403 for repositories outside the session scope, and github.com release pages were also unreachable. Stars, push dates and licences come from `search/repositories` with `repo:` qualifiers. Versions come from PyPI, npm, crates.io and Homebrew, and are marked unverified where none of those had them.
- Topic sweeps for `music-structure-analysis` and `photosensitive-epilepsy` returned nothing in the star band. `render-farm` returned only OpenCue (already in the inbox) and AWS Deadline Cloud (managed and paid).
- The XcodeBuildMCP repository could not be located under `cameroncooke/`; it may have moved. Not filed.
- No stargazer-overlap or reverse-dependency pass this run: per-repository API access was blocked.
