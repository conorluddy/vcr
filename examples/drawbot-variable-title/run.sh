#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
PYTHON="$PWD/output/venv/bin/python"
STATIC_FONT="$PWD/../fonttools-subset-instance/fonts/JetBrainsMono-Bold.ttf"
if [[ ! -f output/venv/.ready ]]; then
  rm -rf output/venv
  python3.12 -m venv output/venv
  "$PYTHON" -m pip install --quiet --disable-pip-version-check --no-deps -r requirements.txt
  touch output/venv/.ready
fi
rm -rf output/a output/b output/probes
"$PYTHON" makefont.py output/title.ttf
for run in a b; do "$PYTHON" render.py output/title.ttf "output/$run"; done
"$PYTHON" check.py output/title.ttf output/a output/b > output/checks.json 2> output/measured.json \
  || { cat output/checks.json output/measured.json >&2; exit 1; }
if "$PYTHON" check.py output/title.ttf output/a output/b --wrong-location > output/negative.json 2> output/negative-measured.json; then
  echo "negative control passed against the wrong axis location" >&2; exit 1
fi
grep -q '"2_outlinesMatchHarfBuzzWithin1Unit": false' output/negative.json || { cat output/negative.json output/negative-measured.json >&2; exit 1; }
"$PYTHON" probes.py output/title.ttf "$STATIC_FONT" output/probes > output/probes.json
if [[ "${1:-}" == "--record" ]]; then cp output/checks.json output/probes.json expected/; echo "recorded expected/"; exit 0; fi
diff expected/checks.json output/checks.json
diff expected/probes.json output/probes.json
echo "drawbot-variable-title: OK"
