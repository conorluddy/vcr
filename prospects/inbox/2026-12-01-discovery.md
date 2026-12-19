---
type: discovery-digest
run_date: 2026-12-01
iso_week: 2026-W49
topics: [soft-body, xmp, vector-tiles, device-mockup, sdf, typesetting, svg-animation, fluid-simulation, content-credentials, photosensitivity, wcag-contrast, map-animation, globe, cloth, particles, screen-recording, procedural-generation, generative-art, pen-plotter, gltf, audio-analysis, subtitles, terminal-recording, lut, color-grading, motion-graphics, video-editing]
seeds: []
searches_used: 40
---
# Discovery leads — 2026-12-01

Summary line: 9 leads (0 in new categories).

This is the second W49 run. `discovery/2026-W49` (PR #299, the 2026-11-30 digest) is already merged, so this run uses the branch `discovery/2026-W49-20261201`, as earlier weeks did for their later runs. No `discovery/` PR is open. Each repository name was grepped (case-insensitive) against every `catalog/tools` record, every `catalog/retired` file and every inbox digest, and only names with zero hits were kept. Most hits from the topic sweep (manby, tylertoo, versatiles, tilemaker, splashsurf, Particles4All, metadata-extractor, boxesandglue, open-screenshot-generator and others) were already in the inbox. Repository metadata comes from the GitHub search API. Versions come from npm and PyPI, and the claims about each tool come from its README.

## Leads

### ManimGX (`manimgx`) — strong candidate
- [x] triage: defer
  Wheel licence is MIT plus GPL and CC-BY-SA bundled parts; 0.1.1 (2026-10-07), last commit 2026-10-23; determinism on wgpu unverified; manim-community covers the job. Revisit when a 0.2 release ships with a CPU or PNG-sequence route.
- URL: https://github.com/academa-labs/manimgx (docs: https://manimgx.academa.ai)
- Role: renders Manim Community Edition–style Python scenes (2D and 3D, LaTeX or Typst maths) to MP4 with a Rust and wgpu engine. `manimgx inspect` writes storyboards and 2D layout checks at chosen times, and `self.say()` syncs animation to speech.
- Category: A7. Native applications and procedural tools (beside `manim-community`)
- Gap vs neighbours: `manim-community` needs Cairo/OpenGL and a LaTeX install, and has no layout checker. ManimGX keeps the same scene API, typesets with Typst (no LaTeX install), adds PBR 3D lighting (adapted from Filament) and gives agents a frame-inspection command. The README has a "Coming from Manim CE" page on where behaviour differs.
- Route: native-cli-or-scripting (`manimgx render scene.py`; also a Python library and an npm/Pyodide browser build)
- Licence: MIT for its own code. The wheel's licence expression also lists GPL-2.0-or-later, LGPL-2.1-or-later, GPL-3.0-or-later WITH Font-exception, CC-BY-SA-3.0 and others for bundled components (x264 is GPL), so check redistribution before shipping the wheel.
- Version: `manimgx` 0.1.1, 2026-10-07 (PyPI; a macOS arm64 abi3 wheel exists); npm `manimgx` 0.1.1
- Stars: 2970 · Last push: 2026-11-30 (repo created 2026-10-05)
- Install: `uv pip install manimgx` (Python ≥ 3.13)
- Caveats: very young (0.1.x). GPU rendering through wgpu/Metal, so it is unverified whether frames are bit-identical across runs or machines. The Linux wheels fall back to the lavapipe CPU renderer, and whether a CPU path exists on macOS is unverified. Output is H.264 MP4. A PNG-sequence or alpha export is unverified.
- Found via: GitHub keyword search (photosensitive OR epilepsy video, an unrelated hit) leading to a zero-hit check

### Rev2D (`rev2d`) — strong candidate
- [x] triage: defer
  MIT, but 0.1.0 not on npm, no tags, 53 stars, last commit 2026-10-06; the byte-identical claim is unreproduced. Revisit when Rev2D publishes a tagged npm release.
- URL: https://github.com/RevStudio/Rev2D
- Role: Live2D/Spine-style 2D rigging and animation (bones, warp deformers, IK, physics, layered animations) in a single `*.r2d.json` file. A headless renderer in pure TypeScript writes PNGs, PNG sequences, GIFs and contact sheets. It has a 35-command CLI with `--json` output and an MCP server.
- Category: A2. Animation and authored assets
- Gap vs neighbours: `rive-web`, `dotlottie` and `lottie-web` play rigs authored in a GUI editor. Rev2D lets an agent write and edit the rig as text and check it with `validate`, `sheet --sweep`, `inspect` and `analyze` (loop-seam and physics-clamp reports). It also imports Spine skeletons and Live2D motions. The README says renders are deterministic: no GPU, browser, clock or randomness, and the test suite checks that PNGs and GIFs come out byte-identical.
- Route: native-cli-or-scripting (`rev2d render`, `rev2d sheet`; also a library export)
- Licence: MIT. Exporting to Spine runtimes may bring in the Spine Runtimes licence, which needs a Spine Editor licence (unverified for this route).
- Version: `rev2d` 0.1.0 in package.json, not published to npm (npm 404). No release date.
- Stars: 53 · Last push: 2026-10-06 (repo created 2026-09-25)
- Install: clone, then `npm install` and build; run with `node bin/rev2d.js` (Node ≥ 22)
- Caveats: very young, a single organisation and not on npm. The byte-identical claim comes from the README and has not been reproduced. The editor's AI panel runs Codex or Claude Code itself, so keep it out of headless runs.
- Found via: GitHub keyword search ("deterministic render cli") leading to a zero-hit check

### appshots (`appshots`) — strong candidate
- [x] triage: retire
  MIT, npm 1.2.1 (2026-02-27); stills-only device framing that frames-cli already covers; App Store size checks are marketing, not a VCR video job. Frame artwork licence unverified.
- URL: https://github.com/albertnahas/appshots
- Role: a CLI that puts screenshots into device frames (26 presets) with backgrounds, shadows and headline text, captures pages through Playwright and checks the results against App Store size rules.
- Category: A5. Video, capture and delivery (gap area: app-preview and device capture)
- Gap vs neighbours: `frames-cli` frames stills, and fastlane frameit (already in the inbox) needs the Ruby fastlane stack. appshots is a single npm CLI with a `validate` step for store sizes and a config file for batch runs, which suits generating stills for app-preview cards in a pipeline.
- Route: native-cli-or-scripting (`npx appshots frame ./shots --device iphone-6.9`)
- Licence: MIT. Where the device-frame artwork comes from, and its licence, is unverified.
- Version: `appshots` 1.2.1, 2026-02-27 (npm)
- Stars: 30 · Last push: 2026-11-22
- Install: `pnpm add -D appshots` (`capture` also needs `playwright`)
- Caveats: stills only, with no video framing. Text rendering depends on the fonts installed on the system (unverified).
- Found via: GitHub keyword search ("device frame screenshot cli")

### LeClap / ffmpeg-video-composer (`leclap`) — worth cataloguing
- [x] triage: defer
  MIT, @leclap/cli moved from 0.6.0 to 0.11.1 in eight weeks, 36 stars; VCR composes in-house (ADR 0001) and drives ffmpeg-ffprobe directly. Revisit when LeClap reaches 1.0 and a JSON-template edit job appears.
- URL: https://github.com/heristop/leclap (docs: https://leclap.dev)
- Role: compiles a JSON video template (footage, titles, LUTs, speed ramps, freeze frames, music) into an FFmpeg command and renders locally, from a CLI, an MCP server, Node or the browser (FFmpeg WASM).
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `editly` is demoted (it needs native headless-gl and its npm release is stale), and `mlt-melt` uses MLT XML. LeClap is the same declarative idea, maintained, with a schema, `validate` and a `diagnose` command that reports which FFmpeg filters are missing.
- Route: native-cli-or-scripting (`npx @leclap/cli init`, `npm run render`); engine library `ffmpeg-video-composer`
- Licence: MIT (code). The README links a TRADEMARK.md for the name.
- Version: `@leclap/cli` 0.6.0 and `ffmpeg-video-composer` 3.2.0, last npm publish 2026-10-23
- Stars: 36 · Last push: 2026-12-01
- Install: `pnpm dlx @leclap/cli init hello` (Node ≥ 24.11; bundles `ffmpeg-static` when no FFmpeg is on the PATH)
- Caveats: the README promises the same output for the same input "per platform" only. Homebrew's current FFmpeg lacks `drawtext`, according to the README, so titles drop silently unless another FFmpeg is used. A bundled ffmpeg-static would be a second FFmpeg alongside the catalogued one.
- Found via: GitHub keyword search ("deterministic render cli")

### c2pa-node and c2pa-web (`c2pa-node`) — worth cataloguing
- [x] triage: assess
  MIT, official CAI monorepo, npm 0.12.5 (2026-12-18), prebuilt macOS arm64 binaries per README. Signs manifests in-process from Node, which c2pa-ts cannot.
- URL: https://github.com/contentauth/c2pa-js
- Role: the official Content Authenticity Initiative JavaScript libraries. `@contentauth/c2pa-node` reads, validates and signs C2PA manifests in Node (native bindings to c2pa-rs), and `@contentauth/c2pa-web` reads them in the browser.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `c2patool` is a CLI, and `c2pa-ts` is a pure-TypeScript reader that does not sign. c2pa-node signs in-process from a Node pipeline, which `c2pa-ts` cannot do and `c2patool` only does by shelling out. The c2pa-node-v2 repository was merged into this monorepo in June 2026, and the older c2pa-js now lives in c2pa-js-legacy.
- Route: library-or-runtime
- Licence: MIT (npm)
- Version: `@contentauth/c2pa-node` 0.12.2 and `@contentauth/c2pa-web` 0.17.2, both published 2026-11-23 (npm)
- Stars: 46 · Last push: 2026-11-30
- Install: `pnpm add @contentauth/c2pa-node` (Node ≥ 22; the README asks for patched releases: v22.23.4+, v24.22.1+ or v26.12.1+)
- Caveats: whether prebuilt native binaries exist for macOS arm64 is unverified. Signing needs a certificate, and trust-list results depend on the bundled roots.
- Found via: GitHub keyword search (c2pa) leading to a zero-hit check

### SwiftF0 (`swift-f0`) — worth cataloguing
- [x] triage: assess
  MIT with model.onnx in the repository, PyPI 0.3.0 (2026-09-25), ONNX Runtime only. aubio's fixture missed two low tones, so a learned pitch tracker has a job.
- URL: https://github.com/lars76/swift-f0
- Role: a CNN pitch (F0) detector with ONNX Runtime and numpy as its only hard dependencies. It writes pitch, confidence and voicing for every 16 ms frame, plus CSV, MIDI and note segmentation. The README reports 180× real time on one CPU core and the best F1 among 19 trackers in the author's own benchmark.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `aubio` (`aubiopitch`) and `librosa` (pyin) are DSP trackers. SwiftF0 is a small learned model with a bundled ONNX file and no PyTorch, which suits pitch-driven motion such as a voice or melody line drawn on screen.
- Route: library-or-runtime (Python API; `export_to_csv`, MIDI export)
- Licence: MIT (repository). PyPI lists no licence, and the licence of the bundled model weights is unverified.
- Version: `swift-f0` 0.3.0, 2026-09-25 (PyPI)
- Stars: 204 · Last push: 2026-09-25
- Install: `uv pip install "swift-f0[audio]"`
- Caveats: range is 46.875–2093.75 Hz, and audio is resampled to 16 kHz. With several threads, whether runs give bit-identical output is unverified. The benchmark is the author's own.
- Found via: GitHub topic search (audio-analysis)

### live-panel (`live-panel`) — worth cataloguing
- [x] triage: defer
  MIT, no tags, packaged as an agent skill driving Chrome over a DevTools pipe; one animated look, closer to a technique than a tool. Revisit when it ships a tagged release that runs on Playwright's Chromium.
- URL: https://github.com/ythx-101/live-panel-skill
- Role: renders one JSON config (or an Excalidraw file) as an animated architecture diagram, either a terminal-style "live panel" or a pastel infographic, to an H.264 MP4 or a self-contained looping HTML page. Packets flow along the wires, logs scroll and counters tick.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `d2`, `mermaid-cli` and `pikchr` make static diagrams. live-panel animates a fixed layout and has a `check_frames.py` that measures text overflow and overlap from the DOM. With `--repeat`, it seeks away and back and re-renders sampled frames to check they are identical.
- Route: native-cli-or-scripting (`python3 scripts/render.py --config c.json --out o.mp4`)
- Licence: MIT (code). The `codex-agents` example recreates another person's design, so do not reuse that example as is.
- Version: no tagged release found (unverified)
- Stars: 883 · Last push: 2026-11-12
- Install: clone; Python ≥ 3.8 standard library, Chrome or Chromium and `ffmpeg`
- Caveats: drives Chrome over a DevTools pipe on POSIX file descriptors, and it is unclear whether it runs alongside VCR's Playwright Chromium. Output is fixed at 30 fps with a silent AAC track, though the fps can be overridden. It is mostly packaged as an agent skill.
- Found via: GitHub topic search (motion-graphics)

### CasTTY (`castty`) — niche, keep in mind
- [x] triage: retire
  No tags, no Homebrew formula, build from source; live microphone capture with no headless route. vhs scripts the session and sox or ffmpeg-ffprobe handle a separate narration track.
- URL: https://github.com/dhobsd/castty
- Role: records a terminal session to asciicast v1/v2/v3 with microphone narration captured alongside (MP3, WAV, FLAC, Opus or M4A). `castty edit` cuts and scrubs recordings.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `vhs` scripts terminal sessions with no voice, and `agg` renders casts to GIF. CasTTY captures a narrated take in sync, so its `.cast` can go to `agg` and its audio to FFmpeg.
- Route: native-cli-or-scripting
- Licence: BSD-style, from the ttyrec / University of California notice. The exact clause set is unverified.
- Version: no tagged release found (unverified)
- Stars: 127 · Last push: 2026-11-24
- Install: build from source with `make`, needing libsoundio, LAME, libsndfile, FFmpeg libs and libvterm (all available from Homebrew). No Homebrew formula exists.
- Caveats: live capture, so it is not deterministic. It needs a microphone, and the README says it was tested on macOS Sierra and Linux.
- Found via: GitHub topic search (terminal-recording)

### video-watch-skill (`video-watch`) — niche, keep in mind
- [x] triage: retire
  MIT, no tags, 32 stars, single maintainer; adds little over claude-real-video and pyscenedetect plus imagemagick montage. A similar skill was rejected on 2026-11-21.
- URL: https://github.com/CFITCorporation/video-watch-skill
- Role: a Python CLI (`vw.py`) that turns videos, GIFs and screen recordings into timestamped contact sheets for a vision model. It runs FFmpeg scene, freeze and silence detection over every frame and sends a capped number of frames to the model. Optional `asr` and `ocr` subcommands are included.
- Category: A5. Video, capture and delivery (lower-priority area: agent-facing visual review)
- Gap vs neighbours: `claude-real-video` pulls one keyframe per shot, and `pyscenedetect` finds cuts. video-watch adds freeze and silence detection and burned-in time indices on a tiled grid in a single pass, which fits review packets.
- Route: native-cli-or-scripting
- Licence: MIT. The optional faster-whisper and RapidOCR models carry their own terms (unverified).
- Version: no tagged release found (unverified)
- Stars: 32 · Last push: 2026-10-04
- Install: clone, then `brew install ffmpeg imagemagick` and `uv pip install -r requirements.txt`
- Caveats: needs an FFmpeg with `drawtext` (libfreetype), which the README notes is missing from some builds. The README is in Chinese. Single maintainer.
- Found via: GitHub keyword search ("contact sheet video")

## Seen but rejected
- IntelLabs/atlas-cli: C2PA manifests for machine-learning models and datasets, not media.
- piebro/plotting-maps: a browser page with no CLI or library surface.
- jedypod/open-display-transform: GPL-3.0 DCTL/Nuke/Resolve transforms with no headless CLI route.
- liwushu128-debug/grade-images: a Codex skill wrapper whose tool surface is unclear, 59 stars.
- mapbox/webgl-wind: a 2016 demo with live particle state, so it can't be seeked by time.
- DeepAleph/jevreel, dreamers-laboratory/video-input-to-modern-llm: frame sampling for LLMs that overlaps `claude-real-video` and video-watch, young.
- jasonwebb/morphogenesis-resources, gokayfem/glsl-studies: reading lists and study collections, not tools.
- hikaku-io/hikaku-extension: a browser extension for detecting AI images, not scriptable.
- Homebrew new formulae (merged 2026-11-23 to 12-01, 15 PRs): nothing relevant to media.

## Method notes
- GitHub search API worked throughout (about 33 search calls, including two batched `repo:` metadata lookups). READMEs came from raw.githubusercontent.com, and versions from the npm and PyPI registries.
- hn.algolia.com returned non-JSON through the proxy, so there was no Show HN sweep. Changelog Nightly was not checked.
- No stargazer-overlap or reverse-dependency pass this run: per-repository GitHub REST calls outside conorluddy/vcr are blocked in this session (see the 2026-11-30 notes).
- Topic sweeps for photosensitivity, cloth, soft-body, wcag-contrast and map-animation are close to exhausted: every relevant hit was already in the inbox or catalogue.
- READMEs were read as data only. Statements marked "unverified" were not confirmed from a primary source.
