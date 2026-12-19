---
type: discovery-digest
run_date: 2026-12-17
iso_week: 2026-W51
topics: [ebu-tt, imsc, iscc, opentimestamps, map-projection, natural-earth, trajectory-visualization, shallow-water, a11y-testing, image-metadata, stable-fluids, navier-stokes, granular-materials, compute-shader, browser-recording, fastlane, programmatic-video, video-generation, straight-skeleton, mesh-boolean, oklch, soundfont, bezier-curves, timestamping, digital-signature, captioning, color-blindness-simulator, geo-animation, tile-rendering, position-based-fluids, cfd-visualization, playwright-recorder, video-recorder, app-screenshots, svg-to-video, typography-engine, audio-synthesis, exr]
seeds: []
searches_used: 48
---
# Discovery leads — 2026-12-17

Summary line: 6 leads (0 in new categories).

## Leads

### Celesta (`celesta`) — worth cataloguing
- [x] triage: defer
  MIT OR Apache-2.0, tag v0.12.1, npm @celesta.studio/react first published 2026-12-13, 37 stars; the headless CLI is documented for Linux x64 only. Revisit when a release ships a headless export CLI for macOS arm64.
- URL: https://github.com/celesta-studio/Celesta
- Role: video written as React components (`useCurrentFrame()`, `interpolate`, `Sequence`) and drawn by a native Rust renderer on wgpu, with no headless browser. Exports MP4, transparent MOV or WebM, GIF and stills; ships a desktop app, a headless CLI and an MCP server.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `hyperframes`, `revideo` and `motion-canvas` render through a browser; `raea` and `ranim` are the catalogued native-renderer routes. Celesta pairs the frame-as-a-function React model with a wgpu renderer under a permissive licence, and adds VRM and PSD characters with lip sync.
- Route: native-cli-or-scripting
- Licence: MIT OR Apache-2.0 for the source and executables. Media I/O is in separate plugins: the bundled FFmpeg plugin is LGPL and the optional `ffmpeg-x264` encoder is GPL (README).
- Version: `@celesta.studio/react` 0.12.0 (npm, 2026-12-16). Version of the app and CLI release unverified.
- Stars: 37 · Last push: 2026-12-16
- Install: macOS (Apple Silicon) desktop app download from the project's releases; the README names the headless CLI archive and container for Linux x64 only. A Homebrew or pnpm route for the CLI on macOS is unverified.
- Caveats: whether the macOS app exposes the same headless export CLI as the Linux archive is unverified. GPU rendering through wgpu, so identical frames across machines are not established. Very young project with few users; the API is at 0.x.
- Found via: GitHub topic search `programmatic-video`, README, npm

### spessasynth_core (`spessasynth-core`) — worth cataloguing
- [x] triage: assess
  Apache-2.0, npm 4.4.16 (2026-12-07), 160 releases since 2024; README has a Node offline MIDI-to-WAV example with `audioToWav`. A SoundFont render with no native install, and the same engine for in-browser audio, where `fluidsynth` is native only.
- URL: https://github.com/spessasus/spessasynth_core
- Role: TypeScript library that reads and writes MIDI and SF2/SF3/DLS sound banks and synthesises MIDI offline to sample buffers, with `audioToWav` to write the WAV. The README carries a Node MIDI-to-WAV example. Includes reverb, chorus, delay and GS/XG effects.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `fluidsynth` renders MIDI to WAV as a native CLI; `mido` and `pretty-midi` handle MIDI data in Python; `tone-js` schedules audio in the browser. This is the SoundFont render inside a Node pipeline with no native install, and the same engine runs in a browser scene through the sibling `spessasynth_lib`.
- Route: library-or-runtime
- Licence: Apache-2.0. A sound bank has to be supplied and carries its own licence.
- Version: 4.4.16 (npm, 2026-12-07)
- Stars: 78 · Last push: 2026-12-11
- Install: `pnpm add spessasynth_core`
- Caveats: whether two offline renders of the same MIDI and sound bank are bit-identical is unverified (the chorus and reverb may use random modulation). Output will not match `fluidsynth` sample for sample. SF3 support uses a bundled `stb-vorbis` WASM decoder.
- Found via: GitHub topic search `soundfont`, README, npm

### OpenTimestamps client (`opentimestamps-client`) — worth cataloguing
- [x] triage: assess
  LGPL-3.0-or-later (PyPI), 0.8.0 (2026-10-27), long-running project; `ots stamp/verify` CLI. Adds an independent existence-time proof for delivery masters that `c2patool` and `exiftool` do not give. Needs network; verify needs Bitcoin Core.
