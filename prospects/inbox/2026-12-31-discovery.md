---
type: discovery-digest
run_date: 2026-12-31
iso_week: 2026-W53
topics: [color-blindness, ocr-subtitles, sdh, teletext, iptc, watermarking, terrain, elevation, contour-lines, gpx, reaction-diffusion, cellular-automata, boids, wave-function-collapse, simulator, appium, c2pa, device-frames, fluid-simulation, map-animation, geospatial-visualization, celestial, knitting-pattern, plotters, ansi-art, abc-notation, colormap, spectral-rendering, cel-shading, font-generation, figlet, emoji, gcode, embroidery, laser-cutting, bitmap-font]
seeds: []
searches_used: 44
---
# Discovery leads — 2026-12-31

Summary line: 5 leads (0 in new categories).

Two leads make scene backgrounds (Cloud Atlas skies, Battlemat Atlas fantasy maps), one packs irregular shapes (Spyrrow), one turns typed tunes into MIDI (abcMIDI) and one draws ANSI art (AnsiLove/C). The accessibility, provenance, device-capture and geographic map searches gave no lead. No lead is revisited, though Spyrrow wraps a solver that an earlier digest rejected.

## Leads

### Cloud Atlas (`cloud-atlas`) — worth cataloguing
- [x] triage: defer
  MIT, exports CC0, 2.0.0 in package.json but no release, and the repository is 12 days old. Seeded HDR skies would suit 3D lighting; `ambientcg-api` supplies ready HDRIs meanwhile. Revisit when a tagged release ships.
- URL: https://github.com/Michalogene/cloud-atlas (demo: https://michalogene.github.io/cloud-atlas/)
- Role: renders seeded skies, clouds and ocean, and exports a 360° linear `.hdr` for lighting a 3D scene, a `.png` and a JSON recipe. `npm run sky -- export "golden hour cumulus" --seed 42017 --out ./skies --name golden --hdr 4096x2048`
- Category: A3. 3D rendering, shaders and effects
- Gap vs neighbours: `three-js` and `blender-background` can use an environment image but need one supplied. This makes one from a prompt matched against a fixed keyword list, with no language model.
- Route: native-cli-or-scripting (also an MCP server)
- Licence: MIT for code; the README puts exported skies and simulated volumes under CC0 1.0
- Version: 2.0.0 in `package.json`; release date unverified. It is not on npm, where the name `cloud-atlas` belongs to an unrelated package.
- Stars: 56
- Last push: 2026-12-23
- Install: `git clone --depth 1`, `npm install`, `npm run build`; needs Node 22 or later and a local Chrome, Edge or Chromium (`SKYFACTORY_CHROME` sets its path)
- Caveats: the repository is 12 days old. The CLI drives a headless browser with WebGL2 and uses fixed waits, so repeatable pixels are unverified. The README shows the CLI making stills; stepping cloud motion frame by frame is unverified. The `.hdr` is not calibrated in physical units and leaves out light shafts. Benchmarks are for an NVIDIA GPU only.
- Found via: GitHub topic `fluid-simulation`

### Spyrrow (`spyrrow`) — worth cataloguing
- [x] triage: assess
  MIT over an MPL-2.0 engine, 0.10.0 on PyPI. Nests irregular outlines from Python with a seed and an evaluation budget; `maxrects-packer` packs rectangles only.
- URL: https://github.com/PaulDL-RS/spyrrow (docs: https://spyrrow.readthedocs.io/)
- Role: Python library that packs irregular polygons into a strip of fixed height and returns each piece's position and rotation.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `maxrects-packer` packs rectangles only. This fits real outlines together, for a collage, a sticker sheet or pieces that fly into a tight layout. `shapely` can prepare the polygons.
- Route: library-or-runtime
- Licence: MIT; the `jagua-rs` engine beneath it is MPL-2.0 (flag)
- Version: 0.10.0, 2026-11-23 (PyPI)
- Stars: 39
- Last push: 2026-12-30
- Install: `uv pip install spyrrow` (PyPI has macOS arm64 wheels)
- Caveats: it wraps `sparrow`, which an earlier digest rejected as a time-limited optimiser run from a cargo checkout. This package removes the checkout, and `max_evaluations` can replace the time limit: the README says a fixed evaluation budget, seed and worker count reach the same strip width on any machine. Identical piece positions are not promised there (unverified). It returns coordinates and draws nothing.
- Found via: GitHub topic `laser-cutting` (through `jagua-rs`)

### abcMIDI (`abcmidi`) — worth cataloguing
- [x] triage: assess
  GPL-2.0-or-later, in Homebrew. One command turns text notation into MIDI, with chord and drum backing from `%%MIDI` lines; `verovio` and `music21` also read ABC but serve engraving and score analysis.
- URL: https://ifdo.ca/~seymour/runabc/ (repository: https://github.com/sshlien/abcmidi)
- Role: command-line tools for ABC, a plain-text music notation. `abc2midi` turns a typed tune into a MIDI file, `midi2abc` goes the other way and `abc2abc` transposes or reformats.
- Category: A9. Audio, music and speech
- Gap vs neighbours: `music21` also reads ABC, but needs Python and a script. This is a small native command that can feed `fluidsynth` or `spessasynth-core`, so a short tune can live in the project as a few lines of text.
- Route: native-cli-or-scripting
- Licence: GPL-2.0-or-later, as listed by Homebrew (flag); GitHub detects no licence
- Version: 2026.11.20 (Homebrew and the project site)
- Stars: 81
- Last push: 2026-12-28
- Install: `brew install abcmidi` (Homebrew has arm64 macOS builds)
- Caveats: it writes MIDI, not audio, so a synthesiser and a soundfont are still needed. Avoid the `%%MIDI randomchordattack` instruction, which varies note timing at random. Byte-identical output was not tested (unverified).
- Found via: Homebrew formula list

