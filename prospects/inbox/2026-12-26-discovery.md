---
type: discovery-digest
run_date: 2026-12-26
iso_week: 2026-W52
topics: [photosensitive, content-provenance, perceptual-hashing, differentiable-physics, perlin-noise, glyph, cube-lut, vmaf, rife, hdr10, usdz, ik, bvh, 2d-animation, spine, rive, latex, mandelbrot]
seeds: []
searches_used: 36
---
# Discovery leads — 2026-12-26

Summary line: 8 leads (0 in new categories).

Four leads came from GitHub topic and description searches and four from the Homebrew formula list. The gap-area searches (photosensitivity, provenance, audio description, map animation, device frames, simulator capture) gave no lead. No lead is revisited.

## Leads

### RaTeX (`ratex`) — strong candidate
- [x] triage: defer
  MIT, 0.1.16. `mathjax` already gives self-contained SVG equations in Node; a single Rust binary is the main addition. Revisit when a 1.0 release ships or a Rust renderer needs equations.
- URL: https://github.com/erweixin/RaTeX
- Role: KaTeX-compatible maths typesetter in Rust. It reads a TeX formula from standard input and writes PNG, SVG or PDF, with no browser or JavaScript runtime. `render-svg` embeds the glyph outlines, so the SVG needs no web font. Chemistry (`\ce{...}`) is supported.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `mathjax` gives path-only SVG but needs Node, and `typst` and `manim-community` bring a whole document or animation system. This is a small binary that a Rust renderer (`resvg`, `vello`) can also link as a library.
- Route: native-cli-or-scripting
- Licence: MIT; the bundled KaTeX fonts are OFL-1.1
- Version: 0.1.16, 2026-11-16 (crates.io `ratex-svg` and `ratex-render`, npm `ratex-wasm`)
- Stars: 1,633
- Last push: 2026-12-24
- Install: `cargo install ratex-svg --features "cli standalone"` (inferred from the README's `cargo build` line, not run), or a prebuilt archive from GitHub Releases (whether there is one for macOS arm64 is unverified)
- Caveats: the README claims byte-identical output on every target; not tested here (unverified). A few KaTeX commands are missing and are listed in the README. As a library, `ratex-svg` emits `<text>` that relies on web fonts unless glyph embedding is turned on. Version 0.1.
- Found via: GitHub topic `latex`

### Pocket TTS (`pocket-tts`) — strong candidate
- [x] triage: assess
  MIT code, 4.0.1. CPU speech in seven languages from one command, with a voice kept from a sample; `kokoro-onnx` and `piper` do not follow a sample. Voice and weight terms need checking per use.
- URL: https://github.com/kyutai-labs/pocket-tts
- Role: text-to-speech from Kyutai that runs on the CPU. `pocket-tts generate` writes a WAV file. It covers English, French, German, Portuguese, Italian, Spanish and Dutch, and can follow a voice sample.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `kokoro-onnx` and `piper` are catalogued for English speech in VCR. This adds six European languages from one command, and accepts a voice sample, so one consenting narrator can be kept across a series.
- Route: native-cli-or-scripting
- Licence: MIT for the code. Weights are CC-BY-4.0 on Hugging Face behind an access form (flag: model-weight terms). Each supplied voice has its own licence, and some are non-commercial (flag).
- Version: 4.0.1, 2026-10-21 (PyPI; Homebrew is also 4.0.1)
- Stars: 10,741
- Last push: 2026-12-18
- Install: `brew install pocket-tts` or `uv tool install pocket-tts` (needs PyTorch 2.5 or later)
- Caveats: the command has a temperature option but no seed option was found in its source, so two runs may differ; keep the WAV as a source asset. Which parts work without accepting the Hugging Face form is unverified. The project prohibits cloning a voice without explicit consent.
- Found via: Homebrew formula list

### rclip (`rclip`) — worth cataloguing
- [x] triage: assess
  MIT, 5.1.6. Searches the person's own image folders by content, locally, with JSON output; no catalogued tool does, and the inspiration library could use it.
- URL: https://github.com/yurijmikhalevich/rclip
- Role: searches a folder of images by what they show, from a text query, an example image or both. `rclip --json -t 5 "sunset over water"` prints scored file paths.
- Category: A13. Reference data and asset sources
- Gap vs neighbours: `openverse-api` and the museum APIs find images online. Nothing in the catalogue searches the person's own images by content, which would help with an inspiration library or a large set of stills.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 5.1.6, 2026-12-24 (PyPI; Homebrew is also 5.1.6)
- Stars: 1,122
- Last push: 2026-12-24
- Install: `brew install rclip`
- Caveats: downloads an OpenCLIP ViT-B/32 model on first run, then works offline; the terms of those weights were not read (unverified). It keeps an index of the folders it searches. Stills only, so a video needs frames extracted first. Scores rank results and are not a measure of correctness.
- Found via: Homebrew formula list

### OpenEmber (`openember`) — worth cataloguing
- [x] triage: defer
  MIT, but two weeks old and moved from 0.30.0 to 0.35.0 since the scout read it. `blender` can simulate smoke and fire. Revisit when a version has stood for a month without a new minor release.
- URL: https://github.com/opencodepers/openember
- Role: smoke and fire simulator in Rust on wgpu. `openember-cli render --project plume.ember --frame 0..120 --out frames --format png` simulates from frame 0 at a fixed time step and writes PNG, EXR or VDB files with no window.
- Category: A8. Physics and simulation
- Gap vs neighbours: `phiflow` is catalogued for a small 2D smoke grid and `splishsplash` for liquids. This gives rendered 3D fire and smoke, plus VDB volumes that `blender-background` could light.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 0.30.0, 2026-12-26 (date of the tagged commit)
- Stars: 168
- Last push: 2026-12-26
- Install: macOS arm64 zip from GitHub Releases, or build from source with Cargo; not on crates.io
- Caveats: two weeks old (created 2026-12-12) and changing daily, so pin a version. Its render-farm guide says repeat PNG frames are byte-identical on the same backend and may differ between machines; not tested here (unverified). With no GPU adapter it falls back to a simpler CPU picture without force nodes, so check which path ran. The README makes no speed claim for real GPU hardware.
- Found via: GitHub description search `headless render`

### OpenAPV (`openapv`) — worth cataloguing
- [x] triage: defer
  BSD-3-Clause, 1.1.4.0. A mezzanine codec that no VCR delivery target asks for; `ffmpeg-ffprobe` covers ProRes masters. Revisit when a delivery profile or the roadmap names APV.
- URL: https://github.com/AcademySoftwareFoundation/openapv
- Role: reference encoder and decoder for APV, an intra-frame professional video codec, hosted by the Academy Software Foundation. `oapv_app_enc -i input.y4m --family 422-HQ -o out.apv` encodes, and `oapv_app_dec` decodes.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `ffmpeg` covers ProRes and DNxHR as editing masters, and `svt-av1` is for delivery. APV is an openly licensed mezzanine codec at 10 and 12 bits, up to 4:4:4:4.
- Route: native-cli-or-scripting
- Licence: BSD-3-Clause
- Version: 1.1.4.0, 2026-12-22 (date of the tagged commit; Homebrew is also 1.1.4.0)
- Stars: 271
- Last push: 2026-12-22
- Install: `brew install openapv`
- Caveats: takes raw YCbCr or Y4M at 10 bits or more, so 8-bit frames need converting first. Homebrew's `ffmpeg` and `ffmpeg-full` formulae do not list it as a dependency. The output is a raw stream; how to put it in MP4 or MOV, and which editors open it, were not checked (unverified).
- Found via: Homebrew formula list

### Kimodo MLX (`kimodo-mlx`) — niche-keep-in-mind
- [x] triage: defer
  Free code, 0.3.0, two weeks old, but the weights are under NVIDIA's own model licence and the default text encoder under Meta's. Revisit when it runs on freely licensed weights.
- URL: https://github.com/ch1ppyone/kimodo-mlx
- Role: generates 3D human motion from an English description on Apple silicon, using NVIDIA's Kimodo 1.2 models through MLX. Exports BVH, NPZ or JSON, and takes a duration, step count and seed.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `bvh-mocap` plays motion files, and `mannequin-js`, `mpfb` and `three-vrm` supply figures, but none makes the motion. This could feed them when no captured clip fits.
- Route: native-cli-or-scripting
- Licence: MIT for new code, with Apache-2.0 parts. Weights are under the NVIDIA Open Model License, and the default text encoder is under the Meta Llama 3 Community License (flag: model-weight terms).
- Version: 0.2.1, 2026-12-20 (PyPI)
- Stars: 43
- Last push: 2026-12-20
- Install: `uv pip install kimodo-mlx` (Python 3.12 or 3.13)
- Caveats: two weeks old (created 2026-12-12) and an independent port. The default setup downloads about 17.5 GB, or about 3.5 GB with the optional Qwen encoder. The project reports feet slipping during contact and ships an optional foot lock. Repeatability at a fixed seed was not tested here (unverified); keep the BVH as the source asset. macOS on Apple silicon only.
- Found via: GitHub topic `bvh`

### threers (`threers`) — niche-keep-in-mind
- [x] triage: defer
  MIT AND Apache-2.0, 0.1.8. Re-creates an older three.js API in Rust; `three-js` and `pygfx` already render these scenes. Revisit when a 1.0 release ships or a Rust pipeline needs three.js scenes.
- URL: https://github.com/eugenehp/threers
- Role: Rust reimplementation of the three.js API on wgpu. `HeadlessRenderer` draws a scene to pixels with no window or browser, and a JavaScript shim offers the `THREE.*` names in the browser.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `three-js` is rendered through a browser page in VCR, and `pygfx` is the Python route on wgpu. This would render three.js-style scenes from a Rust program, with video encoding built in.
- Route: library-or-runtime
- Licence: MIT AND Apache-2.0
- Version: 0.1.8, 2026-12-22 (crates.io)
- Stars: 61
- Last push: 2026-12-26
- Install: `cargo add threers`
- Caveats: version 0.1, created 2026-07-16, with a very wide feature list for its age. Its comparison suite is against three.js r165, which is behind current releases. How closely real scenes match three.js was not tested (unverified). Its temporal antialiasing keeps history between frames, so it does not suit seeking to a single frame.
- Found via: GitHub topic `bvh`

### SwiftDraw (`swiftdraw`) — niche-keep-in-mind
- [x] triage: retire
  Zlib, 0.31.0. `resvg` and `inkscape` already turn SVG into PNG and PDF; its SF Symbol and Swift code outputs serve apps, not video.
- URL: https://github.com/swhitty/SwiftDraw
- Role: SVG parser and renderer in Swift with a command-line tool. `swiftdraw key.svg --format sfsymbol` turns an SVG into a custom SF Symbol; it also writes PNG, JPEG, PDF and Swift drawing code.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `resvg` and `inkscape` cover SVG to PNG and PDF. The SF Symbol and Swift code outputs are the addition, for a production whose icons also go into an iOS or macOS app.
- Route: native-cli-or-scripting
- Licence: Zlib
- Version: 0.31.0, 2026-12-02 (date of the tagged commit; Homebrew is also 0.31.0)
- Stars: 664
- Last push: 2026-12-25
- Install: `brew install swiftdraw`
- Caveats: the README says some SVG filters are unsupported, so use `resvg` for ordinary rasterising. Narrow use.
- Found via: Homebrew formula list

## Seen but rejected
- FastNoiseLite — MIT seeded noise with JavaScript and GLSL ports; last release 2024-03-05, and FastNoise2 by the same author is already in the inbox
- SAM3DBody-cpp — MIT, single-camera video to BVH; CUDA is recommended, CPU needs a separate multi-gigabyte download, and no macOS build is documented
- jolteon — pure-Rust headless 3D renderer, created this month; `pygfx`, `f3d` and `blender-background` cover the use
- asobi — MIT Ruby creative coding to SVG; video recording is done by hand in the browser, and `drawsvg` and `p5-js` cover scripted use
- rive-mcp, OpenRive — new tools that write `.riv` files; rive-mcp has a non-standard licence, and neither was checked in depth
- eidoverse-video — AGPL-3.0 video toolkit for agents on Deno and three.js; `three-js` with `three-vrm` covers it
- vhs-productions — MIT analogue video filters for the browser with an editor; `ntsc-rs` and `librashader` cover the look
- MuPDF, PyMuPDF — AGPL-3.0 PDF tools; `inkscape` covers PDF artwork
- pdf2svg, libemf2svg, pstoedit — converters for old vector formats; outside the usual inputs
- open-jtalk — Japanese speech; Homebrew still carries 1.11, an old release
- libkeyfinder — musical key detection, a library only; `essentia` covers audio analysis
- plutosvg, litehtml — small SVG and HTML renderers as C and C++ libraries; `resvg` and `plutobook` cover them
- video-quality-metrics — a wrapper that compares encoder settings; `vmaf` and `ab-av1` cover it
- AeroJAX, exponax, CubbyFlow, embedded-fluid2d — flow solvers for research or microcontrollers; `phiflow` and `splishsplash` cover the use
- Maya (iPhone recordings), handset, SimParcel, SwiftSimctl — desktop apps or test helpers with no headless capture route seen
- c2pa-swift, c2pa-cpp — bindings to the library `c2patool` uses; the other C2PA results were mostly tools for removing provenance data
- Stylus, Hyvector, AnimCut, eise.app, LibreDub (Show HN) — web applications or not scriptable from their listing; not opened
- Agent skills for making videos (bang-motion, video-director, motion-video-skill and about 40 more) — instructions for agents, not tools
- About 40 repositories offering Windows builds of commercial software (Red Giant, Spine, RenderMan, V-Ray and others) — near-identical descriptions and dates; likely unsafe downloads, not opened

## Method notes
- Searches: 18 GitHub topic searches, 16 GitHub description searches, 1 repository-metadata search and 1 Hacker News (Algolia) request: 36 against a budget of about 40. Registry lookups, README and source fetches, and `git ls-remote` or tag fetches are not counted.
- About 616 topics have been used by earlier runs, so unused ones are now narrow. `photosensitive` and `content-provenance` returned nothing in the star range.
- The Homebrew list was filtered by keyword and compared with the catalogue and inbox. It shows formulae not seen before, not only those added this week.
- Seeds: none. The reverse-dependency and stargazer-overlap routes were skipped, because per-repository GitHub API endpoints are refused outside this session's repository scope. Changelog Nightly was not checked.
- GitHub release feeds returned 403 through the session proxy. Version dates come from crates.io, PyPI and npm, or from the tagged commit where stated.
- Nothing was installed or run. Capabilities are as stated in each project's README, source or package.
- Dedupe: each lead was searched by name across `catalog/tools`, `catalog/retired` and every inbox digest on main. No discovery pull request was open.
