# Railroad diagram of a number grammar from two text formats

## Intent and scope

- **Claim:** the npm CLI turns a grammar written as text into a standalone SVG with no browser, and the DSL and KDL forms of the same grammar give the same file.
- **Not covered:** the Python and Rust versions, parity between languages, custom CSS, long labels, fonts other than the default, animation.
- **Sources and licences:** [repository](https://github.com/tabatkins/railroad-diagrams), MIT. Checked 2026-12-26.
- **Environment:** Linux x86_64 cloud VM (Ubuntu 24.04, kernel 6.18), Node 22.24.0.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

- `number.dsl` and `number.kdl` describe the same grammar: an optional minus, digits, an optional fraction.
- Checks: exact version; labels in order; 2 terminals and 2 non-terminals; the SVG carries its namespace and a `<style>`; DSL output equals KDL output; a repeat run is byte-identical; text mode contains every label.

Run `./run.sh --record` once, inspect the output, then `./run.sh`, which must print `railroad-diagrams-grammar: OK`.

## Observation, after running

Pass, 2026-12-26, on `vm`. railroad-diagrams 4.0.1. All checks held. Inspected the SVG in Chromium: the optional minus branches below the line, both digit loops return underneath, the fraction bypass runs above, and every label sits inside its box.
