#!/usr/bin/env bash
# Write a small structure, render it with Molecular Nodes in several processes, judge the pictures separately, compare with expected/.
set -euo pipefail
cd "$(dirname "$0")"
PY="${PYTHON:-python3.13}"
mkdir -p output expected
find output -mindepth 1 -maxdepth 1 ! -name venv -exec rm -rf {} +
# The copied requirements file marks a finished install, so a failed or outdated one is rebuilt. About 400 MB to download, 1.6 GB installed.
if ! cmp -s requirements.txt output/venv/installed.txt; then
  rm -rf output/venv
  "$PY" -m venv output/venv
  output/venv/bin/pip install -q --no-cache-dir --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/installed.txt
fi
export PYTHONDONTWRITEBYTECODE=1
export HOME="$PWD/output/home"
mkdir -p "$HOME"
for name in http_proxy https_proxy all_proxy; do export "$name=http://127.0.0.1:9" "${name^^}=http://127.0.0.1:9"; done
export no_proxy="" NO_PROXY=""

run() { output/venv/bin/python render.py "$1" > "output/$1.log" 2>&1 || { tail -20 "output/$1.log"; echo "render.py $1 failed" >&2; return 1; }; }
output/venv/bin/python structure.py output/in
# A crashing render can hang or dump core, so these have a time limit and their exit codes are kept.
failures() {
  for mode in compositor eevee nocamera badpath; do
    code=0
    (ulimit -c 0; timeout 60 output/venv/bin/python render.py "$mode") > "output/$mode.log" 2>&1 || code=$?
    echo "$mode $code"
  done > output/exits.txt
}
{ run traps; run alone; run control; failures; } & side=$!
{ run main; run again; } & front=$!
wait "$side"
wait "$front"
output/venv/bin/python judge.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "molecular-nodes-structure-render: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "molecular-nodes-structure-render: OK"
