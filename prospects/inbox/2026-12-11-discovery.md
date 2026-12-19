---
type: discovery-digest
run_date: 2026-12-11
iso_week: 2026-W50
topics: [erosion, n-body, smoke-simulation, crowd-simulation, sign-language, color-contrast, isochrones, weather-visualization, equirectangular, inverse-kinematics, spatial-audio, procedural-audio, sankey, android-emulator, qrcode, emoji, blurhash, star-map, satellite-imagery, digital-cinema, icc-profile, captions, audio-description, skeletal-animation, truchet, circle-packing, image-stitching]
seeds: [resvg, vello, harfbuzz]
searches_used: 61
---
# Discovery leads — 2026-12-11

Summary line: 8 leads (0 in new categories).

## Leads

### plinkfx (`plinkfx`) — strong candidate
- [x] triage: assess
  Code MIT, sounds and renders CC0-1.0 (LICENSE, LICENSE-SOUNDS in npm 0.3.0, 2026-11-15); `plinkfx render` writes levelled 48 kHz WAVs with hash-tested determinism. No catalogued source of ready UI and impact sounds; sox and csound need patches from scratch.
- URL: https://github.com/maximilianfeix/plinkfx
- Role: sound effects defined as small parameter recipes (about 300 in the catalogue: UI clicks, pickups, hits, explosions, footsteps), rendered offline to 48 kHz mono WAV or OGG by a `plinkfx` CLI, with a Web Audio player for browsers.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `sox`, `csound`, `supercollider` and `pure-data` can synthesise an effect but each needs a patch written from scratch; `tone-js` and `web-audio` play in a browser only. plinkfx gives a named, levelled library of UI and impact sounds that render from the shell with no audio files to license, and each recipe is a few editable numbers.
- Route: native-cli-or-scripting (`npx plinkfx render coin -o coin.wav`)
- Licence: MIT for the code, CC0-1.0 for the sound definitions and rendered audio (npm licence field `(MIT AND CC0-1.0)`; GitHub shows no SPDX id because of the two files)
- Version: 0.3.0 (npm `plinkfx`, 2026-11-15)
- Stars: 162 · Last push: 2026-12-10
- Install: `pnpm add -D plinkfx` or `npx plinkfx …` (no runtime dependencies; OGG export needs `ffmpeg` on PATH)
- Caveats: the README states that the same parameters and take always give the same samples, and that this is hash-tested; each sound has four seeded takes, so name the take (`variant`) to pin one. Loudness targets are per category (−20 to −14 LUFS) and a few takes exceed −1 dBTP at 48 kHz per the README, so level against the mix. Game-style sounds; the range for film-style sound design is unverified. Pre-1.0. The package also ships an MCP server and an agent skill, which are not needed for the CLI route.
- Found via: GitHub topic search `procedural-audio`, README, LICENSE, npm registry

### ColorAide (`coloraide`) — worth cataloguing
- [x] triage: retire
  MIT, 8.17.3 (PyPI 2026-12-18), but it works on colour values only; color-js covers CSS colour work in Node and colour-science covers Python colour science including Machado 2009 CVD matrices. Adds nothing over color-js and colour-science.
- URL: https://github.com/facelessuser/coloraide (docs: https://facelessuser.github.io/coloraide)
- Role: pure-Python colour library covering CSS and many non-CSS colour spaces, with conversion, interpolation, colour distance, blending, gamut mapping, filters, correlated colour temperature and colour vision deficiency simulation.
- Category: A6. Image processing and colour (also serves the accessibility gap: colour vision deficiency simulation and contrast)
- Gap vs neighbours: `color-js` does this job in Node; `colour-science` is the Python option but is heavy (NumPy, SciPy) and aimed at colour science rather than CSS-style palette work. ColorAide has no dependencies, speaks CSS colour syntax, and offers colour vision deficiency simulation, which neither neighbour's catalogue record covers.
- Route: library-or-runtime
- Licence: MIT
- Version: 8.17.1 (PyPI, 2026-12-01; requires Python 3.11 or later)
- Stars: 369 · Last push: 2026-12-08
- Install: `uv pip install coloraide` (pure-Python wheel, no dependencies)
- Caveats: deterministic by construction (pure functions over colour values). The README lists colour vision deficiency simulation; the WCAG 2.1 contrast method is from the project's documentation and was not re-read this run, so treat it as unverified. It works on colour values, not images: applying a deficiency simulation to a frame needs a per-pixel loop or a derived matrix passed to another tool.
- Found via: GitHub topic search `color-contrast`, README, PyPI

