#!/usr/bin/env bash
# Bundles the page, path traces small stills on SwiftShader WebGPU, judges them, draws a contact sheet.
set -euo pipefail
cd "$(dirname "$0")"
# The page needs only loopback: anything else would go to a dead port.
export HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
rm -rf output && mkdir -p output/site expected
pnpm -s exec esbuild page.ts bvh.worker=node_modules/@meimu/mutracer/lib/renderer/bvh.worker.js \
  --bundle --splitting --format=esm --entry-names='[name]' --outdir=output/site --log-level=warning
cp index.html output/site/
pnpm -s exec tsx check.ts 2> output/run.log || { tail -30 output/run.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; fi
diff -u expected/result.json output/result.json
grep -oE '^  "[a-z_0-9]+": false' output/result.json | sed -E 's/^  "([^"]+)".*/KNOWN FAIL: \1/'
echo "OK: mutracer-threejs-still"
