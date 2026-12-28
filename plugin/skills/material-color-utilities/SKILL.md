---
name: material-color-utilities
description: Use Material Color Utilities (@material/material-color-utilities) in Node to turn one brand colour into matching light and dark colour roles with readable text pairs. Load before writing scheme code; contrast level, hex parsing and grey seeds have silent traps.
---

# Material Color Utilities

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this SKILL.md; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- One seed colour in, a full set of light and dark roles out. If the brand has a palette, use that. For an exact ratio on a given background use `leonardo-contrast-colors`; to convert or measure use `color-js`.
- Evidence is partial: 0.4.0, Linux x86_64, Node 22. At the default contrast level every text role measured at least 4.51:1 on its surface. In 8 of 254,160 pairs the result missed the library's own stated ratio, by at most 0.038.
- `primary` is not the brand colour (median ΔE2000 27.1 from the seed in TonalSpot light). Check brand drift with `ART-BRD-01`, contrast with `TYPO-CONTRAST` (`vcr rules info <ID>`).
- Untested: macOS, `themeFromImage`, `applyTheme`, custom colours, APCA, text over images.

## Capability map
- **Schemes** (tested): `SchemeTonalSpot`, `SchemeContent` and seven more; `themeFromSourceColor`, the older route with no contrast level.
- **HCT and tonal palettes** (tested): `Hct`, `TonalPalette`.
- **Image to seed** (tested on flat pixels only): `sourceColorFromImageBytes`.
- **Untested:** `Blend`, `Score` options, `TemperatureCache`, `DislikeAnalyzer`. [Source](https://github.com/material-foundation/material-color-utilities/tree/main/typescript).

## Install and doctor
```sh
pnpm add @material/material-color-utilities@0.4.0
```
A project dependency; `vcr doctor` does not check it. Apache-2.0, no runtime dependencies. Plain Node cannot import it (`ERR_MODULE_NOT_FOUND`): bundle with esbuild, or run through `tsx`.

## Smoke test
```sh
examples/material-seed-scheme/run.sh
# expect: material-seed-scheme: OK
```
It takes about a minute, needs Playwright's Chromium for the contact sheet, and prints two `KNOWN FAIL` lines first.

## Recipes (tested)
```js
import { argbFromHex, Hct, hexFromArgb, SchemeContent } from "@material/material-color-utilities";

const seed = Hct.fromInt(argbFromHex("#0057b8"));
const light = new SchemeContent(seed, false, 0); // seed, isDark, contrast level
const dark = new SchemeContent(seed, true, 0);
const button = { fill: hexFromArgb(light.primary), text: hexFromArgb(light.onPrimary) };
```
- **Always pass the contrast level.** Left out, you silently get maximum contrast (level 1). At level -1 text drops as low as 3:1.
- **To keep the brand hex**, use `SchemeContent` or `SchemeFidelity` and paint with `primaryContainer`: it was exactly the seed for 76 of 90 seeds in light and 66 in dark. Compare it with the seed each time.
- **Pair roles as named:** `onX` on `X`; `onSurface` and `onSurfaceVariant` on any surface role. Never mix light and dark schemes.
- **For a hard ratio, measure the final hex** and leave headroom; rounding to 8 bits causes the misses.
- Each scheme costs milliseconds. Build it once, not per frame.

## Troubleshooting
- **Wrong colour, no error:** `argbFromHex` reads eight digits as ARGB, so `#e4002bff` becomes `#002bff`; `tomato` becomes black. Pass six-digit hex.
- **Grey brand turns teal:** `#808080` gives `#006874` in TonalSpot. Use `SchemeContent` or `SchemeMonochrome`.
- **Image seed is `#4285f4`:** the fallback. The image was all grey, or no pixel was fully opaque.
- **2025 spec has no effect:** only Neutral, TonalSpot, Vibrant and Expressive accept it; others run as 2021.
- **`document is not defined`:** `themeFromImage` needs a browser. Give `sourceColorFromImageBytes` RGBA bytes.

## Official docs
- [Repository](https://github.com/material-foundation/material-color-utilities)
- [0.4.0 on npm](https://www.npmjs.com/package/@material/material-color-utilities/v/0.4.0)
