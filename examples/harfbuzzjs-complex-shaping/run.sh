#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output && mkdir -p output expected
{ node_modules/.bin/tsx shape.ts output/shaped.json && node_modules/.bin/tsx shape.ts output/shaped-again.json; } > output/shape.log 2>&1 || { cat output/shape.log >&2; exit 1; }
cmp output/shaped.json output/shaped-again.json # a second process gives the same bytes
node_modules/.bin/tsx compare.ts > output/compare.log 2>&1 || { cat output/compare.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "harfbuzzjs-complex-shaping: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "harfbuzzjs-complex-shaping: OK"
