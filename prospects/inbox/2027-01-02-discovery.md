---
type: discovery-digest
run_date: 2027-01-02
iso_week: 2026-W53
topics: [cartography, mapbox, jumbf, exif-metadata, closed-captioning, apca, smoke-simulation, verlet-integration, screencast, asciinema, variable-fonts, dithering, ascii-art, tessellation, origami, sound-effects, midi, texture-synthesis, normal-maps, path-tracing, stereoscopic, loudness, color-grading, storyboard, flipbook, lip-sync]
seeds: [resvg, kurbo]
searches_used: 40
---
# Discovery leads — 2027-01-02

Summary line: 6 leads (0 in new categories).

fframes renders video from Rust and SVG, Asciify Engine makes ASCII and dithered motion backgrounds in Node, bibibobo gives characters a nonsense speaking voice, supercut films a running web app, ollev traces a picture into layered vectors, and Punchcutter builds a font family from parameters or handwriting. The accessibility, provenance, map and simulation searches gave no lead. No lead is revisited.

## Leads

### fframes (`fframes`) — strong candidate
- [x] triage: assess
  MIT Rust framework that takes an SVG tree as each video frame and renders headlessly on CPU or GPU. `ranim` is object-based and `resvg` makes stills only.
- URL: https://github.com/dmtrKovalenko/fframes (site: https://fframes.studio)
- Role: Rust framework where a function returns an SVG tree for each frame. It rasterises frames on all CPU cores or through Skia on the GPU, mixes audio and encodes with FFmpeg.
- Category: A2. Animation and authored assets
- Gap vs neighbours: `ranim` is Manim-style and `framefields` and `hyperframes` are TypeScript and HTML. None of them takes SVG markup as the frame itself, which an agent can already write. Shaders, glTF models and Lottie files can go in the same scene.
- Route: library-or-runtime
- Licence: MIT. The FFmpeg, x264 and x265 libraries it is built with carry their own terms, including GPL (flag)
- Version: 1.5.0, 2026-12-16 (crates.io); 1.5.1 release candidates are newer
- Stars: 8980
- Last push: 2027-01-02
- Install: `brew install pkg-config ffmpeg x264 x265 opus nasm ninja`, then `cargo add fframes`; the GPU backend is a separate crate, `fframes_skia_renderer`
- Caveats: it is a Rust project to compile, not a ready command, and the project's own notes list build failures on macOS 27 with workarounds. Frames render in parallel, so the frame function must be pure, which suits seeking to any frame. Identical output across machines and between the CPU and GPU backends is unverified. The speed claim against Remotion is the author's, from one run of one scene. Above the usual star range for this scan, but absent from the catalogue.
- Found via: reverse dependencies of `kurbo` and `resvg` on crates.io

### Asciify Engine (`asciify-engine`) — worth cataloguing
- [x] triage: assess
  MIT CLI that renders moving character art and dithers by frame index and seed without a browser. `svgbob`, `agg` and `halftone-converter` cover none of that.
- URL: https://github.com/ayangabryl/asciify-engine (docs: https://asciify.org/docs)
- Role: turns images into ASCII, braille or dithered art, and renders animated glyph backgrounds to PNG frames or video. `npx asciify-engine bg shaderArcs --fps 30 --frames 150 --width 1920 --height 1080 -o out.mp4`
- Category: A1. Creative coding and 2D
- Gap vs neighbours: `svgbob` and `agg` start from text or a terminal recording, and `halftone-converter` makes round dots from a still. This covers moving character art and error-diffusion dithering.
- Route: library-or-runtime (also a CLI)
- Licence: MIT
- Version: 5.9.5, 2026-12-27 (npm)
- Stars: 129
- Last push: 2026-12-27
- Install: `pnpm add asciify-engine`; Node 18 or later
- Caveats: the README documents a browser-free `renderBackgroundFrame` that takes `frame`, `fps` and `seed`, and calls its frames bit-reproducible; that was not tested (unverified). Whether the MP4 route needs a separate FFmpeg is unverified. Releases are frequent, so pin the version. Much of the package is interactive web components that VCR would not use.
- Found via: GitHub topic `dithering`

