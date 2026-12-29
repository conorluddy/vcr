#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
version=0.7.6
mkdir -p output expected
command -v cargo >/dev/null || { echo "svgbob-ascii-diagram: cargo is missing" >&2; exit 1; }
[[ -d node_modules/sharp ]] || { echo "svgbob-ascii-diagram: run pnpm install first" >&2; exit 1; }
bin=output/cargo/bin/svgbob_cli
# The first run compiles for a minute or two; later runs reuse the finished binary.
if [[ "$("$bin" --version 2>/dev/null || true)" != "svgbob $version" ]]; then
  CARGO_TARGET_DIR="$PWD/output/target" cargo install --locked --force --root "$PWD/output/cargo" svgbob_cli --version "$version"
  rm -rf output/target
fi
node_modules/.bin/tsx check.ts
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "svgbob-ascii-diagram: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "svgbob-ascii-diagram: OK"