- URL: https://github.com/opentimestamps/opentimestamps-client
- Role: Python CLI (`ots`) that creates a detached `.ots` proof that a file existed by a given time, anchored to the Bitcoin blockchain through public calendar servers, and later upgrades, inspects and verifies that proof (`ots stamp`, `upgrade`, `info`, `verify`).
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `c2patool` and `c2pa-ts` write and read a signed manifest that says who made a file and how; `exiftool` and `exiv2` write unsigned metadata. None gives an independent proof of when a master existed. An `.ots` sidecar next to a delivery file does, without a certificate.
- Route: native-cli-or-scripting
- Licence: LGPL-3.0-or-later (PyPI metadata)
- Version: 0.8.0 (PyPI, 2026-10-27)
- Stars: 440 · Last push: 2026-10-27
- Install: `uv tool install opentimestamps-client` (Python 3.11+)
- Caveats: not deterministic and not offline. Stamping calls remote calendar servers, the proof takes a few hours to be confirmed in a block, and the `.ots` file changes when upgraded. Full verification needs a local Bitcoin Core node (a pruned one works) per the README; without one, verification relies on the calendars. The proof covers the exact bytes, so any re-encode needs a new stamp.
- Found via: GitHub topic search `opentimestamps`, README, PyPI

### Let's Seal (`sealbot`) — niche, keep in mind
- [x] triage: defer
  Apache-2.0, but npm sealbot 0.1.0 (2026-07-23) is the only release and sealing goes through a hosted service with an API key; `c2patool` plus the opentimestamps-client lead cover the parts locally. Revisit when sealbot publishes a release after 0.1.0 with a documented local sealing route.
- URL: https://github.com/letsseal/letsseal
- Role: `sealbot` CLI, REST API and self-hostable engine that seals a file in its native format: a C2PA manifest for images, video and audio, PAdES for PDF, a detached CMS signature for anything else. Each seal also gets an OpenTimestamps anchor and a transparency-log entry. `sealbot verify` checks a seal offline.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `c2patool` signs with a certificate the user supplies and adds no timestamp anchor. Let's Seal issues the certificate through its free network (or a self-hosted CA) and combines the C2PA manifest with a time proof. It overlaps the `opentimestamps-client` lead above for the time proof alone.
- Route: remote-api
- Licence: Apache-2.0
- Version: `sealbot` 0.1.0 (npm, 2026-07-23)
- Stars: 380 · Last push: 2026-12-14
- Install: `npm i -g sealbot` (or `npx sealbot`)
- Caveats: sealing through the hosted service needs an organisation API key and sends the request to a third party; whether C2PA sealing uploads the whole media file is unverified. Self-hosting means running a signing service, a web app and a CA. How C2PA readers treat its certificates (trust-list status) is unverified. The npm CLI has not had a release since July while the repository is active. Young standard with one implementation.
- Found via: GitHub topic searches `opentimestamps` and `digital-signature`, README, npm

### EasyFrameCommand (`easy-frame`) — niche, keep in mind
- [x] triage: retire
  MIT, but no release or tag, 39 stars, macOS SwiftUI only and design changes need Swift edits. `open-assets` (assessed 2026-12-19) renders the same localised store set cross-platform from HTML templates.
- URL: https://github.com/alschmut/EasyFrameCommand
- Role: Swift command-line tool that turns raw App Store screenshots into framed marketing images for every locale and device from one `EasyFrame.json` (localised titles, gradient or mesh backgrounds), with the layout defined in a SwiftUI view. Device frames come from fastlane's `frameit-frames`.
- Category: A5. Video, capture and delivery (app preview and device capture)
- Gap vs neighbours: `frames-cli` adds a device frame to one screenshot; `baguette` captures from the simulator. Neither lays out the titled, localised App Store page set in one batch.
- Route: native-cli-or-scripting
- Licence: MIT (GitHub)
- Version: unverified (no release found through the sources reachable in this run)
- Stars: 39 · Last push: 2026-12-08
- Install: clone, then `swift run easy-frame path/to/parent-folder` (macOS with a Swift toolchain; no Homebrew formula found)
- Caveats: macOS only, because it renders through SwiftUI, and output may vary with the OS version and installed fonts. Changing the design means editing Swift source in the package. Stills only. Supported devices are a fixed list in the source.
- Found via: GitHub topic search `fastlane`, README

### LatentScore (`latentscore`) — niche, keep in mind
- [x] triage: retire
  Apache-2.0 code, but PyPI 0.1.8 (2026-05-28), 46 stars, a torch install, model and mood-map terms unread; scout rejected it on 2026-12-11. `isobar` (assessed 2026-12-19) plus `fluidsynth` give an explicit, repeatable bed.
