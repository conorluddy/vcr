# Scoring how visible an encode's damage is on a named display with ColorVideoVDP

## Intent and scope

- **Claim:** given a master and its encodes, `cvvdp` returns a score in JOD (10 means no visible difference) for one named display, puts graded damage in the right order in SDR and in PQ HDR, and lowers the score for a chroma-only fault that luma PSNR cannot see.
- **Independent of ColorVideoVDP:** every fault is written by `make.py`, so its strength and place are known. Luma PSNR is computed with NumPy on the decoded Y planes. NVIDIA FLIP scores the same decoded frames. Three scores are compared with values the authors publish for their own clips.
- **Not covered:** agreement with people (nobody watched), natural footage beyond the authors' clips, long clips, HLG, Dolby Vision, the `cvvdp-ml` metrics (their weights come from huggingface.co at run time), GPU or MPS, macOS, variable frame rate, distograms.
- **Sources and licences:** [gfxdisp/ColorVideoVDP](https://github.com/gfxdisp/ColorVideoVDP), MIT (the wheel's `licenses/LICENSE`). Its calibration tables ship in the wheel. The authors' clips are fetched at commit `9d3ca77`, checked by SHA-256 and kept in the ignored `output/`.
- **Environment:** Linux x86_64 cloud VM, CPU only, system FFmpeg.
- **Side effects:** writes only the ignored `output/`; needs conda.anaconda.org, PyPI and raw.githubusercontent.com on the first run. Scoring runs with the proxy pointed at a dead port.

## Plan, before running

Written after reading the 0.5.8 source and timing it on identical noise, before any damaged clip was scored.

Clips are 320x180, 24 fps, 12 frames, FFV1, tagged BT.709: a crop shown pixel for pixel on a 24-inch 1080p display, not a clip blown up to full screen. The scene has a slow sky ramp, a moving texture, a title and coloured blocks. Displays are pinned in `display_models_vcr.json`; `fhd` repeats the package's `standard_fhd`. Damage:

- x264 at CRF 8, 18, 28, 38, 48 (one thread)
- luma noise with a standard deviation of 2, 4, 8 levels
- blue-difference chroma of the whole frame raised by 4, 8, 16 levels, Y plane untouched
- the sky ramp quantised to steps of 4, 8, 16 levels
- a 64x64 patch whose luma alternates by plus and minus 2, 4, 8 levels on successive frames

The HDR clip is BT.2020 PQ, 10-bit, with 1,000 and 3,000 cd/m² discs, scored on `hdr1500` (a copy of `standard_hdr_pq`). Its damage: x265 at CRF 20, 32, 44, and highlights clipped at 203 cd/m².

Checks:

1. The master against itself is 10 in SDR and HDR, to 4 decimals.
2. Within every graded series each step scores strictly lower.
3. Chroma-only: luma PSNR is infinite for all three steps, and the strongest scores below 9.5.
4. FLIP, averaged over frames, orders the five CRFs the same way, and is above 0 for the chroma fault.
5. The strongest noise scores higher from further away: 0.3, 0.6, 1.8 m.
6. The strongest noise scores lower on a brighter display: 10, 100, 1,000 cd/m². Both directions are stated in the authors' examples.
7. The 8-level flicker scores lower than the same patch raised by a constant 8 levels. Their luma PSNRs differ by less than 0.1 dB.
8. The same flicker files declared as 120 fps (60 Hz flicker) score higher than at 24 fps (12 Hz).
9. For a patch-only luma fault, the raw heatmap's hottest pixel is inside the patch.
10. HDR highlights clipped at 203 cd/m² score below 9.5.
11. Published values: the authors' README gives 8.89, 6.59 and 5.68 for noise, saturation and colour balance on `standard_fhd`. Each is reproduced within 0.1. This takes minutes on a CPU, so the scores are kept in `output/` until the version changes.
12. A repeat gives the same score. One thread and four differ by at most 0.001. The command line and the Python interface agree to 0.0001.

Controls that must fail, run every time: the order check fed the CRF list with two files swapped; the chroma check fed the noise clip.

Traps, expected from the source, recorded as observed:

- A: errors end with exit code 0: a missing file, different sizes, different frame rates. A missing file also stops the batch, so later files get no score.
- B: the matrix tag is ignored unless it is `bt2020nc`. A file with the same samples but the wrong tag, which a player shows in other colours, scores 10. A correct BT.601 copy of the picture scores as damaged. `--ffmpeg-cc` should get both right.
- C: a correct 10-bit full-range copy scores as damaged; an 8-bit full-range file (`yuvj420p`) gives an error.
- D: a test clip cut to half its length scores 10. The warning goes away with `--quiet`.
- E: a clip that starts one frame late scores far below its real quality.
- F: without `--display` the display is `standard_4k`, and the score changes.
- G: a PQ clip on an SDR display gives a number with a warning; an SDR clip on a PQ display gives a number without one.
- H: damage above the display's peak is invisible: a 3,000 cd/m² disc lowered to 1,600 scores 10 on a 1,500 cd/m² display, and lower on a 4,000 cd/m² one.
- I: a clip smaller than the display is judged at its own size, so its score is higher than with `--full-screen-resize`.
- J: PNG input makes imageio look for the FreeImage library and download it.
- K: float arrays holding 0 to 255 are clamped, and hide a visible fault.

Stop conditions: weights or calibration data that must be downloaded for the base metric; no CPU PyTorch. Run `./run.sh --record` once, open `output/contact.png`, then `./run.sh`, which must print `colorvideovdp-encode-score: OK`.

## Observation, after running

**Partial**, 2026-12-29, on `vm`: cvvdp 0.5.8, PyTorch 2.15.0 (CPU), Python 3.13.18, FFmpeg 6.1.1. Checks 7 and 8 fail and stay as `KNOWN FAIL`; four trap predictions were wrong and print the same way. The other planned checks hold, and both controls fail as they must. Measurements go to `output/measured.json`.

| Series, on `fhd` | JOD, weakest to strongest | Luma PSNR, dB |
| --- | --- | --- |
| x264 CRF 8, 18, 28, 38, 48 | 9.997, 9.938, 9.547, 7.698, 5.199 | 57.0, 49.3, 41.2, 33.4, 27.1 |
| Luma noise 2, 4, 8 | 9.577, 8.787, 7.312 | 42.0, 36.1, 30.1 |
| Chroma +4, +8, +16 | 9.302, 8.627, 7.235 | infinite |
| Ramp steps 4, 8, 16 | 8.488, 7.288, 6.439 | 48.8, 42.6, 37.1 |
| Flicker 2, 4, 8 | 9.784, 9.391, 8.547 | 53.6, 47.6, 41.6 |
| HDR x265 CRF 20, 32, 44, on `hdr1500` | 9.808, 9.132, 7.096 | not computed |

- **Against PSNR:** steps of 4 levels have a higher PSNR than CRF 28 (48.8 against 41.2 dB) and a lower score (8.488 against 9.547).
- **FLIP** puts the CRFs in the same order: 0.010, 0.026, 0.052, 0.107, 0.196.
- **Distance and brightness**, strongest noise: 5.801, 7.312, 9.571 at 0.3, 0.6, 1.8 m; 9.605, 7.886, 6.204 at 10, 100, 1,000 cd/m².
- **Published values:** 8.8912, 6.5981, 5.6756 against 8.89, 6.59, 5.68.
- **HDR highlights** clipped at 203 cd/m²: 4.612.
- **Heatmap:** hottest at (296, 26), inside the patch and at its corner. The map shows the patch's outline, not its area; 45% of its total lies inside.
- Threads, repeat, and Python against the command line gave the same number to every digit.

### The two failed checks
- **7.** The flicker scored 8.547 and the steady patch 7.856. ColorVideoVDP judged a 12 Hz flicker as less visible than a steady offset of equal PSNR; the plan expected the opposite. Nobody watched, so this run cannot say which is right.
- **8.** At 120 fps the flicker scored 7.969, lower than 8.547 at 24 fps. The metric fills the time before the first frame with copies of that frame, and 12 frames at 120 fps last 0.1 s, less than its 0.25 s filter (read from the source), so it mostly saw a steady patch (7.857). With `--temp-padding symmetric` the same files score 8.857 at 24 fps and 9.964 at 120 fps, the expected order.

### Traps
- **A, as expected.** The missing file: exit code 0, one row of three in the CSV. The error text goes to stderr.
- **B, half right.** The wrong BT.601 tag changes colours by up to 20 levels in a player and scores 10.0000. The correct BT.601 copy scores 9.687, a smaller penalty than the 9.5 predicted. `--ffmpeg-cc` reads tags, but its 8-bit conversion costs clean files 0.14 to 0.20, so the wrong tag (9.784) and the correct copy (9.859) cannot be told apart.
- **C.** 10-bit full range: 9.361 for a correct copy. `yuvj420p` is refused, and with `--ffmpeg-cc` scores 9.801.
- **D to I, as expected.** Late by one frame 6.551. Default display 8.512 against 7.698. PQ on the SDR display 6.954 with a warning; SDR on the PQ display 7.782 without. The disc above the peak 10.0000, and 8.955 on the 4,000 cd/m² display. The 640x360 display 7.372, and 7.227 resized to full screen.
- **J, wrong.** PNG input ends with a traceback (`PNG-FI can not handle the given uri`) and exit code 1; the download code is never reached.
- **K, as expected.** 10.0000 for a fault that scores 8.473 as `uint8`, with a log line about the range.

### Changed after the first run
Check 13 (symmetric padding), the second J fact and the `yuvj420p` with `--ffmpeg-cc` fact were added. The jobs were split over three processes. No clip, threshold or planned check changed, and every score common to both runs was identical.

Inspected `output/contact.png`. CRF 8 and 18 look like the master, 38 smears the title and texture, 48 breaks into blocks. The chroma steps turn the frame blue, the ramp steps show bands, the patch is darker or lighter than the sky, and the wrongly tagged frame has a darker red block and lighter green disc.

### Cost and licences
- `download.pytorch.org` was refused, and PyPI's Linux wheel requires CUDA packages (1.6 GB of downloads for torch and five of them, before the CUDA toolkit), so PyTorch comes from conda-forge as in `silero-speech-spans`. The environment is 1.2 GB.
- Two runs took 3 min 41 s and 1 min 36 s, with 2 min 34 s and 2 min 0 s of processor time, on four cores with a load above 10. That is over the one-minute aim; an idle machine was not available. The authors' clips take about ten minutes more, once. One thread per process was faster than two or four on the busy machine.
- cvvdp, einops, ImageIO and PyEXR are MIT or BSD, ffmpeg-python Apache-2.0, PyTorch BSD-3-Clause and others. The conda environment also holds GMP, MPFR, MPC and gmpy2 (LGPL) and readline (GPL-3.0).

**Does not establish:** that the scores match viewers, a pass mark, or behaviour on real footage, HLG, a GPU or macOS. Revisit at 0.5.9: its changelog says errors will exit 1 and chroma will be placed by its sample location, which will move scores.
