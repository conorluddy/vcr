#!/usr/bin/env bash
# Bake the crowd in two processes, check it against the fixture's own geometry, draw it.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output
mkdir -p output expected
pnpm exec tsx bake.ts output/bake.json
pnpm exec tsx bake.ts output/bake-2.json
pnpm exec tsx check.ts
pnpm exec tsx plot.ts
if [[ "${1:-}" == "--record" ]]; then cp output/facts.json expected/facts.json; fi
diff -u expected/facts.json output/facts.json
echo "OK: recast-crowd-bake"
