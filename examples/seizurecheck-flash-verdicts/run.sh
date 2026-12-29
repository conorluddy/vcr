#!/usr/bin/env bash
# The clips this makes flash by design. They stay in output/; look only at output/sheet.png.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
VERSION=0.4.0
NAME=seizurecheck-$VERSION-x86_64-unknown-linux-musl
TOOL_SHA=2768cf3d7b9c6706486fece3db629fc99d146bb98930cf4829ff0893109ed634
SCHEMA_SHA=0fc39e6e91325a4e572f4270c37bf4b7dc121ac3ecc8182feb029c0e6c173027
PSE_COMMIT=5ab24fec9de3c320b19d46b82bebf8731f92bd2f
PSE_SHA=9474b687d1a01da62a5512ec4bad9ce28d58c947817b461da9a4e062c94ff60f
[[ "$(uname -sm)" == "Linux x86_64" ]] || { echo "this fixture pins the Linux x86_64 binary" >&2; exit 1; }
command -v ffmpeg >/dev/null || { echo "ffmpeg not on PATH" >&2; exit 1; }
mkdir -p output/dl expected
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv
  python3.12 -m venv output/venv
  output/venv/bin/pip install --disable-pip-version-check -q -r requirements.txt
  cp requirements.txt output/venv/
fi
get() { [[ -f "$2" ]] || curl -fsSL -o "$2" "$1"; echo "$3  $2" | sha256sum -c --quiet; }
REPO=martinfrancois/seizurecheck
get "https://github.com/$REPO/releases/download/v$VERSION/$NAME.tar.gz" output/dl/tool.tgz $TOOL_SHA
get "https://raw.githubusercontent.com/$REPO/v$VERSION/crates/seizurecheck-report/schema/report.schema.json" output/dl/schema.json $SCHEMA_SHA
get "https://codeload.github.com/traceRERC/pse-test-media/tar.gz/$PSE_COMMIT" output/dl/pse.tgz $PSE_SHA
[[ -x output/tool/seizurecheck ]] || { mkdir -p output/tool; tar xzf output/dl/tool.tgz -C output/tool --strip-components=1; }
[[ -d output/pse/video_creation ]] || { mkdir -p output/pse; tar xzf output/dl/pse.tgz -C output/pse --strip-components=1; }
rm -rf output/clips output/reports && mkdir output/clips output/reports
MODE=(); [[ "${1:-}" == "--time" ]] && MODE=(--time) # adds a 4 s 1080p clip, for time and memory
output/venv/bin/python check.py "${MODE[@]}" > output/check.log 2> output/check.err || { tail -20 output/check.err >&2; exit 1; }
cat output/check.log
if [[ "${1:-}" == "--record" ]]; then
  cp output/facts.json expected/facts.json
  echo "recorded expected/facts.json"
else
  diff expected/facts.json output/facts.json
  echo "seizurecheck-flash-verdicts: OK"
fi
