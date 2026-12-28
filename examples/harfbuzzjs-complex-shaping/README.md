# Arabic, Devanagari and kerned Latin shaped in Node

## Intent and scope

- **Claim:** harfbuzzjs, running in Node, turns a string and a pinned font into glyph ids, positions and outlines that a scene can draw as plain SVG paths, and the result is the text a browser would paint.
- **Not covered:** other scripts, fonts, weights, variable fonts, vertical text, colour glyphs, custom features, justification, the browser build, and the subset WASM file.
- **Sources and licences:** [harfbuzzjs](https://github.com/harfbuzz/harfbuzzjs), MIT (shipped `LICENSE`). Fonts Noto Sans Arabic, Noto Sans Devanagari and EB Garamond from `@fontsource/*`, OFL-1.1. Checks only: fontkit (MIT) and wawoff2 (MIT).
- **Environment:** Linux x86_64 cloud VM, Node 22.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

An exploratory probe came first, to learn the API and which files the package reads. It showed total advances agreeing with fontkit, and raw WOFF2 being accepted without an error. No pixels had been compared when the checks below were written.

Fonts ship as WOFF2 only, so `wawoff2` (Google's decoder as WASM) unpacks them to TrueType for harfbuzzjs. fontkit and Chromium read the original WOFF2, so a decoding fault would show up as a difference.

Two references:

- **fontkit** has its own shaping code in JavaScript, so it is an independent engine.
- **Chromium** embeds HarfBuzz, so it is an independent integration, font loader and rasteriser, not an independent engine.

Checks, for four strings (Arabic with vowel marks, plain Arabic, Devanagari, Latin with kerning and a ligature):

1. The set of placed glyphs (id, x, y) and the total advance equal fontkit's.
2. The total advance is within 0.5 px of Chromium's text width at 1000 px.
3. Outlines filled from harfbuzzjs differ from Chromium's own text on at most 1% of ink pixels at 160 px.
4. Controls that must fail: one unshaped glyph per character fails 1, 2 and 3 for every string; dropping only the mark offsets keeps the Arabic width right but fails 3.
5. 50 repeats in one process, and a second process, give the same bytes.
6. Left to the caller: `سنة ١٢٣` as one buffer differs from Chromium and matches once the caller splits and orders the runs; Latin letters missing from the Arabic file become glyph 0; a newline does not start a line.
7. Raw WOFF2 bytes give a face with no characters, and no error.

Run `./run.sh --record` once, inspect `output/sheet.png`, then `./run.sh`, which must print `harfbuzzjs-complex-shaping: OK`.

## Observation, after running

Pass, 2026-12-28, on `vm` (Linux x86_64, Node 22.24.0). harfbuzzjs 1.6.4, which reports HarfBuzz 15.0.0; fontkit 3.1.1; wawoff2 2.0.1; Playwright 1.64.1 driving Chromium 159.0.8154.112 (the container build, not the one Playwright pins).

| String | Width, units (unshaped) | Chromium width at 1000 px | Ink pixels that differ | Unshaped | Offsets dropped |
| --- | --- | --- | --- | --- | --- |
| Arabic with marks | 4937 (7147) | 4936.99 | 0.73% | 91.9% | 27.5% |
| Arabic | 4818 (6831) | 4817.99 | 0.29% | 91.3% | 7.9% |
| Devanagari | 6596 (8951) | 6595.99 | 0% | 79.5% | 0% |
| Latin | 5929 (6504) | 5928.99 | 0.03% | 86.3% | 0.03% |

- Placed glyphs and widths equalled fontkit's for all four strings. The unshaped control failed all three comparisons every time.
- Dropping the offsets left the Arabic widths exactly right while the marks were misplaced, so a width check alone does not prove correct shaping. The Devanagari and Latin strings use no offsets, so mark positioning is shown for Arabic only.
- The 0.73% is edge rounding: in a one-off run at 320 px it fell to 0.07%.
- `سنة ١٢٣` in one buffer has the right width (3589) but reads ٣٢١, with 45% of ink pixels different. Split into runs it matches (0.43%).
- **Change after the first run:** check 6 first failed even with the runs split, because `guessSegmentProperties` also marks a run of Arabic-Indic digits right-to-left. The caller now sets that run to `Direction.LTR`. The threshold did not change.
- Raw WOFF2 gave a face with 0 characters and no error.
- Inspected `output/sheet.png`: columns one and two look the same in every row, with joined Arabic, marks on their letters, Devanagari conjuncts and the reph in place, and the `ffi` ligature. Column three shows disconnected Arabic letters, visible viramas, loose kerning and reversed digits. Nothing is clipped.
