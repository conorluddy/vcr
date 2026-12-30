#!/usr/bin/env bash
# Known-answer tests for the ImageMagick operations other VCR fixtures use as their measuring instrument:
# identify, alpha statistics, covered area, trim bounds, pixel probes, colour count, compare (AE, PSNR), resize,
# append, montage and byte-stable PNG output. Every input is drawn here from geometry with an exact answer.
# A false predeclared check is printed as KNOWN FAIL; the run passes only while it reproduces expected/result.json.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
rm -f output/*.png output/*.json output/*.txt

draw() { magick -size 200x100 xc:none -fill '#ff0000' -draw "rectangle $1" -define png:exclude-chunks=date,time "$2"; }
# A 100x50 opaque red rectangle on a transparent 200x100 canvas: exactly a quarter of the pixels.
draw "50,25 149,74" output/card.png
draw "50,25 149,74" output/card-again.png
# The same with one more row of 100 pixels.
draw "50,25 149,75" output/card-plus-row.png
magick output/card.png -resize 50% output/card-half.png
magick output/card.png output/card.png +append output/card-pair.png
magick montage output/card-half.png output/card-half.png output/card-half.png output/card-half.png output/card-half.png output/card-half.png -tile 3x2 -geometry +0+0 -background none output/sheet.png

# Opaque truecolour pairs for the recorded AE measures: 100 pixels changed in one channel, and in all three.
magick -size 20x10 xc:black PNG24:output/rgb-black.png
magick -size 20x10 xc:black -fill red -draw "rectangle 0,0 9,9" PNG24:output/rgb-red.png
magick -size 20x10 xc:black -fill white -draw "rectangle 0,0 9,9" PNG24:output/rgb-white.png

metric() { magick compare -metric "$1" "$2" "$3" null: 2>&1 || true; }
{
  echo "version=$(magick -version | head -1 | awk '{print $3}')"
  echo "size=$(magick identify -format '%w %h' output/card.png)"
  echo "alpha_range=$(magick output/card.png -alpha extract -format '%[fx:minima] %[fx:maxima]' info:)"
  echo "alpha_mean=$(magick output/card.png -alpha extract -format '%[fx:mean]' info:)"
  echo "covered_px=$(magick output/card.png -alpha extract -format '%[fx:mean*w*h]' info:)"
  echo "trim=$(magick output/card.png -alpha extract -trim -format '%X %Y %w %h' info:)"
  echo "unique_colours=$(magick identify -format '%k' output/card.png)"
  echo "inside_pixel=$(magick output/card.png -format '%[pixel:p{60,30}]' info:)"
  echo "outside_alpha=$(magick output/card.png -format '%[fx:p{0,0}.a]' info:)"
  echo "ae_same=$(metric AE output/card.png output/card-again.png)"
  echo "ae_plus_row=$(metric AE output/card.png output/card-plus-row.png)"
  echo "psnr_same=$(metric PSNR output/card.png output/card-again.png)"
  echo "half_size=$(magick identify -format '%w %h' output/card-half.png)"
  echo "half_covered_px=$(magick output/card-half.png -alpha extract -format '%[fx:mean*w*h]' info:)"
  echo "pair_size=$(magick identify -format '%w %h' output/card-pair.png)"
  echo "sheet_size=$(magick identify -format '%w %h' output/sheet.png)"
  # Recorded, not checks (added after the first run, see README): what AE does count, and a recipe that counts pixels.
  echo "recorded_ae_rgb_100px_one_of_three_channels=$(metric AE output/rgb-black.png output/rgb-red.png)"
  echo "recorded_ae_rgb_100px_three_of_three_channels=$(metric AE output/rgb-black.png output/rgb-white.png)"
  echo "recorded_pixel_count_by_difference_threshold=$(magick output/card.png output/card-plus-row.png -compose difference -composite -alpha off -threshold 0 -format '%[fx:mean*w*h]' info:)"
  echo "recorded_alpha_only_ae=$(magick compare -metric AE \( output/card.png -alpha extract \) \( output/card-plus-row.png -alpha extract \) null: 2>&1 || true)"
  echo "sha_card=$(shasum -a 256 output/card.png | awk '{print $1}')"
  echo "sha_card_again=$(shasum -a 256 output/card-again.png | awk '{print $1}')"
} > output/measures.txt

python3 - <<'PY'
import json
measures = dict(line.rstrip("\n").split("=", 1) for line in open("output/measures.txt"))
first_number = lambda text: float(text.split()[0])
checks = {
    "identify_reads_200x100": measures["size"] == "200 100",
    "alpha_range_is_0_to_1": measures["alpha_range"] == "0 1",
    "alpha_mean_is_exactly_a_quarter": float(measures["alpha_mean"]) == 0.25,
    "covered_area_is_exactly_5000_px": float(measures["covered_px"]) == 5000,
    "trim_bounds_are_50_25_100x50": [float(part) for part in measures["trim"].split()] == [50, 25, 100, 50],
    "two_unique_colours": measures["unique_colours"] == "2",
    "inside_pixel_is_opaque_red": measures["inside_pixel"].replace(" ", "") in ("srgba(255,0,0,1)", "red"),
    "outside_pixel_alpha_is_0": float(measures["outside_alpha"]) == 0,
    "compare_ae_identical_is_0": first_number(measures["ae_same"]) == 0,
    "compare_ae_counts_the_100_changed_pixels": first_number(measures["ae_plus_row"]) == 100,
    "compare_psnr_identical_is_infinite": measures["psnr_same"].split()[0].lower() in ("inf", "+inf", "0"),
    "resize_50pct_gives_100x50": measures["half_size"] == "100 50",
    "resize_keeps_a_quarter_covered_within_1pct": abs(float(measures["half_covered_px"]) - 1250) <= 12.5,
    "append_gives_400x100": measures["pair_size"] == "400 100",
    "montage_3x2_of_100x50_gives_300x100": measures["sheet_size"] == "300 100",
    "png_without_date_chunks_is_byte_stable": measures["sha_card"] == measures["sha_card_again"],
}
json.dump({"measures": measures, "checks": checks}, open("output/result.json", "w"), indent=2, sort_keys=True)
open("output/result.json", "a").write("\n")
for name, holds in sorted(checks.items()):
    if not holds:
        print(f"KNOWN FAIL: {name}")
PY

if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "imagemagick-known-answers: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "imagemagick-known-answers: OK"
