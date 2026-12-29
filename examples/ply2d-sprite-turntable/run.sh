#!/usr/bin/env bash
# ply2d: converted slices, turntable sheet and browser frames against a projection of the model's own grid, then a diff with expected/.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output && mkdir -p output expected
node_modules/.bin/tsx check.mjs > output/check.log 2> output/stderr.log || { cat output/check.log output/stderr.log >&2; exit 1; }
cat output/check.log
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "ply2d-sprite-turntable: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "ply2d-sprite-turntable: OK"
