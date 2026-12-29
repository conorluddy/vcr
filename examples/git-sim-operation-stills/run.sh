#!/usr/bin/env bash
# Before and after stills of four Git operations with git-sim, judged against real Git. --record rewrites expected/.
set -euo pipefail
cd "$(dirname "$0")"
LIBEGL_URL="http://archive.ubuntu.com/ubuntu/pool/main/libg/libglvnd/libegl1_1.7.0-1build1_amd64.deb"
LIBEGL_SHA256="e549f7776216f7bd3b1c216729fb40a97a562e2eb7c563cde632b4931f9a4e57"
VENV="$PWD/output/venv"
export PYTHONDONTWRITEBYTECODE=1
mkdir -p output expected

if ! cmp -s requirements.txt output/requirements.installed; then
  PYTHON=""
  for candidate in python3.13 python3.12 python3; do
    if "$candidate" -c 'import sys; sys.exit(sys.version_info < (3, 12))' 2>/dev/null; then PYTHON="$candidate"; break; fi
  done
  [[ -n "$PYTHON" ]] || { echo "git-sim-operation-stills: needs Python 3.12 or later" >&2; exit 1; }
  rm -rf "$VENV"
  "$PYTHON" -m venv "$VENV"
  "$VENV/bin/python" -m pip --disable-pip-version-check -q install --only-binary :all: -r requirements.txt
  cp requirements.txt output/requirements.installed
fi

# skia-python needs libEGL.so.1. Without a system copy, unpack Ubuntu's package beside the fixture; nothing is installed.
if ! "$VENV/bin/python" -c 'import skia' 2>/dev/null; then
  if [[ ! -d output/libs ]]; then
    curl -fsS -o output/libegl1.deb "$LIBEGL_URL"
    echo "$LIBEGL_SHA256  output/libegl1.deb" | sha256sum -c --quiet
    dpkg-deb -x output/libegl1.deb output/libs
  fi
  export LD_LIBRARY_PATH="$PWD/output/libs/usr/lib/x86_64-linux-gnu"
  "$VENV/bin/python" -c 'import skia'
fi

(
  source ./env.sh
  "$VENV/bin/python" check.py
)
node_modules/.bin/tsx shots.ts
"$VENV/bin/python" check.py pixels

if [[ "${1:-}" == "--record" ]]; then
  cp output/summary.json expected/summary.json
  echo "git-sim-operation-stills: recorded expected/summary.json"
fi
diff -u expected/summary.json output/summary.json
# A check from the plan that fails stays in the record; the run passes only while it fails in the same way.
"$VENV/bin/python" - <<'PY'
import json
checks = json.load(open("output/summary.json"))["checks"]
for name, passed in checks.items():
    if not passed:
        print(f"git-sim-operation-stills: KNOWN FAIL: {name}")
print(f"git-sim-operation-stills: {sum(checks.values())} of {len(checks)} checks pass")
PY
echo "git-sim-operation-stills: OK (matches expected/summary.json)"
