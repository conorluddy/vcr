---
type: discovery-digest
run_date: 2026-12-13
iso_week: 2026-W50
topics: [non-photorealistic-rendering, toon-shading, painterly, cartogram, choropleth, lidar, color-vision-deficiency, steganography, falling-sand, hair-simulation, materialx, hdri, wordcloud, graph-layout, treemap, scene-detection, pitch-detection, sfxr, chiptune, adb, path-morphing, text-animation, photomosaic, kaleidoscope, tiling, origami, handwriting, stroke-animation, color-blind-simulation, easing-functions, spring-physics, audio-description-generation, geocoding-free, great-circle, hexbin, osm-rendering, sound-effects, synthesizer-cli, sprite-animation, rotoscoping, shot-boundary-detection]
seeds: []
searches_used: 44
---
# Discovery leads — 2026-12-13

Summary line: 10 leads (0 in new categories).

## Leads

### Tegaki (`tegaki`) — strong candidate
- [x] triage: assess
  MIT, npm 1.1.0 (2026-10-11), 3.4k stars. Repo docs give a controlled time mode seekable in seconds plus a fixed seed; nothing catalogued writes text along pen strokes.
- URL: https://github.com/gkurt/tegaki (docs: https://tegaki.ink/)
- Role: turns text set in a font into stroke-by-stroke handwriting animation. It ships a CLI (`npx tegaki "Hello" --mode once -o hello.svg`) that writes a self-drawing SVG, and a renderer for React, Svelte, Vue, Solid, Astro, web components and plain JS (`tegaki/core`).
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `opentype-js` and `harfbuzz` give glyph outlines and shaping, and `rough-js` and `p5-brush` give a hand-drawn stroke, but nothing catalogued writes text out along pen strokes. Today that means hand-authoring centreline paths or tracing with `autotrace`. Tegaki does it from a font, with 13 bundled fonts covering Latin, Arabic, Hebrew, Devanagari, Bengali, Japanese, Korean and Simplified Chinese subsets, plus two single-line plotter fonts.
- Route: library-or-runtime
- Licence: MIT
- Version: 1.1.0 (npm `tegaki`, 2026-10-11)
- Stars: 3460 · Last push: 2026-11-05
- Install: `pnpm add tegaki` (or `npx tegaki` for the CLI)
- Caveats: the API reference documents a controlled mode (`time` as a number) and a fixed default `seed`, and says the same seed draws the same text "in every process that renders a video"; it warns against `seed: 'random'` for video. That is from the docs, not tested. The CLI emits SVG only (CSS-animated, so not seekable as a file); frame-accurate capture would go through the renderer with controlled time. Fonts beyond the bundled ones need a bundle generated in the project's web studio; whether that step can be scripted is unverified. The CLI shapes with a bundled HarfBuzz WASM build.
- Found via: GitHub topic search `text-animation` and `handwriting`, README, API docs, npm registry

### SFX Kit (`sfx-kit`) — strong candidate
- [x] triage: assess
  CC0-1.0 for sounds and data (LICENSE, README), v1.0.0 tagged 2026-10-19, sounds.json with schema and sync points. No catalogued sound-effect source.
- URL: https://github.com/wyzowl/sfx-kit (mirror: https://huggingface.co/datasets/wyzowl/sfx-kit)
- Role: a pack of 320 synthesised sound effects for video, animation and interfaces (whooshes, risers, impacts, pops, UI clicks, typing, notifications, logo stings, data count-ups), as 48 kHz 24-bit WAVs. `sounds.json` (with a JSON Schema) records for every sound what it suits and what to avoid, its length, its sync point, the length of moment it fits, its level and how far to duck it under voiceover.
- Category: A13. Reference data and asset sources
- Gap vs neighbours: `openverse-api` and `ambientcg-api` cover images and materials; nothing catalogued supplies sound effects. `sox`, `csound` and `supercollider` can synthesise one from scratch, which is slow for a whoosh or a pop. The per-sound sync point (`sync.at`) gives a placement rule the `sound-design` pillar can use directly: start the file at the moment minus the sync offset.
- Route: library-or-runtime (static files read from disk; there is no executable or API)
- Licence: CC0-1.0, for sounds and data
- Version: 1.0.0 (stated in the README; release date unverified)
- Stars: 186 · Last push: 2026-10-20
- Install: `git clone https://github.com/wyzowl/sfx-kit` (67 MB of WAVs, per the README)
- Caveats: an asset pack, not a tool, so it needs the A13 treatment (pin a commit, record the licence). The README says every sound was synthesised by code written with an AI model and reviewed by a person; no recordings or samples were used. The loudness and true-peak claims (matched LUFS, peaks at or under -3 dBTP per the README table) are stated, not measured here; `ffmpeg` or `sox` can check them. One release so far.
- Found via: GitHub topic search `sound-effects`, README

