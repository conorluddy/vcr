---
type: discovery-digest
run_date: 2026-12-23
iso_week: 2026-W52
topics: [creative-coding]
seeds: [c2patool, gifski, vello]
searches_used: 29
---
# Discovery leads — 2026-12-23

Summary line: 7 leads (0 in new categories).

All seven leads came from checking established tools by name against the catalogue and inbox. Keyword searches limited to repositories created in the last four weeks, three crates.io reverse-dependency lookups and Show HN gave no lead. No lead is revisited.

## Leads

### Coldtype (`coldtype`) — strong candidate
- [x] triage: assess
  Apache-2.0, 0.13.11. Kinetic type from Python with variable-font axes per frame and a flag that runs without a viewer; `drawbot` does this on macOS only. Alpha API.
- URL: https://github.com/coldtype/coldtype (site https://coldtype.xyz)
- Role: Python library for display typography and text animation. A script declares a `@renderable` or an animation whose function returns vector text for a frame; text is set from a font file with variable-font axes (`wdth`, `wght`), tracking and per-glyph transforms as arguments, and drawn through Skia. Written for the author's own type animations.
- Category: A4. Vector, typography, diagrams and stills
- Gap vs neighbours: `fonttools`, `harfbuzz` and `opentype-js` give glyphs and positions, and `drawsvg` and `generativepy` draw frames from Python, but nothing in the catalogue is a Python tool for kinetic type, where a variable-font axis or the tracking is a function of the frame. `manim-community` animates text for explanation, not display type.
- Route: library-or-runtime
- Licence: Apache-2.0
- Version: 0.13.11, 2026-08-10 (PyPI)
- Stars: 346
- Last push: 2026-08-10
- Install: `uv add coldtype`, or run a script directly with `uvx coldtype test.py`
- Caveats: the README calls the library alpha-quality with an API that may change. `uvx coldtype test.py` opens a viewer window; the flag that renders every frame to disk without a window was not confirmed this run (unverified). The package depends on `skia-python`, `glfw` and `pyopengl`, and on `pyobjc` on macOS. It also has a Blender mode, which needs the same Python version as Blender's.
- Found via: by-name check against the catalogue and inbox

### diffoscope (`diffoscope`) — worth cataloguing
- [x] triage: defer
  GPL-3.0-or-later, 343. Explains byte differences, but its source has no reader for MP4 or WAV and PNG needs a separate helper, so it misses VCR's own renders. Revisit when a release adds an MP4 or WAV comparator.
- URL: https://diffoscope.org (PyPI https://pypi.org/project/diffoscope/)
- Role: CLI that compares two files or directories in depth and reports where they differ. It unpacks archives and containers and hands each format to a suitable tool, so a difference is shown in readable terms rather than as bytes. The report is text or HTML (`diffoscope --html report.html a b`). From the Reproducible Builds project.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `odiff`, `dssim` and `vmaf` say whether two renders look the same. None says why two files that look the same have different bytes (a timestamp, an encoder string, metadata order), which is the question when a render is meant to repeat exactly. `mediainfo` and `exiftool` read one file at a time.
- Route: native-cli-or-scripting
- Licence: GPL-3.0-or-later (flag: GPL)
- Version: 343, 2026-12-18 (PyPI; Homebrew stable is also 343)
- Stars: not applicable (hosted on salsa.debian.org)
- Last push: unverified (the latest release is 2026-12-18)
- Install: `brew install diffoscope` (arm64 bottles are listed)
- Caveats: how much it shows for a given format depends on which helper tools are installed (`diffoscope --list-tools`). Which helpers it uses for MP4, PNG and WAV, and how useful the output is for them, was not tested (unverified).
- Found via: by-name check against the catalogue and inbox

### SAM 2 (`sam2`) — worth cataloguing
- [x] triage: assess
  Code and checkpoints are Apache-2.0. Carries one object's mask through a clip, for titles behind a moving subject; `segment-anything` and `rembg` handle stills only.
