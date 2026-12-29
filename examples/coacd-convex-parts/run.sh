#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 OMP_WAIT_POLICY=passive
PYTHON="${PYTHON:-python3}"
[[ -d node_modules/@dimforge/rapier3d-compat ]] || { echo "Run pnpm install at the repository root first." >&2; exit 1; }
mkdir -p output expected
# The virtual environment is kept between runs.
find output -mindepth 1 -maxdepth 1 ! -name venv -exec rm -rf {} +
if ! cmp -s requirements.txt output/venv/installed.txt; then
  rm -rf output/venv
  "$PYTHON" -m venv output/venv
  output/venv/bin/pip install -q --disable-pip-version-check --only-binary :all: -r requirements.txt
  cp requirements.txt output/venv/installed.txt
fi
py=output/venv/bin/python

# Separate processes, side by side. The first three repeat the same work with 1, 2 and 4 threads.
jobs=()
split() { OMP_NUM_THREADS="$1" "$py" split.py "$2" "output/$3.json" > "output/$3.log" 2>&1 & jobs+=("$!:$3"); }
split 1 default default-1
split 2 default default-2
split 4 default default-4
split 1 sweep-cup sweep-cup
split 1 sweep-rest sweep-rest
split 1 scaled scaled
split 2 traps traps
for job in "${jobs[@]}"; do
  wait "${job%%:*}" || { cat "output/${job#*:}.log" >&2; exit 1; }
done

$py judge.py bake
node drop.mjs output/drops.json output/rest.json
$py sheet.py &
sheet=$!
$py judge.py
wait "$sheet"
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "coacd-convex-parts: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "coacd-convex-parts: OK"
