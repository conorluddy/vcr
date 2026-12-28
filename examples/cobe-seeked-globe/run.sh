#!/usr/bin/env bash
# cobe globe drawn for a requested time: frame order, marker, arc and land positions against d3-geo, then a diff with expected/.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output && mkdir -p output expected
node_modules/.bin/tsx check.ts > output/check.log 2>&1 || { cat output/check.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "cobe-seeked-globe: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "cobe-seeked-globe: OK"
