---
type: discovery-digest
run_date: 2026-12-14
iso_week: 2026-W51
topics: [3d-tiles, label-placement, ocean-simulation, fire-simulation, screencapturekit, maestro, atmospheric-scattering, tracker-music, audio-to-midi, gradient-mesh, svg-filters, camera-shake, aces, openfx, ambisonics, audio-fingerprinting, procedural-city, tree-generation, volumetric-clouds, retargeting, mesh-gradient, libopenmpt, typst, opentimelineio, motion-canvas]
seeds: [typst, manim-community, opentimelineio, motion-canvas]
searches_used: 41
---
# Discovery leads — 2026-12-14

Summary line: 11 leads (0 in new categories).

## Leads

### Iris (`iris-recorder`) — strong candidate
- [x] triage: defer
  MIT, v0.1.0, 104 stars, unnotarised binary; real-time ScreenCaptureKit capture, not seekable. No app-preview job in the roadmap. Revisit when an app-preview capture job is on the roadmap or a 0.2 release lands.
- URL: https://github.com/Dylan-Nihilo/iris
- Role: macOS command-line screen recorder that renders the polished screencast directly: backdrop, rounded corners, a pointer drawn at render time, automatic zoom on each action, captions and shortcut badges, with still stretches cut. An agent declares where it is about to act (`iris mark --kind click --x 640 --y 412 --caption "…"`), so zoom works when nothing touches the real mouse (Playwright, CDP, accessibility actions). `iris run -- your-script` records and renders a whole script; every command returns JSON.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `baguette` captures a simulator still or clip and `scrcpy` records Android, but neither produces the finished, zoomed app-preview cut; that is hand editing today. `vhs` and `agg` do the same job for terminals only. Inbox leads `maestro` and `sim-use` drive apps but do not render the result.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 0.1.0 (Homebrew tap formula and release asset; release date unverified)
- Stars: 104 · Last push: 2026-11-17
- Install: `brew install Dylan-Nihilo/tap/iris` (the full tap name matters; plain `iris` is another formula). Universal binary, macOS 14+.
- Caveats: real-time capture through ScreenCaptureKit, so the recording itself is not deterministic or seekable; only the render step from a recording plus declared marks might be repeatable (unverified). Needs Screen Recording permission (and Accessibility if posting real input). Early release, binary not notarised. `ffmpeg` only for GIF. It can write its own agent skill file; VCR would want its own guide instead.
- Found via: GitHub topic search `screencapturekit`, README, Homebrew tap formula

### libopenmpt / openmpt123 (`libopenmpt`) — strong candidate
- [x] triage: assess
  BSD-3-Clause, tag libopenmpt-0.8.10 (2026-10-31), pushed 2026-12-19. openmpt123 source documents --render to PCM files; nothing catalogued plays tracker modules.
- URL: https://lib.openmpt.org/libopenmpt/ (mirror: https://github.com/OpenMPT/openmpt)
- Role: the reference playback library for tracker modules (MOD, S3M, XM, IT and many more), with the `openmpt123` command-line player that can render a module to a WAV/FLAC file offline. Library API in C and C++, plus a JS/WASM build.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `fluidsynth` renders MIDI through SoundFonts and `csound`, `supercollider` and `pure-data` render scored synthesis, but nothing catalogued plays tracker modules, the native format for chiptune and demoscene music and for many openly licensed game soundtracks. Pairs with the 2026-12-13 inbox lead `furnace` (a tracker that writes modules).
- Route: library-or-runtime
- Licence: BSD-3-Clause
- Version: 0.8.10 (security update listed on lib.openmpt.org and Homebrew stable; release date unverified)
- Stars: 816 · Last push: 2026-12-13
- Install: `brew install libopenmpt` (arm64 bottles for Sequoia and Tahoe). Whether the Homebrew build ships `openmpt123` is unverified.
- Caveats: render to file should be deterministic for a given version and settings (interpolation filter, stereo separation, sample rate), but this is unverified; resampler and render settings must be pinned. Licence of the modules themselves is a separate question.
- Found via: GitHub topic search `libopenmpt` (after `tracker-music`), lib.openmpt.org, formulae.brew.sh

