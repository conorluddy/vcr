#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
command -v magick >/dev/null || { echo "FAIL: ImageMagick (magick) is needed to measure the images" >&2; exit 1; }
mkdir -p output
# Live network. An unreachable or challenging server fails the run: nothing was verified.
node check.mjs || { echo "FAIL: check did not complete (needs api.artic.edu and www.artic.edu)" >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then mkdir -p expected; cp output/checks.json output/observed.json expected/; fi
diff -u expected/checks.json output/checks.json
diff -u expected/observed.json output/observed.json
echo "OK: artic-iiif-detail (partial: crop by IIIF address is a known failure)"
