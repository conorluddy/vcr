# Word cloud positions from d3-cloud, judged by glyph pixels

## Intent and scope

- Tool/version: `d3-cloud` 2.0.1, measuring with `@napi-rs/canvas` 1.2.1 and `skia-canvas` 4.0.1 in Node, and with Chromium's own canvas.
- Claim: from words with sizes and a seeded random function, d3-cloud returns positions for a word cloud with no overlapping words, repeatably, which a scene can draw as SVG or canvas in the same font.
- Independent judge: `judge.html` draws every placed word alone in Chromium with the shipped font and reads the glyph pixels back. It uses the documented drawing contract (centre of the text, on the alphabetic baseline) and none of d3-cloud's sprites or bounds.
- Input: 65 hand-written words with whole-number sizes (`layout.js`), Inter Bold from `@fontsource/inter` 6.0.0 under a private family name, so an Inter installed on the machine cannot stand in for it.
- Exclusions: image sprites, custom strategies, letter spacing, variable fonts, right-to-left text, speed, and any platform but the one below.
- Docs: the README, `MIGRATING.md` and types in the package, checked 2026-12-28.
- Environment: Linux x86_64, Node 22. Output goes to ignored `output/`.

## Plan, before running

A probe before this plan showed which backends load; no check had been run. 2.x has no `start()`, `timeInterval()` or word mutation, so those traps are tested as their 2.x equivalents.

"Shared" pixels have any ink at all (alpha above 0) from two words. "Outside" pixels have ink beyond the layout box, on a surface 240 px larger on each side.

Checks, with what would fail each:

1. `placed`: every word comes back once, for three backends, level and turned words, five seeds. Fails if a word is dropped.
2. `no-overlap`: 0 shared pixels in all 30 layouts, drawn on canvas. Fails if a mask misses ink or a backend's glyphs differ from the browser's.
3. `inside`: 0 outside pixels in the same layouts, with `overflow(false)`.
4. `svg`: checks 2 and 3 for the seed 1 layouts drawn as SVG `<text>`.
5. `scaled`: no overlap when the same positions are drawn at 0.5, 1.5 and 3 times the size.
6. `padding`: with padding p, solid pixels of two words are never closer than 2p, for p = 1, 2, 5.
7. `repeat`: two processes write the same bytes, and layouts read no clock and set no timer.
8. `growing`: adding a word with `place()` moves no other word, and so does `erase()` followed by a larger version.
9. `scene`: a scene that lays out in the browser and moves between two clouds gives the same frames in shuffled order, and both resting clouds pass 2 and 3.

Wrong inputs that must fail: one word moved onto its neighbour (2); positions shifted by 40 px (3); a layout measured with a misspelt font family (2); a web font that loads after the layout (2).

Traps recorded as facts: default random, a random function used twice, a layout used twice, words that do not fit, `overflow` left at its default, input order, long words, zero, negative, missing, fractional and `NaN` sizes, empty text, repeated words, text the font lacks, padding 0, `require`, rebuilding a cloud with one more word.

Stop if no canvas backend loads in Node. A failed check stays as `KNOWN FAIL`.

## Changes after the first run

All nine checks passed on the first run. Reviewing it changed these, and none was loosened:

- **`scene`** first sampled 12 frames at 4 fps and passed. A full capture at 30 fps then found 4 frames of 90 that depended on capture order (see "Resizing text"). The scene now keeps every word's size, and the check covers every frame of the move at 30 fps.
- **`inside`** also covers two clouds that fill the box; the first ones hardly reach its edge.
- **`padding`** now fails if no neighbouring word is found.
- The sideways shift is 640 px, not the 40 px planned, because a small cloud shifted by 40 px stays inside.
- Added as facts: smallest first, dropped words that had room, the shrinking loop, sizes drawn unrounded, and the library's default padding of 1 with other seeds.

## Observation, after running

Run 2026-12-28 on `vm`, Linux x86_64, Node 22.24.0, Chromium 159.0.8154.112. Result: **pass**.

