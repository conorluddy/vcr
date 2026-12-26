---
type: discovery-digest
run_date: 2026-12-20
iso_week: 2026-W51
topics: [circuit-diagram, timing-diagram, smart-crop, voice-activity-detection, git-visualization, focus-stacking, ldraw, keystroke-visualizer, ffv1, bathymetry, diffusion-limited-aggregation, guitar-tab, braille, network-visualization, uml-diagram, cymatics]
seeds: []
searches_used: 19
---
# Discovery leads — 2026-12-20

Summary line: 10 leads (0 in new categories).

The topic searches for this run were thin, so most leads came from checking well-established tools by name against the catalogue and inbox and keeping the ones that were missing: technical diagram generators, speech segmentation, slide stills, and archive and delivery formats for masters.

## Leads

### Schemdraw (`schemdraw`) — strong candidate
- [x] triage: assess
  MIT, 0.23. Draws circuit symbols and timing diagrams to SVG; catalogued diagram tools offer only boxes and arrows.
- URL: https://github.com/cdelker/schemdraw (docs https://schemdraw.readthedocs.io)
- Role: Python package that draws electrical circuit schematics from code and writes them to SVG (`with schemdraw.Drawing(file='schematic.svg') as d: elm.Resistor().label('100KΩ') …`). The README says it also draws digital timing diagrams, state machine diagrams and flowcharts, and has symbols for opamps and signal-processing blocks.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: nothing in the catalogue draws circuits. `d2`, `graphviz`, `mermaid-cli` and `pikchr` lay out boxes and arrows; `penrose` does mathematical diagrams. Elements are placed one after another in code, so a circuit can be built up element by element across frames, and the SVG goes into `resvg` or `svgo`.
- Route: library-or-runtime
- Licence: MIT
- Version: 0.23, 2026-05-29 (PyPI)
- Stars: 297
- Last push: 2026-11-29
- Install: `uv pip install schemdraw` (Python ≥ 3.9)
- Caveats: the documentation describes two backends, Matplotlib and a native SVG one; which is the default, and whether the SVG backend needs no extra dependency, was not re-checked this run (unverified). Text is set with guessed font metrics in the SVG backend unless an extra is installed (unverified). No animation of its own: one drawing per frame.
- Found via: direct check by name after the `circuit-diagram` and `timing-diagram` topic searches returned nothing usable

### Silero VAD (`silero-vad`) — strong candidate
- [x] triage: assess
  MIT, 6.3, model bundled. Speech spans without a transcript for ducking and cuts; needs PyTorch even with the ONNX extra.
- URL: https://github.com/snakers4/silero-vad
- Role: small pre-trained voice activity detector. `get_speech_timestamps(wav, model, return_seconds=True)` returns the start and end of each speech span in an audio file, which is what cutting on speech, ducking music under narration and checking caption timing against the voice track need.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `whisper-cpp` and `whisperx` transcribe, and `auto-editor` cuts on loudness. Neither answers "where is someone speaking" without a transcript, and a loudness threshold fails over music. `montreal-forced-aligner` and `echogarden` need the text first.
- Route: library-or-runtime
- Licence: MIT (code and bundled model, per the repository licence)
- Version: 6.3, 2026-11-23 (PyPI)
- Stars: 10936
- Last push: 2026-11-26
- Install: `uv pip install "silero-vad[onnx-cpu]"` to run on ONNX Runtime, or `uv pip install silero-vad` with PyTorch. Add `[audio]` only if you want its file reader; the README says a 1-D float32 tensor you loaded yourself works with nothing extra.
- Caveats: the README notes that its two audio readers resample differently (results differ by about 1e-3), so decode and resample with `ffmpeg` first and feed it the samples. Thresholds and minimum-silence settings change the spans, so record them. Bit-identical output across PyTorch and ONNX is unverified.
- Found via: GitHub topic search `voice-activity-detection` (the well-known project behind several of the results)

### Marp CLI (`marp-cli`) — worth cataloguing
- [x] triage: defer
  MIT, 4.5.1. Slide stills from Markdown through a browser; `satori`, `typst` and `plutobook` already set title cards. Revisit when the roadmap names a slide-deck or Markdown storyboard output.
- URL: https://github.com/marp-team/marp-cli (site https://marp.app)
- Role: CLI that turns a Markdown slide deck into HTML, PDF, PPTX or one image per slide (`marp --images png slide-deck.md`), styled by CSS themes.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `typst` and `plutobook` set pages and `satori` renders one card from JSX. None takes a plain Markdown outline to a set of 16:9 title cards in one command. Useful for storyboards, slate and end cards, and slide-style explainer stills.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 4.5.1, 2026-09-06 (npm; Homebrew stable is also 4.5.1)
- Stars: 3973
- Last push: 2026-09-08
- Install: `brew install marp-cli`, or `pnpm add -D @marp-team/marp-cli`
- Caveats: PDF, PPTX and image output need an installed Chrome, Edge or Firefox, so the pixels depend on that browser's version; pin it. Fonts come from the system unless the theme loads them. Local files need `--allow-local-files`. Stills only, no motion.
- Found via: direct check by name (slide tools were absent from the catalogue and the inbox)

