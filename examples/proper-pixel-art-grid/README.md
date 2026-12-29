# proper-pixel-art grid recovery

## Intent and scope

- **Tool:** proper-pixel-art 2.0.0 (PyPI, MIT), command `ppa`, with every dependency pinned in `requirements.txt`. The `web` extra is not installed.
- **Claim:** given an enlarged, damaged picture of pixel art, `ppa` with its default settings finds the original grid and returns one pixel per original cell, in the original colours, without being told the size.
- **Truth:** the small grids authored in `check.py` before any damage: `lantern` (20x26), `scene` (48x32, large flat areas, single-pixel stars) and `critter` (18x16, transparent background). No game assets.
- **Baseline:** Pillow nearest-neighbour resize to the known true size. It is told the answer to the size question; the tool is not.
- **Settings:** the documented defaults (`dominant` colours, automatic width). `-c` is swept and reported, never chosen by looking at the answer.
- **Not covered:** real generated images, web uploads, the web interface, `--config` tuning beyond one key, other platforms, looks or taste.

## Plan, before running

`./run.sh` builds `output/venv`, runs `check.py` twice in separate processes with different hash seeds, compares them, then compares with `expected/metrics.json`.

A cell is **right** when its nearest original palette colour is the original one, and its **colour** is right when it is also within 16 RGB units. If the size is wrong, cells are scored at the best shift and the check fails anyway.

1. **Recovery, one check per kind of damage.** All three sprites must return the exact width and height, with at least 99% of cells right. Damage: whole x12; fractional x9.5 nearest; fractional x10.3 bilinear; x12 blurred by a bilinear halve and double; x12 with noise (sd 8); x12 JPEG quality 60 4:2:0; uneven cells of 9 to 14 px; x12 with 5 px and 4 px cropped off the left and top; and fractional blur, noise and JPEG together. Fails on a wrong grid or a cell sampled from its neighbour.
2. **Beats the baseline.** Over all cases, the tool has more cells right than the baseline.
3. **Colour count.** With `-c` set to the number of colours in the sprite, every original colour survives on the clean x12 image.
4. **Whole-pixel upscale.** `-s 5` equals the plain result with every pixel repeated 5x5.
5. **Transparency.** The recovered alpha mask of `critter` equals the original on every kind of damage that keeps alpha.
6. **Command line equals API**, and two processes give identical results.
7. **Animation.** A 48-frame, 24 fps authored clip (25x19 cells, x10, a held pose) through GIF and MP4 input, to GIF and MP4 output: the frame count is kept, the running time is kept within one frame, the size is exact, 99% of cells are right, and no unchanging cell changes colour.
8. **Wrong input.** Forcing `-w 9` on an x12 picture must fail check 1.

Recorded without a pass mark, because the documentation makes no promise: pictures with no grid, art that is already one pixel per cell, small cell sizes, equal-brightness colours, single-pixel details among doubled pixels, close shades, `-t` holes, partial alpha, PNG output from a clip, each frame recovered on its own.

## Observation, 2026-12-29

Linux x86_64 (`vm`), Python 3.13.18, versions as pinned. **Partial: 20 of 31 checks pass.** The failures repeat exactly and stay as `KNOWN FAIL`. All figures below are in `expected/metrics.json` unless marked otherwise.

**What passes.** Whole x12, blurred x12, JPEG x12 and cropped x12 return the exact size and every cell right for all three sprites. `-s 5` is exact blocks, the alpha mask is exact on all seven kinds of damage that keep alpha, the command equals the API, and a second process with another hash seed gives the same pixels and the same GIF and MP4 bytes.

**What fails.**