### Battlemat Atlas (`battlemat-atlas`) — niche-keep-in-mind
- [x] triage: defer
  MIT, 0.1.0, two days old, one star, no release. Seeded invented maps as SVG are new to the catalogue, but no VCR job needs them yet. Revisit when a tagged release ships and a brief or the roadmap names a fictional map.
- URL: https://github.com/battlecorp/battlemat-atlas
- Role: JavaScript library that draws fantasy world maps, towns, dungeons and battle maps as SVG, from code and a seed.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `mapshaper` and `prettymapp` draw real places. This draws invented ones, in colour or pen-and-ink styles, and its `clashes` check lists overlaps and labels that cross a shore.
- Route: library-or-runtime
- Licence: MIT; bundled typefaces are SIL OFL 1.1
- Version: 0.1.0 in `package.json`; not on npm, release date unverified
- Stars: 1
- Last push: 2026-12-29
- Install: clone it, then `npm install --install-links ../battlemat-atlas` from a sibling project; needs Node 22 or later
- Caveats: the repository is two days old with one star, so upkeep is unknown. SVG output needs no browser; PNG, JPEG and WebP need Playwright and Chromium. The README says reusing a seed reproduces a map; that was not tested (unverified). It draws stills and has no animation.
- Found via: Show HN

### AnsiLove/C (`ansilove`) — niche-keep-in-mind
- [x] triage: assess
  BSD-2-Clause, 4.2.3, in Homebrew. Renders text-mode art files to PNG. `ffmpeg-ffprobe` decodes the common formats in VGA fonts; this adds Amiga fonts, 24-bit ANSI colour, transparency, PCBoard and TundraDraw.
- URL: https://github.com/ansilove/ansilove (site: https://www.ansilove.org)
- Role: converts ANSI and other text-mode art files (.ANS, .BIN, .XB and more) to PNG with the original DOS or Amiga fonts.
- Category: A6. Image processing and colour
- Gap vs neighbours: `agg` and `vhs` record a modern terminal, and `monobit` converts bitmap fonts. None is described as reading artscene files with their own fonts, palettes and iCE colours.
- Route: native-cli-or-scripting
- Licence: BSD-2-Clause for the program; the rights in each artwork belong to its artist (flag)
- Version: 4.2.3, 2026-11-02 (project changelog)
- Stars: 441
- Last push: 2026-11-16
- Install: `brew install ansilove` (Homebrew has arm64 macOS builds)
- Caveats: one still per file. It has a transparent-background mode for `.ANS` files and scales up to 8x. Useful only for a retro bulletin-board look. Repeatable output was not tested (unverified).
- Found via: Homebrew formula list

## Seen but rejected
- mpl-rs — static charts from Rust or Python; first published 2026-12-30, and `vl-convert` covers chart stills
- qoolr — high-capacity colour codes; first published 2026-12-30, and `bwip-js` covers codes that viewers can already scan
- jagua-rs — the collision engine beneath Spyrrow; a Rust library with no packing route as direct as Spyrrow's
- PackingSolver, Nestbolt, deepnest-next, nest2d — other shape-packing tools; judged from descriptions, aimed at cutting material
- CAX — cellular automata in JAX; a research library with no render route seen
- tellux — Three.js digital globe; `cesiumjs` and `three-globe` cover globes
- Bits'N'Picas — bitmap font editor and converter; `monobit` covers conversion
- chafa-wasm — image to terminal text; no fit to the render pipeline
- gcode-preview — draws 3D-printer paths; no production use seen
- GitHubPoster — activity posters as SVG; tied to personal service accounts
- near-explainer — agent instructions for hand-drawn SVG; `rough-js` covers the look
- svg-scroll-draw — draws SVG lines as a page scrolls; the line-draw technique already has a library-free route
- metadata-extractor-dotnet, Photini, iptcinfo3 — photo metadata; `exiftool` and `exiv2` cover it
- mobile-runner, appium-xcuitest-driver, GADS — device testing; `baguette` and `scrcpy` cover capture
- OpenCardboard — chat-controlled video editor from Show HN; ADR 0002 excludes an editor
- Embergen Belelan, Phoenix Fx Kabelen, 3d-slicer (AmberLiang36), Font Wrangler Mac Pro, Router-Forge-Desktop — new repositories that appear to use the names of existing products; possibly unofficial or malicious, do not install

## Method notes
- Searches: 36 GitHub topic searches and 8 Hacker News (Algolia) requests: 44 against a budget of about 40. Five more GitHub searches read star counts and push dates, and registry lookups and page reads are not counted.
- Topics with no result above 50 stars: `ocr-subtitles`, `reaction-diffusion`, `celestial` and `knitting-pattern`. `simulator` and `appium` returned mostly unrelated or test tools.
- Topic results were cut at about 20 unseen repositories each, so long lists such as `emoji`, `gpx` and `simulator` were not read to the end.
- The Homebrew list was filtered by keyword over all formulae, not only new ones. abcMIDI and AnsiLove/C are old formulae with recent releases.
- Seeds: none. Reverse-dependency and stargazer routes were skipped because per-repository GitHub API endpoints are outside this session's scope. Changelog Nightly was not checked.
- Nothing was run or installed. Capabilities are as stated by each project. READMEs of Cloud Atlas, Battlemat Atlas, Spyrrow and AnsiLove/C were read from shallow clones; abcMIDI from its site and source archive. Rejected entries were judged from short descriptions.
- Dedupe: names were compared with `catalog/tools`, `catalog/retired`, `catalog/LEADS.md`, `catalog/CANDIDATES.md` and every inbox digest on main. No discovery pull request was open.
