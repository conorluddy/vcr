---
name: railroad-diagrams
description: Draw railroad (syntax) diagrams as standalone SVG from a text grammar with the railroad-diagrams CLI. Load when a scene must show a grammar, regular expression or command syntax; use d2 or graphviz for boxes and arrows.
---

# railroad-diagrams

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Turns sequences, choices, options and loops into the standard track diagram. No browser and no layout work.
- Output is a still. To animate it, place the SVG in a browser scene and move its groups from `t`.
- Boxes and arrows belong to `d2` or `graphviz`; hand-placed diagrams to `reladraw`.
- VCR evidence covers the npm CLI 4.0.1 on Linux x86_64 with one small grammar.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| CLI modes `standalone`, `svg`, `unicode`, `ascii` | [JS README](https://github.com/tabatkins/railroad-diagrams/blob/main/js/README.md#cli) | `standalone` and `unicode` tested |
| Indentation DSL and KDL input | [Input syntaxes](https://github.com/tabatkins/railroad-diagrams#input-syntaxes) | sequence, optional, one-or-more, terminal, non-terminal tested |
| Choices, stacks, groups, links, comments | same page | untested |
| JavaScript API | [JS README](https://github.com/tabatkins/railroad-diagrams/blob/main/js/README.md) | untested |
| Python and Rust versions | [repository](https://github.com/tabatkins/railroad-diagrams) | untested |

## Install and doctor
```sh
pnpm add railroad-diagrams@4.0.1
```
Project-local, so `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/railroad-diagrams-grammar && ./run.sh
# expect: railroad-diagrams-grammar: OK
```

## Recipe: grammar to SVG
```text
Sequence:
	Optional: skip
		Terminal: -
	OneOrMore:
		NonTerminal: digit
```
```sh
npx railroad-diagrams standalone -s dsl < number.dsl > number.svg
```
- Indent the DSL with tabs, one level per child.
- Use `standalone` for a file. The default `svg` mode is a fragment without its stylesheet.
- Pass `-s dsl` or `-s kdl`. Without it the input is evaluated as JavaScript, so never feed it text from outside.
- Box widths assume a standard monospace font. Keep that font, or check every label still fits its box (`TYPO-INSET`).

## Troubleshooting
- No failures were seen in the fixture.
- A label wider than its box: the README says widths are estimated, so shorten the label or keep the default font (documented, not reproduced here).

## Official docs
- [Repository and input syntaxes](https://github.com/tabatkins/railroad-diagrams)
- [JavaScript README](https://github.com/tabatkins/railroad-diagrams/blob/main/js/README.md)
