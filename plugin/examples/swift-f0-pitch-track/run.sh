#!/usr/bin/env bash
# Builds the venv, scores SwiftF0 on synthesised audio, and diffs the verdicts against expected/.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
NAME=swift-f0-pitch-track
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv && mkdir -p output
  "${PYTHON:-python3}" -m venv output/venv
  output/venv/bin/python -m pip --disable-pip-version-check -q install -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
rm -f output/*.json output/*.wav output/*.png
output/venv/bin/python check.py
if [[ "${1:-}" == "--record" ]]; then mkdir -p expected; cp output/checks.json expected/checks.json; echo "recorded expected/"; fi
diff expected/checks.json output/checks.json || { echo "$NAME: output differs from expected/" >&2; exit 1; }
sed -nE 's/^ +"(.*)": false,?$/KNOWN FAIL: \1/p' output/checks.json
echo "$NAME: OK"
