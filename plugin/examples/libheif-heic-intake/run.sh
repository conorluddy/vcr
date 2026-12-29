#!/usr/bin/env bash
# Decode generated HEIC files with a pinned heif-dec and judge pixels, orientation, colour, depth, alpha and failures.
# ./run.sh --record writes expected/facts.json; plain ./run.sh compares with it. The first run builds from source (minutes).
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
mkdir -p output expected
./build.sh
PY=output/venv/bin/python
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv
  python3 -m venv output/venv
  "$PY" -m pip install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
rm -rf output/in output/dec output/facts.json output/measured.json output/contact.png
mkdir -p output/in
"$PY" make_inputs.py output/in
"$PY" check.py output output/build/prefix/bin
if [[ "${1:-}" == "--record" ]]; then
  cp output/facts.json expected/facts.json
  echo "libheif-heic-intake: recorded"
else
  diff -u expected/facts.json output/facts.json
  echo "libheif-heic-intake: OK"
fi
