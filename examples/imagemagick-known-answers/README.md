# ImageMagick measurement operations against exact answers

Status: planned 2026-12-30; not run.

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

Not run yet.
