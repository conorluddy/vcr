#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1 TQDM_DISABLE=1
VENV="$PWD/output/venv"
mkdir -p output expected
if ! cmp -s requirements.txt output/requirements.installed; then
  PYTHON=""
  for candidate in python3.13 python3.12 python3; do
    if "$candidate" -c 'import sys; sys.exit(sys.version_info < (3, 12))' 2>/dev/null; then PYTHON="$candidate"; break; fi
  done
  [[ -n "$PYTHON" ]] || { echo "needs Python 3.12 or later" >&2; exit 1; }
  rm -rf output/venv
  "$PYTHON" -m venv "$VENV"
  "$VENV/bin/python" -m pip --disable-pip-version-check -q install --only-binary :all: -r requirements.txt
  cp requirements.txt output/requirements.installed
fi
# Four independent parts side by side, each its own process; only `clips` encodes.
pids=()
for part in stills often traps clips; do
  PYTHONHASHSEED=1 "$VENV/bin/python" check.py "$part" > "output/$part.log" 2>&1 &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid" || { tail -n 5 output/*.log >&2; exit 1; }; done
PYTHONHASHSEED=2 "$VENV/bin/python" check.py repeat > output/repeat.log 2>&1 || { tail -n 5 output/repeat.log >&2; exit 1; }
"$VENV/bin/python" check.py judge > output/metrics.json
if [[ "${1:-}" == "--record" ]]; then
  cp output/metrics.json expected/metrics.json
  echo "recorded expected/metrics.json"
fi
diff expected/metrics.json output/metrics.json
sed -n 's/^ "passed": "\(.*\)",$/checks passed: \1/p' output/metrics.json
"$VENV/bin/python" -c 'import json; [print("KNOWN FAIL:", k) for k in json.load(open("output/metrics.json"))["failed"]]'
echo "proper-pixel-art-grid: OK"