### shaders-tone-map (`shaders-tone-map`) — strong candidate
- [x] triage: assess
  MIT, glsl-tone-map 3.0.0 and wgsl-tone-map 2.0.0 on npm 2026-12-10. Renderer-independent tone-mapping curves for webgl, webgpu and glslify; catalogued ones are tied to Three.js.
- URL: https://github.com/dmnsgn/shaders-tone-map
- Role: fourteen tone-mapping operators (ACES fits, AgX, Khronos PBR Neutral, GT7, Lottes, Reinhard variants, Uchimura, Uncharted 2 and others) as one-to-one GLSL and WGSL ports, shipped as ES module strings and plain shader files. HDR versions of AgX and GT7 take a display peak.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `postprocessing` and `three-js` bundle a few tone mappers tied to Three.js; `opencolorio` and `libplacebo` are config- or C-level. Nothing catalogued gives the same curve in raw `webgl`, `webgpu`, `typegpu`, `regl` or `glslviewer` shaders, which matters when a scene mixes renderers. Works with `glslify`.
- Route: library-or-runtime
- Licence: MIT
- Version: `glsl-tone-map` 3.0.0 and `wgsl-tone-map` 2.0.0 (npm, both 2026-12-10)
- Stars: 242 · Last push: 2026-12-10
- Install: `pnpm add glsl-tone-map` or `pnpm add wgsl-tone-map`
- Caveats: pure functions, so deterministic in principle; GPU float precision still varies by device. README notes `unreal` has gamma 2.2 baked in and several operators exceed 1.0 above white.
- Found via: GitHub topic search `aces`, README, npm registry

### wkframes (`wkframes`) — strong candidate
- [x] triage: defer
  Apache-2.0, no tag or release, 102 stars, Swift build from source; live-screen capture, not a virtual clock. Revisit when a tagged release exists and an app-preview job is on the roadmap.
- URL: https://github.com/william19307/wkframes
- Role: macOS CLI that opens a page in the system WKWebView, in a window configured like a native app's (size, dark mode, window background, transparent title bar or web view, injected scripts), runs a JavaScript scenario and records every changed frame the window server shows (up to 120 fps) as PNGs plus per-frame JSON. `probe.check(...)` turns observations into PASS/FAIL lines and an exit status.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `playwright` captures with its own WebKit build, not the system WKWebView a Mac or iOS-style app uses; `baguette` captures a simulator. wkframes fills the app-preview gap for web-view-based Mac apps, and its per-frame colour checks are close to a flash/flicker probe for UI transitions (neighbour `iris-pse-detection`).
- Route: native-cli-or-scripting
- Licence: Apache-2.0
- Version: unverified (README installs from source; no release checked)
- Stars: 102 · Last push: 2026-11-27
- Install: `git clone https://github.com/william19307/wkframes && cd wkframes && swift build -c release` (macOS 14+, Xcode CLT). No brew formula found.
- Caveats: captures the live screen, so frame times follow the compositor, not a virtual clock; output is evidence of what was shown, not a seekable render. Needs Screen Recording permission.
- Found via: GitHub topic search `screencapturekit`, README

### CeTZ (`cetz`) — worth cataloguing
- [x] triage: assess
  LGPL-3.0 (passes the gate), tag v0.5.3 (2026-10-19), 1.9k stars. Programmatic drawing inside the catalogued typst route, no TeX needed.
- URL: https://github.com/cetz-package/cetz (manual: https://cetz-package.github.io/docs)
- Role: drawing library for Typst with a TikZ- and Processing-inspired API (paths, shapes, transforms, tree layout, 3D projection), compiled with the `typst` CLI to SVG/PNG/PDF. Companion packages `cetz-plot` and `cetz-venn`; `fletcher` (MIT, 1173 stars) builds arrow diagrams on top.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `typst` is catalogued as a typesetter; `mathjax` does equations, `pikchr`, `d2`, `graphviz` and `penrose` do diagrams from their own languages. CeTZ gives TikZ-class programmatic drawing without a TeX install, in the same file as the typeset text.
- Route: library-or-runtime
- Licence: LGPL-3.0 (flag; it is a Typst package, so the LGPL applies to the package source)
- Version: 0.5.3 (per README import line; release date unverified)
- Stars: 1897 · Last push: 2026-11-28
- Install: nothing beyond `brew install typst`; `#import "@preview/cetz:0.5.3"` downloads from the Typst package registry on first compile (pin and vendor for offline builds).
- Caveats: stills only; animation would mean compiling one page per frame with a time parameter (`typst compile --input`), untested. Package download on first use needs network.
- Found via: neighbours of seed `typst` (GitHub topic search `typst`), README

