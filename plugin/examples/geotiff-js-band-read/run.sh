#!/usr/bin/env bash
# First run needs the network (PyPI); later runs use output/venv.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
[[ -d node_modules/geotiff ]] || { echo "run pnpm install in the repository first" >&2; exit 1; }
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
rm -rf output/data output/stills output/summary.json
output/venv/bin/python make_inputs.py output/data
node_modules/.bin/tsx src/check.ts 2> output/check.log || { cat output/check.log >&2; exit 1; }
if [[ "${1:-}" == "--record" ]]; then
  cp output/summary.json expected/summary.json
  echo "recorded expected/summary.json"
  exit 0
fi
diff expected/summary.json output/summary.json
node -e '
const { failed, controlsCaught } = JSON.parse(require("node:fs").readFileSync("output/summary.json", "utf8"));
if (!controlsCaught) { console.error("a wrong-input control was not caught"); process.exit(1); }
for (const name of failed) console.log(`KNOWN FAIL: ${name}`);'
echo "geotiff-js-band-read: OK"
