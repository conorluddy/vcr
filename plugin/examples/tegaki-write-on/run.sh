#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output && mkdir -p output expected
for mode in once loop; do
  node_modules/.bin/tegaki "A river in winter" --mode "$mode" -o "output/$mode.svg" 2>> output/capture.log
done
node_modules/.bin/tsx capture.ts >> output/capture.log 2>&1 || { cat output/capture.log >&2; exit 1; }
# The predeclared dot-order check fails; the run passes only while it reproduces that record.
if grep -q '"dots_after_their_word": false' output/result.json; then echo "KNOWN FAIL: Caveat writes the dot of i before its stem, not after the word"; fi
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "tegaki-write-on: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "tegaki-write-on: OK"
