# RC low-pass with op-amp buffer, built step by step with Schemdraw

## Intent and scope

- **Claim:** a closed circuit written in Python with Schemdraw becomes one standalone SVG with real component symbols whose connections meet, and it can be revealed element by element without the parts already drawn moving.
- **Not covered:** timing diagrams, logic, flowcharts, the Matplotlib backend's output, `svgmath` path text, circuit simulation, macOS and renderers other than Chromium.
- **Sources and licences:** [Schemdraw](https://github.com/cdelker/schemdraw), MIT (`LICENSE.txt` in the 0.23 wheel). Inter from `@fontsource/inter`, OFL-1.1. Checked 2026-12-28.
- **Environment:** Linux x86_64 cloud VM, Python 3.12 or later, Node 22, Playwright's Chromium.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

`circuit.py` adds 13 elements in order: a sine source, 1.6 kΩ, 100 nF, a return wire and ground, then an op-amp buffer with feedback and an output pin. Matplotlib is installed in the venv on purpose, so the backend default is the wrong one unless the script pins it.

Checks on the SVG (`check.py`, with `netlist.py`, which knows nothing about Schemdraw and reads only the SVG file):

1. **Netlist.** Recognise each symbol by shape, join strokes only where endpoints coincide within 0.01 units, and compare the resulting nets with a netlist typed by hand. The op-amp's polarity comes from the drawn + and − marks.
2. **Loop.** Without the source, its two terminals are still joined through R1, C1 and wire.
3. **Can fail.** The same circuit with R1 moved 0.05 drawing units (1.8 SVG units, less than the 2-unit stroke, so hard to see) must fail check 1.
4. **Labels.** The text elements hold exactly the five expected strings.
5. **Repeat.** Two processes, one of them with Matplotlib hidden, write the same bytes. Without `schemdraw.use("svg")` the bytes come from Matplotlib.
6. **Viewer.** With a fake `xdg-open` first on PATH, `show=True` calls it (so the probe works) and `show=False` does not.
7. **Canvas.** Record the distinct viewBoxes over the 13 steps.

Checks in Chromium (`capture.ts`):

8. **Still parts.** Fitting each step's own SVG to a 1280x720 frame, measure how far the source symbol moves. With the final viewBox reused, it must move 0 px, and every step must be pixel-identical to revealing elements inside the finished SVG.
9. **Seek.** The reveal is captured in order and shuffled; frames must match.
10. **Standalone.** The file loaded as an `<img>` gives the same pixels as the inline SVG, so the embedded font works.
11. **Label metrics.** Rasterise with a wide border and look for ink outside the viewBox. The circuit's labels must stay inside; then the same measurement on deliberately wide strings at the drawing's edge.

Stop if a package cannot be installed or the shape reader cannot tell the symbols apart.

Run `./run.sh --record` once, inspect `output/contact.png`, then `./run.sh`, which must print `schemdraw-circuit-build: OK`.

## Observation, after running

Pass, 2026-12-28, on `vm` (Linux x86_64). Schemdraw 0.23, Python 3.13.18 venv, Matplotlib 3.11.2, Chromium 159.0.8154.112, Node 22.24.0. All checks held.

- **Netlist and loop:** the reader found one source, resistor, capacitor, ground and op-amp, and the four nets typed by hand. With R1 moved 1.8 units, `source.b`, `resistor.a` and `resistor.b` were each left alone and the loop did not close, so the check can fail.
- **Text, bytes, viewer:** five labels matched. Bytes were the same in a new process and with Matplotlib hidden. Unpinned, the same venv drew through Matplotlib. `show=True` opened the fake viewer once, `show=False` never.
- **Canvas:** 9 different viewBoxes over 13 steps, from 72 x 117 to 432 x 221. Fitting each to a 1280x720 frame moved the source by up to 582 px. With the final viewBox it moved 0 px, and all 13 frames were identical to revealing nodes inside the finished SVG.
- **Label metrics:** nothing in the circuit left the canvas. Widths come from a table of characters, so of 11 probe labels at the edge, `wwwwwwww` lost 11.3 units, `@@@@@@@@` 8.7, `WWWWWWWW` 3.6 and `MMMMMMMM` 1.2; ordinary words stayed within 0.1.
- **Inspected** `output/contact.png`, `output/contact-own-canvas.png` and `output/standalone.png`: correct symbols, joined corners, readable labels with real subscripts, nothing clipped. In the own-canvas sheet the source visibly jumps and shrinks.

Changes after the first recorded run: one check was added, `embedded_font_changes_the_image`, because `standalone_image_equals_inline` would also hold if both used a fallback font. Removing the `@font-face` turns the labels into the browser's serif, so the embedded font is really used. No planned check was changed. Before the plan was written, a draft with `Opamp()` and no leads hid the feedback wire along the triangle's back edge; `leads=True` fixed it.

Seen outside the fixture: Schemdraw writes `font-family="sans"` even when asked for `sans-serif`. That is not a CSS generic name. Chromium here resolved it through fontconfig, but `resvg_py` 0.6.0 drew it in a serif. That binding also rejected the file's `pt` size until `dpi=96` was passed.

This does not establish anything about other symbols, the `svgmath` path, resvg's handling of the embedded font, or macOS.
