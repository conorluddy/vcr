---
type: discovery-digest
run_date: 2026-12-04
iso_week: 2026-W49
topics: [epilepsy, simctl, provenance, watermarking, l-system, voxel, motion-design, procedural-modeling, font-tools, accessibility+video, flowfield, sprite-sheet, camera-path, kinetic-typography, audio-reactive, slideshow+cli, color-grading, procedural-textures, iiif, terrain+cli, svg-animation+cli, lyrics+subtitles, dithering, karaoke, glitch-art, apng, font-subsetting, point-cloud+cli, contact-sheet, waveform+cli]
seeds: []
searches_used: 49
---
# Discovery leads — 2026-12-04

Summary line: 6 leads (0 in new categories).

This is the fifth W49 run. PR #301 (branch `discovery/2026-W49-20261201`) was still open, so this digest was added to that branch and PR instead of opening a second one. Every lead had zero hits across `catalog/tools`, `catalog/retired` and all earlier inbox digests, including the 2026-12-01, 2026-12-02 and 2026-12-03 digests on that branch. The inbox now holds over 230 leads, so most topic sweeps returned only repositories that were already listed. Two leads fill gap areas: a photosensitivity test-media generator, found by a keyword search below the usual star band, and a heightmap-to-mesh converter for terrain.

## Leads

### PSE Test Media (`pse-test-media`) — strong candidate
- [x] triage: assess
  BSD-3-Clause, last commit 2026-12-08, peer-reviewed HCII 2025 method. Known-answer flash clips that iris-pse-detection has no other source for.
- URL: https://github.com/traceRERC/pse-test-media
- Role: Python scripts plus pattern files (spatial PNGs, time-and-colour CSVs, combined JSON) that generate benchmark videos for photosensitive-epilepsy (PSE) hazard checkers. The cases cover luminance flashes, red flashes, flash counts and flashing area, each built to pass or to fail a named threshold.
- Category: A12. Captions, accessibility and provenance
- Gap vs neighbours: `iris-pse-detection` is catalogued as the flash and pattern checker, but VCR has no known-answer media to show that it flags what it should and passes what it should. These clips are that fixture set. They come from the Trace R&D Center, with a peer-reviewed method (Jordan, HCII 2025, "Evaluating Conformance of Video Safety Tools for Photosensitive Epilepsy", doi:10.1007/978-3-031-93848-1_7).
- Route: native-cli-or-scripting (`python ./make_single_video.py ./video_creation/<set>/<case>.json`; output codec and format set in `video_config.json`)
- Licence: BSD-3-Clause
- Version: no tagged release (unverified; per-repository release API blocked) · Stars: 6 · Last push: 2026-09-09 (created 2025-01-14)
- Install: `git clone` then `pip install opencv-python numpy Pillow` (or the same in a `uv` venv). Pure Python plus OpenCV, so it should run on macOS arm64 (unverified).
- Caveats: the failing clips flash by design. Generate and check them headlessly and never open them in a review page without a warning. The encoder comes from OpenCV's `VideoWriter`, so the codec and exact frame values depend on the OpenCV build. Re-encode with `ffmpeg` to a fixed lossless format if evidence needs to be byte-stable. Activity is low (a research artefact), but the pattern definitions are the valuable part.
- Found via: GitHub repository search for "seizure flash video" in descriptions and READMEs (the `photosensitivity` and `flash-detection` topic sweeps in earlier runs found nothing in the 50–3000 star band)

### vengi voxconvert (`vengi`) — worth cataloguing
- [x] triage: assess
  MIT, 0.7.1 (2026-11-29), commits to 2026-12-18, documented headless voxconvert CLI with a macOS dmg. No catalogued tool reads voxel formats.
- URL: https://github.com/vengi-voxel/vengi (docs: https://vengi-voxel.github.io/vengi/)
- Role: voxel tool suite whose `vengi-voxconvert` CLI converts between voxel formats (MagicaVoxel `.vox`, Qubicle, Minecraft and others) and meshes (glTF, OBJ, STL, PLY). It can also voxelize meshes, swap or reduce palettes, crop, split models and run Lua scripts. The `vengi-thumbnailer` CLI renders a thumbnail image of a voxel file.
- Category: A10. 3D assets and interchange
- Gap vs neighbours: `gltf-transform`, `trimesh` and `meshoptimizer` handle triangle meshes but read no voxel formats. `blender-background` can import `.vox` only through add-ons. vengi gives a headless route from voxel art to GLB for `three-js` or `f3d`, and from mesh to voxels for a blocky look.
- Route: native-cli-or-scripting (`vengi-voxconvert --input in.vox --output out.glb`; `--script "<lua> <args>"`; `-set voxformat_targetcolors 4`)
- Licence: MIT (LICENSE file; GitHub reports NOASSERTION, probably because of bundled third-party code, unverified)
- Version: 0.7.1, 2026-11-29 (docs/CHANGELOG.md; 0.7.0 came out the same day) · Stars: 1,459 · Last push: 2026-12-02
- Install: prebuilt macOS release from GitHub Releases (asset names unverified). Not in homebrew-core and no Homebrew cask was found (`formulae.brew.sh` returns 404 for `vengi`).
- Caveats: mesh export is not checked for determinism, and 0.8.0 adds an optional t-junction fix that changes mesh output. The thumbnailer needs a GL context (unverified headless on macOS). The editor (`vengi-voxedit`) is GUI-only and is not part of the route.
- Found via: GitHub topic search (`voxel`)

