#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output
status=0
node --import tsx check.ts || status=$?
if [[ -f output/wet.wav ]]; then node --import tsx sheet.ts; fi
[[ $status -eq 0 ]] || exit "$status"
if [[ "${1:-}" == "--record" ]]; then mkdir -p expected; cp output/result.json expected/result.json; fi
diff -u expected/result.json output/result.json
echo "OK: spessasynth-midi-render"
