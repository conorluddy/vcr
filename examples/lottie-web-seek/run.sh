#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
npm ci --ignore-scripts
mkdir -p output
cd ../..
pnpm exec tsx examples/lottie-web-seek/capture.ts > examples/lottie-web-seek/output/run.json
cd examples/lottie-web-seek
if [[ "${1:-}" == "--record" ]]; then
  cp output/metrics.json expected/metrics.json
  echo "recorded expected/metrics.json"
else
  # node_version is recorded for the reader; it is not a measurement and must not fail the fixture.
  diff <(jq -S 'del(.node_version)' expected/metrics.json) <(jq -S 'del(.node_version)' output/metrics.json)
  echo "lottie-web-seek: OK"
fi
