# Handoff: gaps left after the backfill and evidence waves

The 2026-11-23/24 backfill (PRs #235–#250) and the fourteen evidence waves of 2026-12-28/29 (PRs #393–#409) took the catalogue to 369 of 386 tools with a toolkit guide; local Mac runs on 2026-12-29 added fifteen, for 384. This file lists what is left open: tools with no guide, guides without a passing run, partial evidence worth a second fixture, facts nobody verified, and process gaps. Delete a line when its item is resolved. When the file is empty, delete it and its pointer in `AGENTS.md`.

Resume with the `backfill` skill for tool work, and with `evidence` or `guide` for one-off follow-ups. Always read the live catalogue first (`pnpm vcr tools status --json`). The counts here were true on 2026-12-29 only; lines about single tools in sections 2 to 6 date from 2026-11-24 unless they say otherwise.

## 1. Tools without a guide (2)

The list, the reason for each and a plan for closing them on a local Mac are in [`local-tool-gaps.md`](local-tool-gaps.md).

## 2. Unproven guides, still `listed-in-prd` (11)

All 11 have an **unproven guide** (`skills/<id>/SKILL.md`, description starting `Unproven in VCR:`), written on 2026-11-24 from official docs, the failed fixtures, and the agents' recall. The records stay `listed-in-prd`. The guides mark every unverified flag and fact. Several writers had no web access and wrote CLI flags from memory, so check those with `--help` before relying on them. Evidence work replaces an unproven guide with a normal one.

**Skip unless the decision changes (2).** `chainner` and `magenta-studio` are manual-only. The backfill skips them, so they stay in the backlog until someone decides to retire them. Five demoted tools were retired on 2026-12-30 (`diffusion-studio-core`, `easeljs`, `editly`, `mediarecorder`, `mo-js`).

**Needs a go-ahead to install (1).** `natron` was reassessed on 2026-12-30: active again, with arm64 macOS dmgs in the `natron-weekly` pre-release and no stable release since 2.5.0. Its record and unproven guide now say so. Next step: a person approves downloading one weekly build (180 to 250 MB, Gatekeeper behaviour unknown), then a `NatronRenderer` fixture.

**Blocked on install access (4):**
- `surge-xt` and `clap`: the Surge XT cask installs a `.pkg` that needs sudo. A person runs `brew install --cask surge-xt`, then a fixture can host the Surge XT CLAP plugin for `clap`. A CLAP host or validator is still to be chosen.
- `lmms`: Homebrew disabled the cask on 2026-09-01 because it fails Gatekeeper. The options are a signed upstream build or a retire decision.
- `ardour`: macOS builds sit behind a payment flow. The demo build's terms were not read. This needs a human decision (buy a licence, try the demo, or retire).

**Recorded fail or blocked; a better fixture could pass (4):**
- `real-esrgan`: PSNR over bicubic is the wrong metric for a GAN upscaler. Use a perceptual metric (dssim, LPIPS) on photographic input.
- `syncalong`: the default lyrics prompt looped Whisper. Without the prompt it was repeatable and within 0.5 s, apart from line 1. That needs a new predeclared run.
- `rhubarb-lip-sync`: the x86_64 build segfaults in PocketSphinx under Rosetta. Wait for a native arm64 build, or test the phonetic recogniser.
- `mayo`: there is no macOS build. It needs a source build (Qt and OpenCascade) or stays blocked.

## 3. Partial evidence worth a second fixture

The catalogue holds over a hundred partial records; `pnpm vcr tools status --validation partial` lists them, and the count is not kept here. The evidence waves keep each failed check as a `KNOWN FAIL` in the example's README, so read that first. The list below covers the November backfill only. Each of these has a guide that states its limit. A new predeclared run, with a new evidence entry, could turn it into a pass:

- **Wrong expectation in the fixture, not the tool:** `audiowaveform` (DAT header v1), `mannequin-js` (figure ≈ 1 unit tall), `open3d` (voxel count follows sample density), `revideo` (end frame is inclusive, so 61 frames), `typst` (SVG glyphs are outlines), `gstreamer` (gates file bytes, not stream bytes), `supercollider` (one 64-sample block overrun).
- **Real tool limits, documented:** `pedalboard` (Limiter is not a peak ceiling), `odiff` (`--aa` leaves edge pixels), `kokoro-onnx` and `piper` (TTS output is not reproducible), `piper` (`--length-scale` is not linear), `librosa` and `essentia` (tempo scalar and beat-tick offset), `aubio` (low-pitch bias), `dovi-tool` (L1 read-back), `fluidsynth` (default reverb tail), `splishsplash` (needs `OMP_NUM_THREADS=1`), `three-globe` (mark size).
- **Untested parts of the claim:** `openusd` (no `usdchecker` in the wheel), `gltfjsx` (typecheck and render need drei), `nerfstudio` (COLMAP registered 2/20 synthetic views; use textured, non-planar input), `gl-transitions` (alpha), `libavif` (lossy alpha 254), `colour-science` (relabelled from fail at integration; rounded sRGB matrices), `vhs` (PNG crop, real-time capture).
- **Older partials, not from the backfill:** `build123d`. Check its record before you plan anything. (`svg` and `react-spring` were validated on 2026-12-30.)

## 4. Facts written but not verified

- **`compare -metric AE` read as a pixel count:** on ImageMagick 7.1.2-36 it is averaged over channels (`examples/imagemagick-known-answers`). Four fixtures were switched to a true pixel count on 2026-12-30. `real-esrgan-upscale` still uses AE for its rerun check; it only tests for zero, which is still correct, and its binary is not installed, so it was left.
- **Reference data:**
  - The Sharma CIEDE2000 rows in `colorjs-conversions` and `colour-science-conversions` come from the `delta-e` package's tests, not the paper. Check them against Table 1 of Sharma, Wu and Dalal (2005).
  - The BT.2087 coefficients in `colour-science-conversions` were typed in without a PDF check.
- **Doc links written from memory:** `skills/d2`, `skills/libplacebo`, and `skills/glslify` (the glsl-easings URL and `glslify --version`).
- **Licences:**
  - QM Vamp plugins (`sonic-annotator`): no licence is stated.
  - Demucs pretrained weights: unclear, probably CC-BY-NC.
  - The Kokoro voice bank: not separately verified.
  - `agg`: the GPL-3.0-or-later text was not read.
  - `oxipng`: the MIT text was not read.
- **`d2`, `dssim`, `mediainfo`:** licence and version fields come from the card, not the upstream text.

## 5. Process and harness gaps

- **`main` has no required checks:** #249 merged with a red `pnpm validate`, fixed by #250. Either protect `main` or always wait for CI. The `backfill` skill now says to wait.
- **Wrong `install.check_command` values:** `vcr doctor` now looks for each catalogue tool's own executable (the first word of `check_command`) without running it, so a status shows which native tools are on this machine. It skips commands that start with a shared runner (`node`, `python`, `pnpm`, `npx` and the like) or a project-relative path, about 250 records, so library and per-project tools still read `not-probed`. Several check commands are also wrong as written: `pnpm dlx`, `pnpm list` and `piper --version` all succeed or fail misleadingly.
- **Example install convention:** some examples are pnpm workspace packages and about 30 ship their own `package-lock.json` and run `npm ci`. revideo needs npm, because pnpm's strict layout hides `puppeteer`. Write the rule down: when to stand alone, when to join the workspace.
- **Python on this machine:** the pyenv 3.12.2 build lacks `_lzma`, so venvs for librosa, rembg, torch and similar use Homebrew `python3.12`. Note this in `skills/evidence` or fix pyenv.
- **`examples/README.md` table:** parallel guide agents appending rows collided at merge, and once rows landed below the table. Generating the table from `example.json` files would end this.
- **Worker rules in `agents/evidence-runner.md`:** workers may not touch other records, so integration has to add the back-links (`ffmpeg-ffprobe`, `imagemagick`, `playwright`, `three-js`). Either let workers append to `examples` arrays or keep the integration step documented. The backfill used a union-merge for this.

## 6. Skill and doc gaps

- **Guides that point to `references/` with no rule ID:** lighting, materials and several FX topics. `references/lighting` and `references/materials` have no `rules.json` yet (#148).
- **`gstreamer`:** the guide cites `TYPO-RANGE` and `TYPO-CHROMA` for encode tagging. The `DELIVERY-*` rules are the better owners.
- **`agents/evidence-runner.md`:** the backfill learned several rules that only live in prompts. Fold them into the agent and `skills/evidence`:
  - Always append the evidence entry, even on fail or blocked, with a "Fixture-reported:" scope when no `expected/` is kept.
  - Put any venv, clone or model under the example's ignored `output/`, never `.venv` in the example.
  - Pass strict `pnpm typecheck` for example code.
  - Never gate on whole-file hashes of muxed media.
- **Grapla-style product video:** VCR has the tools (baguette, frames-cli, ffmpeg, typst, whisper-cpp) but no workflow guide that chains them into an app-promo pipeline. Write that recipe after the first real production, not before.

## 7. Fixture sweep, 2026-12-30 and 31

Every `examples/*/run.sh` was run once on the maintainer's Mac without `--record`: 238 of 383 reproduced. CI does not run fixtures, so nothing had flagged the rest. Fixed the same day: fixtures that compared the hostname, OS string or interpreter version as if they were measurements (17), fixtures that read ImageMagick `AE` as a pixel count (4), and fixtures whose only change was a tool's version string (7, re-recorded). What is left:

- **Need a decision, the measurement itself moved:**
  - `native-svg` (core): the PNG hash changed with resvg still at 0.47.0. The card sets text in system Arial, so the hash depends on the OS's font files. Options: ship a font and pass it to resvg, convert the text to paths, or gate on facts that do not depend on glyph outlines.
  - `hyperframes-static-square` and `motion-canvas-render`: both render with the system Google Chrome and pin its version (157); it has auto-updated to 159. Everything else in `hyperframes` still matches. Re-record on 159, or pin a browser the fixture controls.
  - `three-globe-capture`: `central_crop_arc_or_point_present` was true and is now false.
  - `music21-musicxml`: the normalised MusicXML hash changed.
  - `f3d-headless-still`: the object's bounds fall outside the declared region.
  - `gltfjsx-r3f-component`: the generated component no longer references the predeclared name.
- **Crash before measuring:** `rive-web-state-machine` (timeout), `troika-three-text-sync` (a worker script request fails), `mediabunny-server-aac` (module not found), `c2pa-node-sign-verify` (the native module will not load).
- **Exit non-zero by design.** Older partial and failed fixtures stop at their known failing check instead of printing `KNOWN FAIL` and reproducing: `typst-title-card`, `vhs-tape-recording`, `libavif-still-roundtrip`, `revideo-headless-render`, `odiff-frame-diff`, `mannequin-js-pose-capture`, `rubber-band-stretch`, `pngquant-palette-quantise`, `splat-transform-convert`. A sweep cannot tell these from a regression; converting them to the `KNOWN FAIL` pattern in `skills/evidence` would fix that.
- **Recorded on the Linux VM only (48):** these fail here on pinned Linux binaries or on `sha256sum`, `timeout`, `flock` and `/proc`, which macOS lacks. They were not expected to run on a Mac.
- **Environment no longer present (about 50):** per-example virtual environments and downloads under ignored `output/`, and Homebrew tools that ran here on 2026-11-24 and are not on PATH now (`ab-av1`, `aubio`, `audiowaveform`, `csound`, `dssim`, `fluidsynth`, `gstreamer`, `vapoursynth`, Pd, SuperCollider, and the `libass`, `libplacebo` and `thorvg` development files). Their evidence stands; it cannot be re-run without reinstalling.
- **Write outside `output/`:** `music21-musicxml`, `opencolorio-matrix`, `opentype-js-generated`, `pyscenedetect-hard-cuts` and `vsketch-seeded` build a `.venv` beside their sources (1.8 GB between them); `hyperframes-static-square` leaves `.hyperframes/`. `vcr plugin build` now skips these, but `skills/evidence` says a venv belongs under the example's ignored `output/`.
- **Still fragile:** `colorjs-conversions`, `dawn-node-webgpu-readback`, `framefields-render`, `glmatrix-camera-projection`, `heerich-voxel-svg`, `splat-transform-frame-convert` and `typegpu-typed-wgsl` keep the Node version in `expected/`. They pass today and will fail when the Node on PATH changes.

