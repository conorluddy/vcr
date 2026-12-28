# Light and dark schemes from one brand colour

## Intent and scope

- **Tool/version:** `@material/material-color-utilities` 0.4.0 (npm), read from the installed `package.json`. It has no runtime dependencies. Its shipped `LICENSE` is Apache-2.0, checked 2026-12-28.
- **Claim:** from one brand seed colour the library derives matching light and dark schemes whose text roles keep the contrast that the library itself states for them, measured on the final 8-bit hex.
- **What the library states:** every text role in `color_spec_2021.js` and `color_spec_2025.js` names a background role and a `ContrastCurve(low, normal, medium, high)`, documented as "the contrast requirements for a dynamic color on its background" at contrast levels -1, 0, 0.5 and 1. Some requirements cannot be met by any colour (21:1 on a grey surface). The code then falls back to black or white.
- **Independent measures:** a WCAG 2 contrast formula written here from the specification, and Color.js 0.7.1 (`contrastWCAG21`, `lab-d65`, ΔE2000). Neither uses the library's tone numbers.
- **Exclusions:** no APCA or other contrast model, no judgement of taste or colour harmony, no colour-vision simulation, no `watch` platform, no `applyTheme`, no `themeFromImage` in a browser, no wide-gamut output. Text is measured as flat sRGB pairs; opacity, gradients and images behind text are outside the claim.
- **Dependencies:** installed inside this example only. `esbuild` bundles the library, `sharp` reads pixels back, and Playwright with Inter draws the contact sheet. No network at run time.

## Plan, written before the first run

`./run.sh` runs `check.mjs` twice in separate processes, compares them, compares the first with `expected/metrics.json`, then draws the sheet.

- **Seeds (240):** the 216 colours of a six-step RGB grid, plus 24 awkward ones: near-blacks, near-whites, greys, yellows, limes and typical brand colours.
- **Schemes:** 9 variants, light and dark, contrast levels -1, 0, 0.5 and 1, with the 2021 spec. The 4 variants that accept the 2025 spec are swept again with it.

1. **Loading trap.** `import()` of the package in plain Node fails; the error and the extensionless imports are recorded. The esbuild bundle loads.
2. **Stated contrast.** For every text role and the background it names: measured contrast is at least the stated number, with no tolerance. The only exemption is a number that neither black nor white reaches on that background, and then the text must be the better of black and white. Fails if one pair in any scheme is short.
3. **Readable by default.** At level 0 every text role reaches 4.5:1 on its named background, and `onSurface` and `onSurfaceVariant` reach it on all eight surface roles. The older `themeFromSourceColor` route from the package README, which states no numbers, is held to 4.5:1 as well.
4. **Two measures agree.** Own formula and Color.js differ by less than 0.001 on every distinct pair.
5. **The check can fail.** The same code is given light-scheme text on dark-scheme surfaces and must report failures.
6. **Tones.** `TonalPalette.tone(t)` is within 0.4 L* of `t` (the margin that `contrast.js` adds for gamut mapping), using Color.js, for 24 hues, 4 chromas and tones 0 to 100.
7. **HCT round trip.** `Hct.from(hue, chroma, tone)` built from the parts of a colour returns it within 1 step per 8-bit channel, for 4,913 colours. `Hct.fromInt(x).toInt()` only returns a stored number, so it is not used.
8. **Repeatability.** A second process gives identical output.
9. **Quantiser in Node.** `sourceColorFromImageBytes` on a raw RGBA buffer returns the colour that covers most of it. `themeFromImage` fails in Node.

Measured, with no pass mark: how far `primary` moves from the seed (ΔE2000), and whether the seed's own hex appears in any role. Silent failures are probed: a missing contrast level, CSS `#rrggbbaa`, a non-hex string, grey seeds, grey or transparent images.

A failed check stays as `KNOWN FAIL` and the result is `partial`. Stop if the bundle does not load.

## Observation, after running

- **Date and machine:** 2026-12-28, host `vm`, Linux x86_64, Node 22.24.0, Chromium 159.0.8154.112 for the sheet only. A run takes about a minute; nearly all of it is the library solving colours.
- **Outcome: partial.** Text is readable by default everywhere it was measured, but the library misses its own stated numbers by a hair in a few schemes.

