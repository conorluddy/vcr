---
name: harfbuzzjs
description: Shape Arabic, Indic, mark-heavy or kerned text in Node with harfbuzzjs and draw the glyph outlines as SVG paths. Load when a scene without browser text layout needs correct glyph positions; use harfbuzz for a shell check.
---

# harfbuzzjs

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Gives glyph ids, positions and outlines for one run of text in one font. Your scene draws them.
- In a browser page, plain DOM or canvas text already shapes correctly. Use this in Node, or when you need the outlines.
- You must do bidi, line breaking and font fallback yourself. For a full Node paragraph use `canvaskit-skia` or `skia-canvas`.
- VCR evidence covers 1.6.4 (HarfBuzz 15.0.0) in Node on Linux x86_64: two Arabic strings, one Devanagari and one Latin, regular weight. Glyph placement equalled fontkit's, and the outlines matched Chromium's text.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| `Blob`, `Face`, `Font`, `Buffer`, `shape` | [README](https://github.com/harfbuzz/harfbuzzjs#usage-examples) | tested |
| Outlines: `glyphToPath`, `glyphToJson` | [API](https://harfbuzz.github.io/harfbuzzjs) | tested |
| Browser use, `Feature`, `Variation`, colour glyphs, `shapeWithTrace` | same page | untested |
| `harfbuzz-subset.wasm` | same page | untested; use `fonttools` |

## Install and doctor
```sh
pnpm add harfbuzzjs@1.6.4 wawoff2@2.0.1
```
Project-local, so `vcr doctor` does not probe it. The package is ESM and does not export its `package.json`, so `require('harfbuzzjs/package.json')` throws. Ship the font and its licence with the project (`TYPO-FONT-SHIP`).

## Smoke test
```sh
cd examples/harfbuzzjs-complex-shaping && ./run.sh
# expect: harfbuzzjs-complex-shaping: OK
```

## Recipe: a shaped line as SVG
```js
import { readFileSync, writeFileSync } from 'node:fs';
import * as hb from 'harfbuzzjs';
import wawoff2 from 'wawoff2'; // only for WOFF2 input

const file = 'node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-400-normal.woff2';
const font = new hb.Font(new hb.Face(new hb.Blob(await wawoff2.decompress(readFileSync(file)))));
if (font.face.collectUnicodes().length === 0) throw new Error('font not decoded');

const buffer = new hb.Buffer();
buffer.addText('مرحبا بالعالم'); // one font, one script, one direction
buffer.guessSegmentProperties();
hb.shape(font, buffer);

const positions = buffer.getGlyphPositions();
let pen = 0;
const glyphs = buffer.getGlyphInfos().map(({ codepoint: id }, i) => {
  if (id === 0) throw new Error('character missing from this font');
  const p = positions[i], x = pen + p.xOffset;
  pen += p.xAdvance;
  return `<path transform="translate(${x} ${p.yOffset})" d="${font.glyphToPath(id)}"/>`;
});
const scale = 160 / font.face.upem;
writeFileSync('text.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="300"><g transform="translate(40 200) scale(${scale} ${-scale})">${glyphs.join('')}</g></svg>`);
```
- Positions are font units with y pointing up, so flip y once on the group.
- Always apply `xOffset` and `yOffset`. Without them the Arabic marks landed in the wrong place while the line width stayed exactly right, so a width check does not prove the shaping.
- Never place one glyph per character: letters stay unjoined and the measured lines came out 10 to 45% too wide.
- Shape once, then move or fade the result as a function of `t`. Repeated runs gave identical output.

## Recipe: mixed directions
Split the text into single-direction runs, call `buffer.setDirection(hb.Direction.LTR)` or `RTL` after the guess, then place the runs in visual order. For `سنة ١٢٣`, shape the number left-to-right and put it to the left of the word.

## Troubleshooting
- No glyphs, no error: the font is still WOFF2. harfbuzzjs accepts the bytes and reports 0 characters. Decompress first.
- Glyph id 0: the font file lacks the character. `@fontsource` splits a family by script, so its Arabic file has no Latin letters.
- Digits reversed inside Arabic: the guess marks Arabic-Indic digits right-to-left. Set the direction yourself.
- A newline stays on the same line. Split the text and shape each line.

## Official docs
- [README](https://github.com/harfbuzz/harfbuzzjs#readme)
- [API reference](https://harfbuzz.github.io/harfbuzzjs)