### Lilaq (`lilaq`) — worth cataloguing
- [x] triage: defer
  MIT, tag v0.7.0 (lead said 0.6.0), active. Static charts overlap vl-convert and d3; no typst chart-card job yet. Revisit when a roadmap item needs charts typeset in typst.
- URL: https://github.com/lilaq-project/lilaq (docs: https://lilaq.org)
- Role: plotting library for Typst: line, scatter, bar, box, quiver, stem, colormesh, contour, colour bars, twin axes, compiled with the `typst` CLI to SVG/PNG/PDF.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `vl-convert` (Vega-Lite) and `d3` cover charts from JSON or JS; Lilaq keeps charts and typeset text in one Typst source with the same fonts, which suits stills and per-frame chart cards built by `typst`.
- Route: library-or-runtime
- Licence: MIT
- Version: 0.6.0 (per README import line; release date unverified)
- Stars: 896 · Last push: 2026-12-13
- Install: `brew install typst`, then `#import "@preview/lilaq:0.6.0" as lq`
- Caveats: same as CeTZ: static output, registry download on first compile, frame-by-frame animation untested.
- Found via: neighbours of seed `typst` (GitHub topic search `typst`), README

### mago 3DTiler (`mago-3d-tiler`) — worth cataloguing
- [x] triage: defer
  MPL-2.0, v1.18.1, active; needs JDK 25 or Docker. Nothing catalogued renders 3D Tiles yet. Revisit when a 3D Tiles renderer is catalogued.
- URL: https://github.com/Gaia3D/mago-3d-tiler
- Role: command-line OGC 3D Tiles generator. Converts 3DS, OBJ, FBX, DAE, glTF/GLB, CityGML and IFC meshes, LAS/LAZ point clouds and extruded 2D data (SHP, GeoJSON, GeoPackage) into 3D Tiles, with CRS conversion via Proj4, Draco mesh and KTX2 texture compression.
- Category: A11. Maps and geodata
- Gap vs neighbours: `tippecanoe` builds 2D vector tiles and `gdal`/`mapshaper` process 2D data; inbox lead `3d-tiles-renderer` (NASA-AMMOS 3DTilesRendererJS) renders 3D Tiles but nothing produces them from your own models or city data. Fills the "maps and geo motion" gap for 3D city and terrain flyovers.
- Route: native-cli-or-scripting
- Licence: MPL-2.0
- Version: 1.18.1 (Docker Hub tag, 2026-12-10)
- Stars: 387 · Last push: 2026-12-10
- Install: needs JDK 25 (`brew install openjdk` version unverified) and the release jar, or `docker pull gaia3d/mago-3d-tiler:1.18.1`. No brew formula.
- Caveats: whether output is byte-identical across runs (multi-threaded tiling) is unverified. Heavy Java/Docker dependency. `CesiumGS/3d-tiles-validator` (Apache-2.0, 478 stars) could check its output.
- Found via: GitHub topic search `3d-tiles`, README, Docker Hub tags

### dettato (`dettato`) — worth cataloguing
- [x] triage: defer
  Apache-2.0 code (LICENSE), PyPI 2.0.1; weights licence stated only in README, Hugging Face model cards unreachable here; chain not scored end to end. Revisit when the weights licence is confirmed on the model card.
