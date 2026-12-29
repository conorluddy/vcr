#!/usr/bin/env bash
# Builds output/venv (PyPI, first run only), compiles Newton's kernels once, bakes on up to four cores, then checks.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
PYTHON="${PYTHON:-python3}"
mkdir -p output expected
if ! cmp -s requirements.txt output/venv/requirements.txt; then
  rm -rf output/venv output/warp-cache output/compile
  "$PYTHON" -m venv output/venv
  output/venv/bin/pip --disable-pip-version-check install -q -r requirements.txt
  cp requirements.txt output/venv/requirements.txt
fi
find output -mindepth 1 -maxdepth 1 ! -name venv ! -name warp-cache ! -name compile -exec rm -rf {} +
bake() { output/venv/bin/python bake.py "$@" 2>> output/bake.log || { cat output/bake.log >&2; return 1; }; }
if [[ ! -f output/compile/warm.npz ]]; then
  echo "compiling kernels (first run only, about a minute)"
  bake output/compile warm
fi
bake output/bake drape drape_2x10 drape_no_collide strip_1e3 strip_1e6 strip_drag uncoloured &
one=$!
bake output/again --one-core drape &
two=$!
bake output/bake drape24 fall fall_100_substeps fall_from_100m catenary_5x5 catenary_soft swing_10_iterations &
three=$!
bake output/bake swing catenary drape_8_substeps drape_default_bending drape_default_radius self_contact_default
for job in "$one" "$two" "$three"; do wait "$job"; done
output/venv/bin/python check.py
output/venv/bin/python draw.py
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; fi
diff -u expected/result.json output/result.json
if grep -q false expected/result.json; then echo "KNOWN FAIL: see expected/result.json"; fi
echo "OK: newton-cloth-bake"
