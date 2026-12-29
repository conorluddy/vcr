---
name: svgbob
description: Turn an ASCII drawing (boxes, lines, arrows, labels) into SVG with the svgbob CLI, keeping every character cell where the author put it. Load once svgbob has been chosen for a diagram still or a set of growing diagram states.
---

# Svgbob

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- A cell is 8 x 16 px and stays there. In four diagrams every joined line, arrowhead and label matched the text.
- For stills, or states to cut between. For automatic layout use `d2` or `graphviz`; for placement by direction, `pikchr`.
- Evidence: 0.7.6, Linux x86_64, partial. macOS, curves, circles and circuit symbols are untested.

**These go wrong without an error:**
- **Bare labels turn into drawing.** `snake_case`, `pre-render`, `a/b`, `f(x)`, `C++`, `a=b`, `a -> b` lost characters to lines (15 of 37 labels tried). `--open--` becomes a circle and `pen`. Put labels in double quotes; none of the 37 broke then. The text starts in the opening quote's cell; count both quotes in the box width.
- **A quoted label is not counted in the canvas width**, so one at the right edge is cut off. Keep a drawn character to its right.
- **`--scale 2` leaves text at 14px and strokes at 2.** Add `--font-size 28 --stroke-width 4`.
- **resvg dropped every label with the default font** and exited 0. Pass a family it has, and read its stderr.
- **Tabs count as one cell**, and a byte order mark, a combining accent, a joined emoji or quoted CJK pushes a wall out of line. Use spaces and composed accents. Bare CJK, two cells a character, held.

## Capability map
| Area | Reference | VCR |
| --- | --- | --- |
| Boxes, rounded corners, arrows, quoted text | [README](https://github.com/ivanceras/svgbob) | tested |
| Colour, stroke, font and scale options | `svgbob_cli --help` | tested |
| `# Legend:` classes, box-drawing characters | README | one case each |
| Curves, circles, dashed lines; Rust library, WASM | README, [docs.rs](https://docs.rs/svgbob/0.7.6) | untested |

## Install and doctor
```sh
cargo install --locked --root <project>/tools svgbob_cli --version 0.7.6
<project>/tools/bin/svgbob_cli --version   # svgbob 0.7.6
```
The cargo binary is `svgbob_cli`; Homebrew adds the name `svgbob` (untested). `vcr doctor` does not probe it.

## Smoke test
```sh
cd examples/svgbob-ascii-diagram && pnpm install && ./run.sh
# expect: svgbob-ascii-diagram: OK
```
The first run compiles for over a minute. One `KNOWN FAIL` line is expected (see States).

## Recipe
```
+----------+        +----------+
| "Script" |------->| "Parse"  |
+----------+        +----------+
```
```sh
svgbob_cli --font-family "JetBrains Mono" --background transparent in.bob -o out.svg
```
- No font is embedded. Labels drift when a character is not 8 px wide: at 14px a 0.6 em font was 11.6 px out after 30 characters and crossed the wall. Iosevka at 16px was exact.
- There is no `viewBox`, so CSS sizing does not scale an inline SVG. Add `viewBox="0 0 <width> <height>"` to the root.
- Inline SVGs share the `.svgbob` styles: a red and a blue one both came out blue. Give both the same colours, or use `<img>` (untested).
- Tag one shape with `{x}` inside it and end the file with `# Legend:` and `x = {fill:red}`. A malformed legend is ignored silently.
- Arrow tips stop 3 px short of a side wall and 7 px short of a top or bottom wall.

## States
- Add only to the right and below; a column added on the left shifts everything. The canvas grows (264x64 to 424x144), so align states at the top left.
- Nothing moved, but a box that gains a line changes from `<rect>` to `<line>` elements, and four corner pixels change by 16 of 255. Animate by position, not by matching elements.

## Troubleshooting
- `Illegal value for argument font-size`: whole numbers only.
- An unknown colour name exits 0. `build` exits 1 even when it worked.

## Official docs
- [Repository](https://github.com/ivanceras/svgbob), [crate](https://crates.io/crates/svgbob_cli/0.7.6)
