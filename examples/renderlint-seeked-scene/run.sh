#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output && mkdir -p output expected
node_modules/.bin/tsx capture.ts > output/capture.log 2>&1 || { cat output/capture.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "renderlint-seeked-scene: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "renderlint-seeked-scene: OK"
