# Denoising low-sample renders with oidnDenoise

## Intent and scope

- Tool: Intel Open Image Denoise 2.5.1, the official Linux x86_64 release (files dated 2026-08-13), sha256 pinned in `run.sh`. The `oidnDenoise` command on the CPU device only.
- Claim: a path-traced frame at 4 samples per pixel, denoised with the command, is closer to a high-sample reference than the noisy frame, and closer again with albedo and normal guides.
- Not covered: GPU devices, macOS, the C and Python APIs, `RTLightmap`, custom weights, glass, hair, depth of field, motion blur, moving shots, renderers other than Mitsuba, and big frames beyond one timing.
- Helpers: Mitsuba 3.9.1 renders, `flip-evaluator` 1.7 (NVIDIA) is a second judge, NumPy and Pillow do the rest. All pinned in `requirements.txt`.
- Licences: `doc/LICENSE.txt` is Apache-2.0. The archive also ships oneTBB, the DPC++ runtime (Apache-2.0 with LLVM exceptions) and PyTorch-derived code (BSD). The oneTBB notices list hwloc (BSD) and one workaround that mentions the GPL and the GCC runtime exception.
- Network: GitHub and PyPI on the first run only. Input: the scene is built in `render.py`.
- Cleanup: remove `output/`.

## Plan

Exploratory runs in a scratch folder came first and chose the scene and the limits. These checks were written before this fixture first ran.

The error is the root mean square difference after clipping to 0..1 and sRGB encoding, so it follows what a viewer sees. The reference is noisy too. It is rendered as two independent halves A and B of 192 samples, and the squared error is the mean of `(x - A)(x - B)`, in which the noise of the halves cancels.

| Check | Limit |
| --- | --- |
| Eight seeds, each: noisy, denoised, denoised with guides | error falls at each step, for all eight |
| The same order judged by FLIP | all eight |
| The best Gaussian blur, its width picked by looking at the reference | worse than denoised, all eight |
| Guided 4-sample frame against a raw 32-sample frame | guided is closer |
| Guides prefiltered, then `--clean_aux`, as the documentation recommends | no worse than guided, mean of eight |
| Flat field of known mean with skewed noise, `--hdr` | mean within 2%, noise down 10 times |
| PFM files | Mitsuba writes the same pixels in the same row order; Mitsuba reads the denoised file the same way |
| Rerun, and 1, 2 and 4 threads | same bytes |
| Still shot, eight seeds | frame-to-frame change falls at least 3 times per pixel |

Wrong inputs, which must lose to denoising with no guides at all: guides upside down, albedo and normal swapped, an sRGB image passed as `--hdr`. A blurred-noise input (Mitsuba's `gaussian` pixel filter) must keep most of its noise, as the documentation warns.

Then bad files: missing guide, size mismatch, NaN, infinity, alpha, big-endian, 1 x 1 pixel, no `-o`. The question is which are refused and which give a wrong picture with exit code 0.

Stop if the version is not 2.5.1.

## Observation

2026-12-29, Linux x86_64, Python 3.13, four cores shared with other work (load average 10 to 13). **Partial.** Every planned check passes; one check from the first run fails and is kept as KNOWN FAIL: a denoised still shot does not hold still. Numbers are in ignored `output/measured.json`; the ones below are means over eight seeds unless a single frame is meant.

| Frame | Error | FLIP | Error on the lettering (one frame) |
| --- | --- | --- | --- |
| 4 samples, raw | 0.0745 | 0.107 | 0.0740 |
| Best Gaussian blur | 0.0472 | | |
| 32 samples, raw | 0.0294 | | |
| Denoised, no guides | 0.0257 | 0.069 | 0.0334 |
| Denoised, albedo and normal | 0.0187 | 0.060 | 0.0213 |
| Guides denoised first, `--clean_aux` | 0.0173 | | 0.0190 |
| Noisy guides with `--clean_aux` | 0.0198 | | |

The ranges of neighbouring rows do not overlap between raw, denoised and guided.

- **Flat fields.** With `--hdr` the mean moved by at most 0.5% at levels 0.05, 0.5 and 50, and the noise fell 24 to 65 times. With `--ldr` the same kind of noise came out brighter: +2%, +11% and +70% as the noise grew. In the room, a patch of wall is 0.98 of the reference with `--hdr` and 1.02 with `--ldr`. So the 2% limit does fail when the mode is wrong.
- **`--ldr` on a linear render** also cuts everything at 1. The bulb is 9.
- **Files.** Rows run bottom to top and floats are little-endian, as Mitsuba reads and writes them. Colour and guides that are all upside down denoise as well as before.
- **Same bytes** from six runs: two plain, 1, 2 and 4 threads, and `--inplace`. One machine only (AVX-512).
- **Pixel filter.** With Mitsuba's `gaussian` filter 96% of the noise stays; with `box`, 19%. No error is printed.
- **Flicker.** On the still shot the frame-to-frame change falls 5.2 times per pixel (0.103 to 0.020, about 5 levels of 255), 1.7 times for 8-pixel blocks, and hardly at all for 32-pixel blocks (0.0028 to 0.0027). The sparkle turns into slow blotches.

| Wrong input | Error (no guides: 0.026) |
| --- | --- |
| Guides upside down | 0.0355 |
| Albedo and normal swapped | 0.0273 |
| sRGB image as `--hdr` | 0.0299 |
| Normals mapped to 0..1 | 0.0192, close to the correct 0.0187 |

**Refused, exit 1:** missing guide, guide of another size, big-endian, PF4 (RGBA), EXR, PNG output, `--hdr` with `--srgb`. **Exit 0 and wrong:** one infinite pixel ruins 69% of the picture and one pixel of 1e6 changes 19%; RGBA floats behind a `PF` header; albedo alone, which is denoised and saved as the output; images of 1 x 1 or 2 x 2 pixels, which come out dark; no `-o`, which writes nothing. One NaN pixel does little harm: two pixels change visibly. Clipping to 0..20 first cured the infinite and 1e6 pixels.

Mitsuba's albedo reaches 11 on the rough metal, outside the documented 0..1. Clipping it first changes no byte.

**Changed after the first run.** The references went from 2 x 192 samples to 2 x 96 to save time; the numbers hardly moved. The pixel-filter check now compares two seeds, not the error, because the filter also softens the picture. The LDR, tiny-image and wall-brightness measurements and the repair by clipping were added. The first `check.py` also asked whether the denoised still shot is still, to half a level. It is not: it changes by about 5 levels. That check was not in the plan above, but it was written before the first run, so it stays as KNOWN FAIL (`still_shot_holds_still`).

**Speed.** One 1920 x 1080 frame with guides took 2.8 to 5.7 s to filter on the busy machine.

**Inspection** of `output/sheet.png`: raw frames are speckled. Without guides the walls are clean, but the small lettering and thin red lines are smeared into streaks. With guides the lettering and floor tiles are close to the reference. Upside-down guides print ghosts of the balls on the wall. The gaussian-filter pair looks the same before and after. The infinite pixel is a white cloud over the middle of the frame.