| Check | Observed |
|---|---|
| 1. Loading | Plain Node: `ERR_MODULE_NOT_FOUND`, from 10 extensionless imports. The esbuild bundle loads with no plugin. `tsx` loads the package unbundled |
| 2. Stated contrast, 2021 spec | **KNOWN FAIL.** 3 of 187,920 pairs short, by at most 0.005, all at level 0.5 |
| 2. Stated contrast, 2025 spec | **KNOWN FAIL.** 5 of 66,240 pairs short, by at most 0.038 (`inversePrimary` at level 1, 10.962 against 11) |
| 3. Readable at level 0 | Pass. Lowest 4.51 in both specs; no failure on any of the eight surfaces; `themeFromSourceColor` lowest 5.44 over 2,880 pairs |
| 4. Two measures | Pass on 101,279 distinct pairs |
| 5. Wrong input | 270 of 270 mismatched pairs reported short |
| 6. Tones | Pass. Largest error 0.248 L* over 9,696 samples |
| 7. HCT round trip | Pass. 4,913 of 4,913 colours exact |
| 8. Repeatability | Pass. Same hash of 432 schemes from a second process |
| 9. Quantiser | Pass. Returned `#0057b8` and `#ff6a13` when each covered 60%. `themeFromImage` throws `document is not defined` in Node |

- **Why the shortfalls happen:** the library checks contrast on unrounded tones, then rounds both colours to 8 bits. In four failing cases inspected separately, the unrounded tones met the number (11.011 for a stated 11) and the rounded colours did not. The library adds 0.4 tone as a margin only when it has to move a tone, so a default pair that just passes has none.
- **"Capped" pairs:** at level 1 the library states 21:1 for `onSurface` and others, which only black on white reaches. 26,332 of 46,980 pairs at level 1 (2021 spec) are there because no colour could do better. The lowest measured there is 7.01. At level -1 the lowest is 3.00, which is what the library states for that level.
- **Brand colour:** in `SchemeTonalSpot`, `primary` sits a median ΔE2000 of 27.1 from the seed in light mode and 21.4 in dark, and the seed's hex appears in no more than 2 of 90 schemes. In `SchemeContent` and `SchemeFidelity`, `primaryContainer` is exactly the seed for 76 of 90 seeds in light mode and 66 in dark, and never more than ΔE 10.6 away. `primary` still moves (median 22.9 and 25.6).
- **Silent failures:** leaving out the contrast level gives maximum contrast (level 1), not the default. `argbFromHex` reads eight digits as ARGB, so CSS `#e4002bff` becomes `#002bff`; `tomato` becomes black. A `#808080` seed gives a teal `#006874` primary in `SchemeTonalSpot` and the README route. An all-grey image, or one whose pixels are all slightly transparent, returns Google blue `#4285f4`. The 2025 spec is ignored without notice for `SchemeContent`.
- **Contact sheet, opened and read:** five seeds by four schemes with real words. All words are legible. TonalSpot turns the red seed into a brown-red and the grey seed teal. Content keeps the exact seed on the "Seat 14" chip; text on it is near 4.5:1 and looks weak on the yellow. All 140 pairs were read back from the PNG with the expected text and surface colours.

### Changes after the first run

- The first run (240 seeds) did not finish in 110 seconds, so the committed grid became four steps (64 colours). The 240-seed sweep stays as `WIDE=1 node check.mjs`. It found 3 of 501,120 pairs short in the 2021 spec and 16 of 176,640 in the 2025 spec, by at most 0.046. Nothing fell below 4.5:1 at level 0.
- The 88-seed set passed the 2021 check by luck. `#99cc33` and `#33cc66`, which fail in the wide sweep, were added so the failure shows. That makes 90 seeds.
- Check 8 compares a hash of 432 schemes instead of all output, to halve the run time. The `tsx` probe, and the reading of colours back from the PNG, were added.
- No tolerance was changed. An allowance of 0.05 would turn both known fails into passes.

### Not established

macOS, other Node versions, contrast levels between the four tested, the `watch` platform, custom colours, `applyTheme`, `themeFromImage` in a browser, real photographs through the quantiser, APCA, colour harmony, and text over images or gradients.
