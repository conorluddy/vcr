---
name: nvidia-flip
description: Compare a rendered frame with a reference using NVIDIA FLIP (Python flip-evaluator) and get a perceptual error map and score. Load for render regression where noise or dither makes exact pixel diffs useless; use odiff for exact pixels.
---

# NVIDIA FLIP

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Gate a re-render against an approved frame when most pixels differ harmlessly. Exact pixels: `odiff`. One structural score: `dssim`.
- A score is not proof that a person would or would not notice. Open the map and the frame (`IMAGE-FULL-INSPECTION`).
- Evidence: 1.7 on Linux x86_64, one synthetic 640x360 frame. No human viewers, photographs, video or macOS.

## Capability map
| Area | Reference | VCR |
| --- | --- | --- |
| Python `evaluate`, `load` | [Python README](https://github.com/NVlabs/flip/blob/main/src/python/README.md) | LDR tested; HDR side check only |
| `flip` command | same, or `flip -h` | PNG pair, `--no-magma` tested; EXR, CSV, histograms untested |
| C++ and CUDA | [C++ README](https://github.com/NVlabs/flip/blob/main/src/cpp/README.md) | untested |

## Install and doctor
```sh
python3.12 -m venv .venv && .venv/bin/pip install flip-evaluator==1.7 numpy==2.5.5 pillow==13.0.0
.venv/bin/flip -h
```
Run `vcr doctor` for the machine itself.

## Smoke test
```sh
cd examples/flip-render-regression && ./run.sh
# expect: flip-render-regression: OK
```
The first run builds a venv and downloads NVIDIA's test images.

## Recipe: gate a frame
```python
import flip_evaluator as flip, numpy as np
from PIL import Image

def load(path):  # RGB, float32, 0 to 1
    return np.asarray(Image.open(path).convert("RGB"), np.float32) / 255

error, _, used = flip.evaluate(load("approved.png"), load("new.png"), "LDR",
                               applyMagma=False, parameters={"ppd": 67.0})
peak, mean = float(error.max()), float(error.mean(dtype=np.float64))
```
- **Gate on the maximum.** By mean, a missing 16 px disc (0.00149) ranked below harmless noise (0.02237), and its 99th percentile was 0. By maximum: 0.989 against 0.086.
- Set the limit from your own noise: compare two acceptable renders first. The fixture's 0.15 is not a general value; a 5-level colour change peaked at 0.0996 and passed it.
- Record `used["ppd"]` with every score. The same change peaked at 0.121, 0.040 and 0.027 at 33.5, 67 and 134 ppd.
- `applyMagma=True` (the default) returns a colour picture, not scores.
- LDR order does not matter. HDR takes its exposures from the reference, so order does; pin `startExposure`, `stopExposure` and `numExposures` to compare runs.

## Command line
`flip -r reference.png -t test.png` writes `flip.reference.test.67ppd.ldr.png`. It exits 0 when the frames differ, so gate in Python.

## Troubleshooting
- **Score 0 for an obvious change:** the arrays were 0 to 255. FLIP clips them to 1 without a warning. Keep a known-bad frame in the gate to catch this.
- **Error in the wrong place:** RGBA arrays are misread silently. Convert to RGB.
- **Absurd ppd:** Python's `vc` is distance, width in pixels, width in metres; the command line takes metres before pixels.
- **Setting had no effect:** a misspelt key prints a message and the default is used.
- **Mean looks low:** 1.7 sums it in 32-bit floats, 4.0% low on a 3840x2160 test. Average the map yourself, as above. [Fixed upstream](https://github.com/NVlabs/flip/pull/45) after 1.7.

## Official docs
- [Repository](https://github.com/NVlabs/flip), [version list](https://github.com/NVlabs/flip/blob/main/misc/versionList.md)
