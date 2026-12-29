# ffmpeg-quality-metrics: the worst frames of an encode, in one pass

Status: partial, 2026-12-29, Linux x86_64. The plan below was written before the first run.

## Intent and scope

- Tool: `ffmpeg-quality-metrics` 3.14.2 (PyPI, 2026-12-16, MIT), a Python CLI that builds one FFmpeg command and merges the logs.
- Claim: one run on an encode and its master gives PSNR, SSIM and VMAF for every frame in one JSON, the numbers are right, and sorting them puts the damaged frames first.
- Not covered: whether any score matches what people see, other VMAF models, VIF, MSAD, CUDA, the GUI, variable frame rate, HDR, interlaced video, audio, macOS.
- FFmpeg: the tool needs 7.1 or later with libvmaf. `run.sh` downloads a pinned static build into `output/` (BtbN FFmpeg-Builds, `n8.1.3-1018-g945159fc5b`, GPL v3 build; used here, not redistributed) and checks its sha256. The judge for VMAF is Netflix's own `vmaf` 3.0.0 binary (BSD-2-Clause-Patent), also pinned; the 3.1.0 and 3.2.0 releases attach only an ARM one. Linux x86_64 only.
- Network: first run only (PyPI, github.com). Everything is written to `output/`.

## Plan, before running

Master (`clips.py`, numpy): 640x360, 24 fps, 72 frames, yuv420p. Frames 0 to 3 are black, as an opening usually is; then a panning texture with moving blocks. It is encoded with x264 at CRF 20 on one thread and decoded. Six decoded frames are then damaged, and the result is stored losslessly (x264 `-qp 0`), so the damage is exact:

| frame (from 0) | damage |
| --- | --- |
| 12, 24, 36 | every luma sample moved by exactly 4, 8 or 16, random sign |
| 45 | blurred |
| 54 | a grey rectangle over 1/16 of the picture |
| 63 | the picture from 3 frames earlier |

Checks (gates; one that fails stays as KNOWN FAIL):

1. `frames`: `psnr`, `ssim` and `vmaf` each hold 72 entries numbered 1 to 72.
2. `psnr`: Y, U, V and average equal values computed here from the decoded frames, within 0.006 dB (FFmpeg logs two decimals); infinite exactly where the frames are equal.
3. `ssim`: equals the FFmpeg definition computed here, within 0.0006 (the tool rounds to three decimals). Definition: 8x8 uniform windows every 4 samples, per plane, planes averaged by area. FFmpeg's C1 is 64 times smaller than the textbook value; scikit-image's SSIM is recorded beside it.
4. `vmaf`: every frame within 0.01 of the `vmaf` 3.0.0 CLI on the same decoded frames, model vmaf_v0.6.1.
5. `known-damage`: in frames 12, 24 and 36 the tool's `mse_y` minus that of the undamaged encode is 16, 64 and 256 within 5 %.
6. `ranking`: the six lowest frames by PSNR, by SSIM and by VMAF are the six damaged ones, for each metric; and 12, 24, 36 come in that order of quality.
7. `global`: average, median, population standard deviation, minimum and maximum equal those recomputed from the per-frame values.
8. `repeat`: a second run gives the same JSON.
9. `strict-json`: a strict parser (no NaN or Infinity) reads the JSON, although some frames are equal.
10. `identical-global`: for a clip against itself, the global PSNR is not lower than for the damaged clip.

From reading the source, 9 and 10 are likely to fail: `json.dumps` writes `Infinity`, and non-finite values are dropped from the averages.

Wrong inputs given to the judge on purpose: the tool's values for the undamaged encode in place of the damaged one (must fail 2, 3, 4 and 6), and for a clip one frame late (must fail 2 to 4).

Probes: recorded facts, not gates. For each, does the tool warn, what does it exit with, and what does it report?
one frame late with equal length; one frame late and `--dist-delay` to undo it; one frame missing at the end, in MP4 and MKV; half the frame rate; wrong frame-rate tag, with and without `-r`; half size; full range; 10-bit; swapped arguments; a file name containing "12 fps"; `--vmaf-subsample`; an FFmpeg without libvmaf; an FFmpeg older than 7.1; a damaged (cut short) file.

Stop: if the FFmpeg build has no libvmaf, report blocked. Tolerances do not move.

## Observation, 2026-12-29

Ran on `vm` (Linux x86_64, 4 cores, Python 3.13.18): ffmpeg-quality-metrics 3.14.2, FFmpeg n8.1.3-1018-g945159fc5b, vmaf CLI 3.0.0, NumPy 2.5.5, scikit-image 0.26.0. `./run.sh --record`, then `./run.sh` printed OK. About 40 s of CPU time; 94 s by the clock with a load of 20 from other jobs.

**Partial**: nine checks hold (`ranking` counts as three, one per metric), three fail.