### MaterialX (`materialx`) — worth cataloguing
- [x] triage: assess
  Apache-2.0 ASF project, PyPI 1.39.6 (2026-12-03) with macOS arm64 wheels, pushed 2026-12-14. Nothing catalogued reads or validates .mtlx; feature set of the wheel unverified.
- URL: https://github.com/AcademySoftwareFoundation/MaterialX (site: https://materialx.org/)
- Role: the Academy Software Foundation's open standard and reference library for describing materials and look-development graphs in `.mtlx` documents, with Python bindings.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `openusd` and `lightusd` carry MaterialX networks inside USD, and `physically-based-api` and `ambientcg-api` supply material values and textures, but nothing catalogued reads, writes or validates a `.mtlx` file itself. That is the interchange format ambientCG and other libraries publish alongside texture sets.
- Route: library-or-runtime
- Licence: Apache-2.0
- Version: 1.39.6 (PyPI `materialx`, 2026-12-03; macOS arm64 wheels for CPython 3.10–3.12 seen, Python ≥3.9)
- Stars: 2328 · Last push: 2026-12-12
- Install: `uv pip install materialx`
- Caveats: only the registry metadata was checked this run. Which features the wheel includes (shader generation, texture baking, the viewer) and whether baking runs without a window on macOS are unverified. Earlier digests mention MaterialX only as a feature of LightUSD (2026-11-24) and a Khronos converter prototype (2026-12-04); the library itself was not a lead before.
- Found via: GitHub topic search `materialx`, PyPI registry

### chirp (`chirp`) — worth cataloguing
- [x] triage: defer
  MIT, 42 stars, single author, no tag or npm package (npm chirp is unrelated); build repeatability unverified. Revisit when a tagged release or npm package appears.
- URL: https://github.com/uilianks/chirp
- Role: Node CLI that builds sound effects and chiptune music from a small JavaScript DSL file (`tone`, `noise`, envelopes, filters, patterns, songs). `chirp build` writes a WAV per sound (OGG through ffmpeg) and audio-sprite banks with JSON offsets. Every build also writes a waveform and spectrogram PNG, and `chirp info` prints peak, RMS, clipping and pitch over time.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `csound`, `supercollider` and `pure-data` render synthesis offline but need their own languages and installs; `tone-js` schedules in a browser. chirp is a few lines of JS per effect and reports levels and pitch as text, so an agent that cannot hear can still check its output. That suits UI blips, whooshes and short stings made to fit a cut.
- Route: native-cli-or-scripting (`node bin/chirp.js build sounds.cx.js`)
- Licence: MIT (the README says parts are adapted from claude-pxl)
- Version: no tagged release or npm package found (unverified). The npm package named `chirp` is an unrelated 2017 project.
- Stars: 42 · Last push: 2026-11-07
- Install: `git clone https://github.com/uilianks/chirp && cd chirp && npm install`
- Caveats: below the usual star floor and a single author, so pin a commit. The README mentions "a seeded random" for placed drips, which suggests repeatable builds, but byte-identical output across runs is unverified. OGG output needs ffmpeg. Aimed at game audio; the chiptune character may not suit every brief.
- Found via: GitHub topic search `chiptune` and `sound-effects`, README, npm registry

### handanim (`handanim`) — worth cataloguing
- [x] triage: defer
  MIT, PyPI 1.1.0, 63 stars; jitter seeding and frame seeking unverified, voice extra pulls model weights and remote APIs. Revisit when the docs show a seed option and per-frame render.
