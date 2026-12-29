#!/usr/bin/env bash
# CesiumJS fly-through drawn for a requested time, judged against separate WGS84 maths, then a diff with expected/.
set -euo pipefail
cd "$(dirname "$0")"
# Chromium reads proxy variables. A dead address means a stray request fails here instead of leaving through a proxy.
export http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 all_proxy=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9
rm -rf output && mkdir -p output expected
node_modules/.bin/tsx check.ts > output/check.log 2>&1 || { tail -40 output/check.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "cesium-globe-flythrough: recorded expectations"; exit 0; fi
grep -q '"places_with_plain_setView_within_1px": false' output/result.json && echo "KNOWN FAIL: places_with_plain_setView_within_1px"
diff -u expected/result.json output/result.json
echo "cesium-globe-flythrough: OK"
