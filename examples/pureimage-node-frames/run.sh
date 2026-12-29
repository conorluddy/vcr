#!/usr/bin/env bash
# Draws every case on pureimage and on Chromium's canvas, compares them, and diffs the facts against expected/.
# --record rewrites expected/.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output
mkdir -p output expected
export HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9
node check.mjs
if [[ "${1:-}" == "--record" ]]; then cp output/facts.json expected/facts.json; fi
diff -u expected/facts.json output/facts.json
echo "OK: pureimage-node-frames"
