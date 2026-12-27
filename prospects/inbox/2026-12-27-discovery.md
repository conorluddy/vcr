---
type: discovery-digest
run_date: 2026-12-27
iso_week: 2026-W52
topics: [photosensitive-epilepsy, closed-captions, cea-608, xmp, content-credentials, maplibre-gl-js, map-animation, pmtiles, taichi, sph, mpm, simctl, mockup-generator, typesetting, pen-plotter, sdf, audio-visualization, lut, text-to-diagram, fractals, signal-processing, video-editing, generative-art, vector-graphics, subtitles, svg-animation, headless-renderer, video-stabilization]
seeds: []
searches_used: 36
---
# Discovery leads — 2026-12-27

Summary line: 10 leads (0 in new categories).

Three leads are in the accessibility gap area (seizurecheck, suba, go-608), and srt-equalizer is a caption utility. The provenance, map, simulation and device-capture searches gave no lead. No lead is revisited.

## Leads

### seizurecheck (`seizurecheck`) — strong candidate
- [x] triage: assess
  Apache-2.0, 0.7.1. Gives a verdict per named flash standard with JSON output, which `iris-pse-detection` does not claim; a possible reference for roadmap item #145. Three weeks old, so evidence must come first.
- URL: https://github.com/martinfrancois/seizurecheck
- Role: checks a video or animated image for flashes that can trigger seizures, and gives a pass or fail for each of six rule sets: WCAG 2.3.1, the Trace Center 2024 proposal, ISO 9241-391, ITU-R BT.1702-3, Ofcom and NHK/JBA. `seizurecheck video.mp4 --json report.json` writes a machine-readable report.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `iris-pse-detection` is the catalogued screen, and its record says it is not WCAG or Ofcom conformance. This names the rule set behind each verdict, accepts HDR and viewing conditions, and has separate exit codes for pass, fail and no verdict. `pse-test-media` (inbox) could test both.
- Route: native-cli-or-scripting
- Licence: Apache-2.0; the bundled FFmpeg is LGPL-2.1-or-later (flag)
- Version: 0.7.1, 2026-12-26 (GitHub release page)
- Stars: 0
- Last push: 2026-12-27
- Install: `brew install martinfrancois/tap/seizurecheck`, or the macOS arm64 archive from GitHub Releases
- Caveats: three weeks old (created 2026-12-07), no stars, and breaking changes are allowed before 1.0. The README reports matching 317 of 334 Trace Center test verdicts; not tested here (unverified). It says a pass is not a guarantee, that pans and scrolling credits can fail, and that it is not on the UK list of test devices. It reports 9.6 to 12.5 GB of memory at 4K.
- Found via: GitHub topic `photosensitive-epilepsy`

### ArchLang (`archlang`) — strong candidate
- [x] triage: assess
  MIT, 1.80.0 on npm. Dimensioned floor plans from text, with machine-readable errors; no catalogued diagram tool knows rooms, walls or openings.
- URL: https://github.com/ChanMeng666/archlang (docs: https://archlang.uk)
- Role: a text language for floor plans. `archlang compile plan.arch -o plan.svg --json` writes a dimensioned plan as SVG, PNG, DXF or PDF and reports geometry errors.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `d2`, `graphviz` and `pikchr` draw boxes and arrows, and `makerjs` draws raw line models. None knows about rooms, walls, doors or dimensions. It also has an isometric view, and a separate package writes a GLB of the same plan.
- Route: native-cli-or-scripting
- Licence: MIT; the optional font package for Chinese, Japanese and Korean labels is OFL-1.1
- Version: 1.79.0, 2026-12-26 (npm `@chanmeng666/archlang`)
- Stars: 471
- Last push: 2026-12-27
- Install: `pnpm add @chanmeng666/archlang` (the unscoped npm name `archlang` is a different package)
- Caveats: six months old and releasing often, so pin a version. The project describes itself as deterministic; not tested here (unverified). PNG output needs an optional renderer that `--install` downloads. The plans are drawings, not a building-code check.
- Found via: GitHub topic `text-to-diagram`

### svg2lottie (`svg2lottie`) — worth cataloguing
- [x] triage: defer
  MIT, 0.3.1, under three weeks old. VCR renders SVG and CSS motion directly, and text, gradients and masks are unsupported. Revisit when a brief or the roadmap names Lottie as a delivery format.