| Check | Observed |
| --- | --- |
| `placed` | 65 of 65 words in all 30 layouts |
| `no-overlap` | 0 shared pixels in 30 layouts, about 127,000 inked pixels each |
| `inside` | 0 outside pixels, also in the two full clouds |
| `svg` | 0 shared and 0 outside in 6 layouts; ink within 0.01% of canvas |
| `scaled` | 0 shared at 0.5, 1.5 and 3 times the size |
| `padding` | closest solid pixels 3, 5 and 11 px apart for padding 1, 2 and 5 |
| `repeat` | same bytes from two processes; no clock read, no timer set |
| `growing` | 0 of the other 64 words moved when one was added and one enlarged; no overlap |
| `scene` | 37 of 37 frames match in shuffled order; both resting clouds clean |

Wrong inputs, all caught: one word moved, 8,096 shared pixels; pushed sideways, 44,684 outside; misspelt family, 2,367 shared in 35 pairs of words; font loaded late, 2,311 shared in 35 pairs. Negating the rotation by hand in `layout.js` made `run.sh` exit 1.

**Backends.** `@napi-rs/canvas` and `skia-canvas` both work. `canvas` 3.2.3, which upstream recommends, was not tested: pnpm skips its build script by default, and it then fails with `Cannot find module '../build/Release/canvas.node'`. Clouds made with either tested backend hold in the browser, but they are not the same cloud: for seed 1, `skia-canvas` put all 65 words where Chromium did, and `@napi-rs/canvas` put 30 (level) and 15 (turned) there.

**Silent failures.** None of these raises an error:

- A font that is missing, misspelt or not loaded yet is measured in a fallback. Text the font lacks is too: Japanese measured the same with the right family as with a wrong one.
- `place()` returns `null` for a word that does not fit. At 1.8 times the size 6 words were dropped, though 5 of them had room somewhere in the box; the `rectangular` strategy dropped 1.
- Version 2 does not sort. At 1.5 times the size, largest first placed everything, and smallest first dropped "Typography" and "Motion", the two biggest.
- `overflow` is on by default: the 1.8 times cloud put 36,201 pixels outside its box.
- `getSprite()` returns `null` for empty text, spaces, sizes below 1, and text wider than its 2048 px scratch canvas (60 letters at 120 px).
- A missing size becomes 1 px. Size 40.9 becomes 40; drawing sizes that end in .9 unrounded gave 52 shared pixels at padding 1.
- Padding 0 gave 20 shared pixels, all faint edges.
- A random function carries on from where it stopped, so using one twice gives two clouds. A layout used twice keeps the first cloud's words. Default random never repeats.

`NaN` sizes and angles, negative padding, a random function returning 1, and a family name starting with a digit without quotes all throw. Repeated words are placed like any others.

**Growing.** Laying everything out again with one more word moved 34 of 65 words for a small word and 64 for a large one.

**Moving.** Straight paths between two clouds cross: 24,674 shared pixels halfway.

**Resizing text.** An earlier scene also changed each word's size during the move. 4 of 90 frames then differed between sequential and shuffled capture, on up to 1,742 colour channels by up to 73 of 255, with an identical DOM. Animating `scale()` instead of `font-size`, `text-rendering: geometricPrecision` and `will-change` did not cure it; holding the size did. This is Chromium's text drawing, not d3-cloud. Plain `vcr capture --verify` of the present scene matched on all 90 frames, twice.

Contact sheet (`output/contact.png`), opened: two tidy clouds, level and turned; the late font shows red overlaps at "Frames", "Layout" and others; default overflow runs past the outline on three sides; smallest first has no "Motion" or "Typography"; the halfway frame is a tangle.

Licences, read from the shipped files: `d3-cloud` BSD-3-Clause, with no dependencies; `@napi-rs/canvas` and `skia-canvas` MIT, though their platform packages ship a binary without a licence file; Inter OFL-1.1.

Not established: other platforms, `canvas`, everything under Exclusions. Revisit on a release after 2.0.1.
