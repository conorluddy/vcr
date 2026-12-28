#!/usr/bin/env bash
# Render the stored sounds twice in separate processes, measure them, and diff the facts against expected/.
set -euo pipefail
cd "$(dirname "$0")"
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null || { echo "ffmpeg and ffprobe are needed to decode and measure." >&2; exit 1; }
[[ -d node_modules/jsfxr ]] || { echo "Run 'pnpm install' at the repository root first." >&2; exit 1; }
rm -rf output && mkdir -p output expected
node render.mjs output/a
node render.mjs output/b
node check.mjs
node sheet.mjs
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "jsfxr-ui-sounds: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "jsfxr-ui-sounds: OK"
