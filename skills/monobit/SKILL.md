---
name: monobit
description: Convert an old bitmap font (BDF, PSF, HEX, Windows FNT) to a BMFont or PNG sheet for a browser scene with the monobit Python CLI. VCR evidence is partial, 0.55.1 on Linux x86_64; several options lose characters or pixels without a warning.
---

# monobit

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Shown: BMFont output drawn by PixiJS 8.23.0 matched a hand-made reference in every pixel at 1x, 2x and 4x, with negative bearings, descenders, kerning and box drawing.
- **Silent losses, exit code 0:**
  - DOS and console fonts with no character table: BMFont ids are raw byte positions, so accents and box drawing vanish or swap. Label first (below).
  - `-padding` cuts glyph edges: `o` became `c`. Use `-spacing`.
  - PSF output by default empties the Unicode table and fills unused slots with a default glyph (a solid block here). Use `-count=0 -raw`.
  - BDF output keeps only the last comment line, often where the licence is, and drops kerning.
  - Glyphs with no code point are left out of BMFont.
  - PCF with characters above U+00FF: unreadable in FreeType.
- HEX refuses proportional fonts, with an error.
- Outline fonts: `fonttools`. New pixel art: `pixelbolt`.
- Each font has its own licence: `TYPO-FONT-SHIP`, `TYPO-FONTS`.

## Capability map
[README](https://github.com/robhagemans/monobit#readme); `monobit-convert to -format=bmfont --help` lists a format's options.
- Tested: `to`, `label`, `set`, `exclude`, `subset`, `render`; BDF, PSF2, HEX, FNT input; BMFont text and XML; `monobit-banner` as text.
- Untested: real FON files, FON output, Amiga, Mac and other formats, `chart`, colour and vector fonts, effects.

## Install and doctor
```sh
python3 -m venv venv && venv/bin/pip install monobit==0.55.1
venv/bin/pip show monobit | grep Version
# expect: Version: 0.55.1
```
`monobit-convert --version` prints `v0.54` for this release. `vcr doctor` does not check it. It installs python-bidi (LGPL-3.0) and contains some LGPL-2.1 code.

## Smoke test
```sh
examples/monobit-bitmap-font/run.sh | tail -n 1
# expect: monobit-bitmap-font: OK
```
OK means the recorded result repeated, 6 known failures included.

## Font to BMFont
```sh
monobit-convert title.bdf to out/t.fnt -format=bmfont -spacing=2,2
# DOS font without a character table
monobit-convert vga.psf label -char-from=cp437 set -encoding=unicode to out/t.fnt -format=bmfont
```
- `-format` is required: `.fnt` is ambiguous.
- The PNG goes in a subfolder named after the font family, white on clear, so it takes a tint. Copy both.
- Clear the folder before a rerun: `-overwrite` adds a second PNG.
- Skip `-packed` (PixiJS drew nothing) and `-image-size` (128x128 gave 8x93).
- Afterwards, check that every character of your text has a `char id=` line.

## Scene contract
```js
const font = await PIXI.Assets.load({ alias: 'title', src: './out/t.fnt' });
for (const p of font.pages) p.texture.source.scaleMode = 'nearest'; // before the first draw
const text = new PIXI.BitmapText({ text: 'Hi', style: { fontFamily: 'title', fontSize: font.baseMeasurementFontSize, fill: 0x39ff88 } });
text.scale.set(4);
```
- Expose `window.__scene` after the load (`TYPO-FONT-READY`).
- Whole-number scale and position only; motion between pixels is untested. Linear filtering blurs, and shows slivers of neighbours when glyphs touch.
- Text sits `lineHeight - base` font pixels lower than its position.
- PixiJS drops missing characters and emoji silently.

## Banner
`monobit-convert title.bdf render -text="Hi"` prints text from any tested font. `monobit-banner --font x.bdf` fails; it worked from `.yaff` (convert first) and draws a box for a missing character.

## Troubleshooting
- `scale is an invalid keyword for load_bdf`: the banner bug above.
- `specify -format with one of the values`: add `-format=bmfont`.

## Official docs
- [Repository](https://github.com/robhagemans/monobit), [0.55.1](https://pypi.org/project/monobit/0.55.1/)
