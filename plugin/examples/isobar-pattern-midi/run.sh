#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
mkdir -p output expected
PYTHON="$PWD/output/venv/bin/python"
# --no-deps leaves out python-rtmidi and LinkPython-extern, which file output does not need.
if ! "$PYTHON" -m pip --disable-pip-version-check freeze 2>/dev/null | diff -q requirements.txt - >/dev/null; then
  rm -rf output/venv
  "${PYTHON3:-python3}" -m venv output/venv
  "$PYTHON" -m pip --disable-pip-version-check install --quiet --no-deps -r requirements.txt
fi
"$PYTHON" compose.py output
"$PYTHON" seeded.py 7 output/seed-7-a.mid
"$PYTHON" seeded.py 7 output/seed-7-b.mid
"$PYTHON" seeded.py 8 output/seed-8.mid
"$PYTHON" check.py output > output/result.json 2> output/check.log || { cat output/result.json output/check.log >&2; exit 1; }
"$PYTHON" piano_roll.py output/merged.mid output/piano-roll.png
echo "KNOWN FAIL: file_states_the_tempo (isobar writes no tempo event, so the plain file plays at 120 BPM)"
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "recorded expected/result.json"; exit 0; fi
diff expected/result.json output/result.json
echo "OK isobar-pattern-midi"
