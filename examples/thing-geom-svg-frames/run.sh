#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
[[ -x node_modules/.bin/tsx ]] || { echo "Run pnpm install at the repository root first." >&2; exit 1; }
mkdir -p output expected
node_modules/.bin/tsx frames.ts > output/second-process.json
node_modules/.bin/tsx check.ts 2> output/check.log || { cat output/check.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "thing-geom-svg-frames: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "thing-geom-svg-frames: OK"
