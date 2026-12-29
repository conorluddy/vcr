#!/usr/bin/env bash
# nakkash 1.0.0: check and render a JSON lower third to PNG (opaque and transparent), MP4 and MOV; judge the pixels
# with numpy, Pillow and ffprobe; run a table of planned faults through `nakkash check`. --record rewrites expected/.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
NAME=nakkash-lower-third
[[ "$(uname -sm)" == "Linux x86_64" ]] || { echo "$NAME: the pinned binary is Linux x86_64 only" >&2; exit 1; }
for tool in curl ffmpeg ffprobe jq; do command -v "$tool" >/dev/null || { echo "$NAME: $tool is required" >&2; exit 1; }; done
mkdir -p output/bin expected

# Official release archive, pinned.
SHA=d251fb087c03718bf9dc0c32793e665b3606a1e5d52d1aadd154a70029d47804
if [[ "$(cat output/bin/sha 2>/dev/null)" != "$SHA" ]]; then
  curl -fsSL --retry 3 -o output/bin/a.tar.gz https://github.com/lefinehq/nakkash/releases/download/v1.0.0/nakkash-v1.0.0-x86_64-unknown-linux-gnu.tar.gz
  echo "$SHA  output/bin/a.tar.gz" | sha256sum -c --status || { echo "$NAME: checksum mismatch" >&2; exit 1; }
  tar -xzf output/bin/a.tar.gz -C output/bin --strip-components=1 --no-same-owner 2>/dev/null
  rm output/bin/a.tar.gz
  echo "$SHA" > output/bin/sha
fi
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv
  "${PYTHON:-python3}" -m venv output/venv
  output/venv/bin/python -m pip --disable-pip-version-check -q install --no-deps -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
PY=output/venv/bin/python
[[ -d node_modules/@fontsource/inter ]] || pnpm install --frozen-lockfile > output/install.log 2>&1 || { cat output/install.log >&2; exit 1; }

# nakkash keeps its cache in output/ and runs with no network: in an empty network namespace, or else against a dead proxy.
mkdir -p output/home output/cache
export NAKKASH_CACHE="$PWD/output/cache"
DEAD=http://127.0.0.1:9
WRAP=(env "HOME=$PWD/output/home" "http_proxy=$DEAD" "https_proxy=$DEAD" "HTTP_PROXY=$DEAD" "HTTPS_PROXY=$DEAD" "ALL_PROXY=$DEAD")
if unshare -rn true 2>/dev/null; then WRAP=(unshare -rn "${WRAP[@]}"); echo "network: none (own namespace)" > output/network.txt
else echo "network: dead proxy only" > output/network.txt; fi
NK=("${WRAP[@]}" "$PWD/output/bin/nakkash" --threads 2)
VERSION="$("${NK[@]}" --version)"

rm -rf output/build output/runs
"$PY" build.py node_modules/@fontsource/inter/files/inter-latin-700-normal.woff2
B=output/build R=output/runs
mkdir -p $R

set +e
"${NK[@]}" check $B/main.json > output/check-main.txt 2>&1; main_exit=$?
set -e
main_clean=false; [[ $main_exit == 0 ]] && ! grep -qv '^OK' output/check-main.txt && main_clean=true

"${NK[@]}" render $B/main.json --out $R/main > output/render.log
"${WRAP[@]}" "$PWD/output/bin/nakkash" --threads 1 render $B/main.json --out $R/again >> output/render.log
for f in 0 7 13 30; do "${NK[@]}" render $B/main.json --frame $f --out $R/alone >> output/render.log; done
for s in no-bg alpha wrong-place wrong-ease wrong-colour wrong-size wrong-time wrong-image; do
  "${NK[@]}" render $B/$s.json --out $R/$s >> output/render.log
done
"${NK[@]}" render $B/main.json --out $R/film.mp4 >> output/render.log 2>&1

# MOV is refused on Linux here (KNOWN FAIL). Recorded, not judged: a transparent scene written to video, and ProRes.
set +e
"${NK[@]}" render $B/main.json --out $R/film.mov > output/mov.txt 2>&1; mov_exit=$?
"${NK[@]}" render $B/alpha.json --frames 45-49 --out $R/alpha.mp4 > output/alpha-video.txt 2>&1; alpha_exit=$?
"${NK[@]}" render $B/alpha.json --frames 45-49 --out $R/prores.mov --codec prores > output/prores.txt 2>&1; prores_exit=$?
set -e
alpha_pix=$(ffprobe -v error -select_streams v:0 -show_entries stream=pix_fmt -of csv=p=0 $R/alpha.mp4 2>/dev/null || echo none)

"$PY" judge.py
"$PY" faults.py "${NK[@]}"

# Recorded: render does not run the check; the fix line of an off-canvas finding, applied with `edit`, clears it.
OFF=$B/faults/shape-rests-across-the-right-edge.json
set +e
"${NK[@]}" render $OFF --frame 0 --out $R/off > output/render-off.txt 2>&1; off_exit=$?
"${NK[@]}" edit $OFF "$("${NK[@]}" check $OFF | sed -n 's/^E .*; fix: //p')" > output/fix.txt 2>&1
"${NK[@]}" check $OFF >> output/fix.txt 2>&1; fixed_exit=$?
set -e

jq -n --arg version "$VERSION" --argjson main_clean $main_clean --argjson alpha_exit $alpha_exit --argjson mov_exit $mov_exit --argjson off_exit $off_exit --argjson fixed_exit $fixed_exit --arg alpha_pix "$alpha_pix" \
  --argjson prores_exit $prores_exit --slurpfile j output/judge.json --slurpfile t output/faults.json '
  { version: $version,
    checks: ({"main scene passes nakkash check": $main_clean} + $j[0].checks + {
      "every promised fault caught with its exit code": ($t[0] | all(.[1] != "fault" or .[2] == "caught")),
      "no false alarm on a control": ($t[0] | all(.[1] != "control" or .[2] == "clean")) }),
    rejected_by: $j[0].rejected_by,
    recorded: { mov_exit: $mov_exit, transparent_scene_to_mp4: {exit: $alpha_exit, pix_fmt: $alpha_pix}, prores_on_linux_exit: $prores_exit,
      render_of_scene_that_fails_check_exit: $off_exit, check_after_fix_line_exit: $fixed_exit } }' > output/result.json

for f in result faults; do
  [[ "${1:-}" == "--record" ]] && cp output/$f.json expected/$f.json
  diff expected/$f.json output/$f.json || { echo "$NAME: $f.json differs from expected/" >&2; exit 1; }
done
jq -r '.checks | to_entries[] | select(.value | not) | "KNOWN FAIL: " + .key' output/result.json
echo "$NAME: OK ($VERSION; $(jq '[.checks[] | select(.)] | length' output/result.json)/$(jq '.checks | length' output/result.json) checks; faults caught $(jq '[.[] | select(.[2] == "caught")] | length' output/faults.json)/$(jq '[.[] | select(.[1] == "fault")] | length' output/faults.json), false alarms $(jq '[.[] | select(.[2] == "false alarm")] | length' output/faults.json)/$(jq '[.[] | select(.[1] == "control")] | length' output/faults.json))"
