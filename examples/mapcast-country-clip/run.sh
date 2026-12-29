#!/usr/bin/env bash
# A mapcast clip rendered offline from a pinned cache, judged against world-atlas shapes, then a diff with expected/.
set -euo pipefail
cd "$(dirname "$0")"
DATA=output/data/natural-earth
mkdir -p "$DATA" expected
# The tool would take these from the moving master branch; the same files come from a release tag here.
while read -r sum name; do
  echo "$sum  $DATA/$name" | sha256sum --check --status 2>/dev/null ||
    curl -fsSL --retry 3 -o "$DATA/$name" "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/$name"
  echo "$sum  $DATA/$name" | sha256sum --check --quiet
done < data.sha256
find output -mindepth 1 -maxdepth 1 ! -name data -exec rm -rf {} +
# From here on nothing may use the network: dead proxies for Chromium, a refusing fetch for Node, no browser download.
for name in http https all; do export "${name}_proxy=http://127.0.0.1:9" "${name^^}_PROXY=http://127.0.0.1:9"; done
export PLAYWRIGHT_DOWNLOAD_HOST=http://127.0.0.1:9
export MAPCAST_CACHE="$PWD/output/data" FETCH_LOG="$PWD/output/fetch.log" NODE_OPTIONS="--import=$PWD/guard.mjs"
node_modules/.bin/tsx check.ts > output/check.log 2>&1 || { tail -40 output/check.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "mapcast-country-clip: recorded expectations"; exit 0; fi
for check in fills_within_8_of_ramp fills_within_8_of_legend video_matches_still_read_as_709 names_find_their_country_or_fail pacific_pairs_framed_the_short_way; do
  if grep -q "\"$check\": false" output/result.json; then echo "KNOWN FAIL: $check"; fi
done
diff -u expected/result.json output/result.json
echo "mapcast-country-clip: OK"
