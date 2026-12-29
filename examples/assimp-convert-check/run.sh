#!/usr/bin/env bash
# assimp: seven small models in five older formats converted to GLB, judged by three.js, gltf-validator and known numbers.
set -euo pipefail
cd "$(dirname "$0")"
./build.sh
rm -rf output/work output/checks.json
pnpm exec tsx make-inputs.ts output/work
pnpm exec tsx check.ts 2> output/check.log || { cat output/check.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then
  mkdir -p expected
  cp output/checks.json expected/checks.json
  echo "assimp-convert-check: recorded expectations"
  exit 0
fi
diff -u expected/checks.json output/checks.json
echo "assimp-convert-check: OK"
