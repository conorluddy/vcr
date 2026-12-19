---
type: discovery-digest
run_date: 2026-12-18
iso_week: 2026-W51
topics: [speaker-diarization, subtitle-translation, srt, html-to-video, html-to-image, video-automation, json-to-video, tweening, math-animation, shadertoy, nurbs, brep, contrast-checker, scc, teletext, ebu-r128, media-forensics, trustmark, content-authenticity, tileserver, cesium, overpass, topojson, d3-geo, stac, flip-fluid, gif-encoder, prores, algorithmic-composition, normal-map, heightmap, screencast, cairo, color-management, svg-generator, video-encoding, xcode-simulator, audio-processing]
seeds: []
searches_used: 48
---
# Discovery leads — 2026-12-18

Summary line: 8 leads (0 in new categories).

## Leads

### Open Assets (`open-assets`) — worth cataloguing
- [x] triage: assess
  MIT (LICENSE, npm), npm 0.7.2 (2026-12-18), 16 releases since 2026-03; `open-assets render` batches store screenshots, icons and OG images per size and locale. Lays out the store set that `frames-cli` and `satori` do one image at a time.
- URL: https://github.com/Parra-Inc/open-assets
- Role: Node CLI that renders App Store and Play Store screenshots, app icons, OG images and favicons from HTML/CSS/SVG templates listed in an `assets.json`. One template renders to every store size and every locale (`{{placeholder}}` strings, RTL layout), and `assets.lock` checksums the sources so only changed templates re-render (`open-assets render`, `check`, `validate`).
- Category: A5. Video, capture and delivery (app preview and device capture)
- Gap vs neighbours: `frames-cli` adds a device frame to one screenshot and `baguette` captures from the simulator; `satori` and `playwright` turn one HTML layout into one image. None lays out the whole localised store set from one template with incremental re-rendering. It overlaps the `easy-frame` lead (2026-12-17), which does the same job through SwiftUI and macOS only.
- Route: native-cli-or-scripting
- Licence: MIT (README and package.json)
- Version: `@open-assets/open-assets` 0.6.6 (package.json on the default branch). npm publish date unverified.
- Stars: 52 · Last push: 2026-12-17
- Install: `pnpm add --save-dev @open-assets/open-assets`, then `npx open-assets init`
- Caveats: renders through Puppeteer, so it downloads its own Chrome build and output depends on that Chrome version and the installed fonts. Stills only. Real app screenshots still have to be captured by another tool (the README names Playwright and XCTest). Young project at 0.x.
- Found via: GitHub topic search `html-to-image`, README, package.json

### rawtoaces (`rawtoaces`) — worth cataloguing
- [x] triage: assess
  Apache-2.0, ASWF project, tag v2.3.0 and Homebrew core formula with arm64 bottles; CLI converts camera RAW to ACES2065-1. The scene-linear ingest step ahead of `opencolorio` and `openexr`; `rawtherapee-cli` is display-referred.
- URL: https://github.com/AcademySoftwareFoundation/rawtoaces
- Role: Academy Software Foundation command-line tool (with C++ and Python APIs) that converts camera RAW files to ACES AP0 image data in ACES container files (SMPTE ST 2065-1 and ST 2065-4), using measured camera spectral sensitivities when available and the file's metadata matrices otherwise.
- Category: A6. Image processing and colour
- Gap vs neighbours: `rawtherapee-cli` develops RAW to a display-referred image; `opencolorio` and `openimageio-oiiotool` transform pixels that are already decoded; `openexr` reads and writes the container. This is the scene-linear ingest step for photographed plates and textures going into an ACES pipeline.
- Route: native-cli-or-scripting
- Licence: Apache-2.0
- Version: 2.3.0 (Homebrew formula; release date unverified)
- Stars: 200 · Last push: 2026-12-07
- Install: `brew install rawtoaces` (arm64 bottles listed)
- Caveats: only useful when a production has camera RAW input. The spectral method needs the separate `rawtoaces-data` camera dataset, and cameras without data fall back to metadata matrices, so results differ by camera coverage. Whether output is byte-identical across versions is unverified.
- Found via: GitHub topic search `color-management`, README, Homebrew formula API

### isobar (`isobar`) — worth cataloguing
- [x] triage: assess
  MIT, PyPI 0.2.1 (2025-08-08), repository active; `MidiFileOutputDevice` with `MAX_CLOCK_RATE` writes a MIDI file without real-time waiting (example 31). Generates pattern-based material that `mido` and `pretty-midi` only write.
