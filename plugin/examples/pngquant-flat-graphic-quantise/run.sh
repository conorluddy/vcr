#!/usr/bin/env bash
# Quantise one generated flat-colour RGBA graphic with pngquant and measure the result.
# Every predeclared check is recorded in output/metrics.json; a false check is printed as KNOWN FAIL and the run
# passes only while it reproduces expected/metrics.json. See README "Plan, before running".
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
rm -f output/*.png output/*.json output/*.txt

generate_source() {
  magick -size 512x512 xc:none \
    -fill 'rgba(16,24,40,0.5)' -draw 'roundrectangle 56,96 456,416 40,40' -channel RGBA -blur 0x12 +channel \
    -fill '#ff5e3a' -draw 'roundrectangle 48,80 448,400 40,40' \
    -fill '#ffffff' -draw 'circle 160,240 160,180' \
    -fill '#2a6bff' -draw 'roundrectangle 250,190 410,222 16,16' \
    -fill '#101828' -draw 'roundrectangle 250,250 370,282 16,16' \
    -define png:color-type=6 -define png:exclude-chunks=date,time "$1"
}

generate_source output/source.png
generate_source output/source-again.png

# pngquant exits 99 when the quality floor is not met; the exit status is a recorded check, not a crash.
quantise() {
  local status=0
  pngquant --quality 70-95 --speed 1 --force --output "$2" 256 -- "$1" || status=$?
  echo "$status"
}

quantise output/source.png output/palette.png > output/pngquant-exit.txt
quantise output/source.png output/palette-again.png > /dev/null
pngquant --version > output/pngquant-version.txt

python3 check_output.py output

if [[ -f output/palette.png ]]; then
  magick \( output/source.png output/palette.png +append +repage \) -background '#808080' -flatten output/contact.png
fi

python3 - <<'PY'
import json
checks = json.load(open("output/metrics.json"))["checks"]
for name, holds in sorted(checks.items()):
    if not holds:
        print(f"KNOWN FAIL: {name}")
PY

if [[ "${1:-}" == "--record" ]]; then
  cp output/metrics.json expected/metrics.json
  echo "pngquant-flat-graphic-quantise: recorded expectations"
  exit 0
fi

diff -u expected/metrics.json output/metrics.json
echo "pngquant-flat-graphic-quantise: OK"
