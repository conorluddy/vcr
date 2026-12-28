# Markdown outline states as mind map frames

## Intent and scope

- **Claim:** the `markmap` command turns a Markdown outline into a static SVG or PNG mind map, offline, and successive states of the outline can be rendered as frames.
- **Not covered:** the interactive page, seeking the library's own transitions, OPML, cards and minimal themes, right-to-left maps, very large outlines, visual taste, macOS, speed.
- **Sources and licences:** [markmap](https://github.com/markmap/markmap), `@markmap/cli` 1.2.1, MIT. resvg-js (MPL-2.0) and sharp (Apache-2.0) only draw the output a second time. Checked 2026-12-28.
- **Which package:** `@markmap/cli` and `markmap-cli` have the same publisher and repository on npm. `markmap-cli` 0.18.13 is marked deprecated, "Replaced by @markmap/* in 1.0.0", and the repository's `packages/cli` is `@markmap/cli` 1.2.1.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory. No network at run time.

## Plan, before running

Written after reading the installed source and before any export. Six states of one outline (headings, nested lists, an ordered list, one label used under two parents) go through the command, one process each, as SVG and PNG.

1. **Tree.** A line parser in `outline.ts`, which shares no code with markmap, lists every heading and item with its ancestors. The same list is read back from the SVG in Chromium by geometry alone: a link's two ends must land on the underlines of two labels. The lists are equal for every state.
2. **Geometry.** No two label boxes overlap, every label and link is inside the picture, and no label is more than 1 px wider in Chromium than the line drawn under it.
3. **PNG pixels.** The PNG is twice the SVG size, and each label's ink box in it is within 1 SVG px of the ink box in Chromium's screenshot of the SVG at the same scale.
4. **Wrong inputs fail.** Check 1 must fail against a map whose outline has one item moved to another parent. Check 3 must fail against a PNG with two labels swapped.
5. **Repeatability.** SVG and PNG bytes are the same in a second process, in reverse order, from another working directory and through stdin.
6. **Usable as frames.** Between one state and the next, the picture size stays the same and every label that is in both stays within 1 px. From the source this should fail, because the picture is cropped to its content. Also recorded: whether node ids and colours survive, and what stays fixed when all states are given one shared viewBox.
7. **Offline and self-contained.** No connection is attempted during an export, with a control that shows the block works. Neither SVG nor HTML refers to anything outside itself, fonts included.
8. **Other SVG renderers.** resvg and sharp draw every label and every link that Chromium draws, with the same colours. The colours are CSS variables, so this is in doubt.
9. **Silent failures.** For each probe, record the labels drawn, the exit code and what was reported: styled text, code, link, math, local, missing and remote images, CJK, a long label with and without `wrapWidth`, folds, empty and heading-less input, HTML, paragraphs, tables and code blocks.

Stop conditions: the package does not install, or an export needs the network or a browser of its own.

Run `./run.sh --record` once, inspect the output, then `./run.sh`, which must print `markmap-outline-states: OK`.

## Observation, after running

Partial, 2026-12-28, on `vm` (Linux x86_64, Node 22.24.0). `@markmap/cli` 1.2.1; Playwright 1.64.1 driving Chromium 159.0.8154.112 (the container's build, not the pinned one). The tree, PNG, repeatability and offline checks passed. Check 6 failed, and so did checks 2, 7 and 8 for the SVG exactly as exported. Measurements are in the ignored `output/measured.json`.

- **Tree.** 75 labels over six states, each once and under the right ancestors, "Review" under two parents included. No labels overlap and nothing is cut off.
- **PNG.** Every label's ink box is within 0.5 px of Chromium's, once Chromium is given the font the layout was measured in.
- **Wrong inputs.** One item moved to another parent failed check 1. Two swapped labels put ink 55 px off and failed check 3.
- **Repeats.** All 12 files had the same bytes in a second process, in reverse order, through stdin and from another directory.
- **KNOWN FAIL, check 6.** The picture is cropped to its content, so its size changed from 571 x 98 to 1026 x 312 px over the six states. Of 55 labels carried from one state to the next, 41 stayed within 1 px and the others moved by up to 55 px. A shared viewBox holds the size and the root still, but then only 6 labels stay and the rest move by up to 38 px, because the tree is centred on its root. Movement is vertical only. `data-node-id` and colour stayed the same for all 55, so a scene can match labels by id and move them itself.
- **KNOWN FAIL, checks 2 and 7, fonts.** The SVG names a stack of system fonts and embeds none. On this one machine markmap measured Liberation Sans while Chromium drew Inter for the same stack, so labels ran up to 10.5 px past their lines. The fixture repeats it with a packaged Inter. Apart from fonts the SVG refers to nothing outside, and the HTML page shows all labels with no request.
- **KNOWN FAIL, check 8.** resvg and sharp draw the exported SVG as a black rectangle with exit code 0, because every colour is a CSS `var()`. After replacing the variables with their values and the font stack with `Helvetica, Arial, sans-serif`, both drew all 20 labels within 0.5 px of Chromium and all 19 links in the right colour. There is no `foreignObject` in the output.
- **Offline.** No connection attempts under the preloaded block, whose control was caught. `strace -f -e trace=network` on one SVG and one PNG export showed no internet socket, and all exports in a first probe worked under `unshare -rn`. No browser is used or downloaded.
- **Silent failures**, all with exit code 0 and no message: `costs $5 and $6` is drawn as a formula, and `\$` avoids it; paragraphs, code blocks and tables are left out except for a grey dot; an empty file or a lone paragraph gives an empty picture; a list without a heading, or two top-level headings, gets an empty root; broken front matter is ignored; folded children are left out; a label never wraps unless `wrapWidth` is set. A missing image becomes its alt text, reported for SVG but not for PNG. A remote image becomes its alt text and is never reported. An SVG image is drawn in the PNG, but is alt text in the SVG.
- **Changed after the first run.** Check 3 first failed because Chromium drew another font, so checks 2 and 3 now give Chromium `Helvetica, Arial, sans-serif`; the exported file's own misfit is reported above. Added: the packaged Inter, the prepared SVG in resvg and sharp, the HTML page's labels, formula counts and the vector image. No tolerance was changed.
- **Fonts and other machines.** The measured font depends on what is installed. Check 3 may need another family in `MEASURED_FONT` elsewhere.
- **Licences.** The installed packages are MIT, ISC, BSD-3-Clause, Apache-2.0, BlueOak-1.0.0 and WTFPL (`d3-flextree`). `format` 0.2.2 declares no licence field. The `@napi-rs/canvas` binary's own list adds MPL-2.0, FreeType and ICU terms. No GPL or LGPL.
- **Looked at** `output/sheet.png`: six readable maps with the root still and branches spreading up and down, then the black resvg frame, the prices drawn as a formula, and the notes reduced to dots.
