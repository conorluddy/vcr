---
name: leonardo-contrast-colors
description: Use Adobe Leonardo in Node to generate text or UI colours from a key colour and target contrast ratios on a flat background, then measure and re-ask because swatches can land short. Load when planning a contrast-stepped palette; use color-js to measure existing colours.
---

# Leonardo

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Solves for a colour that meets a contrast ratio on a flat background. It can land just short, so measure every swatch.
- Take the ratio from `TYPO-CONTRAST` (text) or `A11Y-CONTRAST-GRAPHIC` (`vcr rules info <ID>`).
- **Licence:** the package is Apache-2.0, but every import loads `colorparsley` (AGPL-3.0) and `apca-w3` (web content only). Get a person's decision before production use.
- Evidence is partial: 1.1.0, Node, Linux x86_64. Text over footage and encoded video are untested.

## Capability map
| Area | VCR |
| --- | --- |
| `Theme`, `Color`, `BackgroundColor` | tested |
| `formula: "wcag2"`, `"wcag3"` (APCA; `"apca"` throws) | tested |
| `colorSpace` | RGB, LAB, OKLCH, CAM02p tested |
| `smooth`, `saturation`, `createScale`, non-hex `output` | untested |

All in the [API reference](https://github.com/adobe/leonardo/tree/main/packages/contrast-colors#api-reference).

## Install and doctor
```sh
pnpm add --save-exact @adobe/leonardo-contrast-colors@1.1.0
node -e 'import("@adobe/leonardo-contrast-colors").then(() => console.log("leonardo: OK"))'
```
`vcr doctor` does not check it.

## Smoke test
```sh
examples/leonardo-contrast-palette/run.sh
# expect: leonardo-contrast-palette: OK
```
It also prints six `KNOWN FAIL` lines; those are recorded results.

## Recipe: ask, measure, ask again
```ts
const color = new Color({ name: "c", colorKeys: ["#2f6bff"], colorSpace: "OKLCH", ratios: [3, 4.5, 7] });
const theme = new Theme({ colors: [color], backgroundColor: "#16181d", lightness: 100, formula: "wcag2" });
const [{ background }, { values }] = theme.contrastColors; // values: { name, contrast, value }
```
- `contrast` is the ratio you asked for, not the one you got. Measure `value` yourself.
- In the sweep 2914 of 8544 reachable swatches were short. Copy `paletteAtLeast` from the example's `palette.ts`: it raises the request by 0.03 until the measured ratio passes, and left 0 of 672 short.
- Adding a flat 0.05 was enough up to 4.5, not at 7.
- An unreachable ratio returns black or white with no error. No colour reaches 7 on the tested greys at lightness 39 to 62.
- Pass ratios in ascending order, or as an object of names. An unsorted array is misnamed, sorted in place, and renamed by the next setter.
- Positive ratios go lighter on dark backgrounds and darker on light ones, turning over at lightness 50. Negative ratios go the other way; anything from -1 to 1 becomes 1.
- Compare the returned `background` with yours: `#fefefe` came back as `#ffffff`.
- Hue drifts near black and white. The 90th percentile was 3.0 degrees in CAM02p, 6.4 in RGB and 13.5 in OKLCH. Look at the result.

## Troubleshooting
- Repeated ``Leonardo: `colorspace` is deprecated`` warnings: 1.1.0 triggers them itself, even when you pass `colorSpace`.
- TypeScript rejects a string `backgroundColor`: the types want a `BackgroundColor`; the string works at run time, so cast it.

## Official docs
- [README and API](https://github.com/adobe/leonardo/tree/main/packages/contrast-colors)
- [1.1.0 on npm](https://www.npmjs.com/package/@adobe/leonardo-contrast-colors/v/1.1.0)