### etiket (`etiket`) — worth cataloguing
- [x] triage: defer
  MIT, npm 1.1.0. Same job as bwip-js (QR and barcodes to SVG, assessed from the 2026-11-28 digest), which is older and covers more symbologies. Revisit when bwip-js fails its fixture or a job needs etiket's styled QR output.
- URL: https://github.com/productdevbook/etiket (docs: https://etiket.productdevbook.com)
- Role: zero-dependency TypeScript library and `etiket` CLI that generate QR codes (including styled dots, Wi-Fi and contact payloads), Data Matrix, PDF417, Aztec, 1D and postal barcodes as SVG or PNG.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: nothing in the catalogue generates a scannable code. `satori`, `svg` and `resvg` can place and rasterise one but not encode it. An end card or lower third with a QR code currently has no catalogued source; etiket returns an SVG string that drops straight into an SVG or browser scene.
- Route: library-or-runtime (CLI also available: `npx etiket qr "https://example.com" --ec H -o qr.svg`)
- Licence: MIT
- Version: 1.1.0 (npm `etiket`, 2026-11-10)
- Stars: 499 · Last push: 2026-12-03
- Install: `pnpm add etiket`
- Caveats: encoding is deterministic for a given payload and options (not run here). Scan reliability of the styled dot shapes at video resolution and after platform re-encode is unverified; use error-correction level H and test with a phone. Whether output conforms to GS1 print specifications is out of scope for screen use and unverified.
- Found via: GitHub topic search `qrcode` + `svg`, README, npm registry

### kuva (`kuva`) — worth cataloguing
- [x] triage: retire
  MIT, 0.6.0 (crates.io 2026-10-15), static charts only; vl-convert already goes headless from a declarative spec to SVG/PNG and d3 covers bespoke forms, and VCR needs animatable charts. Adds nothing over vl-convert.
- URL: https://github.com/Psy-Fer/kuva (docs: https://psy-fer.github.io/kuva/)
- Role: Rust plotting library and `kuva` CLI with 64 plot types (scatter, box, ridgeline, volcano, Sankey and others) that reads TSV, CSV or Parquet from a file or stdin and writes SVG, with optional PNG and PDF backends.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `vl-convert` needs a Vega-Lite spec and `d3` needs code. kuva goes from a data file to a chart SVG in one shell command, and covers scientific forms (volcano, ridgeline, Manhattan-style plots) that take real work in either neighbour. The SVG can then be animated or rasterised by `resvg`.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 0.6.0 (crates.io, 2026-10-15)
- Stars: 907 · Last push: 2026-12-10
- Install: `cargo install kuva --features cli` (SVG only) or `--features cli,full` for PNG and PDF; also on conda-forge per the README badge. No Homebrew core formula.
- Caveats: static charts only, no animation or seeking. Whether SVG output is byte-stable across runs is unverified. The `pdf` feature needs Rust 1.92 or later per the README. Styling control (fonts, palette tokens) against a brief is unverified. Pre-1.0.
- Found via: crates.io reverse dependencies of `usvg` (seed `resvg`), README, crates.io

### Merman (`merman`) — worth cataloguing
- [x] triage: defer
  MIT OR Apache-2.0, 0.13.0 (crates.io 2026-12-19), active, but it duplicates mermaid-rs-renderer (browser-free) and mermaid-cli (reference); parity claims are its own. Revisit when mermaid-rs-renderer fails a diagram family a brief needs.
- URL: https://github.com/Latias94/merman
- Role: headless Rust implementation of Mermaid (parse, layout, render) as a library and `merman-cli`, targeting Mermaid 12.4.1 syntax and SVG structure, with PNG, JPEG and PDF export.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `mermaid-cli` is the reference renderer but drives a headless browser; `mermaid-rs-renderer` is the catalogued browser-free option. Merman is a second browser-free renderer that states parity with upstream Mermaid's SVG structure across 34 diagram families, and uses a deterministic clock for time-dependent diagrams. Worth assessing against `mermaid-rs-renderer` on diagram coverage rather than cataloguing both blindly.
- Route: native-cli-or-scripting
- Licence: MIT OR Apache-2.0 (crates.io); GitHub lists Apache-2.0
- Version: 0.12.3 (crates.io `merman` and `merman-cli`, 2026-12-09)
- Stars: 715 · Last push: 2026-12-09
- Install: `cargo install merman-cli --version 0.12.3 --locked`; the README also mentions prebuilt binaries (channel unverified)
- Caveats: parity claims are the project's own and were not tested. Overlaps an existing record, so the case for it rests on a side-by-side fixture. Pre-1.0 with frequent releases.
- Found via: crates.io reverse dependencies of `rustybuzz` (seed `harfbuzz`), README, crates.io