- URL: https://github.com/ideoforms/isobar
- Role: Python library for algorithmic composition. Patterns (series, scales and degrees, Euclidean rhythms, L-systems, Markov chains, random walks) are scheduled on a Timeline and sent to an output device: live MIDI, OSC or a MIDI file (the repository has `31.ex-midifile-write.py` and a FluidSynth example).
- Category: A9. Audio, music and speech
- Gap vs neighbours: `mido` and `pretty-midi` write notes one by one and `music21` models scores; none generates the material. isobar produces a MIDI bed from a few pattern expressions, which `fluidsynth` then renders to WAV. The `latentscore` lead (2026-12-17) reaches a bed from a text prompt and a large model; this one is small and explicit.
- Route: library-or-runtime
- Licence: MIT (GitHub)
- Version: 0.2.1 (PyPI, 2025-08-08)
- Stars: 444 · Last push: 2026-11-09
- Install: `uv pip install isobar`
- Caveats: the last PyPI release is 16 months old, although the repository had commits in November 2026. Designed around a real-time clock, so writing a MIDI file without waiting in real time needs checking. Random patterns (`PBrown`, Markov, stochastic L-systems) need a fixed seed to repeat; how seeding works is unverified.
- Found via: GitHub topic search `algorithmic-composition`, README, PyPI

### DepthFlow (`depthflow`) — worth cataloguing
- [x] triage: assess
  AGPL-3.0 (pyproject), PyPI 1.0.1 (2026-08-25), 1.6k stars; `depthflow` CLI renders still-plus-depth parallax video through FFmpeg. Nothing catalogued animates a still with a `depth-anything-v2` map. Headless macOS and model terms unverified.
- URL: https://github.com/BrokenSource/DepthFlow
- Role: Python CLI and library that turns one still image plus a depth map into a 3D parallax video, drawn by a ray-marching GLSL shader and piped to FFmpeg. The README claims seamless loops and rendering at any resolution and frame rate.
- Category: A6. Image processing and colour
- Gap vs neighbours: `depth-anything-v2` produces the depth map but nothing catalogued animates a still with it. A hand-written displacement shader in `glslviewer` or `three-js` is the current route.
- Route: native-cli-or-scripting
- Licence: AGPL-3.0 (PyPI metadata). **Flag: AGPL.** The depth-estimation models it downloads carry their own weight terms: unverified.
- Version: 1.0.1 (PyPI, 2026-08-25)
- Stars: 1612 · Last push: 2026-11-13
- Install: `uv tool install depthflow` (Python 3.10+; command name unverified)
- Caveats: renders on the GPU through OpenGL; whether it runs without a window on macOS arm64 is unverified, and frames are unlikely to match across GPUs. Depth estimation pulls in PyTorch unless a depth map is supplied; whether a supplied depth map skips the model download is unverified.
- Found via: GitHub topic search `shadertoy`, README, PyPI

### jsColorEngine (`jscolorengine`) — niche, keep in mind
- [x] triage: defer
  MPL-2.0, npm 1.7.3 (2026-11-28), single maintainer, 45 stars; ICC conversion of single colours has no named VCR job, and `libvips`/`imagemagick` do whole-file ICC. Revisit when a roadmap item needs ICC profile conversion inside a browser or Node scene.
- URL: https://github.com/glennwilton/jsColorEngine
- Role: ICC colour management engine in JavaScript with optional inlined WASM and no dependencies. Loads ICC v2 and v4 profiles (RGB, CMYK, Lab, N-channel, DeviceLink), applies all four rendering intents with black-point compensation to single colours or image buffers, and can bake a transform to a JSON LUT. The README reports results within 1 LSB of Little CMS 2.20.
- Category: A6. Image processing and colour
- Gap vs neighbours: `color-js` converts between colour spaces by formula and has no ICC profiles; `sharp` and `libvips` apply ICC transforms only to whole image files through native code; `opencolorio` is config-driven and not ICC-based. This is a profile-accurate CMYK or wide-gamut conversion of single brand colours or raw buffers inside a Node or browser scene.
- Route: library-or-runtime
- Licence: MPL-2.0 (npm metadata; file-level copyleft)
- Version: 1.7.3 (npm, 2026-11-28)
- Stars: 45 · Last push: 2026-12-12
- Install: `pnpm add jscolorengine`
- Caveats: ICC profiles other than the built-in virtual ones have to be supplied and carry their own licences. The accuracy and speed figures are the author's own. Single maintainer.
- Found via: GitHub topic search `color-management`, README, npm

