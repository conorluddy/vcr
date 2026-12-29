#!/usr/bin/env bash
# Six library effects captured in VCR, plus per-effect checks, diffed against expected/. --sweep covers all 106 placeable effects (minutes).
set -euo pipefail
cd "$(dirname "$0")"
commit=c3aaa68745cd712c7aee22b79733e6100cc2407a
sum=f1236d44578d793b9d6ff1bfe39b6ff367dc30730c0d30f67a1a3c484e464a8b
mkdir -p output/src expected
if ! echo "$sum  output/src.tgz" | sha256sum -c --status 2>/dev/null; then
  curl -fsSL --retry 3 -o output/src.tgz "https://codeload.github.com/00vchannel/00GameDevs-VFX-Library/tar.gz/$commit"
  echo "$sum  output/src.tgz" | sha256sum -c --quiet
fi
rm -rf output/src output/frames output/*.json output/*.png output/lab.js output/registry.js
mkdir output/src
tar xzf output/src.tgz -C output/src --strip-components=1 --wildcards '*/effects/*.js' '*/runtime/*.js' '*/catalog.json' '*/package.json' '*/LICENSE' '*/NOTICE.md'
# Chromium reads proxy variables. A dead address means a stray request fails here instead of leaving through a proxy.
export http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 all_proxy=http://127.0.0.1:9 HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9
node_modules/.bin/tsx bundle.ts
# Recording always covers every effect, because the short run is compared with a part of that record.
if [[ "${1:-}" == "--record" ]]; then set -- --record --sweep; fi
node_modules/.bin/tsx check.ts "$@" > output/check.log 2>&1 || { tail -40 output/check.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json output/sweep.json expected/; echo "gamedevs-vfx-effects: recorded expectations"; exit 0; fi
echo "KNOWN FAIL: a kept instance draws a different frame depending on what it drew before: $(jq -r '.earlier_draws_change_the_frame | length' expected/sweep.json) of 106 effects"
echo "KNOWN FAIL: a transparent frame laid over grey is wrong or opaque: $(jq -r '(.always_opaque + .wrong_when_laid_over_grey) | length' expected/sweep.json) of 106 effects"
echo "KNOWN FAIL: seek(t) differs from stepping: $(jq -r '.seek_differs_from_stepping | join(", ")' expected/sweep.json)"
diff -u expected/result.json output/result.json
diff -u output/sweep-expected.json output/sweep.json
echo "gamedevs-vfx-effects: OK"