### REBOUND (`rebound`) — niche, keep in mind
- [x] triage: assess
  GPL-3.0 (GitHub; README says v3 or later, PyPI says -only), 5.2.5 on PyPI 2026-12-17 with arm64 wheels; `sim.integrate(t)` to an exact time bakes orbits per frame. No catalogued physics tool integrates gravity; rapier, pymunk and nvidia-warp are contact or custom solvers.
- URL: https://github.com/hannorein/rebound (docs: https://rebound.hanno-rein.de/)
- Role: N-body gravity integrator in C with a Python module: symplectic and adaptive integrators, collisions and granular dynamics, for orbits, rings and gravitating particle clouds.
- Category: A8. Physics and simulation (simulation beyond rigid bodies gap)
- Gap vs neighbours: `rapier`, `box2d`, `jolt-physics-js` and `pymunk` are contact solvers; `nvidia-warp`, `phiflow` and `splishsplash` cover fluids and custom particles. None integrates gravity accurately over long spans. REBOUND bakes orbital and many-body trajectories that a scene can then sample per frame (`sim.integrate(t)` to an exact time).
- Route: library-or-runtime
- Licence: GPL-3.0-only (flag: copyleft; affects linking, not the baked trajectory data)
- Version: 5.2.4 (PyPI, 2026-12-08)
- Stars: 1174 · Last push: 2026-12-08
- Install: `uv pip install rebound` (macOS arm64 wheel published; no dependencies)
- Caveats: integrating to a requested time makes it seekable by baking positions per frame. Bit-for-bit reproducibility across machines is a known aim of the project but was not verified from a primary source this run. The built-in real-time 3D viewer is not needed and not a render path. Narrow use: space, orbital and gravitational-cloud visuals.
- Found via: GitHub topic search `n-body`, README, PyPI

### recast-navigation-js (`recast-navigation-js`) — niche, keep in mind
- [x] triage: assess
  MIT, 0.44.0 (npm 2026-10-30), 458 stars; WASM Recast/Detour navmesh, path queries and crowd steering with a Three.js helper and a fixed-stepping example. First route to crowd motion; rapier and jolt-physics-js move bodies, not goal-seeking agents.
- URL: https://github.com/isaac-mason/recast-navigation-js
- Role: WebAssembly port of Recast and Detour: builds a navigation mesh from scene geometry, answers path queries and steps a crowd of agents with avoidance; ships a Three.js helper package.
- Category: A8. Physics and simulation (simulation beyond rigid bodies gap: crowds)
- Gap vs neighbours: the physics records (`rapier`, `jolt-physics-js`, `react-three-rapier`) move bodies under forces; none steers agents around obstacles toward goals. This is the catalogue's first route to crowd motion in a `three-js` or `react-three-fiber` scene.
- Route: library-or-runtime
- Licence: MIT
- Version: 0.44.0 (npm `recast-navigation` and `@recast-navigation/core`, 2026-10-30)
- Stars: 453 · Last push: 2026-10-30
- Install: `pnpm add recast-navigation @recast-navigation/three`
- Caveats: the project has a fixed-stepping crowd example, which suggests a fixed timestep can be driven per frame; whether repeated runs give identical agent paths is unverified. Not seekable: bake agent positions per frame. It moves points, not characters, so walk cycles and facing still need animation.
- Found via: GitHub topic search `crowd-simulation`, README, npm registry

### spaudiopy (`spaudiopy`) — niche, keep in mind
- [x] triage: defer
  MIT, but last release 0.2.0 (PyPI 2025-05-11), a research toolkit whose HRTF source and macOS PortAudio wheel are unverified. Revisit when a release after 0.2.0 ships or the roadmap names a binaural or Ambisonic mix job.
- URL: https://github.com/chris-hld/spaudiopy (docs: https://spaudiopy.readthedocs.io/)
- Role: Python package for spatial audio: spherical harmonics (Ambisonics) encoding and decoding, loudspeaker decoders such as VBAP and AllRAD, and binaural rendering of those decoders.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `pedalboard`, `sox` and `ffmpeg-ffprobe` mix and process in stereo or fixed channel layouts; none places a source in a direction. spaudiopy is an offline, scriptable route to a binaural or multichannel placement of a mono cue.
- Route: library-or-runtime
- Licence: MIT
- Version: 0.2.0 (PyPI, 2025-05-11)
- Stars: 209 · Last push: 2026-10-18
- Install: `uv pip install spaudiopy` (pulls NumPy, SciPy, matplotlib, soundfile, sounddevice, resampy, h5py)
- Caveats: a research toolkit rather than a production renderer; the README says the focus so far is encoders and decoders. Last release is 19 months old though commits continue. Binaural rendering needs an HRTF set, and which one it ships or fetches is unverified. The `sounddevice` dependency needs PortAudio; whether the wheel bundles it on macOS arm64 is unverified. Offline array processing should be deterministic, not tested.
- Found via: GitHub topic search `spatial-audio`, README, PyPI