- URL: https://github.com/XueHua-s/svg2lottie
- Role: compiles an SVG with CSS keyframes into Lottie JSON. `npx svg2lottie pulse.svg --fps 30 --strict -o pulse.json` fails instead of writing a file when an element is unsupported.
- Category: A2. Animation and authored assets
- Gap vs neighbours: `lottie-web`, `dotlottie` and `thorvg` play Lottie files, but none of them makes one from code. This lets an agent write the animation as plain SVG and CSS.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 0.3.1, 2026-12-20 (npm)
- Stars: 56
- Last push: 2026-12-25
- Install: `pnpm add -D svg2lottie` (Node 22 or later)
- Caveats: under three weeks old (created 2026-12-09). Text, `<use>`, filters, masks, images, gradients, `steps()`, SMIL and path morphing are outside the supported subset, so use `--strict`. Infinite animations become one finite cycle. An unrelated Rust crate has the same name.
- Found via: GitHub topic `svg-animation`

### suba (`suba`) — worth cataloguing
- [x] triage: assess
  Apache-2.0, 0.8.4. Retimes captions across cut or added scenes, which the `ffsubsync` record lists as a case it cannot fix. Short clips are untested.
- URL: https://github.com/xy3/suba
- Role: retimes an existing subtitle file to match a video. `suba subs.srt movie.mkv -o fixed.srt` handles a constant offset, slow drift, frame-rate changes and removed scenes, and reads and writes SRT, WebVTT and ASS.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `ffsubsync` is catalogued for shifting an SRT to match speech. This also handles cut scenes and captions in a different language from the audio, and it refuses a file that it cannot match.
- Route: native-cli-or-scripting
- Licence: Apache-2.0; the terms of the optional Whisper weights were not read (unverified)
- Version: 0.8.4, 2026-12-23 (PyPI)
- Stars: 49
- Last push: 2026-12-23
- Install: `uv tool install suba` for speech timing only, or `uv tool install suba --with openai-whisper` for word matching (Python 3.12 or later, FFmpeg)
- Caveats: the README's comparison with `ffsubsync` is the author's own and was not repeated here (unverified). It is built for films with downloaded subtitles; captions made from a VCR script need alignment, not repair.
- Found via: GitHub topic `subtitles`

### pyo (`pyo`) — worth cataloguing
- [x] triage: defer
  LGPL-3.0-or-later, 1.1.0. `csound` and `supercollider` already render scripted synthesis offline; one Python script is the only addition. Revisit when the roadmap names synthesis from Python.
- URL: https://github.com/belangeo/pyo (docs: https://belangeo.github.io/pyo/)
- Role: Python module, written in C, for synthesis, filters, granulation and other signal processing. Its server has an `offline` mode that writes a sound file as fast as possible.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `csound` and `supercollider` need their own languages, and `pedalboard` applies effects but does not synthesise. This keeps synthesis, scheduling and effects in one Python script.
- Route: library-or-runtime
- Licence: LGPL-3.0-or-later (flag)
- Version: 1.1.0, 2026-10-09 (PyPI)
- Stars: 1,459
- Last push: 2026-12-16
- Install: `uv pip install pyo` (macOS arm64 wheels for Python 3.11 to 3.15)
- Caveats: made for real-time use, so choose the offline server explicitly. Repeatability of offline renders, and seeding of its random generators, were not checked (unverified).
- Found via: GitHub search `topic:signal-processing audio`

### LikeC4 (`likec4`) — worth cataloguing
- [x] triage: assess
  MIT, 1.62.0. Draws every view from one element model, so names and links stay consistent, with PNG and JSON export. `d2` can hold several boards in a file, but its layers do not share a model.
- URL: https://github.com/likec4/likec4 (docs: https://likec4.dev)
- Role: describes a software system once in text and derives several diagrams from it. `likec4 export png -o ./assets` writes stills, and `likec4 gen d2` or `gen dot` writes sources for other tools.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `d2`, `mermaid-cli` and `graphviz` draw one diagram per file. Here an overview and its close-ups come from one model, so names and links stay the same between the scenes of an explainer.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 1.62.0, 2026-12-16 (npm; Homebrew is also 1.62.0)
- Stars: 6,647
- Last push: 2026-12-26
- Install: `brew install likec4` or `pnpm add -D likec4`
- Caveats: PNG and JPEG export starts a local web server and takes Playwright screenshots. The CLI page lists no SVG export; going through D2 or DOT is the vector route, and how much styling survives is unverified.
- Found via: Homebrew formula list

