#!/usr/bin/env bash
# Measure a5-js cell areas from their outlines twice in separate processes and diff the facts against expected/.
# A false predeclared check is printed as KNOWN FAIL; the run passes only while it reproduces expected/result.json.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
rm -f output/*.json output/*.svg output/*.png
[[ -d node_modules/a5-js ]] || { echo "a5-equal-area-cells: run 'pnpm install' at the repository root first" >&2; exit 1; }
pnpm -s measure
cp output/result.json output/result-first.json
pnpm -s measure > /dev/null
cmp output/result-first.json output/result.json || { echo "a5-equal-area-cells: two runs gave different results" >&2; exit 1; }
if command -v resvg > /dev/null; then resvg output/cells.svg output/cells.png; fi
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "a5-equal-area-cells: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "a5-equal-area-cells: OK"
