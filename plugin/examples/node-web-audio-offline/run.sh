#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output && mkdir -p output expected
# Wrong input first: an 880 Hz render must fail the checks.
node render.mjs a 880
node render.mjs b 880
if node check.mjs >/dev/null 2>&1; then echo "node-web-audio-offline: FAIL, the checks passed an 880 Hz tone" >&2; exit 1; fi
node render.mjs a
node render.mjs b
node check.mjs
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "node-web-audio-offline: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "node-web-audio-offline: OK"