- *Grid.* Five of the nine kinds of damage give a wrong size for at least one sprite. `scene`, with its large flat sky, fails on all five; `lantern` fails on two, `critter` on one. The wrong answers are near misses (50x34 for 48x32, 19x26 for 20x26), so they look plausible, with details stretched or squeezed. No failure printed a warning.
- *Baseline.* Over all cases the tool has 19734 cells right, against 20859 for a nearest-neighbour resize that was told the size. Where the tool does find the size it has every cell right, and its colours are far cleaner: on noisy `lantern` 520 of 520 colours, against 382.
- *Colour count.* `-c 7` on `critter`, which has seven colours, keeps six: the transparent backdrop takes a palette slot. `-c 8` keeps all seven. After JPEG a small count does worse than the default: `-c 16` finds every `lantern` cell but no colour within 16 units; `-c 256` and the default get all 520.
- *Clips.* MP4 to GIF gives 36 frames from 48 (a held pose becomes one long frame) and 1930 ms from 2000 (42 ms is stored as 40). MP4 at x1 is 26x20 for a 25x19 clip and holds 504 colours. At x2 every cell is right, but unchanging cells still vary slightly, 93 colours in all; at x8 none does.

**Wrong input.** `-w 9` on the clean x12 picture gives 25x32, 64x42 and 24x20, so check 1 fails for all three sprites, as it should.

**Other settings, over four factors or seeds each** (`how_often`). Giving the nominal width does not beat the default here. `-u 4` helps fractional nearest upscales (`scene` 0 to 3 of 4) and ruins soft or noisy ones (`lantern` noise 4 to 0). Resizing to ten times the true size first helps `scene` on fractional bilinear upscales (1 to 3 of 4), not noise or uneven cells. An exploratory first run with ten seeds and factors 6 to 16 (not in the record) mostly agreed: whole factors 33 of 33, `scene` 2 of 10 on fractional nearest, 7 of 10 on noise at x12, 0 of 10 on uneven cells. It also showed `critter` to be fragile on uneven cells (1 of 10, though its recorded case passes), where the nominal width did help (6 of 10).

**Silent traps** (`traps`). All of these exit normally with no warning: a smooth gradient gives 73x56 "pixels"; clean 20x26 art gives 8x8; two colours of equal grey give 1x1; art drawn in 2x2 blocks with seven single pixels comes back at half size without them; greys three or five levels apart merge from eight to four; `-t` also clears background-coloured cells inside the drawing; alpha 160 becomes 255 and alpha 96 becomes 0. Cells under 5 px are unreliable.

`round_trip_error` (input against the result stretched back over it) does not separate right from wrong grids: 0 to 8.6 for right ones, 3.2 to 12.3 for wrong ones.

**Looked at.** `output/sheet.png` (damaged, nearest, tool, truth, for `lantern` and `scene`): wrong grids show as an oval moon, stretched stars and a squashed cabin; right ones match the truth. `output/clip-sheet.png` (input, GIF, MP4 x1, MP4 x8, PNG frames, truth): MP4 at x1 is visibly smeared, the lamp turned grey. The GIF column shows a later pose because its frame numbers skip the hold.

**Changed after the first run.** Clip checks were split into frame count, running time and picture, and GIF pictures are judged against the distinct poses, because one lumped check hid that the pictures were right. The GIF to MP4 route moved from x8 (which passed) to x2, to test the smallest upscale 4:2:0 can carry; it fails. The colour sweep uses the JPEG case, whose size is right, in place of the combined one. `how_often`, `round_trip_error` and the repeat run of clips were added. No threshold changed.

**Licences, from the installed files.** proper-pixel-art, PyYAML: MIT. Pillow: MIT-CMU. tqdm: MPL-2.0 and MIT. OpenCV: Apache-2.0, with its own LGPL FFmpeg. NumPy and SciPy: BSD, with GCC runtime libraries under GPL 3 with the runtime exception. PyAV: BSD-3-Clause, but its wheel bundles `libx264` and `libx265`, both GPL. Its libavcodec was built without `--enable-gpl` and reports "LGPL version 3 or later", and the wheel ships no licence text for any of them. MP4 output uses libx264. Treat a redistributed bundle as GPL.

**Timing.** 69 s here with the four cores shared with other jobs; about 100 s of CPU time in all.

**Does not establish:** macOS, real generated images, longer or larger clips, BT.709 video, audio (the source has no code that copies it), the web interface.