- URL: https://github.com/facebookresearch/sam2
- Role: Meta's Segment Anything Model 2. Given a click or box on one frame, its video predictor follows that object through the clip and returns a mask for every frame; it also segments stills.
- Category: A6. Image processing and colour
- Gap vs neighbours: `segment-anything` gives a mask for an object in one still, and `rembg` cuts a subject out of a still. Neither carries a mask across frames, so cutting a moving subject out of footage (to put a title behind a person, for example) has no route in the catalogue.
- Route: library-or-runtime
- Licence: Apache-2.0 per GitHub for the code; the terms of the SAM 2.1 checkpoints were not re-read this run (flag: model weights, unverified)
- Version: no tagged release found; the README announces the SAM 2.1 checkpoints on 2024-09-30. A PyPI package `sam2` 1.1.0 (2024-12-21) exists; whether Meta publishes it is unverified
- Stars: 20408
- Last push: 2026-05-30
- Install: clone the repository and `pip install -e .` (Python ≥ 3.10, torch ≥ 2.5.1), then download the checkpoints with the script in `checkpoints/`
- Caveats: needs PyTorch. Speed and correctness on Apple silicon (MPS) were not checked (unverified). The first prompt is a point or box chosen by a person or by another model. Results can vary with device and torch version. Far above the usual 3000-star range; kept because it is missing from the catalogue and inbox.
- Found via: by-name check against the catalogue and inbox

### Cleveland Museum of Art Open Access API (`cma-open-access-api`) — worth cataloguing
- [x] triage: assess
  Data and about 30,000 images are CC0 per the museum's repository. Records link web, print and full-size files; the catalogued Met API covers a different collection. Live docs unreachable this run.
- URL: https://openaccess-api.clevelandart.org (data repository https://github.com/ClevelandMuseumArt/openaccess)
- Role: keyless JSON API for the Cleveland Museum of Art's collection. A search can be limited to CC0 works with images (`cc0`, `has_image=1`); each record carries `share_license_status` and image URLs at `web`, `print` and `full` sizes.
- Category: A13. Reference data and asset sources
- Gap vs neighbours: `met-open-access-api` covers one museum and `openverse-api` searches mixed sources. This adds another large collection whose search can be filtered to CC0 in the query itself, and whose records link a full-size image directly.
- Route: remote-api
- Licence: CC0-1.0 for the data repository per GitHub; images are usable where `share_license_status` is `CC0`
- Version: unverified (the API reports no version)
- Stars: 107 (data repository)
- Last push: 2026-12-18 (data repository)
- Install: none (`curl "https://openaccess-api.clevelandart.org/api/artworks/?q=monet&has_image=1&cc0&limit=1"`)
- Caveats: checked this run: that call returned 18 matches, and the first record had `share_license_status: "CC0"` and a `web` image URL on `openaccess-cdn.clevelandart.org`. The image itself was not downloaded. Rate limits were not read (unverified). Keep the record JSON with each downloaded image.
- Found via: by-name check against the catalogue and inbox

### Signalsmith Stretch (`signalsmith-stretch`) — niche-keep-in-mind
- [x] triage: defer
  MIT, but both packages date from 2025 and there is no command-line tool; `rubber-band` already stretches audio from the shell. Revisit when npm or python-stretch publishes a new release.
- URL: https://github.com/Signalsmith-Audio/signalsmith-stretch
- Role: C++ library that changes the length or pitch of polyphonic audio independently. Also published as a WASM/AudioWorklet build on npm, and as a Python binding by another author (`python-stretch`).
- Category: A9. Audio, music and speech
- Gap vs neighbours: `rubber-band` is the catalogue's time-stretch tool and is GPL and unproven in VCR. This is an MIT alternative for fitting a music bed or a narration take to a fixed duration. `sox` can change tempo but with lower quality on music.
- Route: library-or-runtime
- Licence: MIT
- Version: 1.3.2, 2025-06-27 (npm `signalsmith-stretch`); `python-stretch` 0.3.1, 2025-02-14 (PyPI)
- Stars: 624
- Last push: 2026-10-22
- Install: `uv pip install python-stretch` (arm64 macOS wheels are listed) or `pnpm add signalsmith-stretch`
- Caveats: both package releases are more than 12 months old; the repository had a push in October 2026, and what changed was not read. The npm build has its own higher-level API aimed at Web Audio playback; whether it can process a buffer offline in Node is unverified. There is no command-line tool. The GitHub repository is a mirror.
- Found via: by-name check against the catalogue and inbox

