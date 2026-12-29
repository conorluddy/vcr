#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
[[ -d node_modules/likec4 ]] || { echo "likec4-matching-views: run pnpm install first" >&2; exit 1; }
rm -rf output
mkdir -p output/browsers output/config expected
# LikeC4 pins its own Playwright, which looks for a browser build of its own number. Link that name
# to the Chromium VCR's Playwright already has, so nothing is downloaded.
node link-browser.mjs output/browsers
# CI=1 stops the npm version check that `start` and `build` make. `gen` writes a settings file here.
export CI=1 NO_COLOR=1 XDG_CONFIG_HOME="$PWD/output/config" LIKEC4_BROWSERS="$PWD/output/browsers"
node_modules/.bin/tsx check.ts
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "likec4-matching-views: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "likec4-matching-views: OK"