| check | observed |
| --- | --- |
| frames | 72 entries per metric, numbered 1 to 72 |
| psnr | largest difference 0.0050 dB, all of it FFmpeg's two decimals; infinite on frames 0 to 3 |
| ssim | largest difference 0.0005, the tool's rounding |
| vmaf | largest difference 0.0007 |
| known-damage | `mse_y` up by 16.02, 63.92 and 256.01 (expected 16, 64, 256) |
| ranking, PSNR | worst first 63, 36, 45, 24, 54, 12: the six damaged frames |
| ranking, SSIM | 63, 36, 45, 24, 12, 54: the six damaged frames; scikit-image's Gaussian SSIM gives the same order |
| ranking, VMAF | **KNOWN FAIL**: 45, 63, 36, 24, 54, 0. Frame 12 scores 100, and the four black frames, which are exact, score 97.428 |
| global | equal to the recomputed values once infinite frames are left out, as the tool does |
| repeat | same JSON |
| strict-json | **KNOWN FAIL**: `"psnr_avg": Infinity` on each black frame. Python's `json` reads it; Node's `JSON.parse` throws; jq 1.7 turns it into 1.797e308 |
| identical-global | **KNOWN FAIL**: a clip against itself reports a global PSNR of 0.0, the damaged clip 42.809 |

Wrong inputs: the undamaged encode's values and those of the clip one frame late each failed PSNR, SSIM, VMAF and all three rankings.

The metrics disagree about what is worst: the blurred frame has VMAF 0 and PSNR 27.76; the repeated older picture has VMAF 16.3 and PSNR 22.00. 63 of 72 frames have VMAF 100, so VMAF alone cannot order them. Global PSNR is the mean of the per-frame decibels over the 68 finite frames (42.809), though the summary says "over 72 frames"; PSNR of the mean error is 37.03.

### Probes

All exit 0 unless stated. "Silent" means no warning.

| input | result |
| --- | --- |
| one frame late, same length | silent; averages PSNR 22.47, VMAF 20.8 instead of 42.81 and 96.9 |
| the same with `--dist-delay 0.0417` | right again, but 70 frames, not the 71 available, and numbering starts at the first compared frame; 0.02 (under half a frame) does nothing, silently |
| last frame missing | MP4 warns; MKV silent. 71 entries |
| first frame missing, MKV | silent; PSNR 22.19 |
| file cut in half, MKV | silent; 37 frames compared, no sign that 35 are missing |
| 12 fps against 24 | warns; pairs by time, 36 entries numbered by the encode's frames, so n=19 is master frame 36. With `-r 24` it pairs by position: PSNR 18.94 |
| 24 fps frames tagged 25 | warns; PSNR 22.39. With `-r 24`: right, no warning |
| half size | warns; PSNR 37.54, VMAF average 99.857, the same as for the master against itself. The JSON does not record the scaling |
| full range, tagged so | converted; equal to the master |
| full range, tagged limited | silent; PSNR 35.07, SSIM 0.955, VMAF average still 99.857 |
| 10-bit copy of an 8-bit master | silent; compared at 8 bits, equal |
| arguments swapped | silent; PSNR and SSIM the same, VMAF average 98.118 instead of 96.858 |
| master named `master 12 fps.mp4` | silent and wrong: the rate is read from the file name, PSNR 18.88. The 3.14.3 source changes this line; not run |
| `--vmaf-subsample 3` | 24 VMAF entries numbered 1, 4, 7...; join on `n`, not on position |
| FFmpeg without libvmaf (a wrapper that hides it) | exit 1, "does not have the filter 'libvmaf'", no JSON |
| system FFmpeg 6.1.1, PSNR and SSIM only | exit 1 with a traceback about `scale=rw:rh`; nothing names the version (output/system-ffmpeg.txt, not compared) |

Looked at `output/contact-sheet.png`: master, judged clip and difference for the black frame 0, the plain frame 5 and the six damaged ones, with a plot under them. The damage is where it should be: rising noise in 12, 24 and 36, a soft picture in 45, a grey block in 54, the striped square out of place in 63. The plot dips at those six frames; VMAF does not dip at 12.

By hand, outside the fixture: `ffprobe -count_frames` gave 37 for the cut MKV and 71 for the MKV with a missing frame, so counting first catches both.

Changes after planning: the vmaf CLI is 3.0.0, not 3.2.0, because the later releases attach only an ARM binary (changed before the first run of the tool). Two exploratory passes with the same checks in mind came before the recorded one; after them the lossless clips moved to a faster preset and the 10-bit copy to FFV1, for time only. No tolerance, damage or check changed.

Licences read: the tool MIT, its bundled VMAF models and the vmaf CLI BSD-2-Clause-Patent, ffmpeg-progress-yield MIT, tqdm MPL-2.0 and MIT, the FFmpeg build GPL v3 (its LICENSE.txt). NumPy, SciPy, Pillow and scikit-image belong to the judge, not the tool. Newer releases (3.14.3 of 2026-12-20 up to 3.15.5 of 2026-12-28) were not run; 3.14.4 and 3.15.0 still have the lines behind the two JSON failures. `ffmpeg-progress-yield` is held at 1.1.4 because 1.1.5 to 1.1.8 are under a week old.
