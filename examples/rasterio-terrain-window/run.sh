#!/usr/bin/env bash
# First run needs the network (PyPI); later runs use output/venv.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
# Another GDAL or PROJ install must not change the answers; the probes below show that it can.
unset GDAL_DATA PROJ_DATA PROJ_LIB PROJ_NETWORK GDAL_DRIVER_PATH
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
py=output/venv/bin/python
find output -mindepth 1 -maxdepth 1 ! -name venv -exec rm -rf {} +
$py inputs.py output/data
$py subject.py output/data output/a
# The second run has no network where Linux allows that, and a dead proxy everywhere.
offline=(env http_proxy=http://127.0.0.1:9 https_proxy=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 ALL_PROXY=http://127.0.0.1:9)
if unshare -rn true 2>/dev/null; then offline=(unshare -rn "${offline[@]}"); fi
"${offline[@]}" $py subject.py output/data output/b
$py decoy.py output/decoy
mkdir -p output/empty
bundled=$($py -c 'import importlib.util, pathlib; print(pathlib.Path(importlib.util.find_spec("rasterio").origin).parent / "proj_data")')
{
  echo "clean=$($py envprobe.py)"
  echo "PROJ_DATA to a folder without proj.db=$(PROJ_DATA=output/empty $py envprobe.py 2>/dev/null)"
  echo "PROJ_DATA to another install's data=$(PROJ_DATA=output/decoy $py envprobe.py)"
  echo "PROJ_LIB to another install's data=$(PROJ_LIB=output/decoy $py envprobe.py)"
  echo "PROJ_DATA to the wheel's own data=$(PROJ_DATA="$bundled" $py envprobe.py)"
  echo "GDAL_DATA to an empty folder=$(GDAL_DATA=output/empty $py envprobe.py)"
} > output/environment.txt
$py draw.py output/a output/stills
$py judge.py output
if [[ "${1:-}" == "--record" ]]; then
  cp output/summary.json expected/summary.json
  echo "recorded expected/summary.json"
  exit 0
fi
diff expected/summary.json output/summary.json
$py -c '
import json
for name in json.load(open("output/summary.json"))["failed"]: print("KNOWN FAIL:", name)'
echo "rasterio-terrain-window: OK"