## Seen but rejected

- Laigter — normal-map generator for sprites with a `--no-gui` mode, but GPL-3.0, Qt build from source on macOS, and no arm64 package verified.
- OpenStitching/stitching — panorama stitching CLI over OpenCV; photo preparation rather than motion graphics production.
- closed-chain-ik-js — inverse kinematics for Three.js, but the npm release (0.0.3) dates from 2023.
- ikpy, pink, kinpy, curobo — robotics inverse kinematics; no character animation path.
- ozz-animation-rs — deterministic skeletal animation runtime in Rust; needs ozz-format assets and has no catalogued consumer.
- linesweeper — robust path booleans in Rust; `clipper2` covers the role, 46 stars.
- soillib — erosion simulation; CUDA, no macOS route.
- nerthus — node-based terrain generator; GUI application, headless use unverified.
- grav_sim, heyoka — N-body and ODE integrators; REBOUND covers the role with wider use.
- Steam Audio, audionimbus, Omnitone, libmysofa — real-time or game-engine spatial audio, or an HRTF file reader only; no offline render CLI.
- Pink Trombone — vocal-tract synth for browsers; GPL-3.0, interactive.
- latentscore — text-to-ambient-music SDK; generative model output, not deterministic authoring.
- bbc/color-contrast-checker — WCAG contrast only; `color-js` already computes it.
- svgmoji, unlazy, rust-lcms2 — emoji sprites, lazy-loading placeholders and an ICC binding; out of scope or covered by `iconify` and `opencolorio`.
- canvg — SVG onto Canvas; `resvg` and `skia-canvas` cover it and it is well known.
- motionforge, brief2mp4, OpenVideoHarness, claude-shorts-skills, opus-motion-library, remotion-superpowers — agent skills or templates on top of Remotion (retired) or of tools already catalogued.
- ChatCut agent-plugin, BashCut, kimo, ossclip, podcli — agent-driven or AI clip editors; hosted, GUI, AGPL or no stated licence.
- ez-ffmpeg — Rust FFmpeg binding; `typed-ffmpeg` and `node-av` cover the role for the catalogue's languages.
- rigby2d, SkelForm, Bone-2D, open-bone — 2D skeletal animation editors; GUI authoring tools, headless export unverified.
- excalidraw-image, text2svg — fit the scope but have 2 and 4 stars; `excalidraw-cli` is already in the inbox.
- mathlikeanim-rs, inlottie, galileo, social-image, wallrnd — no release in the past 12 months.
- hayro, krilla — PDF rasteriser and writer; out of scope (hayro was already reported).
- recast neighbours DotRecast, TurboSequence, crowdbricks — C#, Unreal or NVIDIA-model crowd tools.

## Method notes

- Budget overrun: 46 GitHub repository searches (27 topics plus 16 keyword pairs, three of them repeats with a second term) and 15 single-repository lookups through the search API, against a budget of about 40. Registry lookups (npm, PyPI, crates.io) and README fetches are not counted.
- After 37 earlier digests the usual topics are exhausted, so this run used topics that had never been searched. `smoke-simulation`, `sign-language` + `video`, `weather-visualization`, `star-map`, `satellite-imagery` + `cli`, `digital-cinema`, `audio-description`, `truchet`, `circle-packing` and `android-emulator` + `screenshot` returned nothing usable. The accessibility and device-capture gap areas produced no new tool again; ColorAide is the only accessibility-adjacent lead.
- Reverse dependencies came from crates.io for `usvg` (seed `resvg`), `vello_cpu` (seed `vello`) and `rustybuzz` (seed `harfbuzz`); they gave kuva and Merman. `vello_cpu` dependents were all UI toolkits or PDF tools.
- Stargazer overlap could not run: repository-scoped GitHub API calls outside this session's repository are refused. For the same reason release pages were not readable, and versions come from npm, PyPI and crates.io.
- Homebrew new formulae could not be checked: the homebrew-core commit feed and API returned 403 through this session's proxy.
- Show HN for the past 8 days (hn.algolia.com, 15 terms) had nothing in scope: web demos, GUI apps and agent tooling. Weavon and Plays were already rejected. Changelog Nightly was not checked.
- Stars and last-push dates are from the GitHub search API on 2026-12-11. Nothing was installed or run; every lead is described from its README and registry metadata only.