### bibibobo (`bibibobo`) — worth cataloguing
- [x] triage: assess
  MIT single-file synthesiser for a wordless mascot voice timed to its text. Speech tools say real words and `jsfxr` makes single effects. No tag, so pin a commit.
- URL: https://github.com/hakihakii/bibibobo (English guide: `README.en.md`)
- Role: turns a line of text into a gibberish character voice as WAV, one blip per character, in the style of Animal Crossing or Undertale. `node cli.mjs "Hello world!" out.wav`
- Category: A9. Audio, music and speech
- Gap vs neighbours: `kokoro-onnx` and `piper` speak real words, and `jsfxr` and `plinkfx` make single effects. None gives a mascot a wordless voice timed to its text.
- Route: native-cli-or-scripting
- Licence: MIT
- Version: 1.1.0 in `package.json`; not on npm, release date unverified
- Stars: 186
- Last push: 2027-01-01
- Install: clone it, or copy the single file `bibibobo.js`; needs Node and has no dependencies
- Caveats: the repository is seven weeks old. Pitch and mouth shape come from a hash of each character, and the source has no random calls, so repeat runs should match; that was not tested (unverified). Two built-in voices, with more by setting parameters. It carries no meaning, so the words still need to be on screen.
- Found via: GitHub topic `sound-effects`

### supercut (`supercut`) — worth cataloguing
- [x] triage: assess
  MIT CLI that films a live web app from a recipe and stages it with camera moves and captions, no model key needed. `dolly` needs existing footage.
- URL: https://github.com/Co-Messi/supercut
- Role: films a running web app from a JSON recipe in a headless browser, then renders it with camera moves, captions and a background. `supercut record --recipe recipe.json --out take`, then `supercut render --take take --out final.mp4`
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `dolly` moves a virtual camera over footage you already have, and `playwright` captures the browser without any staging. This does both from one recipe and keeps a log of each click.
- Route: native-cli-or-scripting
- Licence: MIT. The bundled typeface is SIL OFL; bundled music is described as made for the project, with a credits file
- Version: 0.2.0, 2026-12-31 (npm)
- Stars: 30
- Last push: 2026-12-31
- Install: `npx @co-messi/supercut doctor` lists what is missing; needs Node 20 or later, Playwright's Chromium and FFmpeg
- Caveats: `generate` needs a language-model key and sends page text, and in vision mode screenshots, to that provider. `record` and `render` need no key. Runs are not byte-identical: the README says timestamps agree to within about 150 ms. It clicks through a live app, so point it only at staging or local data. Few stars and an early version.
- Found via: GitHub topic `screencast`

### ollev (`ollev`) — niche-keep-in-mind
- [x] triage: defer
  Keeps gradients that `vtracer` flattens, but it is a Rust library with no command, and its author says not every line was reviewed by a person. Revisit when it ships a command-line tool or the roadmap names gradient-preserving tracing.
- URL: https://github.com/tagtraumen/ollev
- Role: Rust library that traces a raster image into layered shapes, strokes, gradients, blurs and repeated objects, and can write SVG.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `vtracer` traces flat colours, and `potrace` and `autotrace` trace outlines. This keeps gradients and soft edges, and stacks each shape over the one it lies in, so parts could be animated separately.
- Route: library-or-runtime
- Licence: MIT or Apache-2.0
- Version: 0.3.2, 2026-12-26 (crates.io)
- Stars: 1
- Last push: 2026-12-26
- Install: `cargo add ollev --features svg`
- Caveats: one star and about ten weeks old. There is no command, so it needs a small Rust program. The author says an AI model helped write it and that not every line was reviewed by a person. Strokes, blurs and some other stages are off unless requested. Trace quality and repeatable output were not tested (unverified).
- Found via: reverse dependencies of `kurbo` and `resvg` on crates.io

### Punchcutter (`punchcutter`) — niche-keep-in-mind
- [x] triage: defer
  MIT and scriptable, but seven weeks old, not on PyPI, and its letters need rounds of proofing by eye; `fontsource` already supplies title faces. Revisit when it is on PyPI or the roadmap names a custom or handwriting typeface.