### git-sim (`git-sim`) — worth cataloguing
- [x] triage: assess
  GPL-2.0, 0.4.0. SVG or PNG of one Git operation for developer explainers; `gource` shows only whole histories.
- URL: https://github.com/initialcommit-com/git-sim
- Role: Python CLI that draws what a Git command does to a repository (commit, merge, rebase, reset and others) as a commit-graph image, and with `--animate` as a video rendered through Manim.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `gource` animates a whole history as a tree of files. This lead shows a single operation on the commit graph, which is the picture developer explainers need. It builds on `manim-community`, which would otherwise mean drawing the graph by hand.
- Route: native-cli-or-scripting
- Licence: GPL-2.0 (flag)
- Version: 0.4.0, 2026-10-10 (PyPI)
- Stars: 4713
- Last push: 2026-10-12
- Install: `uv tool install git-sim` (Python ≥ 3.10); animated video also needs Manim and its dependencies
- Caveats: the output depends on the state of the repository it is run in, so keep a fixture repository with the project. The README now also describes session recording, sharing links and posting to social sites; none of that is needed, and whether any of it touches the network by default is unverified. Output formats per subcommand are unverified.
- Found via: direct check by name after the `git-visualization` topic search returned only dashboards

### Cytoscape.js (`cytoscape-js`) — worth cataloguing
- [x] triage: defer
  MIT, 3.35.1. `elkjs`, `d3` and `graphviz` already give layout coordinates. Revisit when the roadmap names a network scene that needs a layout those three lack.
- URL: https://github.com/cytoscape/cytoscape.js (docs https://js.cytoscape.org)
- Role: JavaScript graph library with layout algorithms (force-directed, hierarchical, concentric, grid and more through extensions) and graph-theory functions. It runs without a DOM in Node, so node and edge positions can be computed ahead of time and drawn by any renderer.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `graphviz` and `d2` lay out and draw in one step and return a finished picture. `d3` has a force simulation but little else for networks. This lead gives positions as data, so a network can grow or re-layout over time with the scene interpolating between layouts.
- Route: library-or-runtime
- Licence: MIT
- Version: 3.35.1, 2026-12-09 (npm `cytoscape`)
- Stars: 11339
- Last push: 2026-12-09
- Install: `pnpm add cytoscape`
- Caveats: force-directed layouts start from random positions unless a seed or initial positions are given (the option differs per layout; unverified for each). Compute each layout once and store the coordinates. Its own canvas renderer animates on wall-clock time; use it for layout only, or drive it per frame (unverified).
- Found via: GitHub topic search `network-visualization` (results were dashboards; checked the standard library by name)

### libheif (`libheif`) — worth cataloguing
- [x] triage: assess
  LGPL-3.0 library, MIT tools, 1.23.7. Reads and writes HEIC, which no catalogued tool record covers.
- URL: https://github.com/strukturag/libheif
- Role: HEIF and AVIF encoder and decoder with the CLIs `heif-enc`, `heif-dec` and `heif-info`. The README says `heif-enc` takes JPEG, PNG, TIFF, WebP or Y4M and writes HEIC or AVIF stills, image sequences or MP4 video, with alpha.
- Category: A6. Image processing and colour
- Gap vs neighbours: `libavif`, `libwebp` and `libultrahdr` cover AVIF, WebP and Ultra HDR JPEG. Nothing in the catalogue writes or reads HEIC, the format iPhone photos arrive in and Apple platforms prefer for stills.
- Route: native-cli-or-scripting
- Licence: LGPL-3.0-or-later for the library (flag); the README says the example programs are MIT (unverified). HEVC encoding goes through x265, which is GPL and patent-encumbered (flag).
- Version: 1.23.7 (Homebrew stable); release date unverified
- Stars: 2444
- Last push: 2026-11-24
- Install: `brew install libheif`
- Caveats: which codecs are available depends on how the build was configured; check `heif-enc --list-encoders`. Lossy encoders are deterministic only for a fixed encoder version and settings. `sharp` and `libvips` may already read HEIC through this library, depending on the build (unverified).
- Found via: direct check by name (image delivery formats missing from the catalogue)

### BWF MetaEdit (`bwfmetaedit`) — worth cataloguing
- [x] triage: defer
  Permissive licence, v26.08. Writes Broadcast Wave metadata, but no VCR delivery target asks for it. Revisit when a delivery profile or the roadmap names Broadcast Wave.
