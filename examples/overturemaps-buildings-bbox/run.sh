#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p output/home output/cache expected
export HOME="$PWD/output/home" XDG_CACHE_HOME="$PWD/output/cache"
[[ -x output/venv/bin/overturemaps ]] || {
  python3.12 -m venv output/venv
  output/venv/bin/pip -q --disable-pip-version-check install -r requirements.txt
}
# An unreachable source must fail the run.
releases="$(output/venv/bin/overturemaps releases list)" ||
  { echo "FAIL: Overture catalogue unreachable; nothing verified" >&2; exit 1; }
release=2026-12-16.0
grep -qx "$release" <<<"$releases" || {
  release="$(head -n 1 <<<"$releases")"
  echo "NOTE: pinned release 2026-12-16.0 is no longer published; using $release"
}
output/venv/bin/python -I check.py "$release"
if command -v magick >/dev/null; then magick output/footprints.svg output/footprints.png; fi
if [[ "${1:-}" == "--record" ]]; then cp output/checks.json expected/checks.json; echo "recorded expected/"; exit 0; fi
diff -u expected/checks.json output/checks.json
echo "OK: overturemaps-buildings-bbox"