- URL: https://github.com/subroy13/handanim
- Role: Python library for whiteboard-style animation. Text, LaTeX maths, flowcharts, tables, charts and SVGs are sketched progressively with hand-drawn jitter and hatched fills, on a timeline of `SketchAnimation(start_time, duration)` events, and rendered to MP4. It also has an eraser, page-turn transitions, camera moves and a LaTeX Beamer/TikZ export.
- Category: A2. Animation and authored assets
- Gap vs neighbours: `manim-community` draws clean geometric maths, and `rough-js` gives a sketched look for single shapes in the browser. Nothing catalogued does a whole whiteboard explainer (progressive sketching of mixed text, maths and diagrams) from Python.
- Route: library-or-runtime
- Licence: MIT
- Version: 1.1.0 (PyPI, 2026-11-19; pure-Python wheel, Python ≥3.10,<4.0)
- Stars: 63 · Last push: 2026-12-04
- Install: `brew install cairo && uv pip install handanim` (the README says ffmpeg comes bundled through `imageio-ffmpeg`)
- Caveats: whether the sketch jitter is seeded, and so whether two renders match, is unverified. It renders whole files; frame-by-frame seeking is unverified. The optional `voice` extra adds neural TTS (Kokoro, Qwen3-TTS, AWS Polly), procedural chalk sounds and an MCP server; those bring model-weight terms and a remote API that the core install avoids. Small user base, and the README reads as feature-heavy for its age.
- Found via: GitHub topic search `handwriting`, README, PyPI registry

### elkjs (`elkjs`) — worth cataloguing
- [x] triage: assess
  EPL-2.0 OR GPL-3.0-or-later (npm, LICENSE.md), 0.12.2 on 2026-11-25, 2.9k stars. Returns layout coordinates with ports; catalogued diagram tools only draw finished images.
