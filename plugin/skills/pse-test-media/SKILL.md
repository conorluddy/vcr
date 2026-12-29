---
name: pse-test-media
description: Generate known-answer flash clips (luminance, red, count, area) from the Trace R&D Center scripts to test a flash checker. Load when a photosensitivity checker needs pass and fail fixtures; not for screening a real render.
---

# pse-test-media

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

**Warning: the clips flash by design.** Keep them in ignored output. Never play, preview, embed or commit them; show separated stills only.

## Use cases and limits
- Makes 1080p clips that sit just over or under one limit, to test a checker for `A11Y-FLASH-GENERAL` and `A11Y-FLASH-RED`. To screen a render, use `iris-pse-detection`.
- **Trust the case name, not the labels.** CSV and JSON verdicts disagree in 13 cases. JSON is wrong for `f001c006s`; CSV swaps `05m90f033_05n10f033` and `05m70f007_05n30ff007`.
- **Exit code is 0 even when no clip was made.** Check that the file exists and has 10 more frames than the CSV has rows.
- **Ramps:** patterns `l031`-`l039` and `y031`-`y039` pass only if each frame step is judged alone. A checker that adds up a ramp fails them.
- Evidence: commit below, OpenCV 5.1.0, Linux x86_64, partial. A passing checker is not thereby certified.

## Capability map
| Area | Reference | VCR |
| --- | --- | --- |
| `make_single_video.py` | [README](https://github.com/traceRERC/pse-test-media#usage) | tested |
| `make_videos.py` (whole set) | same | only its missing-slash failure |
| Single-area, red, sync, area sets | [sets](https://github.com/traceRERC/pse-test-media/tree/main/video_creation) | sampled |
| 60 fps, scene, combined, interference | same | untested |

## Install and doctor
No tags: pin the commit. `vcr doctor` does not check it.
```sh
C=5ab24fec9de3c320b19d46b82bebf8731f92bd2f
mkdir -p output/src
curl -fsSL https://codeload.github.com/traceRERC/pse-test-media/tar.gz/$C | tar xz -C output/src --strip-components=1
python3.12 -m venv output/venv
output/venv/bin/pip install opencv-python==5.1.0.95 numpy==2.5.5 pillow==13.0.0
```
BSD-3-Clause. The OpenCV wheel bundles LGPL FFmpeg and Qt.

## Smoke test
```sh
examples/pse-test-media-verdicts/run.sh | tail -1
# expect: pse-test-media-verdicts: OK
```
It prints three `KNOWN FAIL` lines first (CSV labels, JSON labels, pattern names).

## Recipe
```sh
export PATH="$PWD/output/venv/bin:$PATH"   # the scripts start "python"
cd output/src                              # they only work from here
S=video_creation/broadcast_30fps_01
python make_single_video.py $S/f001f005.json
test -s $S/videos/f001f005.avi || exit 1
```
- Names: first part `f`/`a` = area over/under. Second part `f` = over; `c` count, `l`/`y` luminance, `s` saturation, `d` colour difference = that one is under. `ff` on one of two areas = out of step.
- Match the set to the checker's area rule: `trace24` 416x416, `wcagc` 341x256, `broadcast` whole screen. IRIS 1.1.2 passes the small-area failures, and also whole-screen `f001f005`; it flags red `f001f017m`.

## Codecs
- Keep the default FFV1. `HFYU` in `.avi` and `ffmpeg -c:v libx264rgb -qp 0` were also exact.
- I420, MJPG, mp4v and 4:2:0 x264 change pixels. As flat colours, I420 changed the verdict of 85 of 442 patterns.

## Troubleshooting
- No file: unknown codec, `HFYU` in `.mp4`, unequal PNG sizes, wrong path or working directory. Without `--silent` you see a warning, but also `Video saved to ...` for a file that is not there.
- Extra flash: with two areas, a shorter CSV drops its area to the background.
- `--precedence=config` is ignored; edit the case JSON.
- `make_videos.py` needs the trailing slash on a directory.

## Official docs
- [Repository](https://github.com/traceRERC/pse-test-media), [paper](https://doi.org/10.1007/978-3-031-93848-1_7)
