#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rm -rf output && mkdir -p output expected
cli=node_modules/railroad-diagrams/cli.js
node $cli standalone -s dsl < number.dsl > output/dsl.svg
node $cli standalone -s dsl < number.dsl > output/dsl-repeat.svg
node $cli standalone -s kdl < number.kdl > output/kdl.svg
node $cli unicode -s dsl < number.dsl > output/diagram.txt
node check.mjs
if [[ "${1:-}" == "--record" ]]; then cp output/result.json expected/result.json; echo "railroad-diagrams-grammar: recorded expectations"; exit 0; fi
diff -u expected/result.json output/result.json
echo "railroad-diagrams-grammar: OK"