### Little CMS (`little-cms`) — niche, keep in mind
- [x] triage: defer
  MIT community edition, lcms2 2.20 tag, Homebrew `little-cms2` installs the utilities (its test runs jpgicc); already inside `libvips` and `imagemagick`, and no VCR job needs direct ICC CLI conversion. Revisit when a roadmap item needs ICC brand-colour conversion.
- URL: https://github.com/mm2/Little-CMS
- Role: the reference open-source ICC colour management engine (ICC 4.4, v2 and v4 profiles, DeviceLink and named-colour profiles) as a C library, with command-line utilities in the repository's `utils/` folder for converting single colours and JPEG or TIFF files between profiles.
- Category: A6. Image processing and colour
- Gap vs neighbours: `libvips` and `sharp` already use it internally for whole-file transforms; `opencolorio` is not ICC-based. The direct CLI gives a single-colour conversion through two profiles and a device-link builder, which neither exposes. An earlier digest rejected the `rust-lcms2` binding as out of scope; this is the upstream tool with a Homebrew formula.
- Route: native-cli-or-scripting
- Licence: MIT for the community edition. The README announces a separate commercial "LittleCMS PRO" edition and says the community edition will continue to receive security updates.
- Version: 2.20 (Homebrew formula `little-cms2`; release date unverified)
- Stars: 769 · Last push: 2026-12-17
- Install: `brew install little-cms2` (arm64 bottles listed)
- Caveats: which utilities the Homebrew bottle installs (`transicc`, `jpgicc`, `tificc`, `linkicc`, `psicc`) is unverified. Probably already present on a machine as a dependency of `libvips` or `imagemagick`. The README suggests new features may go to the commercial edition.
- Found via: GitHub topic search `color-management`, README, Homebrew formula API

### versor (`versor`) — niche, keep in mind
- [x] triage: retire
  ISC, npm 1.0.1 (2026-11-26), about a dozen maths functions that draw nothing; it adds no route over `d3` and belongs as a note in the d3 guide for globe rotations, not a record.
- URL: https://github.com/d3/versor
- Role: small TypeScript module from the D3 organisation for quaternion rotations of a globe: `versor.interpolate(rotation0, rotation1)` returns a function of `t` that takes a `d3-geo` projection from one `[λ, φ, γ]` rotation to another along the shortest path (the "world tour" technique).
- Category: A11. Maps and geodata
- Gap vs neighbours: `d3` draws the projected globe but interpolating its three rotation angles separately swings and flips near the poles; `three-globe` moves a 3D camera instead. This gives a pure, seekable rotation for a 2D SVG or canvas globe moving between places.
- Route: library-or-runtime
- Licence: ISC
- Version: 1.0.1 (npm, 2026-11-26)
- Stars: 38 · Last push: 2026-12-05
- Install: `pnpm add versor`
- Caveats: maths only, about a dozen functions; it draws nothing and needs `d3-geo`. Could be a note in the `d3` guide rather than its own record.
- Found via: GitHub topic search `d3-geo`, README, npm

### Sprite Fusion Sprite Normals (`sprite-normals`) — niche, keep in mind
- [x] triage: defer
  MIT (LICENSE), but no git tag, not on crates.io, install only via cargo from git; pixel-art only and the relief is guessed. Revisit when spritefusion-sprite-normals has a tagged release or a published crate.
- URL: https://github.com/Hugo-Dz/spritefusion-sprite-normals
- Role: Rust CLI (and WASM library) that estimates a normal map from a pixel-art sprite's silhouette and painted shading. Takes PNG sprites, sheets (`--frame-size 32x32`), GIF or APNG; animated inputs give a normal atlas, a colour atlas and a `frames.json` with layout and timing.
- Category: A6. Image processing and colour
- Gap vs neighbours: `pixelbolt` authors pixel art and `maxrects-packer` packs sheets, but nothing catalogued derives normals so a flat sprite can be lit by a moving light in `pixijs` or `three-js`.
- Route: native-cli-or-scripting
- Licence: MIT (Cargo.toml)
- Version: 0.1.0 (Cargo.toml; not found on crates.io, release date unverified)
- Stars: 912 · Last push: 2026-10-20
- Install: `cargo install --git https://github.com/Hugo-Dz/spritefusion-sprite-normals --locked` (Rust 1.85+; the README documents `cargo install --path . --locked` from a clone)
- Caveats: the relief is a guess from colour and shape, so painted highlights become bumps. Inputs are capped at 64 MiB, about 4.19 million pixels and 256 frames. Whether output is byte-identical across platforms is unverified. Pixel art only.
- Found via: GitHub topic search `normal-map`, README, Cargo.toml

