# Contrast-targeted palettes with Leonardo, re-measured after rounding to hex

## Intent and scope

- **Claim:** given key colours, a flat background and target ratios, `@adobe/leonardo-contrast-colors` 1.1.0 returns 8-bit hex swatches that really reach those WCAG 2 ratios.
- **Not covered:** text over images or video, translucent colour, wide gamut or HDR, chroma subsampling and codec shifts, browser bundling, `smooth`, `saturation`, `createScale` ramps, colour-vision simulation, and whether a palette looks good. Which ratio a caption needs is `TYPO-CONTRAST` and `A11Y-CONTRAST-GRAPHIC` (`vcr rules info <ID>`), not this fixture.
- **Sources:** [Leonardo](https://github.com/adobe/leonardo), Apache-2.0, checked 2026-12-28. Dependency licences are under Observation.
- **Environment:** Linux x86_64 cloud VM (`vm`), Node 22.24.0. No network after install.
- **Side effects:** writes only `node_modules/` and the ignored `output/` here.

## Plan, before running

Judges: `wcag.ts`, a contrast formula typed from the WCAG 2.2 definition of relative luminance, and `colorjs.io` 0.7.1, whose luminance comes from its own XYZ conversion. Both read only the hex strings Leonardo returns. The judges are first held to known answers (black on white is 21, a colour on itself is 1).

Sweep: 24 key colours, 10 backgrounds, 10 ratios (1.25 to 15) and 4 interpolation spaces (RGB, the default, LAB, OKLCH, CAM02p). "Reachable" means pure black or white on the side Leonardo searches reaches the target, by our formula. WCAG gives no rounding allowance, so 4.499 misses 4.5.

| Check | What would make it fail |
| --- | --- |
| `reach_target_strictly`: every reachable swatch is at or above its target | rounding to 8 bits, or a search that stops just short |
| `short_by_under_0_01`: no reachable swatch misses by 0.01 or more | the search failing to converge |
| `margin_0_05_fixes_it`: asking for 0.05 more puts every reachable swatch at or above the real target | misses larger than the margin |
| `not_far_over`: at 3, 4.5 and 7, no reachable swatch is more than 0.1 over | returning black or white for everything |
| `background_kept`: the theme judges against the background it was given (216 web colours plus 256 greys) | snapping the background to a lightness step |
| `steps_keep_order`: over background lightness 0 to 100, higher targets never give lower contrast | reordered steps |
| `apca_matches_colorjs`: `formula: 'wcag3'` swatches are within Lc 1 of target by colorjs.io's APCA | a different APCA version or polarity |
| `oklch_holds_hue_best`: OKLCH has a smaller median hue drift from the key colour than the RGB default | clipping to sRGB |
| `names_follow_ratio`: an unsorted ratio array gives names in contrast order and leaves the caller's array alone | sorting in place |
| `repeat_identical`: a second process gives the same bytes | hidden state |

Recorded as facts, not judged: what an unreachable ratio, a negative ratio and a ratio between -1 and 1 return.

Wrong input: `check.ts --sabotage` judges the same swatches after lightening each channel by 4 of 255 on light backgrounds (darkening on dark ones); the reach checks must then fail.

Run `./run.sh --record`, inspect `output/sheet.png`, then `./run.sh` must print `leonardo-contrast-palette: OK`.

## Observation, after running

**Partial**, 2026-12-28, on `vm`. Leonardo 1.1.0, colorjs.io 0.7.1, Node 22.24.0; the sheet was drawn by Chromium 159.0.8154.112. Exact counts are in `expected/result.json`.

An unplanned look at the library (a few palettes, and reading `lib/utils.js`) came before the plan, so the ratio-order, APCA naming and silent-clamp behaviour was already known when the checks were written. The sweep was not.

- **KNOWN FAIL `reach_target_strictly`:** 2914 of 8544 reachable swatches fall short, 978 of 2688 at the 3, 4.5 and 7 targets. The search stops on either side of the target. Colorjs.io agrees on every ratio to better than 0.01.
- **KNOWN FAIL `short_by_under_0_01`:** the worst miss is 0.127 (`#123f29` on white, asked 12). At 3, 4.5 and 7 the worst are 0.023, 0.045 and 0.090.
- **KNOWN FAIL `margin_0_05_fixes_it`:** enough up to 4.5 in this sweep; 17 of 768 still miss at 7, and 253 of 8544 overall.
- **KNOWN FAIL `not_far_over`:** at most 0.19 over at 4.5. At 12 one swatch is 1.889 over.
- **KNOWN FAIL `background_kept`:** 1 of 472 backgrounds was changed: `#fefefe` became `#ffffff`.
- **KNOWN FAIL `names_follow_ratio`:** `[7, 3, 4.5]` gave `c100=7 c200=3 c300=4.5`, sorted the caller's array, and any later setter renamed the swatches to `c100=3 c200=4.5 c300=7`.
- **Pass:** step order over 101 background lightnesses, APCA within Lc 0.49 on 384 swatches, a second process, and OKLCH's lower median hue drift. That last pass misleads: OKLCH is better by 0.1 degree at the median but worse at the 90th percentile (13.5 against 6.4) and at the maximum (68 against 22, a near-black brown from yellow). CAM02p was steadiest (3.0 and 13).
- **Facts:** all 1056 unreachable swatches came back as pure black or white, with no error, and `contrast` still stating the request. `contrast` is always the request, never a measurement. Ratios from -1 to 1 become 1. A negative ratio on a dark background goes darker.

**Wrong input:** the same swatches moved 4 of 255 per channel towards the background fell short 8530 times out of 8544, and APCA moved off by up to Lc 2.9, so both judges can fail.

**Changes after the first run**, all because of what it showed: `retry_fixes_it` was added (measure, ask for 0.03 more, repeat) and left 0 of 672 short, at most 0.19 over; the wrong input is now judged inside every run instead of by `--sabotage`; 90th percentiles were added to hue drift; the second process repeats the sweep only, to stay under a minute. No check was loosened.

**Looked at:** `output/sheet.png`, real words in 4 key colours on 5 backgrounds. Steps get lighter on the dark cards and darker on the light ones, and each family reads as its key colour, except amber, which turns brown on light cards. On `#777777` the 4.5 and 7 rows are both black or almost black.

**Licences, read from the installed files:** Leonardo Apache-2.0; chroma-js BSD-3-Clause and Apache-2.0; hsluv and mout MIT; ciebase and ciecam02 BSD-2-Clause. Two are not permissive and load on every import, even with `wcag2`: `colorparsley` 0.1.8 is **AGPL-3.0**, and `apca-w3` 0.1.9 has a **limited W3 licence** for web content only that prohibits other commercial use without a signed agreement. A person should decide whether that suits video work.

**Does not establish:** anything on macOS, or that captions stay at these ratios after video encoding.
