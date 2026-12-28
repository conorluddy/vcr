---
name: fontkit
description: Check from Node whether a font or an @fontsource family can set each locale's strings, and read metrics, outlines or a variable-font instance with fontkit. Load before rendering localised text; use fonttools to subset or edit fonts.
---

# fontkit

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Answers "which letters of this text can no file of this family draw?" before a render (`ADAPT-FONT-COVERAGE`).
- Reads TTF, WOFF and WOFF2 directly. Bidi, line breaking and fallback stay with you.
- VCR evidence is partial and covers 3.1.1 in Node on Linux x86_64, TrueType outlines only. Characters, metrics, advances and outlines equalled fontTools' in 7 files. The failed check is the Vietnamese case under Troubleshooting.
- Arabic and Devanagari placement equalled HarfBuzz for 3638 strings. For other scripts use `harfbuzzjs`.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| `openSync`, `layout`, `characterSet`, metrics, `path` | [README](https://github.com/foliojs/fontkit#api) | tested |
| `getVariation` | same page | tested, one font |
| `open`, `create` | same page | lightly used |
| CFF, TTC, dfont, AAT, colour glyphs, `createSubset`, `fontkit/core`, browser build | same page | untested |

## Install and doctor
```sh
pnpm add fontkit@3.1.1
```
Project-local, so `vcr doctor` does not probe it. 3.x is ES module only and has no default export: `import * as fontkit from 'fontkit'`. `open` returns a promise and ignores a callback.

## Smoke test
```sh
cd examples/fontkit-locale-coverage && ./run.sh
# expect: KNOWN FAIL: vi-composed in inter-latin-400-normal.woff2: fontkit yes, HarfBuzz no
# expect: fontkit-locale-coverage: OK
```

## Recipe: what is missing, per locale
```js
import { readdirSync } from 'node:fs';
import * as fontkit from 'fontkit';

const dir = 'node_modules/@fontsource/inter/files/';
const fonts = readdirSync(dir).filter((f) => f.endsWith('-400-normal.woff2')).map((f) => fontkit.openSync(dir + f));

function missing(text, locale) {
  const parts = new Intl.Segmenter(locale, { granularity: 'grapheme' }).segment(text);
  return [...new Set([...parts].map((p) => p.segment))].filter((g) => {
    const drawn = g.replace(/[\p{Default_Ignorable_Code_Point}\p{Cc}]/gu, '');
    return drawn && !fonts.some((f) => f.layout(drawn).glyphs.every((glyph) => glyph.id !== 0));
  });
}
console.log(missing('Zażółć', 'pl'), missing('東京', 'ja')); // [] [ '東', '京' ]
```
- Open every file of the weight. Inter's Latin file holds 230 characters, the family 2849, and `𠮷` sits in a numbered Noto Sans JP file, not the `japanese` one.
- Test `layout()`, not `hasGlyphForCodePoint` per character, which wrongly rejects decomposed accents and all variation selectors.

## Recipe: a variable instance
`font.getVariation({ wght: 700 })` returns a font at that setting. Points are rounded to whole units. Check tags against `font.variationAxes` first: a misspelt axis silently gives the default design, and out-of-range values are clamped.

## Troubleshooting
- Gaps in the text, no error: a missing letter becomes glyph 0, which draws nothing in Inter, Noto Sans Arabic and Noto Sans Devanagari. Noto Sans JP draws a crossed box.
- fontkit says yes, another renderer shows a missing letter: `layout` builds `ẬậỆệỘộ` from parts in Inter's Latin file, and HarfBuzz does not. Checking the family does not reveal this; load the Vietnamese file too.
- An unsupported variation selector silently gives the ordinary glyph.
- A newline becomes glyph 0 with a full advance. Split lines first.
- `require('fontkit/package.json')` throws `ERR_PACKAGE_PATH_NOT_EXPORTED`. Read the file instead.

## Official docs
- [README and API](https://github.com/foliojs/fontkit#readme)