## Seen but rejected
- usd-brep (NVIDIA-Omniverse) — BRep solids, booleans and tessellation stored in USD, Apache-2.0, but the PyPI wheel is Linux and Windows only per the README. Worth a revisit if a macOS wheel appears.
- shaderbang — runs Shadertoy shaders through DRM/KMS; Linux only.
- TurboRes — WASM ProRes decoder for browsers and Node (MPL-2.0); decode only, and `ffmpeg`, `node-av` and `mediabunny` cover reading masters.
- x-hdr-video — a write-up with check scripts on which HDR encodes survive X's re-encode (H.264 8-bit HLG, BT.2020); useful delivery knowledge, not a tool.
- Clipen — headless 2D vector and CAD engine with a CLI and MCP server; licence not detected by GitHub, 56 stars, and large README claims that could not be checked.
- LUMEN-PS — normal, albedo and height maps from four flatbed scans; needs a physical capture session.
- Luxor.jl — Cairo vector drawing and animation in Julia; needs a Julia runtime, and `drawsvg` and `generativepy` cover the role.
- curvo, brepjs, replicad, CascadeStudio, kernelCAD, SimpleCADAPI — CAD kernels and wrappers; `occt-wasm`, `build123d` and `openscad` cover the role (brepjs and replicad were already reported).
- shifty, tachyonfx, LitMotion, PrimeTween, bevy_tweening — tween libraries for other runtimes or covered by `tween-js` and `anime-js`.
- tsduck — MPEG transport stream toolkit for broadcast; outside delivery formats VCR targets.
- titiler, mapproxy, rustac, pystac-client, eodag — tile servers and satellite catalogue clients, not render tools.
- d3-maps, resium, ol-cesium, terriajs — interactive map components, not seekable renders.
- Hesiod, HighMap — procedural terrain; Hesiod is a GUI and HighMap a C++ library without a CLI (GPL and LGPL).
- FluidAudio, speech-swift, parakeet-rs, MOSS-Transcribe-Diarize, wespeaker — speech models with diarisation; `whisper-cpp` and `whisperx` cover transcription, and each brings its own model weight terms.
- subtitle-translator, MioSub, Cueaxis, Transub, finesub — subtitle translation and generation apps driven by hosted LLMs or desktop GUIs.
- html-explainer, EAC-design-world, clips-studio, Orkas-VideoStudio, capsule-cinema, shorts-kit, manim-skills, shader-skills — agent skills and pipelines over tools already catalogued or retired (the same class rejected in earlier digests).
- Premiere Pro MCP servers, capcut-mate — drive proprietary editors.
- BetterCapture, vokoscreenNG, menyoki — screen recorders that are interactive or Linux-only.
- rhinoc/xprite-lighter, xprite-phase — pixel-art relighting; overlaps the sprite-normals lead with fewer users.
- moxcms — Rust ICC library without a CLI.
- mercury, slippery-chicken, kotoist — live-coding or Lisp composition systems; not headless on a Node or Python route.

## Method notes
- Searches: 38 GitHub topic searches through the search API (stars 30–4000, pushed after 2026-09-18) and 10 hn.algolia.com Show HN queries for the past 8 days: 48 against a budget of about 40. Registry lookups (npm, PyPI, crates.io, Homebrew formula API) and raw README fetches are not counted.
- Topics were chosen to avoid the 488 already used. These returned nothing or nothing new: `json-to-video`, `gif-encoder`, `flip-fluid`, `trustmark`, `content-authenticity`, `contrast-checker`, `scc`, `teletext`, `ebu-r128`, `media-forensics`, `overpass`, `topojson`, `stac`, `tileserver`, `cesium`, `xcode-simulator`, `math-animation`, `svg-generator`, `video-encoding`, `audio-processing`, `screencast`, `cairo`.
- Gap areas: app preview produced one lead (Open Assets) and maps one small one (versor). Accessibility, provenance and simulation produced none this run.
- Show HN this week had nothing new and tool-shaped (TabRetake and the Box2D liquidfun port are already in the inbox).
- The per-repository GitHub REST API is refused for repositories outside this session's scope, so reverse dependencies ("used by") and stargazer overlap were not run, no seeds were used, and release dates come from npm or PyPI where a package exists. Stars and last-push dates come from the search API.
- Homebrew new formulae and Changelog Nightly were not checked.
- Unverified: release dates for rawtoaces 2.3.0 and Little CMS 2.20; npm publish date for Open Assets; DepthFlow's command name, headless behaviour on macOS and model terms; which Little CMS utilities the Homebrew bottle installs; isobar's seeding and offline MIDI-file timing; byte-stability of sprite-normals output.
