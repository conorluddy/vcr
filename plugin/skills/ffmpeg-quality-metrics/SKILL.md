---
name: ffmpeg-quality-metrics
description: Find the worst frames of an encode against its master, with PSNR, SSIM and VMAF per frame in one JSON. Load when a delivery or re-encode check needs to know which frames to look at; not for one pooled score or a CRF search.
---

# ffmpeg-quality-metrics

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

Evidence: 3.14.2, FFmpeg 8.1.3, one 72-frame 640x360 clip, Linux x86_64. Partial. macOS untested.

## Use cases and limits
- Names frames for a person to look at, for `DELIVERY-REENCODE-PREVIEW`. Softness: `DELIVERY-SOFTNESS`.
- One pooled score: `vmaf`. CRF for a target: `ab-av1`. Stills: `dssim`.

**It exits 0 on inputs that do not match.** No warning at all for:
- a clip one frame late with the same length (PSNR 22.47 instead of 42.81);
- an MKV cut in half: 37 of 72 frames compared; one frame missing from an MKV;
- swapped arguments (only VMAF changes), or full-range video tagged limited;
- a file name containing "12 fps": 3.14.2 takes the rate from it. Keep "fps" out of names.

So count frames with `ffprobe -count_frames` on both files first, and check the JSON has that many.

## Capability map
- Tested: `-m psnr ssim vmaf`, JSON, `-r`, `--dist-delay`, `--vmaf-subsample`, bicubic scaling.
- Untested: `vif`, `msad`, CSV, `--vmaf-10bit`, v1 and 4K models, `--start-offset`, `--num-frames`, `--gui`, CUDA, the Python API ([README](https://github.com/slhck/ffmpeg-quality-metrics)).

## Install and doctor
```text
python3 -m venv .venv && .venv/bin/pip install ffmpeg-quality-metrics==3.14.2
ffmpeg -hide_banner -filters | grep libvmaf
vcr doctor
```
FFmpeg must be 7.1 or later with libvmaf; 6.1.1 fails with a traceback. Otherwise pass `--ffmpeg-path`, with `ffprobe` beside it. The fixture pins a static build (GPL v3).

## Smoke test
```text
vcr example create ffmpeg-quality-metrics-worst-frames && (cd examples/ffmpeg-quality-metrics-worst-frames && ./run.sh)
# expect: KNOWN FAIL: ranking-vmaf
# expect: KNOWN FAIL: strict-json
# expect: KNOWN FAIL: identical-global
# expect: ffmpeg-quality-metrics-worst-frames: OK
```

## Find the worst frames
Encode first, master second, files before `-m` (it swallows what follows):
```text
ffmpeg-quality-metrics encode.mp4 master.mp4 -m psnr ssim vmaf -o scores.json
```
```python
import json
d = json.load(open("scores.json"))
for metric, key in (("psnr", "psnr_avg"), ("ssim", "ssim_avg"), ("vmaf", "vmaf")):
    print(metric, [f["n"] - 1 for f in sorted(d[metric], key=lambda f: f[key])[:6]])
```
- `n` starts at 1. Join metrics on `n`, not position: `--vmaf-subsample 3` gives 1, 4, 7.
- Rank by all three. PSNR and SSIM found all six damaged frames; VMAF gave light noise 100 and put exact black frames (97.428) below it.
- Values matched NumPy and the `vmaf` CLI to rounding. PSNR has two decimals, SSIM three.

## Read the numbers
- Frames equal to the master have PSNR `Infinity`, which is not valid JSON: `JSON.parse` throws. Python reads it.
- Global statistics leave those frames out. Identical clips report global PSNR **0.0**, not infinity; check SSIM is 1.0.
- An average hides damage: VMAF averaged 96.858 with one frame at 0. Use `min`.

## Mismatched clips
- Rate tag wrong, same frames: `-r 24` fixes it. Really half the rate: do not use `-r`; `n` then counts the encode's frames.
- Encode starts one frame in: `--dist-delay 0.0417` (24 fps) fixes it, but the last pair is lost and `n` restarts. Under half a frame does nothing.
- Other size: scaled to the master with a warning, not recorded in the JSON. VMAF did not notice half size; PSNR did.

## Troubleshooting
- `does not have the filter 'libvmaf'`, exit 1: wrong FFmpeg build.
- Everything low: offset, rate or file name, above.

## Official docs
https://github.com/slhck/ffmpeg-quality-metrics · https://ffmpeg.org/ffmpeg-filters.html#libvmaf