- URL: https://github.com/kieler/elkjs
- Role: the Eclipse Layout Kernel's graph layout algorithms compiled to JavaScript. It takes a JSON graph of nodes, ports and edges and returns positions and edge routes; drawing is left to the caller. Runs in Node or the browser, with or without a worker.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `graphviz`, `d2`, `mermaid-cli` and `pikchr` lay out and draw in one step and hand back a finished image. elkjs returns coordinates only, so a scene (`svg`, `d3`, `pixijs`) can draw and animate the nodes and edges itself, and it handles ports and nested nodes, which the DOT route does poorly.
- Route: library-or-runtime
- Licence: **EPL-2.0 OR GPL-3.0-or-later** (npm metadata; GitHub reports no single SPDX id). EPL-2.0 is weak copyleft; fine to call as a dependency.
- Version: 0.12.2 (npm, 2026-11-25)
- Stars: 2954 · Last push: 2026-12-09
- Install: `pnpm add elkjs`
- Caveats: the layout code is Java transpiled with GWT (about 500 KB by `d3-dag`'s account). Layout is asynchronous (returns a promise). The README notes the Node worker path needs the separate `web-worker` package; the non-worker path avoids it. Whether layouts are identical between runs and versions is unverified, and a layout that changes when one node is added will make animated transitions jump.
- Found via: GitHub topic search `graph-layout`, README, npm registry

### d3-cloud (`d3-cloud`) — worth cataloguing
- [x] triage: assess
  BSD-3-Clause, 2.0.1 on 2026-11-27, 3.9k stars. Word-cloud positions for a scene; .random(fn) is documented for seeded, repeatable layouts. Only vl-convert has one, inside a full spec.
- URL: https://github.com/jasondavies/d3-cloud
- Role: word-cloud layout. It places words by size and rotation without overlap using sprite masks, and returns positions for the caller to draw with canvas or SVG.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `d3` has no word-cloud layout, and `vl-convert` (Vega) has one only inside a full Vega spec. d3-cloud gives the coordinates alone, so words can fly in, resize or re-sort between two layouts in a scene.
- Route: library-or-runtime
- Licence: BSD-3-Clause
- Version: 2.0.1 (npm, 2026-11-27)
- Stars: 3952 (above the usual band; included because it is absent from the catalogue) · Last push: 2026-11-27
- Install: `pnpm add d3-cloud canvas` (the README says the package is ESM-only, needs Node 20 or newer, and needs a canvas implementation in Node)
- Caveats: **placement uses a random generator that defaults to an unseeded one**; the README documents `.random(fn)` to replace it, so pass a seeded function for repeatable layouts. Glyph measurement goes through the canvas, so fonts must be loaded first and results depend on the canvas backend; whether `skia-canvas` can stand in for `canvas` is unverified. The 2.x line is recent after a long gap.
- Found via: GitHub topic search `wordcloud`, README, npm registry

### d3-dag (`d3-dag`) — niche-keep-in-mind
- [x] triage: defer
  MIT, npm 2.0.0 (2026-11-23), weeks old; DAG-only overlap with elkjs, assessed the same day. Revisit when elkjs proves too heavy for a DAG scene in a fixture.
- URL: https://github.com/erikbrinkman/d3-dag
- Role: TypeScript layout algorithms for directed acyclic graphs (Sugiyama layered layout with optimal crossing minimisation, Zherebko, Grid), with a dagre-compatible API. Returns coordinates only.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: the same gap as elkjs (layout without drawing) in a much smaller, MIT-licensed package, limited to DAGs. A fit for pipeline, dependency or commit-graph scenes where elkjs is more than is needed.
- Route: library-or-runtime
- Licence: MIT
- Version: 2.0.0 (npm, 2026-11-23)
- Stars: 1540 · Last push: 2026-12-01
- Install: `pnpm add d3-dag`
- Caveats: DAGs only; cycles must be removed first. The optimal decrossing operator can be slow on large graphs (a general property of the method; limits not checked). The 2.0.0 release is weeks old, so the API may still be settling. Take one of this and elkjs unless both prove useful.
- Found via: GitHub topic search `graph-layout`, README, npm registry

### popgrid (`popgrid`) — niche-keep-in-mind
- [x] triage: defer
  MIT code, pre-1.0, 69 stars; Natural Earth and GDP data terms unverified, output is a Matplotlib figure with block coordinates unconfirmed. Revisit when 1.0 exposes block coordinates and data terms are stated.
- URL: https://github.com/databites-tech/popgrid
- Role: Python package that draws block cartograms of a country's regions, where each block is an equal share (0.1%) of national land area, population or GDP. `.plot()` returns a Matplotlib figure.
- Category: A11. Maps and geodata
- Gap vs neighbours: `mapshaper`, `d3` and `mapnik` draw regions at their true shapes; nothing catalogued makes a cartogram. A land-versus-population pair with the same regions and colours is a ready two-state morph for a data scene.
- Route: library-or-runtime
- Licence: MIT (code). Bundled and downloaded data come from Natural Earth and the Kummu et al. gridded GDP dataset; their terms are unverified.
- Version: 0.7.3 (PyPI, 2026-11-16; pure-Python wheel, Python ≥3.10)
- Stars: 69 · Last push: 2026-11-24
- Install: `uv pip install popgrid`
- Caveats: it downloads country boundaries from Natural Earth on first use and caches them, so the first run needs the network; pre-fetch for a pinned build. Output is a Matplotlib figure; whether block coordinates are exposed for animating between layouts is unverified. Whether the block placement is the same on every run is unverified. Pre-1.0, single maintainer.
- Found via: GitHub topic search `cartogram`, README, PyPI registry

### OmniShotCut (`omnishotcut`) — niche-keep-in-mind
- [x] triage: defer
  MIT code, no release or PyPI package; weights on Hugging Face with unverified terms (host unreachable here), CUDA-first quick start. pyscenedetect covers cuts. Revisit when weight licence and a CPU or MPS run are documented.
- URL: https://github.com/UVA-Computer-Vision-Lab/OmniShotCut
- Role: transformer model for shot-boundary detection. It returns `[start_frame, end_frame]` ranges per shot and, in its default mode, labels gradual transitions (dissolve, fade, wipe) as well as hard cuts. Takes a video path, a NumPy array or a tensor.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `pyscenedetect` finds cuts with content and threshold detectors and handles fades, but it does not classify dissolves or wipes, and it misfires on fast camera motion. This is the learned alternative for analysing reference footage in the inspiration library or for the pacing review.
- Route: library-or-runtime
- Licence: MIT for the code. **Model-weight terms are unverified** (weights are fetched from Hugging Face, `uva-cv-lab/OmniShotCut_v1.5`).
- Version: no tagged release found (unverified). The README says to install from Git; no `omnishotcut` package exists on PyPI.
- Stars: 364 · Last push: 2026-11-01
- Install: `uv pip install git+https://github.com/UVA-Computer-Vision-Lab/OmniShotCut.git` plus PyTorch and an `ffmpeg` on the path
- Caveats: the README's quick start says to install PyTorch with CUDA; running on macOS arm64 (MPS or CPU) is unverified, and so is its speed there. Research code with the benchmark and training code not yet released. Results may vary by device.
- Found via: GitHub topic search `scene-detection`, README, PyPI registry

## Seen but rejected

- KUTE.js (thednp/kute.js) — browser tween engine with SVG morph and draw components; `anime-js`, `tween-js` and `svg-path-commander` (same author) cover it, and seeking is unverified.
- svg-text-animate — stroke animation of text outlines in the browser; last npm release 2025-12-31, and Tegaki does more.
- bfxr2 — sound-effect generator, but a browser app with no CLI or library entry point found.
- lumina-sfx — offline sound studio for agents, no licence that GitHub recognises.
- sfx-skill, music-skill, any-audio, audio-studio-mcp, soundbox — agent skills and MCP servers for audio that wrap generative models or overlap VCR's own layer.
- colour-hdri, piccante — HDR image libraries; colour-hdri was rejected on 2026-11-18 (last PyPI release 2025-12) and nothing has changed; piccante is a C++ library with no CLI or wheel found.
- OpenPBR — a shading-model specification, not a tool.
- gatling — Hydra path tracer with MaterialX support, GPL-3.0, Vulkan ray tracing; macOS support unverified, and `mitsuba-3` and `blender-background` cover offline rendering.
- eurostat-map — statistical maps of Europe on D3, EUPL-1.2, tied to Eurostat data and geography.
- krmap, map-tunisia, india-geodata — single-country boundary sets or generators.
- react-simple-maps — React wrapper over d3-geo; `d3` covers it.
- codebox/mosaic — photomosaic Python script with no package or release.
- rabbit-ear — computational origami library, GPL-3.0; too far from any current scene need.
- oriDomi — folds DOM elements in real time, not seekable.
- kumo, convoviz, chat-miner — word clouds in Kotlin/Java or as part of chat-export apps.
- VGraph, mermaider, yFiles demos — graph tools that are early (48 stars), .NET-only, or proprietary.
- OpenUSDConnect — live link between DCC apps, not headless.
- LiveActionAOV, MatteDesk, ComfyUI-Comfy-Pro-Alpha-Generator — rotoscoping pipelines on SAM 3 and other weights; LiveActionAOV was rejected on 2026-11-23, and the others are GPL with unverified weight terms.
- VideoHighlighter, AMVerge — AGPL/GPL desktop apps for scene search, not scriptable tools.
- cycfi/q — C++ audio DSP library with no CLI or bindings; `aubio` and `librosa` cover pitch.
- furnace — chiptune tracker; GUI-first, and a headless render path was not checked.
- uilianks/vex, pxl, kiln, loom — siblings of chirp for vector, pixel, 3D and texture assets; seen only as README links, not assessed. Worth a look in a later run.
- handwriting-synthesis repositories (VeriInk, holograph, Handwriting-simulator, HandwritingGenerator) — neural or GUI handwriting generators aimed at faking homework, no licence or not scriptable.
- `adb` topic — device debloaters, mirroring GUIs and security tools; `scrcpy` covers capture. simutil was rejected on 2026-11-02.
- `lidar` topic — SLAM, odometry and sensor drivers; 3dfier (GPL-3.0) builds 3D city models but is outside current needs.
- `toon-shading`, `painterly`, `non-photorealistic-rendering` — Unreal, Unity and Blender shader packs, games and a research model with no licence.
- `steganography`, `treemap`, `tiling`, `falling-sand`, `sprite-animation` — CTF tools, disk-usage apps, window managers, games and agent skills; nothing for the catalogue.

## Method notes

- Searches: 41 GitHub topic searches through the search API (stars 40–4000, pushed after 2026-09-01) and 3 hn.algolia.com Show HN queries: 44 against a budget of about 40. Registry lookups (npm, PyPI) and README or docs fetches are not counted.
- Topics were chosen from ones not used in earlier digests. Gap areas covered: maps (`cartogram`, `choropleth`, `great-circle`, `hexbin`, `osm-rendering`, `geocoding-free`, `lidar`), accessibility (`color-vision-deficiency`, `color-blind-simulation`, `audio-description-generation`), provenance (`steganography`), simulation (`falling-sand`, `hair-simulation`, `spring-physics`) and device capture (`adb`). Of those, only `cartogram` gave a lead.
- No results in the window for: `color-vision-deficiency`, `color-blind-simulation`, `hair-simulation`, `path-morphing`, `kaleidoscope`, `stroke-animation`, `audio-description-generation`, `geocoding-free`, `hexbin`, `osm-rendering`, `synthesizer-cli`, `shot-boundary-detection`.
- Reverse dependencies and stargazer overlap were not run: earlier runs found those calls refused outside this session's repository, and the budget went to topic search. That is why `seeds` is empty.
- Homebrew new formulae and Changelog Nightly were not checked. Show HN for the past 8 days (`svg`, `shader`, `motion graphics`) gave nothing new; a first query for `video` failed on a malformed request and was not repeated.
- Stars and last-push dates come from the GitHub search API on 2026-12-13. Nothing was installed or run. Every caveat comes from READMEs, the Tegaki API docs and registry metadata. MaterialX was checked against PyPI only; its README was not read.
- This is the seventh digest in 2026-W50; the branch is `discovery/2026-W50-20261213` because `discovery/2026-W50` already exists on the remote from an earlier merged run.