### hmterrain / HeightMapTo3dTerrain (`hmterrain`) — worth cataloguing
- [x] triage: defer
  MIT, v2.0.0 tag, 25 stars, single maintainer, not on crates.io; blender and trimesh can mesh a DEM already. Revisit when the roadmap names a terrain fly-over job.
- URL: https://github.com/shanto462/HeightMapTo3dTerrain
- Role: Rust CLI and library that turns a grayscale heightmap (8-bit, 16-bit or float PNG, TIFF and others) into a terrain mesh. It writes glTF/GLB, OBJ, STL or PLY with normals and UVs. The mesh is adaptive with a guaranteed maximum error (`--max-error`) or a full grid, and it can add a closed solid base.
- Category: A11. Maps and geodata
- Gap vs neighbours: `elevation-eio` and `gdal` produce the DEM, and `blender-background` or `three-js` render it, but no catalogued tool turns a heightmap into a light, error-bounded GLB in one step. Real-world scaling uses `--min-height`, `--max-height` and `--pixel-size`. `trimesh` and `meshoptimizer` work only once a mesh exists.
- Route: native-cli-or-scripting (`hmterrain dem.png terrain.glb --min-height 2169 --max-height 8741 --pixel-size 67.5`)
- Licence: MIT
- Version: 2.0.0 (named in the README's install example; release date unverified) · Stars: 25 · Last push: 2026-11-30 (repository from 2021)
- Install: prebuilt `hmterrain-2.0.0-aarch64-apple-darwin.tar.gz` from GitHub Releases, with SHA-256 and a build-provenance attestation (`gh attestation verify`). Or build from source with Rust 1.88+. Not found on crates.io under `hmterrain`.
- Caveats: multi-threaded meshing, so whether the triangle order is identical between runs is unverified. Small single-maintainer project.
- Found via: GitHub topic search (`terrain` + `cli`)

### lyric-align (`lyric-align`) — worth cataloguing
- [x] triage: defer
  MIT, 0.4.2 (2026-10-17), 26 stars; whisperx and echogarden cover speech alignment and no lyric-video job exists yet. Revisit when a lyric or karaoke video job appears in the roadmap.
- URL: https://github.com/ijuinryukichi/lyric-align (PyPI: https://pypi.org/project/lyric-align/)
- Role: places known lyric lines on an audio timeline by fuzzy-matching characters against ASR word timings, then writes line- or character-level LRC, SRT, ASS or JSON. Built for sung vocals and rap and for languages without spaces (Japanese, Chinese).
- Category: A9. Audio, music and speech
- Gap vs neighbours: `whisperx`, `montreal-forced-aligner` and `echogarden` align speech, and their word splitting fails on CJK text and on singing. lyric-align uses the ASR only for timing and keeps the official lyrics, which suits lyric videos and karaoke captions. The core can take segments from `whisperx` with `--segments` and then has no dependencies. The ASS output feeds `libass`.
- Route: native-cli-or-scripting (`lyric-align song.mp3 lyrics.txt --language en -o song.lrc`); also a Python library
- Licence: MIT (code). The `[asr]` extra downloads faster-whisper model weights, and the `[separate]` extra pulls in Demucs and torch. Check the model-weight terms before commercial use.
- Version: 0.4.2, 2026-10-17 (PyPI) · Stars: 26 · Last push: 2026-10-17
- Install: `uv tool install "lyric-align[asr]"` (Python 3.9–3.14)
- Caveats: the timings come from faster-whisper, so they depend on the model and compute type. Pin both, or feed fixed `--segments`, to get repeatable output.
- Found via: GitHub topic search (`lyrics` + `subtitles`)

### Tscaps (`tscaps`) — niche-keep-in-mind
- [x] triage: retire
  AGPL-3.0 passes the gate, but it is an interactive browser editor with no documented headless or batch export route; hyperframes, revideo and libass cover captioned renders.
- URL: https://github.com/francozanardi/tscaps (site: https://tscaps.io/local)
- Role: browser short-form video editor anchored on the transcript. It does animated captions (50+ HTML/CSS templates), b-roll, transitions and reframing, and decodes and encodes with WebCodecs, with no FFmpeg and no server. An MCP server (`@tscaps/mcp`) and an agent skill let a coding agent drive the editor.
- Category: A5. Video, capture and delivery
- Gap vs neighbours: `hyperframes`, `revideo` and `mediabunny` are building blocks. Tscaps is a whole editor with word-anchored timing, so a later cut keeps captions on their words. It is mainly worth studying for its caption templates and its agent-review loop, which marks a frame and leaves a note there.
- Route: browser-platform-api
- Licence: AGPL-3.0 (flag: copyleft, network clause)
- Version: unverified (per-repository release API blocked) · Stars: 143 · Last push: 2026-11-21 (created 2026-06-10)
- Install: Node 20+ and a Chromium-family browser; `npx add-mcp @tscaps/mcp -g`
- Caveats: an interactive editor that opens a visible browser tab. A headless or batch export route is unverified. Export goes through the WebCodecs encoder of the browser, so output varies by browser and platform.
- Found via: Show HN (past week, Algolia search for "video")

### UltraSinger (`ultrasinger`) — niche-keep-in-mind
- [x] triage: defer
  MIT code, 0.0.14.dev1, not on PyPI; chains Demucs, WhisperX and SwiftF0 weights with GPU defaults, and the README limits use to CC songs. Revisit when a karaoke job is on the roadmap and a PyPI release exists.
- URL: https://github.com/rakuri255/UltraSinger
- Role: Python CLI that turns a song into an UltraStar `.txt` karaoke file (and MIDI), with timed syllables and pitched notes. It chains Demucs vocal separation, WhisperX transcription and alignment, and SwiftF0 pitch detection.
- Category: A9. Audio, music and speech
- Gap vs neighbours: produces sung-note timing and pitch together, which `aubio`, `librosa` and `whisperx` each give only in part. It could drive a karaoke bouncing-ball or pitch-lane graphic. SwiftF0 alone was listed on 2026-12-01.
- Route: native-cli-or-scripting (`-i <audio> --whisper large-v2 --demucs htdemucs --format_version 1.2.0`)
- Licence: MIT (code). It pulls in Whisper, Demucs and SwiftF0 weights, whose terms need checking. The README asks users to run it only on Creative Commons songs.
- Version: 0.0.14.dev1 (pyproject.toml on HEAD; release date unverified) · Stars: 569 · Last push: 2026-12-03
- Install: Python 3.12 venv per the README; a `uv` route is unverified
- Caveats: heavy model stack with GPU-oriented defaults (float16 on CUDA, int8 on CPU). Output depends on the model versions. Pre-1.0.
- Found via: GitHub topic search (`karaoke`)

## Seen but rejected
- Content Seal (facebookresearch/content-seal) — an index page for Meta's watermarking research. Its image and video models are Video Seal and Pixel Seal, and `videoseal` is already in the inbox (2026-11-29).
- geotiff2pmtiles (pspoerri/geotiff2pmtiles) — useful GeoTIFF to PMTiles CLI with Terrarium elevation output, but the repository has no licence file.
- ASS Subsetter (MontageSubs/ass-subset) — subsets and embeds fonts and `\p` drawings into ASS files, but it is a browser page only, with no CLI or library entry point.
- Peakwright (peakwright/peakwright) — zero-dependency waveform peaks for Node. It has 0 stars and one day of commits, and `audiowaveform` covers the job.
- font-splitter (VdustR/font-splitter) — unicode-range WOFF2 splitting for web fonts. It overlaps `fonttools` subsetting and is not relevant to rendered video.
- glTF-MaterialX-Converter (KhronosGroup) — a prototype with 21 stars. A headless CLI is unverified, and LightUSD (2026-11-24) already covers MaterialX reading.
- WIBE (ispras/wibe) — research framework for benchmarking watermark robustness, too heavy for a pipeline and not a production tool.
- asak (chaosprint/asak) — audio record and playback TUI, not a production step.
- node-simctl (appium) and dezoomify-rs — already in the inbox (2026-11-20; 2026-11-23, 2026-11-25 and 2026-11-28).
- songrec (new Homebrew formula) — Shazam client, not relevant.
- The many "motion design" and "kinetic typography" agent-skill repositories (video-talkcraft, motion-skills, cinetic, genjutsu and others) — prompt and skill packs around Remotion or Playwright, not tools. Several were already listed as such.

## Method notes
- Per-repository GitHub REST calls (`repos/{owner}/{repo}`, `/releases`) and github.com web pages return 403 in this session, so release tags and dates come from changelogs, READMEs and package registries (PyPI). Where none exists, the field says "unverified". Stars, licences, creation and push dates come from `search/repositories`.
- Stargazer overlap and reverse-dependency passes need per-repository calls, so none was done (`seeds: []`).
- Homebrew new formulae came from a `search/issues` query on Homebrew/homebrew-core PRs titled "(new formula)" since 2026-11-20. Of the 46, only songrec and dezoomify-cli were near the domain.
- Show HN for the past week came from hn.algolia.com (12 queries: svg, video, shader, animation, audio, CAD, map, font, render, ffmpeg, 3D, subtitles). Only Tscaps qualified.
- `searches_used` counts 49 search API calls: 33 GitHub topic or keyword searches (one returned 422), 2 repository-metadata searches, 2 Homebrew PR searches and 12 HN queries. About 20 raw README, licence and registry fetches were used for verification on top of that.
- Changelog Nightly was not tried.
