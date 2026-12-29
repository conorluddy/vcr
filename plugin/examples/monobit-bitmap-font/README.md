# monobit: hand-drawn bitmap fonts to a BMFont PixiJS draws exactly

## Claim

`monobit-convert` 0.55.1 moves a bitmap font between formats with every pixel, code point, advance, bearing and descender intact, and the BMFont it writes loads in PixiJS 8.23.0, where text matches a separate drawing of the same letters pixel for pixel.

## Input

`fonts/title.txt` (18 glyphs, proportional, one with no code point) and `fonts/console.txt` (12 glyphs, 8x16) are ASCII drawings made for this fixture, so no font licence is involved. `glyphs.py` turns them into BDF, PSF2 (with and without a Unicode table), HEX and a bare Windows FNT resource, and reads results back. It never imports monobit. The code page 437 positions in `console.txt` were typed from memory. One kerning pair is added by hand to a `.yaff` file, because BDF has no kerning.

## Checks

Exploratory runs in a scratch folder came first, and they found the traps under "expected to fail"; the claim's own checks were then written down before this fixture's first run. Each entry says what would break it.

Expected to hold:
1. The hand-written BDF reads the same through FreeType (Pillow) as through `glyphs.py`. Breaks if our writer and reader share a mistake.
2. BDF to BDF, PSF to HEX, HEX to PSF (`-count=0 -raw`) and HEX to BDF lose nothing. Any changed pixel, code point, advance or bearing breaks it. The BDF is also read by FreeType.
3. BMFont (spritesheet, `-grid`, `-spacing=2,2`): glyphs cut out of the PNG equal the drawing; ink is opaque white on clear; the kerning pair is there.
4. PixiJS, WebGL, nearest filtering: nine cases (1x, 3x, 4x; text and XML descriptors; kerning; box drawing; PSF and FNT without a character set after labelling) equal the reference drawing in every pixel of a 480x160 frame, at the exact position, and again in shuffled order. PixiJS puts text `lineHeight - base` rows lower than its position; the reference includes that.
5. `monobit-banner` (from `.yaff`) and `monobit-convert ... render` (from BDF) print the drawn letters.
6. Wrong input: a BDF with one extra pixel in `A` and `V` one pixel wider must be reported as exactly that, and its browser frame must differ.

Expected to fail, kept as KNOWN FAIL:
7. HEX to PSF with default options keeps the glyphs.
8. `-padding` keeps the pixels.
9. A code page 437 font works in the browser without labelling.
10. BDF to BDF keeps both comment lines (often the font's licence).
11. `-image-size=128,128` gives a 128x128 sheet.
12. `monobit-banner` opens a BDF.

Also recorded as facts: linear filtering, `-packed`, emoji, rerunning with `-overwrite`, PCF, missing characters in the banner.

## Not covered

Writing FON; real FON containers as input (only a bare FNT resource); real historic fonts; colour, greyscale and vector fonts; Amiga, Mac and the other formats; PDF and chart output; right-to-left text; fractional positions, rotation or motion in the browser; macOS.

## Run

```sh
pnpm install   # at the repository root, once
./run.sh       # builds output/venv from requirements.txt the first time
```

## Observation

2026-12-29, Linux x86_64, host `vm`, Python 3.13, monobit 0.55.1 (Pillow 13.0.0), PixiJS 8.23.0, Chromium 159.0.8154.112 with software WebGL. **Partial: 10 of 16 checks hold**; all ten that carry the claim do. A repeat from an empty `output/` with two cores kept busy gave the same `result.json`.

- Conversions: 18 of 18 glyphs through BDF, 12 of 12 through PSF, HEX and BDF. BMFont kept all 17 encoded glyphs, with `xoffset=-2` for `j`; the glyph with no code point is left out without a word.
- Browser: all nine wanted cases differ from the reference in 0 pixels, and all 16 frames repeat in shuffled order.
- Wrong input: reported as ink `U+0041` and advance `U+0056`, nothing else; its frame differed.

Known failures, all with exit code 0 and nothing on stderr except the last:
- Default PSF export: 256 slots, empty Unicode table, 250 slots holding the solid block. Only the six characters that sit below U+0100 are at their position.
- `-padding=2,2,2,2`: the PNG is cropped to the ink and loses its last columns and rows. `i`, `l`, `o` and `€` were damaged (`Toél` reads `Tcéı` in the contact sheet).
- Code page font without labelling: BMFont ids are the raw byte positions, so `é` and every box-drawing character vanish and `Ä` becomes a line. Six of 12 characters have no id at all.
- BDF to BDF keeps only the last comment line.
- `-image-size=128,128` gave an 8x93 sheet.
- `monobit-banner --font x.bdf`: `ERROR: scale is an invalid keyword for load_bdf`.

Facts: linear filtering at 4x with the default touching glyphs shows slivers of neighbours, which `-spacing=2,2` changes; `-packed` draws nothing in PixiJS; PixiJS turns ids above U+FFFF into other characters, so an emoji is left out; `-overwrite` writes a second PNG beside the old one; kerning is dropped on the way to BDF; a PCF with characters above U+00FF is unreadable in FreeType, one with only A, V and g is fine; the banner draws a default box for a missing character; `--version` prints `monobit v0.54`.

Looked at: the contact sheet, `output/contact-sheet.png`. Green letters on dark; the exact cases are crisp and `j` hangs left of the margin as drawn.

Changed after the first run:
- The PSF check first counted slots with ink and passed, because the empty slots are filled with the solid block. It now asks whether the characters are in the Unicode table.
- Cases that shared a `.fnt` shared its filter, so `spacing_4x` came out blurred. Each case now loads its own texture. The reference was not touched.
- Console cases went from 3x to 2x because the third line left the frame. A PCF fact for a Latin-only subset was added.

Source read for network use before the first run: none in monobit. `monobit-banner` without `--font` caches its font as a pickle in the user cache folder and loads it next time; `run.sh` points that at `output/cache`.

Licences from the shipped files: monobit MIT, with LGPL-2.1-or-later code in `yencode.py` and no LGPL text in the wheel; python-bidi ships LGPL-3.0 text and is imported for text rendering; acefile BSD-2-Clause; reportlab BSD; libarchive-c CC0; ncompress Unlicense; fontTools, uniseg, arabic-reshaper, platformdirs and charset-normalizer MIT; Pillow MIT-CMU.
