#!/usr/bin/env bash
# Add signalled film grain to a finished AV1 encode with grav1synth, read it back, remove it, and judge it with dav1d and libaom.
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
rm -rf output/work
mkdir -p output/work
"$PY" make_clip.py output/work
"$PY" check.py "$PWD/output/work" "$PWD/output/build/grav1synth"
rm -f output/work/*.yuv output/work/clean.raw output/work/baked.mkv
if [[ "${1:-}" == "--record" ]]; then
  cp output/work/facts.json expected/facts.json
  echo "grav1synth-grain-table: recorded"
else
  diff -u expected/facts.json output/work/facts.json
  echo "grav1synth-grain-table: OK"
fi