### Proper Pixel Art (`proper-pixel-art`) — worth cataloguing
- [x] triage: assess
  MIT, 2.0.0. Recovers an uneven pixel grid in generated or poor-quality pixel art; `pixelbolt` only draws new sprites, and `sharp` and `imagemagick` resize on a fixed grid.
- URL: https://github.com/KennethJAllen/proper-pixel-art
- Role: finds the underlying grid in a noisy, enlarged pixel-art image and writes it at true resolution. `ppa input.png -c 16 -s 4 -t` limits the palette, scales by whole pixels and makes the background transparent. GIF and MP4 input also work.
- Category: A6. Image processing and colour
- Gap vs neighbours: `pixelbolt` draws pixel art from a recipe but does not repair an image. `imagemagick` and `sharp` resize on a fixed grid, which fails when the source grid is uneven.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 2.0.0, 2026-10-10 (PyPI)
- Stars: 680
- Last push: 2026-12-21
- Install: `uv tool install proper-pixel-art` (Python 3.11 or later; the command is `ppa`)
- Caveats: the README says it works best when the image is already close to a grid, and that the colour count usually needs tuning. For video it samples eight frames by default to find the grid and palette. Repeatability was not tested (unverified). It does not clear rights in the source image.
- Found via: GitHub topic `generative-art`

### Geneva (`geneva`) — worth cataloguing
- [x] triage: defer
  MIT, bundled FFmpeg LGPL, 1.7.0, three months old. ADR 0001 keeps composition in-house, and `hyperframes` already covers HTML to video. Revisit when the roadmap names a browser-free HTML renderer.
