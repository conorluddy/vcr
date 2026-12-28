# Title written on stroke by stroke

## Intent and scope

- **Claim:** Tegaki writes a title on stroke by stroke in a seeked browser scene. Each frame depends only on the time asked for, and the finished frame is the same lettering the browser sets in that font.
- **Not covered:** the framework adapters, the web studio and font generator, scripts other than Latin, wrapped lines, plugins beyond one seed check, Safari and Firefox, macOS.
- **Sources and licences:** [Tegaki](https://github.com/gkurt/tegaki), MIT; Caveat font and the stroke data made from it, OFL-1.1 (`FONTS-LICENSE.md` in the package); harfbuzzjs, MIT. Checked 2026-12-28.
- **Environment:** Linux x86_64 cloud VM, Node 22, Chromium through Playwright 1.64.1.
- **Side effects:** writes only `node_modules/` and the ignored `output/` in this directory.

## Plan, before running

The title is "A river in winter", 150 px Caveat, on a transparent page: 4 s at 15 fps, written from 0.2 s to 3.4 s, then held. The scene drives the engine with controlled progress, the HarfBuzz shaper, and strokes clipped to the letter outlines (`clipText: 2`, the low end of the range the package suggests).

The independent reference is Chromium's own text: the same words in the same box, set with a plain `@font-face` from the full Caveat file. Letter positions come from DOM ranges on that text, not from Tegaki.

1. **Any order, same frame.** Shuffled captures equal sequential ones.
2. **Render is finished when `update()` returns.** The canvas read in the same task equals the canvas after two animation frames.
3. **Starts empty, ends finished.** Frame 0 has no ink; the held frames are identical.
4. **Ink only grows.** Between consecutive frames no pixel's alpha falls by more than 16 of 255 (room for antialiasing at a moving stroke end).
5. **Finished frame matches the static text.** Overlap (intersection over union of pixels at half alpha or more) is at least 0.90, and at most 1% of the ink lies more than 1 px outside the static text. Why 0.90: a Caveat stroke here is about 11 px wide, so moving it sideways by 1 px gives about (11 - 1) / (11 + 1) = 0.83. The bar is tighter than a 1 px misregistration.
6. **Reading order.** For each letter, take the static ink in the middle half of its box. The frame at which a quarter of it is inked never goes backwards from one letter to the next. The dots of "i" are the documented exception: each comes after the last letter of its word.
7. **Fonts without strokes.** A family name with no bundle throws. A character the bundle lacks appears whole, not written.
8. **Seed.** With the `variation` plugin, two engines with one seed draw the same, and another seed differs.
9. **CLI files.** `once` and `loop` SVGs placed inline can be paused and set to a time, and shuffled order equals sequential.

Measured but not gated: overlap of bare strokes (the library default) and of an engine with no shaper.

Wrong inputs, run every time, must fail: the static text moved 1 px and a different title (check 5), the frames reversed (check 4), the letters listed backwards (check 6), and the default uncontrolled clock (check 1).

Run `./run.sh --record` once, inspect the output, then `./run.sh`, which must print `tegaki-write-on: OK`.

## Observation, after running

**Partial**, 2026-12-28, on `vm`. Tegaki 1.1.0, harfbuzzjs 1.6.4, Node 22.24.0, Chromium 159.0.8154.112 (the installed build, not the one Playwright 1.64.1 pins). Every check passed except the dot order in check 6.

- **KNOWN FAIL, dot order.** Each "i" gets its dot first, then its stem (frames 12, 24 and 36 against 14, 26 and 38). The library defers only strokes its font data tags, and no Caveat glyph is tagged. Only EMS Allure, Italianno and Tillana, of the 13 bundled fonts, start with the stem. Setting `r: -1` on those dot strokes in a copy of the bundle put each dot after its word.
- **Finished frame.** Overlap 0.939, nothing further than 1 px outside. Bare strokes gave 0.927. The same static text moved 1 px gave 0.835 and a different title 0.307, so both wrong inputs failed.
- **No shaper registered.** Overlap fell to 0.650. Caveat swaps letterforms by context; without the shaper Tegaki draws the default ones at positions measured for the others, and the "t" comes out broken.
- **Growth.** No pixel ever lost alpha. With the frames reversed the largest drop was 255.
- **CLI files.** `once` is SMIL and `loop` is CSS keyframes, so they need different calls: `setCurrentTime` for one, the Web Animations API for the other. Both repeated exactly in shuffled order at ten times from 0 to 5.4 s. Only inline SVG was tried, not an `<img>`.

Inspected the contact sheet (ten moments, the static text, then bare strokes): letters appear left to right with uneven pen width, frame 0 is empty, and the last frame looks the same as the static text.

Changes made after the first runs:

- The first capture was blank. The engine writes `position: relative` and `width: auto` onto its container, which collapsed the page to the height of one line, and `overflow: hidden` then clipped the title. The container now sits inside a positioned wrapper.
- The dot region first covered the middle half of the letter box and held no ink, because Caveat leans right. It now runs from the middle of the box to half a width past it.
- The tagged-dots run and the count over the bundled fonts were added to explain the failed check. Bare strokes and the missing shaper are now recorded as pass or fail.
