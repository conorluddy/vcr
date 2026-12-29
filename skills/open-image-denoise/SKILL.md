---
name: open-image-denoise
description: Denoise low-sample path-traced frames with Intel's oidnDenoise command (PFM in and out, albedo and normal guides). Load once OIDN is chosen; the wrong pixel filter, mode or one infinite pixel fails without an error.
---

# Open Image Denoise

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Finish a path-traced still from few samples. In the fixture, 4 samples plus guides beat 32 raw samples (error 0.0187 against 0.0294).
- Partial evidence: 2.5.1, Linux x86_64, CPU, Mitsuba frames. Stills pass; a still shot does not hold still. Glass, hair and motion blur are untested.
- Not for photos or compression noise: `g-mic`. Blender has this denoiser built in: `blender-background`.
- Sequences still flicker: see below.

## Capability map
| Area ([docs](https://github.com/RenderKit/oidn/blob/v2.5.1/README.md)) | VCR |
| --- | --- |
| `--hdr`, `--ldr`, `--alb`, `--nrm`, `--clean_aux`, `--threads` | tested |
| `RTLightmap`, `--quality`, `--maxmem`, custom weights, C/C++ API, GPU devices | untested |

## Install and doctor
```sh
N=oidn-2.5.1.x86_64.linux
curl -fLO https://github.com/RenderKit/oidn/releases/download/v2.5.1/$N.tar.gz
echo "743c3e2aff8c220d5d70fe6cb970fb3d36f2702d2693c61d1d148e404cf37cd6  $N.tar.gz" | sha256sum -c && tar xzf $N.tar.gz
$N/bin/oidnDenoise --ld   # lists devices; -h exits 1
```
macOS (untested): `brew install open-image-denoise`. `vcr doctor` does not check it.

## Smoke test
```sh
cd examples/oidn-denoise-render && ./run.sh
# expect: KNOWN FAIL: still_shot_holds_still
# expect: OK: oidn-denoise-render
```

## Silent mistakes (exit 0)
| Input | Result |
| --- | --- |
| Mitsuba `gaussian` pixel filter | 96% of the noise stays; `box` leaves 19% |
| One infinite pixel | 69% of the picture ruined |
| One pixel of 1e6 | 19% changed |
| Linear render as `--ldr` | highlights cut at 1; noisy flat areas up to 70% too bright |
| sRGB image as `--hdr` | worse than using no guides |
| Guides upside down or swapped | worse than no guides; ghosts |
| `--alb` without `--hdr` | the denoised albedo is saved |
| RGBA floats with a `PF` header | garbage |
| No `-o` | nothing is written |

A missing guide, a guide of another size, big-endian, EXR and PNG are refused.

## Recipe
Render with a box filter (Mitsuba film: `"rfilter": {"type": "box"}`) and write linear colour, albedo and normals (-1..1) as little-endian PFM, bottom row first. Mitsuba's `mi.Bitmap(x).write("c.pfm")` does that.

```python
import numpy as np
def write_pfm(path, x):                       # height x width x 3, no alpha
    x = np.clip(np.nan_to_num(x), -1, 20)     # 20: just above your brightest light
    with open(path, "wb") as f:
        f.write(f"PF\n{x.shape[1]} {x.shape[0]}\n-1\n".encode())
        f.write(x[::-1].astype("<f4").tobytes())
```
```sh
oidnDenoise -d cpu --alb a.pfm -o a2.pfm      # clean the guides first
oidnDenoise -d cpu --nrm n.pfm -o n2.pfm
oidnDenoise -d cpu --hdr c.pfm --alb a2.pfm --nrm n2.pfm --clean_aux -o out.pfm
```
- Skip the first two commands for previews, and drop `--clean_aux`: with noisy guides it was worse (0.0198 against 0.0187).
- Without guides, small lettering smears into streaks.
- Tone-map after denoising. Carry alpha separately (untested).

## Sequences
Each frame is denoised alone. On a still shot with a new seed per frame, change per pixel fell from 0.103 to 0.020, but 32-pixel blotches stayed. Look at it moving (LIGHT-DENOISE-TEMPORAL, LIGHT-SEED-FIXED). More samples per frame is the likely fix; untested.

Reruns and 1, 2 or 4 threads gave the same bytes on one machine.

## Troubleshooting
- Output still noisy: pixel filter.
- White cloud: an infinite or huge pixel; clip first.
- `image size mismatch`: guides must match the frame.

## Official docs
- [README 2.5.1](https://github.com/RenderKit/oidn/blob/v2.5.1/README.md), [changelog](https://github.com/RenderKit/oidn/blob/v2.5.1/CHANGELOG.md)
