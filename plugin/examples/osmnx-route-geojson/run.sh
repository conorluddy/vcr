#!/usr/bin/env bash
# First run needs the network (PyPI); later runs use output/venv.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
unset PROJ_DATA PROJ_LIB
mkdir -p output expected
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  python=""
  for name in python3.13 python3.12 python3; do
    if command -v "$name" >/dev/null && "$name" -c 'import sys; sys.exit(sys.version_info < (3, 12))'; then python="$name"; break; fi
  done
  [[ -n "$python" ]] || { echo "Python 3.12 or later is needed" >&2; exit 1; }
  rm -rf output/venv
  "$python" -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
root="$PWD"
py="$root/output/venv/bin/python"
find output -mindepth 1 -maxdepth 1 ! -name venv -exec rm -rf {} +
"$py" town.py output
mkdir -p output/cwd output/online-cwd

# Every OSMnx process has its proxies on a dead port, so nothing here can reach a real server.
dead=http://127.0.0.1:9
export http_proxy=$dead https_proxy=$dead HTTP_PROXY=$dead HTTPS_PROXY=$dead ALL_PROXY=$dead all_proxy=$dead
offline=()
if unshare -rn true 2>/dev/null; then offline=(unshare -rn); fi
PYTHONHASHSEED=1 "$py" subject.py output/town.osm output/a &
first=$!
PYTHONHASHSEED=2 "$py" subject.py output/town.osm output/b
wait "$first"
(cd output/cwd && PYTHONHASHSEED=3 ${offline[@]+"${offline[@]}"} "$py" "$root/subject.py" "$root/output/town.osm" "$root/output/offline")
(cd output/cwd && find . -mindepth 1) > output/left-behind.txt
"$py" traps.py output/town.osm output > /dev/null
(cd output/online-cwd && timeout 100 "$py" "$root/online.py" "$root/output/town.osm" "$root/output")
"$py" draw.py output/a output/stills
"$py" judge.py output
if [[ "${1:-}" == "--record" ]]; then
  cp output/summary.json expected/summary.json
  echo "recorded expected/summary.json"
  exit 0
fi
diff expected/summary.json output/summary.json
"$py" -c '
import json
for name in json.load(open("output/summary.json"))["failed"]: print("KNOWN FAIL:", name)'
echo "osmnx-route-geojson: OK"
