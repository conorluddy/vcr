#!/usr/bin/env bash
# First run needs the network (PyPI); later runs use output/venv.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1 MPLBACKEND=agg
unset PROJ_DATA PROJ_LIB MATPLOTLIBRC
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
mkdir -p output/mpl output/cwd output/traps-cwd output/online-cwd
export MPLCONFIGDIR="$root/output/mpl"
"$py" town.py output/town.osm

# Every prettymapp process has its proxies on a dead port, so nothing here can reach a real server.
dead=http://127.0.0.1:9
export http_proxy=$dead https_proxy=$dead HTTP_PROXY=$dead HTTPS_PROXY=$dead ALL_PROXY=$dead all_proxy=$dead
offline=()
if unshare -rn true 2>/dev/null; then offline=(unshare -rn); echo yes > output/cut-off.txt; else echo no > output/cut-off.txt; fi
PYTHONHASHSEED=1 "$py" subject.py output/town.osm output/a & jobs_=($!)
(cd output/cwd && PYTHONHASHSEED=2 ${offline[@]+"${offline[@]}"} "$py" "$root/subject.py" "$root/output/town.osm" "$root/output/b") & jobs_+=($!)
(cd output/online-cwd && timeout 100 "$py" "$root/online.py" "$root/output/town.osm" "$root/output") & jobs_+=($!)
(cd output/traps-cwd && "$py" -W ignore "$root/traps.py" "$root/output/town.osm" "$root/output") & jobs_+=($!)
"$py" no_correction.py output/town.osm output/no-correction.png & jobs_+=($!)
for job in "${jobs_[@]}"; do wait "$job"; done
(cd output/cwd && find . -mindepth 1) > output/left-behind.txt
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
echo "prettymapp-poster-map: OK"