- URL: https://github.com/prabal-rje/latentscore
- Role: Python SDK and CLI that turns a text prompt into calm ambient music on the CPU. A text-embedding model picks a 34-field synth configuration from a map of 14,035 moods, and a procedural synthesiser renders it to WAV (`ls.render("morning coffee shop", duration=10.0).save("output.wav")`). A configuration can also be passed directly.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `csound`, `supercollider` and `pure-data` need a hand-written score or patch; `fluidsynth` needs MIDI and a sound bank. This gives an original background bed from a description, with a readable configuration to keep in the project rather than a generated waveform from an audio model.
- Route: library-or-runtime
- Licence: Apache-2.0 (code). Licence terms of the downloaded embedding model and mood map are documented in the repository's retrieval map card and were not read: unverified.
- Version: 0.1.8 (PyPI, 2026-05-28)
- Stars: 46 · Last push: 2026-11-27
- Install: `uv pip install latentscore` (Python 3.11 or 3.12), then `latentscore download fast` to fetch the model
- Caveats: pulls in `torch`, `transformers` and `sentence-transformers`, so the install is large. The README calls the mood lexicon deterministic and `steer(text)` idempotent, but whether two renders of the same prompt give identical samples is unverified; passing an explicit configuration avoids the retrieval step. The README also names npm and crates.io packages called `latentscore`, which were not found in either registry. Ambient style only.
- Found via: GitHub topic search `audio-synthesis`, README, PyPI

## Seen but rejected
- trueform — exact mesh booleans with Python and TypeScript bindings, but PolyForm Noncommercial 1.0.0 (PyPI metadata).
- Helios (BintzGavin/helios) — browser-based programmatic video; npm `@helios-project/core` is under ELv2 (source-available), and it overlaps `hyperframes` and `revideo`.
- rustysynth, TinySoundFont — SoundFont synthesiser libraries without a CLI; `fluidsynth` and the spessasynth_core lead cover the role.
- exiftool-rs — Rust port of ExifTool; `exiftool` is catalogued and the licence is unclear.
- colordx, colord, colorjs/color-space — colour conversion libraries; `color-js` covers the role.
- exrs — Rust OpenEXR library with no CLI; `openexr` and `openimageio-oiiotool` cover it.
- hdrview, tev, tacentview, oculante — image viewers, interactive only.
- LiveActionAOV — mattes, depth and normals from live-action plates; depends on several large models with their own weight terms, and targets a Nuke workflow.
- guidepup, virtual-screen-reader, accented, a11y-mcp, achander — web page accessibility testing, not video or caption accessibility.
- pyHanko, node-signpdf, jsignpdf, sigtool — document signing, not media provenance.
- agent-video-toolkit, motion-educator, product-launch-motion, hypershots, sfx-skill, music-skill, any-audio — agent skills and wrappers over tools already catalogued or retired (the same class rejected in earlier digests).
- video-generation topic results — hosted or model-weight video generators and prompt lists; not deterministic and mostly not open.
- apic2d, IncompressibleNavierStokes.jl, sph_opengl, sph_vulkan and the CFD solvers under `navier-stokes` — research or interactive demo code with no scripted frame or cache export found.
- flo_curves, rough-rs — Rust curve and sketch libraries without a CLI; `rough-js` and `svg-path-commander` cover the uses.
- visionscarto/world-atlas — a TopoJSON dataset, not a tool.
- MeshLib, givemotion — already reported in earlier digests; nothing material changed.

## Method notes
- Searches: 38 GitHub topic searches through the search API (stars 30–4000, pushed after 2026-09-01) and 10 hn.algolia.com Show HN queries for the past 8 days: 48 against a budget of about 40. Registry lookups (npm, PyPI, crates.io) and raw README fetches are not counted.
- Topics were chosen to avoid the several hundred already used. Many returned nothing new or nothing at all: `ebu-tt`, `imsc`, `iscc`, `trajectory-visualization`, `stable-fluids`, `granular-materials`, `browser-recording`, `straight-skeleton`, `color-blindness-simulator`, `geo-animation`, `position-based-fluids`, `cfd-visualization`, `playwright-recorder`, `app-screenshots`, `svg-to-video`. Maps, simulation and accessibility produced no new leads this run; provenance produced two.
- `audio-synthesis` was dominated by about 30 near-identical repositories named after commercial audio plugins, each with roughly 165 stars; they were ignored as spam.
- Show HN this week had nothing new and tool-shaped (TabRetake is already in the inbox).
- The per-repository GitHub REST API and github.com HTML pages are refused for repositories outside this session's scope, so reverse dependencies ("used by") and stargazer overlap were not run, no seeds were used, and release versions come from npm or PyPI. Stars and last-push dates come from the search API.
- Homebrew new formulae and Changelog Nightly were not checked.
- Unverified: Celesta's app and CLI version and its headless route on macOS; EasyFrameCommand's release version; whether spessasynth_core and LatentScore renders are bit-identical; the LatentScore model and map licence and its npm and crates.io packages; Let's Seal's upload behaviour and certificate trust status.