### GPX Animator (`gpx-animator`) — niche-keep-in-mind
- [x] triage: defer
  Apache-2.0, but the last dated release, 1.8.1, is from 2023 and map backgrounds come from online tiles at render time. Revisit when 1.9.0 ships.
- URL: https://github.com/gpx-animator/gpx-animator
- Role: Java command-line tool that turns one or more GPX tracks into a video of a marker moving along the route over a map background, with a trail, a pre-drawn track, and an overlay of position, speed and time (`java -jar gpx-animator-x.y.z-all.jar --input track.gpx --output movie.mp4`). Total duration and viewport size are options.
- Category: A11. Maps and geodata
- Gap vs neighbours: `gopro-overlay` draws telemetry widgets over footage, and `maplibre-native` and `osm-static-maps` render one map still. A route animation today means writing the frame loop by hand. This is a ready-made route for the gap area "maps and geo motion".
- Route: native-cli-or-scripting
- Licence: Apache-2.0 (from `LICENSE.md`; GitHub reports no recognised licence)
- Version: v1.8.2 (git tag; release date unverified, and 1.8.1 is dated 2023-04-07 in the changelog). 1.9.0 is marked work in progress
- Stars: 383
- Last push: 2026-12-13
- Install: download the `-all.jar` from the releases page and run it with Java; no Homebrew formula (checked)
- Caveats: the last release is more than three years old, though the repository is active. The map background is fetched from online tile services at render time, so two runs can differ and each tile provider's terms apply. The look is fixed by the tool; styling beyond colours, line widths and icons is not offered. The changelog says 1.9.0 moves to Java 25 and changes some boolean options.
- Found via: by-name check against the catalogue and inbox

### MFLUX (`mflux`) — niche-keep-in-mind
- [x] triage: defer
  MIT code, 0.25.0; each model's weights have their own terms. `comfyui` already covers generated stills and no roadmap item needs a second route. Revisit when the roadmap names generated imagery.
- URL: https://github.com/mflux-community/mflux
- Role: command-line tools and a Python package that run current image-generation models (FLUX.2, Z-Image and others) natively on Apple silicon through MLX. One command per model family, for example `mflux-generate-z-image-turbo`, with `--seed` and step options.
- Category: A6. Image processing and colour
- Gap vs neighbours: `comfyui` is the catalogue's route to generated stills and needs a server and a workflow graph. On a Mac this is one install and one command for a seeded still, which suits generated backgrounds or textures.
- Route: native-cli-or-scripting
- Licence: MIT for the code; each model's weights have their own terms, and some are non-commercial (flag: model weights; per-model terms not read this run)
- Version: 0.25.0, 2026-12-18 (PyPI)
- Stars: 2762
- Last push: 2026-12-21
- Install: `uv tool install --upgrade mflux` (Python ≥ 3.11; Apple silicon)
- Caveats: weights are several gigabytes and download on first use. Whether the same seed gives the same image across machines or mflux versions is unverified. Generated imagery raises the same questions of disclosure as `comfyui`.
- Found via: by-name check against the catalogue and inbox

