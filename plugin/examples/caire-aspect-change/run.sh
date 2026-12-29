#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
OUT="$PWD/output"
export PYTHONDONTWRITEBYTECODE=1
mkdir -p "$OUT" expected

GO="${GO:-$(command -v go || echo /usr/local/go/bin/go)}"
if [[ ! -x "$OUT/bin/caire" ]]; then
  # The tags drop Gio's window back ends, so no Wayland, X11, Vulkan or EGL headers are needed.
  GOPATH="$OUT/go" GOBIN="$OUT/bin" GOCACHE="$OUT/gocache" GOFLAGS="-p=2 -modcacherw" GOTOOLCHAIN=local \
    "$GO" install -tags nowayland,novulkan,nox11,noopengl github.com/esimov/caire/cmd/caire@v1.6.1
fi
"$GO" version -m "$OUT/bin/caire" > "$OUT/build-info.txt"
grep -qP '\tmod\tgithub.com/esimov/caire\tv1\.6\.1\t' "$OUT/build-info.txt"

VENV="$OUT/venv"
if [[ ! -x "$VENV/bin/python" ]] || ! cmp -s requirements.txt "$VENV/requirements.txt"; then
  rm -rf "$VENV"
  PY="$(command -v python3.12 || command -v python3)"
  "$PY" -m venv "$VENV"
  "$VENV/bin/python" -m pip --disable-pip-version-check -q install -r requirements.txt
  cp requirements.txt "$VENV/requirements.txt"
fi

rm -rf "$OUT/work"
"$VENV/bin/python" check.py
if [[ "${1:-}" == "--record" ]]; then
  cp "$OUT/facts.json" expected/facts.json
  echo "recorded expected/facts.json"
else
  diff expected/facts.json "$OUT/facts.json"
fi
grep -o '"[a-z_]*": "KNOWN FAIL[^"]*"' "$OUT/facts.json" || true
[[ "${1:-}" == "--record" ]] || echo "caire-aspect-change: OK"
