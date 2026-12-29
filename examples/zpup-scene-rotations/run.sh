#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
VERSION=1.4.0
INTEGRITY="sha512-bAbAS63rlbiPKjrl5cFvfWMyRAP0C9qD8NX+mi+MMDCYPFMNluhCOtbu5dPOsysbq5LxpXANjMJAq7y2LzR7eg=="
for command in node npm resvg magick; do
  command -v "$command" > /dev/null || { echo "$command is required on PATH" >&2; exit 1; }
done
mkdir -p output
if [[ ! -f output/pkg/node_modules/@zpup/core/package.json ]]; then
  npm install --prefix output/pkg --cache "$PWD/output/npm-cache" --no-audit --no-fund --ignore-scripts \
    --save-exact "@zpup/core@$VERSION" > output/npm-install.log
fi
grep -qF "\"integrity\": \"$INTEGRITY\"" output/pkg/package-lock.json || { echo "tarball integrity mismatch for @zpup/core" >&2; exit 1; }
rm -rf output/run-a output/run-b output/run-trapped
node render.mjs output/run-a
node render.mjs output/run-b
node render.mjs output/run-trapped --trap-random
diff -r output/run-a output/run-b > /dev/null || { echo "reruns differ" >&2; exit 1; }
diff -r output/run-a output/run-trapped > /dev/null || { echo "output differs with random and clock trapped" >&2; exit 1; }
node verify.mjs > output/checks.json
node -e '
const r = require("./output/checks.json");
const ok = Object.values(r.views).every((v) => v.pass) && r.depth.every((d) => d.wrong === 0 && d.overlapped > 0)
  && Object.values(r.controls).every(Boolean);
if (!ok) { console.error("planned check failed, see output/checks.json"); process.exit(1); }'
if [[ "${1:-}" == "--record" ]]; then mkdir -p expected; cp output/checks.json expected/checks.json; echo "recorded expected/"; exit 0; fi
diff expected/checks.json output/checks.json && echo "zpup-scene-rotations: OK"
