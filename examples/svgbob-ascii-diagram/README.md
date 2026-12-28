# Svgbob: ASCII drawing to SVG, cell for cell

## Intent and scope

- Tool: `svgbob_cli` 0.7.6 (library `svgbob` 0.7.6) from crates.io, built by `run.sh` with `cargo install --locked --root output/cargo`. Nothing is installed on the machine.
- Claim: svgbob turns an ASCII drawing into an SVG that keeps the author's layout (boxes, lines, arrows and labels at their character cells), byte-identical on repeat and offline, usable as a still or as successive states.
- Exclusions: macOS, the library and WASM routes, `build` batch mode beyond one run, curves and circles, circuit symbols, how good the diagram looks, animation of the states.
- Sources, checked 2026-12-28: [repository](https://github.com/ivanceras/svgbob), crates.io (publisher `ivanceras`, 2025-01-27), the crate source for 0.7.6, `svgbob_cli --help`.
- Input: authored here (`diagrams/*.bob`). Output: ignored `output/`.

## Plan, before the first run

A cell is 8 x 16 px. The judge (`check.ts`) never reads svgbob's own model. It reads the character grid by a rule of its own: `-` joins left and right, `|` up and down (and sideways where a `-` runs into it), `+` and a rounded corner (`.` above, `'` below) any neighbour that points back, an arrowhead only its tail. Two neighbouring cells are joined when each points at the other. It then walks the drawn geometry in Chromium and asks which cell edges carry ink.

1. **Joins.** In the four diagrams, the joined cell edges found in the SVG equal those read from the text: none missing, none extra.
2. **Arrowheads.** One arrowhead in each arrow cell, pointing the way its character does, and none elsewhere.
3. **Labels.** Each label character starts inside its own cell, and the text is exactly that of the drawing.
4. **States.** From state 1 to 2 to 3, everything drawn earlier stays where it was (Chromium pixels inside the old ink, except cells whose characters changed). Canvas size is recorded for each state.
5. **Repeat.** Two runs are byte-identical, and a run with no network (`unshare -n` where allowed) gives the same bytes.
6. **Renderers.** resvg (if on `PATH`) and sharp draw the same picture as Chromium: same size, ink in the same cells.

The judge must reject wrong input: state 1's SVG is judged against a text with one line character removed, against one shifted a column, and against one with an arrow reversed.

Recorded, not predicted: labels with characters svgbob draws with, quoted labels, tabs, CRLF, box-drawing characters, CJK and emoji, trailing spaces, empty input, long labels in a proportional and a 0.6 em font, `--scale`, colours, and bad options.

The output for state 3 had been looked at once when this list was written; the sideways rule for `|` was added then, before the judge existed.

Stop if the picture disagrees with a passing check. A failed check stays as KNOWN FAIL.

## Observation, 2026-12-28

Partial. Linux x86_64, svgbob 0.7.6 built with cargo 1.100.1, Chromium 159.0.8154.112, sharp 0.35.5, and resvg 0.47.0 built outside the example. The first run compiles for about 75 seconds; later runs take under 20.

- **Layout: pass.** 60, 88, 156 and 202 joined cell edges in the four diagrams, all found, no others. All 10 arrowheads and 78 label characters are in their cells.
- **The judge can fail.** A removed line character gave 2 extra joins, a one-column shift gave missing joins and moved labels, a reversed arrow gave 2 arrow differences. A shifted drawing also fails the state check (523 pixels of earlier ink lost).
- **States: KNOWN FAIL, by 4 pixels a step.** A box standing alone is one `<rect>`; once a line joins it, svgbob draws it as separate `<line>` elements, and its four outer corner pixels go from 0 to 16 out of 255. Nothing moves. The canvas grows with the drawing: 264x64, 264x144, 424x144.
- **Repeat: pass**, also with no network interface (`unshare -rn`).
- **Renderers: pass for shapes** in sharp and resvg. With the default font on this machine resvg 0.47.0 drops every label, prints "No match for ... font-family" and exits 0.
- **Silent failures** are listed in `expected/result.json`: 15 of 37 bare labels lost characters to drawing, none did when quoted. The cases cover tabs, byte order marks, quoted CJK, combining accents, joined emoji, quoted labels past the right edge and `--scale`.

Seen on the contact sheet: clean boxes and arrows matching the text beside them, arrow tips stopping 3 px short of a side wall and 7 px short of a top or bottom wall, `snake_case` with a floating dash, `go (now)` with arcs through the letters, and a quoted label cut off entirely.

Changed after the first run, none to make a check pass unnoticed:

- The state check first counted every changed pixel outside edited cells, which included new ink reaching a wall and new letters overhanging a cell. It now follows the plan (earlier ink only). It still fails, on the corner pixels. "Earlier ink in place" was added beside it.
- The renderer check first included text, but the page's web font never reaches sharp or resvg. It now compares shapes; text is reported apart.
- Added: labels touching a line, arrow gaps, the legend colour, the `viewBox` and `--scale` remedies.

Licence: the crate says Apache-2.0 and ships no licence file; the repository has one. The Linux build's tree has 99 crates, all under permissive licences by their manifests (MIT, Apache-2.0, BSD, Zlib, Unlicense, Unicode); no GPL or LGPL. `phf_macros`, `sauron-core`, `sauron-macro` and `syn_derive` also ship no licence file. No font is bundled.
