# ImageMagick measurement operations against exact answers

Status: partial, 2026-12-30: 14 of 16 predeclared checks hold. Two fail and are kept as `KNOWN FAIL`, because they show what `compare` really reports on this build: `AE` is not a count of differing pixels, and `PSNR` of identical images is 120, not infinity. Three runs reproduce `expected/result.json`.

## Intent and scope

- Tool ID and version/build: `imagemagick` 7.1.2-36 Q16-HDRI (Homebrew, `magick` on PATH).
- VCR job and exact claim being tested: ImageMagick is the measuring instrument in 64 VCR fixtures: frame size, alpha range, covered area from mean alpha, trim bounds, pixel probes, `compare`, contact sheets. Its record's two evidence entries only show `magick` drawing frames that FFmpeg then muxed, and the newer one ran ImageMagick 6 on Linux; its own scope says "alpha stats and identify in other examples are claimed, not cited". The claim here: on the installed ImageMagick 7, each of those operations returns the exact answer for an input whose answer is known from geometry.
- Explicit exclusions: antialiased or curved shapes (covered by the fixtures that use them, against their own geometry); SSIM and other perceptual metrics; colour management and profiles; formats other than PNG; fonts and `annotate`; ImageMagick 6 and `convert`; other platforms; speed and memory; `policy.xml`.
- Tool documentation and licence sources: the record's (ImageMagick licence); not re-read for this plan. No assets: every image is drawn by `run.sh`.
- Environment: macOS arm64 (Darwin 25.6.0), Apple M3 MacBook Pro; Python 3.12.2 to compare numbers.
- Input: a 200×100 transparent canvas with an opaque `#ff0000` rectangle from (50,25) to (149,74) inclusive: 100×50 = 5,000 of 20,000 pixels, with edges on pixel boundaries so nothing is antialiased. A second copy with one more row (to y = 75) differs in exactly 100 pixels. Both written with `-define png:exclude-chunks=date,time`.
- Dependencies, installation plan, permissions, network and expected side effects: none. Writes stay in ignored `output/`.

## Plan, before running

- Commands: `./run.sh --record`, then `./run.sh`.
- Predeclared checks (fixed before any run; each a named boolean in `result.json`):
  - `identify_reads_200x100`
  - `alpha_range_is_0_to_1`
  - `alpha_mean_is_exactly_a_quarter`: `%[fx:mean]` of the extracted alpha is 0.25.
  - `covered_area_is_exactly_5000_px`: `%[fx:mean*w*h]` is 5000.
  - `trim_bounds_are_50_25_100x50`: `-trim` with `%X %Y %w %h`.
  - `two_unique_colours`: `%k`.
  - `inside_pixel_is_opaque_red`, `outside_pixel_alpha_is_0`.
  - `compare_ae_identical_is_0`, `compare_ae_counts_the_100_changed_pixels`.
  - `compare_psnr_identical_is_infinite`: printed as `inf` (or `0`, which some ImageMagick 7 builds print for identical images; the observed form is recorded).
  - `resize_50pct_gives_100x50`, `resize_keeps_a_quarter_covered_within_1pct`: 1,250 px ± 12.5.
  - `append_gives_400x100`, `montage_3x2_of_100x50_gives_300x100`.
  - `png_without_date_chunks_is_byte_stable`: two drawings of the same card have the same SHA-256.
- Expected artifacts: `output/*.png`, `output/measures.txt`, `output/result.json`; `expected/result.json` after `--record`.
- Expected failure modes and stop conditions: a format string printing a different form than assumed (a sign, a unit, a colour name); `compare` exit status 1 for differing images (handled); HDRI rounding in `mean`. A false check is kept as `KNOWN FAIL` and the result is partial. The answers are geometry and are not changed after a run; a parsing error in `run.sh` may be corrected and is then stated.
- Reproduction: as above; inspect `output/card.png` and `output/sheet.png`.

## Observation, after running

Executed 2026-12-30 on `MAC-218F58.station` (Apple M3 MacBook Pro, macOS arm64, Darwin 25.6.0; the machine earlier entries call `Conors-MacBook-Pro-2.local`). ImageMagick 7.1.2-36 Q16-HDRI; Python 3.12.2. The plan above was committed (`b6d2af36`) before `run.sh` was run. `./run.sh --record`, then `./run.sh` twice: each reproduced the record and printed the same two `KNOWN FAIL` lines, then `imagemagick-known-answers: OK`.

### What holds (14)

Exact, as predicted from the geometry: size 200×100; alpha range 0 to 1; mean alpha 0.25; covered area 5000 px; trim bounds `+50 +25 100 50`; 2 unique colours; inside pixel `srgba(255,0,0,1)`; outside alpha 0; `AE` of identical images 0; resize to 100×50 with 1250.27 px covered (limit ±12.5); append 400×100; 3×2 montage 300×100; two drawings without date chunks byte-identical.

So the operations other fixtures lean on most (frame size, alpha range, covered area from mean alpha, trim bounds, pixel probes, contact-sheet geometry) are exact on this build.

### What fails (2), and why it is kept

- `compare_ae_counts_the_100_changed_pixels`: the two cards differ in exactly 100 pixels (covered area 5000 against 5100; trim height 50 against 51). `magick compare -metric AE` printed `50 (0.0025)`.
- `compare_psnr_identical_is_infinite`: identical images printed `120 (1)`.

Neither is a parsing slip in `run.sh`, so neither was corrected. Diagnosis, made in a scratch directory after the run:

| Pair, 100 pixels changed | Channels that change | `AE` printed |
| --- | --- | --- |
| RGB black → red | 1 of 3 | 33.3333 |
| RGB black → magenta | 2 of 3 | 66.6667 |
| RGB black → white | 3 of 3 | 100 |
| RGBA clear → opaque red | 2 of 4 | 50 |
| RGBA clear → opaque white | 4 of 4 | 100 |

On ImageMagick 7.1.2-36, `AE` is the number of differing samples averaged over the image's channels. It equals the number of differing pixels only when every channel changes. Zero still means identical. `PSNR` is capped at 120 for identical images.

Two of those rows, and two recipes that do count pixels, were added to `run.sh` after the first run as **recorded measures, not checks**; they are in `result.json` under names starting `recorded_`:

- `recorded_pixel_count_by_difference_threshold`: `magick a.png b.png -compose difference -composite -alpha off -threshold 0 -format '%[fx:mean*w*h]' info:` printed 100.
- `recorded_alpha_only_ae`: `AE` on the extracted alpha channels printed 100 (one channel, so the count is exact).

### Result

**Partial.** 14 of 16; the failed checks are named above and kept. No picture needs inspecting beyond `output/card.png` (a red rectangle on transparency) and `output/sheet.png` (six of them, 3×2), both as drawn.

What this establishes: on ImageMagick 7.1.2-36, macOS arm64, the listed identify, alpha, trim, probe, resize, append and montage operations return exact answers for hard-edged input, and PNG output without date chunks is byte-stable.

What it does not establish: antialiased input; perceptual metrics; ImageMagick 6; whether `AE` behaved differently in earlier 7.x builds (not tested, so no claim about when this changed).

Follow-up: five other fixtures read `AE` as a pixel difference (`bvh-mocap-playback`, `mannequin-js-pose-capture`, `pixijs-filters-pixelate`, `real-esrgan-upscale`, `three-vrm-capture`). Their zero and greater-than comparisons are still meaningful as "differs" and "differs more", but the numbers are not pixel counts and their labels say they are. They were not changed here.
