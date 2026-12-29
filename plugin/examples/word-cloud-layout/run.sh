#!/usr/bin/env bash
# Lay a word cloud out in two processes, draw every word alone in Chromium and count shared glyph pixels.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output && mkdir -p output expected
node_modules/.bin/tsx build.ts output/build-1.json
node_modules/.bin/tsx build.ts output/build-2.json
node_modules/.bin/tsx check.ts 2> output/check.log || { cat output/check.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/facts.json expected/facts.json; fi
diff -u expected/facts.json output/facts.json
echo "OK: word-cloud-layout"