- URL: https://github.com/kobimusic/dettato (model cards: https://huggingface.co/kobimusic/dettato)
- Role: multi-instrument audio-to-MIDI transcriber: `dettato song.mp3 -o out/` writes a MIDI file with one track per instrument plus drums, and a JSON sidecar. Four small models (about 28M parameters in total).
- Category: A9. Audio, music and speech
- Gap vs neighbours: `aubio`, `librosa` and `essentia` give onsets and beats, `demucs` separates stems, `mido`/`pretty-midi` handle MIDI once you have it. Inbox lead `basic-pitch` (2026-11-30) transcribes to MIDI without instrument grouping or drums. Useful for driving visuals from a supplied track's notes.
- Route: library-or-runtime
- Licence: Apache-2.0 for code and weights (per README); training data described as synthetic plus CC datasets, see model cards.
- Version: 2.0.1 (PyPI, 2026-11-28)
- Stars: 446 · Last push: 2026-11-28
- Install: `uv pip install dettato` (Python ≥3.10)
- Caveats: writes performance MIDI (unquantised). README says instrument grouping is the weakest step and the four-model chain has not been scored end to end. CPU determinism and weight download behaviour unverified.
- Found via: GitHub topic search `audio-to-midi`, README, PyPI

### OpenDefocus (`opendefocus`) — worth cataloguing
- [x] triage: defer
  EUPL-1.2, 0.4.1 on crates.io and PyPI (2026-12-14), 37 stars, no CLI, needs wgpu GPU; Apple Silicon unverified. Revisit when a 1.0 release or documented macOS Metal run appears.
- URL: https://github.com/opendefocus/opendefocus (guide: https://opendefocus.github.io/opendefocus/)
- Role: lens-accurate depth-of-field on the GPU: blur by circle of confusion from a depth pass or camera settings (focal length, f-stop, filmback), custom bokeh shapes, catseye, barndoors, astigmatism, axial aberration, eclipsed bokeh. Keeps HDR and premultiplied alpha. Ships as a Rust crate, a PyPI package and OFX plugins for Natron and Resolve.
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `postprocessing` and `react-three-postprocessing` have a real-time DOF tied to Three.js; nothing catalogued applies physically based defocus to a rendered frame plus depth pass from `blender-background`, `mitsuba-3` or `depth-anything-v2` output.
- Route: library-or-runtime
- Licence: EUPL-1.2 (flag: copyleft, compatible with GPL-family licences)
- Version: 0.4.0 (crates.io and PyPI, 2026-12-11)
- Stars: 37 · Last push: 2026-12-12
- Install: `cargo add opendefocus` or `uv pip install opendefocus`; no CLI confirmed.
- Caveats: needs a GPU (wgpu); Apple Silicon support likely through Metal but unverified. Very young project with low stars. Python API not read.
- Found via: GitHub topic search `openfx`, README, crates.io, PyPI

### manim-web (`manim-web`) — worth cataloguing
- [x] triage: defer
  MIT, npm 0.42.0, 535 stars. README shows a scrub player and an npm render script from a checkout, but seeking a scene to an exact time is undocumented; manim-community covers the look. Revisit when frame-exact seek is documented.
- URL: https://github.com/maloyan/manim-web (docs: https://maloyan.github.io/manim-web/)
- Role: TypeScript port of the ManimCE API that runs in the browser (claims 429 of 429 feasible ManimCE 0.22.0 public symbols), with extra molecular, chemistry, biology and geo modules (globe, choropleth, flow arcs), a scrub player and GIF/MP4/WebM export "in the browser or from the command line".
- Category: A1. Creative coding and 2D
- Gap vs neighbours: `manim-community` needs Python, Cairo and LaTeX; `motion-canvas` and `revideo` are TypeScript but not Manim-shaped. manim-web lets Manim-style scenes run under the existing browser capture path (`playwright`, `webcodecs`).
- Route: library-or-runtime
- Licence: MIT
- Version: 0.42.0 (npm, 2026-11-15)
- Stars: 535 · Last push: 2026-11-22
- Install: `pnpm add manim-web`
- Caveats: whether a scene can be seeked to an arbitrary time for frame-exact capture is unverified; the CLI export command was not checked. Parity claims are the project's own.
- Found via: neighbours of seed `manim-community` (GitHub search `manim in:name`), README, npm

### maestro-runner (`maestro-runner`) — niche, keep in mind
- [x] triage: defer
  Apache-2.0, npm 1.1.31, active. A UI test runner, not a recorder; no app-preview job in the roadmap. Revisit when an app-preview capture job is on the roadmap.
