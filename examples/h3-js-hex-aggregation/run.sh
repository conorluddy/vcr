#!/usr/bin/env bash
# Build the hex map twice in separate processes, check it with d3, and diff the facts against expected/.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output expected
rm -f output/*.svg output/*.png output/*.json
[[ -d node_modules/h3-js ]] || { echo "Run 'pnpm install' at the repository root first." >&2; exit 1; }
node build.mjs output/map.svg output/cells.json
node build.mjs output/map-repeat.svg output/cells-repeat.json
node check.mjs
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "h3-js-hex-aggregation: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "h3-js-hex-aggregation: OK"
