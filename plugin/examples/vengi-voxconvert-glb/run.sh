#!/usr/bin/env bash
# voxconvert: known .vox models to GLB, compared with the grid, the Khronos validator and three.js, then a diff with expected/.
set -euo pipefail
cd "$(dirname "$0")"
unset DISPLAY WAYLAND_DISPLAY
./build.sh
rm -rf output/files output/home output/*.json output/*.log output/*.png && mkdir -p expected
node_modules/.bin/tsx check.mjs > output/check.txt 2> output/stderr.txt || { cat output/check.txt output/stderr.txt >&2; exit 1; }
cat output/check.txt
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "vengi-voxconvert-glb: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "vengi-voxconvert-glb: OK"