- URL: https://github.com/byrishi/punchcutter (docs: https://byrishi.github.io/punchcutter/)
- Role: builds an original Latin font family from design parameters or a photo of handwriting. `punchcutter new "My Sans" --preset humanist --weights 300,400,700`
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `fonttools` edits existing fonts and `fontsource` supplies them. Nothing in the catalogue makes a new one, such as a one-off title face with a weight axis to animate.
- Route: native-cli-or-scripting (also an agent skill and MCP server)
- Licence: MIT for code; the README says fonts you make are yours. Fonts remixed from an open base stay under SIL OFL (flag)
- Version: 1.3.1, 2026-11-15 (changelog)
- Stars: 47
- Last push: 2026-11-26
- Install: `uv pip install "git+https://github.com/byrishi/punchcutter"`; not found on PyPI; Python 3.10 or later
- Caveats: seven weeks old. Latin only, with no true italics. Handwriting fonts are static and unjoined. The intended workflow has an agent look at proofs and redraw weak letters, so a single unattended run may look rough. macOS install and repeatable output were not tested (unverified).
- Found via: GitHub topic `variable-fonts`

## Seen but rejected
- Pinhead — 2,700 CC0 map icons; already inside the `iconify` collections
- puml — PlantUML-style diagrams in Rust; PlantUML was rejected earlier because `d2`, `mermaid-cli` and `graphviz` cover its types
- dataviz (Rust) — charts with GIF and MP4 export; `vl-convert` and `vizzu` cover chart stills and motion
- VectorRabbit — image tracer and SVG editor in the browser; no command-line route seen, and `vtracer` covers tracing
- living-ascii — turns a still into a swaying ASCII loop; runs as a browser page for one effect
- sweetcorn, hitherdither — image dithering libraries; `imagemagick` covers stills
- foley — interface sounds in Web Audio; `plinkfx` and `jsfxr` cover them
- AcadGIS — study-area maps for papers; `cartopy` and `prettymapp` cover map stills
- Iki — talking 2D characters in a web page; built for live avatars, no frame export seen
- dji-drone-metadata-embedder — drone telemetry to maps and GPS files; `gopro-overlay` and `exiftool` are the nearer routes
- Oriedita — origami crease-pattern editor; no command-line route seen
- VGMTrans — extracts music from games; the music belongs to its publishers
- asciitosvg — ASCII diagrams to SVG; `svgbob` covers it
- storescreens-cli — App Store screenshots through XCUITest; `baguette` and `open-assets` cover capture and framing
- rudywizz-motion — agent motion-graphics kit; 24 stars, judged from its description, and close to existing scene tools
- OmniFabric, G2S — texture synthesis research code; no production route seen
- camtasia-dakamir, izotope-ozone-11-advanced, vegas-pro-23-bajalor, resolve-debalan-studio, davinci-resolve-cedaven-color-studio, capture-one-cebaren, krita-dadelan-art-studio, on1-raw-max, nuke-studio, path-finder-10-mac — repositories that use the names of existing products; possibly unofficial or malicious, do not install

## Method notes
- Searches: 26 GitHub topic searches, 6 GitHub keyword searches and 8 Hacker News (Algolia) requests: 40. Listing crates.io reverse dependencies, one star-count search, registry lookups and page reads are not counted.
- Topics with no unseen result: `jumbf`, `closed-captioning` and `normal-maps`. Keyword searches for flash detection and offline fluid rendering also returned nothing unseen. `storyboard` and `lip-sync` returned mostly AI video studios and live avatars.
- Topic results were cut at 18 unseen repositories each, so `midi`, `sound-effects`, `mapbox` and `lip-sync` were not read to the end. The reverse-dependency and Homebrew listings were also cut short.
- The Homebrew list was filtered by keyword over all formulae, not only new ones, and gave no lead.
- Stargazer overlap was skipped because per-repository GitHub API endpoints are outside this session's scope. Changelog Nightly was not checked.
- Nothing was run or installed. Capabilities are as stated by each project, read from shallow clones or published crates. Many rejected entries were judged from short descriptions.
- Dedupe: names were compared with `catalog/tools`, `catalog/retired`, the Markdown files in `catalog/` and every file under `prospects/` on main. No discovery pull request was open.