- URL: https://github.com/MediaArea/BWFMetaEdit (site https://mediaarea.net/BWFMetaEdit)
- Role: CLI (and GUI) that embeds, validates and exports Broadcast Wave metadata in WAV files: the `bext` and INFO chunks, XML chunks, and an MD5 of the audio data alone that can be embedded and verified later.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: provenance in the catalogue is image and video (`c2patool`, `exiftool`, `exiv2`). `mediainfo` reads WAV metadata but does not write it. This lead puts originator, date, description and an audio-only checksum into an audio master, so a later change to the samples can be detected.
- Route: native-cli-or-scripting
- Licence: 0BSD per Homebrew; GitHub reports NOASSERTION (the project describes itself as public domain; unverified)
- Version: 26.08.1 (Homebrew stable); release date unverified
- Stars: 72
- Last push: 2026-12-14
- Install: `brew install bwfmetaedit`
- Caveats: it edits files in place, so work on a copy. WAV and BWF only. CLI flags were not read this run (unverified).
- Found via: direct check by name (provenance and metadata gap area; the `ffv1` topic search was empty and led to MediaArea's tools)

### RAWcooked (`rawcooked`) — niche, keep in mind
- [x] triage: defer
  BSD-2-Clause. Packs DPX, TIFF or EXR frames, while VCR masters are mostly PNG, and no roadmap item archives frame masters. Current version unverified. Revisit when the roadmap or a delivery profile names a reversible frame-master archive.
- URL: https://github.com/MediaArea/RAWcooked (site https://mediaarea.net/RAWcooked)
- Role: CLI that packs a folder of DPX, TIFF or EXR frames and WAV audio into one Matroska file with FFV1 video and FLAC audio, and can restore the original files bit for bit. The README tells users to keep testing reversibility on their own files.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `ffmpeg` can encode FFV1 but does not keep what is needed to get the original frame files back. `pyseq` lists sequences and `openexr` writes them. This lead is for archiving a rendered master as one checkable file instead of thousands of frames.
- Route: native-cli-or-scripting
- Licence: BSD-2-Clause
- Version: unverified (no Homebrew core formula; GitHub releases were not readable)
- Stars: 52
- Last push: 2026-12-19
- Install: binary download from https://mediaarea.net/RAWcooked; it needs FFmpeg, and the README recommends MediaArea's own FFmpeg build placed next to the binary. A Homebrew tap is unverified.
- Caveats: which frame formats and bit depths are supported is listed on the project site and was not read this run; PNG sequences are unverified. Some features have been licence-gated in past releases (unverified for the current one). Near the lower star bound.
- Found via: GitHub topic search `ffv1` (empty), then MediaArea's repositories by name

### OpenJPH (`openjph`) — niche, keep in mind
- [x] triage: defer
  BSD-2-Clause, 0.33.0, Homebrew bottles for Apple silicon. Encodes HTJ2K stills, but no VCR delivery target takes JPEG 2000. Revisit when a delivery profile or the roadmap names JPEG 2000 or HTJ2K.
- URL: https://github.com/aous72/OpenJPH
- Role: open implementation of High-Throughput JPEG 2000 (HTJ2K, JPEG 2000 Part 15) with the CLIs `ojph_compress` and `ojph_expand`, lossless (reversible 5/3) or lossy (9/7).
- Category: A5. Video, capture and delivery
- Gap vs neighbours: the catalogue has `openexr`, `libavif` and `svt-av1` but no JPEG 2000 route. HTJ2K is the fast codec now used in mezzanine and cinema-style workflows and as an OpenEXR compression option; this is the reference open encoder for it.
- Route: native-cli-or-scripting
- Licence: BSD-2-Clause
- Version: 0.33.0 (Homebrew stable); release date unverified
- Stars: 301
- Last push: 2026-11-30
- Install: `brew install openjph`
- Caveats: single images only; wrapping a sequence into MXF needs another tool. Input formats for the CLI (PPM, PGM, YUV, others) are listed in the usage notes and were not read this run (unverified). Few players open `.j2c`/`.jph` files directly.
- Found via: direct check by name (HDR and delivery lower-priority area)

### railroad-diagrams (`railroad-diagrams`) — niche, keep in mind
- [x] triage: assess
  MIT, 4.0.2. CLI and library draw grammar and command-syntax diagrams as standalone SVG; no catalogued diagram tool has a railroad form.
- URL: https://github.com/tabatkins/railroad-diagrams
- Role: small library that draws railroad (syntax) diagrams as SVG or as Unicode/ASCII text from nested calls such as `Diagram(Stack('Generate', 'some'), OneOrMore(NonTerminal('railroad diagrams')))`. JavaScript, Python and Rust implementations; the README says their output matches byte for byte.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `d2`, `graphviz` and `mermaid-cli` have no railroad form. For explainers about grammars, command syntax or regular expressions it gives the standard picture with no layout work.
- Route: library-or-runtime
- Licence: MIT
- Version: 4.0.0, 2026-12-10 (PyPI `railroad-diagrams`, Python ≥ 3.12)
- Stars: 1772
- Last push: 2026-12-10
- Install: `uv pip install railroad-diagrams`; the npm and crate names are unverified
- Caveats: the README says text widths are guessed from assumed monospace metrics, so long labels can overflow; set the font to match. The SVG is styled by a stylesheet that must travel with it.
- Found via: direct check by name (diagram types missing from the catalogue)

## Seen but rejected
- bytefield-svg — EPL-2.0 byte-field (packet layout) diagrams from a Clojure DSL; too narrow a subject
- PlantUML — LGPL, Java; `d2`, `mermaid-cli` and `graphviz` already cover its diagram types
- nomnoml — MIT UML renderer, overlaps the same neighbours
- MathCAT — MIT, turns MathML into speech strings and braille; possibly useful for describing equations in audio description, but the Python package was not found on PyPI under `libmathcat` and the route into a video pipeline is unclear
- liblouis, braillify — braille translation; no on-screen or audio output for video
- Polyscope — MIT 3D data viewer; its headless rendering path on macOS is unverified, and `pyvista`, `vedo` and `pygfx` cover the use
- LDView, LeoCAD, ldr_tools_blender, ldraw-nova — LDraw (brick model) viewers and importers; GPL or unlicensed GUI applications, command-line rendering on macOS unverified
- ShineStacker, OpenFocus, focus-stack — focus stacking for macro photography; outside programmatic production
- Keyty, YAKC, YetAnotherKeyDisplayer — on-screen key visualisers; live overlays with no scripted or headless mode
- TEN VAD, earshot, Picovoice Cobra — other voice activity detectors; `silero-vad` is the better-documented choice (TEN VAD's licence is non-standard, Cobra needs an access key)
- sherpa-ncnn, speech-swift, speech.cpp, whisper.net — speech recognition runtimes; `whisper-cpp` and `whisperx` cover the use
- subaligner — MIT subtitle synchroniser; overlaps `ffsubsync`
- phonemizer — GPL-3.0 text-to-phoneme converter; needs eSpeak NG, and the aligners already in the catalogue give phoneme timing
- abcm2ps — archived
- Strudel — AGPL, moved off GitHub, a live-coding environment with no offline render path found
- smartcrop.js — last push March 2024
- nxviz, pygraphistry, neovis.js — graph plotting tied to Matplotlib, a hosted GPU service or Neo4j
- qpdf, pandoc — document converters, not image or video tools
- tscircuit — electronics design to manufacturing files, beyond drawing a schematic
- circuitplan.com — AGPL web application
- Terrascope, ttymap, terrahour, cbirds, uniplot — terminal displays; a terminal recording of one is possible with `vhs`, but they are not rendering tools
- Chord-Provider, dolce, NoteLens — music notation editors or recognition GUIs; `verovio` and `opensheetmusicdisplay` cover engraving
- Tinfour — Java triangulation library; no package route for the catalogue's toolchains
- open_echo — hardware project

## Method notes
- Searches: 16 GitHub topic searches through the search API (stars 50–3000, pushed after 2026-09-20) and 3 batched repository-metadata searches: 19 against a budget of about 40. Registry lookups (PyPI, npm, Homebrew formula API) and raw README fetches are not counted.
- Seven topics returned nothing in range: `timing-diagram`, `smart-crop`, `ffv1`, `diffusion-limited-aggregation`, and near-nothing for `circuit-diagram`, `bathymetry` and `cymatics`. After 48 earlier digests the topic route is giving little; eight of the ten leads came from checking about 190 known tool names against the catalogue and inbox and following up the ones that were absent.
- Several leads are above the usual 3000-star range (Silero VAD, Cytoscape.js, git-sim, Marp CLI). They are kept because they were missing from both the catalogue and the inbox, not because they are obscure.
- Stars, licences and last-push dates come from the GitHub search API. Versions and dates come from PyPI and npm; Homebrew gives a version but no date, so libheif, BWF MetaEdit and OpenJPH release dates are unverified. Per-repository GitHub endpoints (releases, tags) were not used, as earlier runs found them refused outside this session's repository scope.
- No core gap area gave a new lead through topic search. Provenance and metadata is represented by `bwfmetaedit`; accessibility, maps, simulation and app-preview capture produced only rejects.
- Show HN, the Homebrew new-formulae feed, Changelog Nightly, reverse dependencies and stargazer overlap were not run this time.
- Nothing was installed or run. Determinism notes come from the documentation and are unverified.
