---
name: colorvideovdp
description: Score how visible an encode's damage is on a named display with ColorVideoVDP (cvvdp), in JOD, for SDR or PQ HDR, colour included. Load to rank encodes or catch chroma damage; use vmaf for SDR luma ladders.
---

# ColorVideoVDP

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Rank encodes of one master on one display. 10 means no visible difference; lower is worse.
- It sees colour: a chroma-only shift with infinite luma PSNR scored 7.235.
- A score supports the review in motion (`DELIVERY-REENCODE-PREVIEW`); it does not replace it. It does not check tags (`DELIVERY-COLOR-TAGS`).
- Evidence: 0.5.8, Linux x86_64 CPU, 0.5 s synthetic clips at 320x180. No viewers, macOS, GPU or HLG.
- Slow on a CPU: minutes for 60 frames at 1280x720.

## Capability map
| Area | Reference | VCR |
| --- | --- | --- |
| `cvvdp` command | [README](https://github.com/gfxdisp/ColorVideoVDP#command-line-interface) | tested on video |
| Python | [examples](https://github.com/gfxdisp/ColorVideoVDP/tree/main/examples) | files, arrays, raw heatmap tested |
| Displays | [format](https://github.com/gfxdisp/ColorVideoVDP/blob/main/pycvvdp/vvdp_data/README.md) | SDR, PQ tested |
| Distogram, `.yuv`, EXR, `cvvdp-ml-*` | [metrics](https://github.com/gfxdisp/ColorVideoVDP/blob/main/metrics.md) | untested; ML downloads weights |

## Install and doctor
PyPI's Linux PyTorch pulls in CUDA. The fixture used conda-forge's CPU build:
```sh
micromamba create -p .cvvdp -c conda-forge python=3.13 "pytorch=2.15.0=cpu_generic*" torchvision=0.29.2 pip
.cvvdp/bin/python -m pip install cvvdp==0.5.8
```
Needs `ffmpeg` and `ffprobe`; run `vcr doctor`.

## Smoke test
```sh
cd examples/colorvideovdp-encode-score && ./run.sh
# expect: colorvideovdp-encode-score: OK
```
It also prints its `KNOWN FAIL` lines. The first run takes many minutes.

## Recipe
```sh
OMP_NUM_THREADS=1 cvvdp --test a.mp4 b.mp4 --ref master.mkv --display standard_fhd --result scores.csv
```
- **Check that the CSV has a row per file.** 0.5.8 exits 0 after an error, and a missing file stops the batch.
- **Name the display.** The default is `standard_4k`: one encode scored 8.512 there, 7.698 on the 1080p display. For PQ use `standard_hdr_pq`; on an SDR display it only warns.
- Clips are judged pixel for pixel. If viewers see it full screen, add `--full-screen-resize bilinear`.
- **Keep warnings:** `--quiet` hides them. A half-length clip scored 10.

## Troubleshooting
- **Low score, good encode:** check alignment first. One frame late scored 6.551.
- **10, but the colour is wrong:** only `bt2020nc` is read; every other matrix is treated as BT.709. A wrong BT.601 tag scored 10. Check tags with `ffprobe`.
- **10-bit full range looks damaged** (9.361): it is read as limited. 8-bit `yuvj420p` is refused; `--ffmpeg-cc` reads it and the matrix tag, but cost clean copies 0.14 to 0.20.
- **Flicker in very short clips:** the 0.25 s before the first frame is filled with that frame. Use `--temp-padding symmetric`. Flicker scored better than a steady patch of equal PSNR, so watch for it yourself.
- **HDR highlights:** changes above the display's peak score 10.
- **PNG fails** with a traceback about `PNG-FI`: FreeImage is missing. Pass video, or `uint8` arrays to `predict`; floats of 0 to 255 scored 10 on a visible fault.

## Official docs
[Repository](https://github.com/gfxdisp/ColorVideoVDP), [changelog](https://github.com/gfxdisp/ColorVideoVDP/blob/main/ChangeLog.md): 0.5.9, unreleased, fixes the exit code and chroma siting.
