#!/usr/bin/env bash
# Runs the glsl-tone-map and wgsl-tone-map strings in Chromium, reads floats back and judges them against
# references.ts. output/result.json holds machine-independent facts and is diffed against expected/;
# measurements go to output/measured.json. --record rewrites expected/.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
rm -f output/result.json output/measured.json output/contact.png
pnpm -s check
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "tone-map-operators: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "tone-map-operators: OK"