## Seen but rejected
- sherpa-onnx, mlx-audio — Apache-2.0 and MIT speech runtimes (recognition, speech synthesis, diarisation); `whisper-cpp`, `whisperx`, `kokoro-onnx` and `piper` cover the use, as with the diarisation models rejected on an earlier run
- Gaffer — BSD-3-Clause node-based look-development and render automation (1.7.8.1); a macOS arm64 release binary was not confirmed
- IOPaint — inpainting CLI; the repository is archived
- ascii-image-converter, glitch-this, all-in-one (music structure analyser), gpxpy — last release or push in 2023 or 2024, outside the 12-month window
- PyMatting — MIT alpha matting from a trimap; it is already the alpha-matting step inside `rembg`
- MovingPandas — BSD-3-Clause trajectory analysis; it analyses movement data and does not render it
- Infinigen — BSD-3-Clause procedural nature scenes in Blender; a research pipeline installed from a clone, heavy for a single scene
- BlenderProc — GPL-3.0 Blender pipeline for training images; `blender-background` covers scripted renders
- CoTracker — point tracking in video; GitHub reports no standard licence (not read), and the last push was 2026-03-03
- Parselmouth — GPL-3.0 Praat bindings for pitch and formant analysis; narrow next to `librosa` and `aubio`
- scribbletune, glicol — MIDI pattern and live-coding audio libraries; `mido`, `pretty-midi` and `tone-js` cover the use
- VHS Productions (dmitrykurash) — MIT, 69 analogue video filters in WebGL 2; a browser editor with no library or command-line entry, and `ntsc-rs` and `librashader` cover the look
- Styl (ManasPancholi8802) — linter for MapLibre style JSON; the README's badges point to another account's repository, so the origin is unclear
- anyshot (formerly teasr) — Rust CLI that captures web and terminal screenshots and GIFs from a TOML file; 4 stars, and `vhs` and `playwright` cover it
- provcheck — C2PA verifier (13 stars); `c2patool` covers it
- typf — FontLab's Rust text shaping and rendering CLI (2 stars); `harfbuzz` covers shaping
- Smithsonian Open Access — the GitHub data repository is archived, and the API needs a key
- pyvips, kornia, svg-path-properties, skrifa, swash, three-mesh-bvh, tsparticles, exifr, mat2, pydub, handbrake, segno, noto-emoji, twemoji — missing from the catalogue by name, but each overlaps a catalogued tool closely (`libvips`, `svg-path-commander`, `harfbuzz`, `three-quarks`, `exiftool`, `sox`, `ffmpeg`, `iconify`) or is a building block rather than a tool
- Snakemake, DVC — general pipeline and data-versioning tools; not specific to rendering
- Bndrwe/bob, Bndrwe/andrewframes — a 3D engine and a motion-graphics renderer, both days old with fast-rising stars and speed claims from their own READMEs; not opened
- Many repositories created in the last four weeks and named after commercial products (video editors, DAWs, font editors, CAD suites, all "Rust" or "HTML", about 100–400 stars each) — these look like spam or malware lures and were not opened

## Method notes
- Searches: 1 GitHub topic search, 14 keyword searches limited to repositories created after dates between 2026-10-01 and 2026-12-08, 7 repository-metadata searches, 2 Hacker News (Algolia) queries, 4 crates.io lookups (3 reverse-dependency, 1 name search) and 1 live API check: 29 against a budget of about 40. Registry lookups (PyPI, npm, Homebrew), raw README fetches and `git ls-remote` for tags are not counted.
- The topic route was not used beyond one search: about 600 topics had been used before this run and yesterday's eleven gave no lead. The created-date keyword searches returned almost only agent skill packs, demos and lure repositories. About 420 established tool names were checked against the catalogue and inbox; the leads come from the names that were missing.
- Seeds: reverse dependencies of the `c2pa`, `gifski` and `vello_cpu` crates on crates.io. None gave a lead. Stargazer overlap was skipped, since per-repository GitHub endpoints are refused outside this session's repository scope.
- Homebrew new formulae and Changelog Nightly were not checked.
- Show HN for the past eight days gave nothing new in scope; Supergif is already in the inbox.
- Unverified: Coldtype's windowless render flag; diffoscope's last commit date and its helpers for media formats; SAM 2's checkpoint terms, PyPI publisher and behaviour on Apple silicon; the Cleveland API's version and rate limits; GPX Animator's v1.8.2 release date; what changed in Signalsmith Stretch since its last package release; mflux per-model weight terms.
- Dedupe: every lead name was searched case-insensitively across `catalog/tools`, `catalog/retired` and all 49 inbox digests on main. No `discovery/` pull request was open at the start of the run. The branch `discovery/2026-W52` already exists from Monday's run, so this run uses `discovery/2026-W52-20261223`.
- `routines/SCOUT.md` on main includes a "Merge it" step; this run's prompt said never to merge, so the pull request is left open.