- URL: https://github.com/geneva-render/geneva (site: https://genevarender.com)
- Role: command-line video editor in Rust. An edit is a JSON document, and titles are HTML and CSS drawn by its own layout engine with no browser. `geneva render` makes the video, and `geneva explain <code>` describes an error.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `editly` also takes a JSON edit but is demoted, `mlt-melt` has no HTML titles, and `hyperframes` renders HTML through a browser.
- Route: native-cli-or-scripting
- Licence: MIT; it uses FFmpeg's libraries, and the terms of the bundled build were not read (unverified)
- Version: 1.7.0, 2026-12-23 (GitHub release page, which omits the year; taken from the repository's creation date)
- Stars: 33
- Last push: 2026-12-23
- Install: install script or archive from GitHub Releases; Apple silicon is the only macOS target. The unrelated crate `geneva` on crates.io is a code generator.
- Caveats: three months old (created 2026-09-28), and the site says that AI models wrote almost all of the code. CSS grid, floats, transitions, static transforms and JavaScript are unsupported, and unsupported declarations are named and skipped. H.264 uses OpenH264 unless x264 is installed. The site makes no claim about repeatable output.
- Found via: GitHub search `topic:video-editing cli`

### go-608 (`go-608`) — niche-keep-in-mind
- [x] triage: defer
  MIT, 0.9.0. Puts 608 captions inside a video, which nothing catalogued does. X Media Studio accepts them, but also takes an SRT sidecar, so nothing needs them yet. Revisit when a delivery target requires embedded 608 with no sidecar option.
- URL: https://github.com/Eyevinn/go-608
- Role: Go library and tools for CTA-608 broadcast captions. `go608-inject` puts WebVTT, SRT or SCC captions into the video stream of an MP4, `go608-extract` takes them out, and `go608-info` prints the decoded screen.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `ttconv` converts caption files, and `ccextractor` (inbox) only extracts. `pycaption` (inbox) writes SCC files but does not embed them. Nothing catalogued puts 608 captions inside a video.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 0.9.0, 2026-08-04 (pkg.go.dev)
- Stars: 6
- Last push: 2026-10-23
- Install: `go install github.com/Eyevinn/go-608/cmd/go608-inject@latest` (path inferred from the README's package table, not run)
- Caveats: the README describes fragmented MP4 input, so an ordinary MP4 may need remuxing first (unverified). 608 has a small character set and 32 columns. Useful only when a broadcaster or platform asks for embedded captions.
- Found via: GitHub topic `closed-captions`

### SRT Equalizer (`srt-equalizer`) — niche-keep-in-mind
- [x] triage: retire
  MIT, 0.1.13. Splits an SRT by text length, not speech. `whisper-cpp` (--max-len, --split-on-word) and `whisperx` (--max_line_width with --max_line_count) limit cues at transcription with real timing; neither re-splits an existing SRT.
- URL: https://github.com/peterk/srt_equalizer
- Role: Python module that splits long subtitle lines into shorter cues and shares the time between them. `equalize_srt_file("in.srt", "out.srt", 42)` sets the maximum length, with greedy, halving or punctuation-aware splitting.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `caption-checker` reports a caption file that breaks its limits but does not fix it. `whisper-cpp` and `whisperx` output often needs this step.
- Route: library-or-runtime
- Licence: MIT
- Version: 0.1.13, 2026-10-07 (PyPI)
- Stars: 43
- Last push: 2026-11-02
- Install: `uv pip install srt-equalizer`
- Caveats: it splits time in proportion to text length, not to speech, so word timestamps are more accurate when they exist. It works only for languages that put spaces between words.
- Found via: GitHub topic `closed-captions`

## Seen but rejected
- epilepsy-warning — Apache-2.0 flash screening in Python; not on PyPI, and `iris-pse-detection` and seizurecheck cover the use
- SoftReel — flash detection and repair from a student project; no stars, not opened
- VideoShell — Apache-2.0 terminal session to MP4; five days old, macOS needs a source build, and `vhs` and `agg` cover the use
- wavo — MIT speech-to-text in Rust; `whisper-cpp` and `whisperx` cover the use
- cea608-types, cea708-types — MIT Rust parsers with no command-line tool; go-608 is the usable route
- svg2lottie (ghotriw, crates.io) — a different project with the same name; one release and no stars
- codevis — MIT source code to one large image; last release 2023-06-04, outside the 12-month window
- TrixiParticles.jl, SPHExample, MPM-Geomechanics, poly-mpm — particle solvers for research; `splishsplash` and `phiflow` cover the use
- DART (`dartsim`) — robotics physics library; `jolt-physics-js`, `rapier` and `pymunk` cover the use
- cuvista — GPL-3.0 video stabiliser; no macOS build was confirmed
- lightcraft-cli, photocraft-cli, soundcraft-cli — photo, image and audio tools from the EffectCraft publisher (inbox); `rawtherapee-cli`, `imagemagick` and `sox` cover the use
- caesiumclt — Apache-2.0 image compression; `oxipng`, `libwebp` and `libavif` cover the use
- lcdf-typetools — GPL-2.0 OpenType tools; `fonttools` and `harfbuzz` cover the use
- netlistsvg — SVG schematics from yosys netlists; an input that VCR does not have
- xeve, svt-vp9 — encoders for codecs that no VCR delivery target asks for
- MarkersExtractor — MIT marker export from Final Cut Pro; it needs a Final Cut project
- PlotOptiX — ray tracing on NVIDIA OptiX; no macOS arm64 route
- c2pie — Apache-2.0 C2PA signing with PDF support; `c2patool` and `c2pa-ts` cover media files
- lil-mappo, TrekReel, Map My Trip, Travel-Animator, everykm — map animation applications with an interface; no headless route seen in their listings
- lazymobile, manzanas, atc, XSTooling — simulator management, not capture
- Klatka, sculta, Taper, Davinci3D (Show HN) — an application, or modelling tools for agents in the space `build123d` and `openscad` cover; not opened
- Camera firmware and film-look projects under the `lut` topic — on-camera software, not scriptable grading
- Agent skills and short-video generators (about 50 under `video-editing`, `map-animation` and `svg-animation`) — instructions for agents or whole pipelines, not tools

## Method notes
- Searches: 32 GitHub repository searches (28 by topic, 4 by description), 1 repository-metadata search, 2 Hacker News (Algolia) requests and 1 web search: 36 against a budget of about 40. Registry lookups and page reads are not counted.
- Several topics repeat earlier runs because nearly all the listed topics have been used. Results already in the catalogue or inbox were filtered out.
- `headless-renderer` and the contact-sheet, reduced-motion and deterministic-render description searches gave no lead.
- The Homebrew list was filtered by keyword and compared with the catalogue and inbox. It shows formulae not seen before, not only those added this week.
- Seeds: none. The reverse-dependency and stargazer-overlap routes were skipped, because per-repository GitHub API endpoints are outside this session's repository scope. Changelog Nightly was not checked.
- Details come from npm, PyPI, Homebrew, pkg.go.dev and project sites. For seizurecheck and Geneva they also come from public GitHub pages read through a page summariser.
- Nothing was installed or run. Capabilities are as stated by each project.
- Dedupe: names were searched across `catalog/tools`, `catalog/retired`, `catalog/LEADS.md`, `catalog/CANDIDATES.md` and every inbox digest on main. No discovery pull request was open.
