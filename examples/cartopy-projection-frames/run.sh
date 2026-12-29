#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1 MPLBACKEND=Agg
unset CARTOPY_DATA_DIR
mkdir -p output expected
# The virtual environment and the checksummed Natural Earth files are kept between runs.
find output -mindepth 1 -maxdepth 1 ! -name venv ! -name data -exec rm -rf {} +
# Keeps Cartopy's and Matplotlib's own caches inside this example.
export XDG_DATA_HOME="$PWD/output/xdg" MPLCONFIGDIR="$PWD/output/mpl"
if ! cmp -s requirements.txt output/venv/installed.txt; then
  rm -rf output/venv
  python3.12 -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check -r requirements.txt
  cp requirements.txt output/venv/installed.txt
fi
py=output/venv/bin/python
$py fetch.py
export CARTOPY_DATA_DIR="$PWD/output/data/cartopy"
$py draw.py output/a
$py draw.py output/b reverse
$py traps.py
$py judge.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "cartopy-projection-frames: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "cartopy-projection-frames: OK"
