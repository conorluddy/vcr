#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
node capture.mjs > output/raw-metrics.json
node check.mjs
# Differing pixels from a thresholded difference image. `compare -metric AE` printed this count when the fixture was
# recorded; since ImageMagick 7.1.2-35 at the latest it averages over channels (examples/imagemagick-known-answers).
diff_pixels=$(magick output/baseline.png output/effect.png -compose difference -composite -alpha off -threshold 0 -format '%[fx:mean*w*h]' info:)
awk -v n="$diff_pixels" 'BEGIN { exit !(n >= 500) }'
jq --argjson changed "$diff_pixels" '. + {differing_pixels: $changed}' output/metrics.json > output/summary.json
magick identify -format '%wx%h' output/effect.png | grep -qx '128x128'
if [[ "${1:-}" == "--record" ]]; then cp output/summary.json expected/summary.json; fi
diff -u expected/summary.json output/summary.json
echo "OK: pixijs-filters-pixelate (changed_pixels=$diff_pixels)"