- URL: https://github.com/devicelab-dev/maestro-runner
- Role: single-binary (Go, no JVM) runner for Maestro YAML UI flows on iOS simulators and real devices, Android emulators and devices, and desktop Chrome; `doctor` and `devices` subcommands, parallel runs, JS scripting.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: drives an app through a scripted flow so `baguette`, `scrcpy` or `iris-recorder` can capture a repeatable app preview. Revisits inbox lead `maestro`: same flow format, but this one has a confirmed CLI install, which was unverified for Maestro.
- Route: native-cli-or-scripting
- Licence: Apache-2.0
- Version: 1.1.31 (npm, 2026-11-12)
- Stars: 554 · Last push: 2026-12-12
- Install: `pnpm add -D maestro-runner` (bundles the platform binary, no postinstall) or the vendor's shell installer
- Caveats: a test runner, not a recorder; whether it records video itself is unverified. Timing of real devices and simulators is not deterministic.
- Found via: GitHub topic search `maestro`, README, npm

## Seen but rejected
- Obj2Tiles — AGPL-3.0 and narrower than mago 3DTiler (OBJ only).
- pg2b3dm — needs a PostGIS database as input.
- fanvanzh/3dtiles — last push 2026-08-11 and overlaps mago 3DTiler.
- 3d-tiles-validator — useful only once a 3D Tiles producer is catalogued; noted under mago 3DTiler.
- manim-physics — last PyPI release 2024-04 (0.4.0), Python <3.13.
- fletcher — CeTZ add-on; noted under CeTZ instead of a separate lead.
- touying — Typst slide decks, not motion or stills production.
- DawVert — GPL-3.0 DAW project converter; no rendering.
- Olaf — AGPL-3.0 acoustic fingerprinting; identification, not production.
- MilkyTracker, chipnomad-tracker, pockettracker — GUI trackers; libopenmpt covers headless playback.
- chipsound — browser player UI, no headless render.
- screencapturekit-rs — already rejected in 2026-11-11 (bindings only, no CLI).
- better-shot, grip, reelbird, AGRec, caplo, hasteclip, blitzrecorder — GUI screen recorders.
- aces-core — CTL reference transforms with no runtime; `opencolorio` already covers ACES configs.
- Omniphony — GPL-3.0 real-time spatial audio engine.
- auralis, shroom — room-acoustics research libraries; not production-ready for audio-for-video.
- natural-disasters, web-ocean-3d, ProceduralTerrains — demo scenes, not reusable libraries.
- liquid-glass, hyalite, glasswork — CSS/SVG UI effects for interactive pages.
- Show HN "Metro – octilinear transit map layout" — could not verify that it is open source.
- Show HN "Open-source CAD for AI agents" (workpiece.dev) — licence and repository not verified.
- Show HN "Box2D v3 fluids via liquidfun in WASM" — a demo; no package found.

## Method notes
- GitHub search API worked. Per-repository endpoints (`repos/<other>/…`, stargazers, releases) return 403 because this session's GitHub access is scoped to `conorluddy/vcr`, so the stargazer-overlap step was skipped and release dates come from npm, PyPI, crates.io, Docker Hub and formulae.brew.sh. READMEs came from raw.githubusercontent.com.
- Reverse-dependency step was replaced by neighbour searches around seeds `typst`, `manim-community`, `opentimelineio` and `motion-canvas`; deps.dev and libraries.io were not queried. The `opentimelineio` and `motion-canvas` searches gave nothing new.
- Show HN for the past 8 days (`video`, `svg`, `shader`, `audio`, `map`, `animation`) was checked; a first batch failed on an unencoded query and was retried. Homebrew new formulae and Changelog Nightly were not checked.
- Topic searches `label-placement`, `gradient-mesh`, `tree-generation` returned nothing in range.
- Stars and last-push dates come from the GitHub search API on 2026-12-14. Nothing was installed or run; all caveats come from READMEs and registry metadata. Unverified items are marked in place: release dates for iris, libopenmpt, CeTZ and Lilaq; `openmpt123` in the Homebrew build; wkframes version; mago's JDK install; OpenDefocus on Apple Silicon; manim-web seeking and CLI; maestro-runner video recording.
- This is the first digest in 2026-W51.
