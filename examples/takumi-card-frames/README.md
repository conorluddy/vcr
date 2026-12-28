# Text-heavy grid card and CSS animation frames without a browser

## Intent and scope

- **Claim:** Takumi renders a text-heavy grid card, written once as React elements, to a PNG in Node without a browser, with every box and every word where Chromium puts it for the same markup, CSS and fonts. One frame of a CSS animation renders alone from its time.
- **Not covered:** CJK, emoji (Takumi fetches Twemoji images unless `emoji: false`), images, gradients and other paint fidelity, the WebAssembly build, animated WebP/APNG/GIF quality, macOS, speed.
- **Sources and licences:** [Takumi](https://github.com/kane50613/takumi), `takumi-js` 2.24.2, MIT OR Apache-2.0; its native binary also carries MPL-2.0 Rust crates and the Geist font (OFL-1.1). Inter and Noto Sans Arabic from Fontsource, OFL-1.1. React, MIT; sharp, Apache-2.0. Checked 2026-12-28.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory. No network at run time.

## Plan, before running

The same React element tree goes to Takumi directly and to Chromium as static markup, with the same CSS and font bytes. Positions come from pixels: the scene is rendered once per box or word with only that one painted black, and its bounding box is read (pixels at least half dark for boxes, any visible ink for words). The same reader measures Chromium's screenshot. Chromium's DOM rectangles are the second reference.

1. **Boxes.** Every box edge is within 1 px of `getBoundingClientRect`.
2. **Line breaks.** Each word is put on a line from its ink and its block's top edge, then read left to right. Every block gives the same lines as Chromium's `Range` rectangles, including a right-to-left Arabic paragraph and an English one with Arabic inside.
3. **Word positions.** Each word's ink box is within 1 px of the ink box in Chromium's screenshot on all four sides.
4. **Wrong inputs fail.** The same comparison must fail when only Takumi gets 0.6 px letter spacing, and when Takumi gets no Inter.
5. **Frames by time.** 30 frames at 15 fps, each from its time alone. A linear box is within 1 px of `50 + 250t`; an eased box is within 1 px of Chromium's own paused animation. Shuffled order equals sequential, and frame 7 is not within 1 px of the position for frame 8.
6. **Repeatability.** The card and all frames have the same PNG bytes in a second process.
7. **`renderAnimation`.** Each page of the lossless WebP has the same pixels as the frame rendered alone.
8. **No system fonts.** Asking for a common system family gives the same bytes as asking for a family that does not exist, and Arabic without an Arabic font is reported as undrawn.
9. **CSS that differs.** Found by trying about 60 features before writing this plan: `::first-line`, `::first-letter`, `body` rules on an HTML fragment and the default `box-sizing`. Record for each whether Takumi matches Chromium and whether it warns. `perspective` is the control that does warn.

Stop conditions: the package does not install or needs a network call at render time.

Run `./run.sh --record` once, inspect the output, then `./run.sh`, which must print `takumi-card-frames: OK`.

## Observation, after running

Partial, 2026-12-28, on `vm` (Linux x86_64, Node 22.24.0). `takumi-js` 2.24.2; Playwright 1.64.1 driving Chromium 159.0.8154.112 (the container's build, not the pinned one). Everything passed except check 7. Worst cases below are from the ignored `output/measured.json`.

- **Card.** 10 boxes, worst edge 0.5 px from the DOM rectangle. All 81 words have exactly the same ink box as in Chromium's screenshot, and all 5 blocks break the same, bidi included. The two pictures are not byte-identical: the worst pixel differs by 15 of 255. No warnings.
- **Wrong inputs.** 0.6 px letter spacing changed the lines and moved a word 649 px. Without Inter, Takumi drew its built-in Geist font and warned; the lines happened to match, and only the word positions caught it (23 px). So line breaks alone would have been a weak check.
- **Frames.** Linear box within 0.08 px of the formula, eased box within 0.48 px of Chromium. Shuffled order and a second process gave the same bytes. The residue comes from time, not drawing: `timeMs` is rounded to a whole millisecond (66.67 gives the bytes of 67, not 66).
- **KNOWN FAIL, check 7.** Only 20 of 30 `renderAnimation` pages equal the frame rendered alone at `1000 * i / 15` ms. `renderAnimation` drops the fraction where `render` rounds it. All 30 pages equal the frame rendered at `Math.floor(1000 * i / 15)`.
- **Fonts.** Five common system families gave the same bytes as a missing family, although Chromium found four of them on this machine. Arabic without an Arabic font is reported as undrawn. One run of `check.ts --hashes` under `strace -f -e trace=file,network` opened three font files, all from `node_modules/@fontsource`, and made no network connection.
- **CSS that differs without a warning.** `::first-line` and `::first-letter` do nothing. `body` rules do not match when the HTML is a fragment. The default `box-sizing` is `border-box`; setting `content-box` matches Chromium. `perspective` and `rotateY` are also ignored, with a warning.
- **Added after the first run:** the same card as an HTML string gives the same bytes as the React tree; the whole-millisecond comparison that explains check 7; and the `timeMs` rounding check. No predeclared check was changed.
- **Looked at** `output/sheet.png` and `output/card-takumi.png`: the card is complete, nothing is clipped or overlapping, Arabic is joined and reads right to left, and the two boxes move as declared.
