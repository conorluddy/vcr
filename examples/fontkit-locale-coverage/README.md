# Can this font set this string? fontkit against fontTools and HarfBuzz

## Intent and scope

- **Claim:** from Node, fontkit answers "can this font set this string in this locale?" correctly, for the font files a production has (TTF, WOFF and WOFF2).
- **Second question:** does an instance of a variable font at an axis value have the outlines and advances fontTools' instancer gives?
- **Not covered:** CFF/OTF outlines, TTC and dfont collections, AAT, colour and emoji glyphs, subsetting, vertical metrics, language-specific glyph forms (`locl`), the browser build, bidi and line breaking.
- **Sources and licences:** [fontkit](https://github.com/foliojs/fontkit), MIT (shipped `LICENSE`). Fonts from `@fontsource/*` and `@fontsource-variable/recursive`, OFL-1.1. Checks only: fontTools (MIT), Pillow (MIT-CMU), harfbuzzjs (MIT), wawoff2 (MIT), sharp (Apache-2.0; its libvips binary is LGPL).
- **Environment:** Linux x86_64 cloud VM, Node 22, Python 3.12 or later.
- **Side effects:** writes only `node_modules/` and the ignored `output/`, which includes a Python venv built from `requirements.txt`.

## Plan, before running

A probe came first, to learn the API and which characters each font file holds. It showed the silent cases listed in check 4, and no shaping difference from HarfBuzz on a few strings. No metrics, outlines, instances or pixels had been compared when these checks were written.

References: fontTools, a separate Python parser (cmap, metrics, advances, outlines, instancer); HarfBuzz, a separate shaper (missing glyphs, shaping); FreeType through Pillow, a separate rasteriser.

1. **Files.** For Inter, Noto Sans Arabic, Noto Sans Devanagari and Noto Sans JP, fontkit's cmap (every code point from 0 to U+10FFFF asked one by one, and `characterSet`), variation-sequence table, units, ascent, descent, every advance and every outline equal fontTools'. Outlines may differ by at most 0.01 unit. Inter is read as WOFF2 and as TTF and WOFF rewritten by fontTools; Noto Sans JP as the WOFF2 and the WOFF its package ships.
2. **Strings.** For 16 strings in 11 locales and every font file, "some glyph of `layout()` has id 0" agrees with HarfBuzz. Asking `hasGlyphForCodePoint` per character is measured beside it and is expected to be wrong for some.
3. **Families.** `coverage.ts` asks each grapheme of every file of the family. Its answer equals the same question put to HarfBuzz, and the union of cmaps equals fontTools' union. The answer from one file is recorded, to show how far it under-reports.
4. **Silent cases.** A missing character raises no error and becomes glyph 0; what glyph 0 draws is read from the outline. Also: combining marks, zero-width joiner, a supported and an unsupported variation selector, a code point above U+FFFF, a lone surrogate, a newline.
5. **Instance.** Recursive at two settings: outlines and advances within 1 unit of fontTools' instancer (1 unit allows for whole-unit rounding), and `layout()` placement equal to HarfBuzz at the same settings. A misspelt axis and an out-of-range value are recorded.
6. **Shaping.** Glyph placement equals HarfBuzz for every pair of 30 Arabic letters after a beh with marks (900 strings), and every pair of 37 Devanagari consonants as a conjunct with a vowel sign, with and without a leading reph (2738 strings).
7. **Pixels.** Characters drawn from fontkit outlines differ from FreeType's by at most 2% of ink at 160 px.
8. **Controls that must fail:** check 1 against another subset's cmap, and with one outline point moved by 1 unit; check 5 against an instance 50 weight units away; check 6 against unshaped glyphs; check 7 against the next character.
9. **Card.** The recorded `check_command` is run as written.

Run `./run.sh --record` once, inspect `output/sheet.png`, then `./run.sh`, which must print `fontkit-locale-coverage: OK`.

## Observation, after running

Partial, 2026-12-28, on `vm` (Linux x86_64, Node 22.24.0, Python 3.13). fontkit 3.1.1; references fontTools 4.68.0, HarfBuzz 15.0.0 (harfbuzzjs 1.6.4), Pillow 13.0.0.

1. **Files: pass.** All seven files equal fontTools on cmap, variation pairs (7698 in each Japanese file), metrics, advances and outlines; the largest outline difference was 0.
2. **Strings: KNOWN FAIL.** `layout()` agrees with HarfBuzz for 2287 of 2288 string and file pairs. The exception is `Tiếng Việt` in Inter's Latin file. The file has no `ệ`; fontkit builds it from `ê` and a dot below, HarfBuzz returns a missing glyph. Fed the letter already split, HarfBuzz gives fontkit's placement, so fontkit's drawing is sound, but a HarfBuzz-based renderer given the composed letter reports it missing. The same happens for `ẬậỆệỘộ` and no other splittable character in that file. Asking per character is wrong for 8 pairs: it rejects decomposed accents and every variation selector.
3. **Families: pass.** One file of Inter holds 230 characters, the family 2849; for Noto Sans JP 6886 against 16657 in 125 files. One Inter file sets 5 of the 16 strings, the family 9.
4. **Silent cases.** No case raised an error. In the Inter, Arabic and Devanagari files glyph 0 has no outline, so a missing letter is a blank gap; in the Japanese file it is a crossed box. A joiner the font lacks is hidden at zero width. An unsupported variation selector silently gives the ordinary glyph. `𠮷` is in one numbered Japanese file and not in the `japanese` one. A lone surrogate and a newline both become glyph 0 with a full advance.
5. **Instance: pass.** Advances equal the instancer's and layout equals HarfBuzz. fontkit rounds instance points to whole units, so single-part outlines are within 0.5 unit; composites are rounded twice and reach 0.97, bounded by 1. A misspelt axis returns the default design, and an out-of-range value is clamped, both without an error.
6. **Shaping: pass.** 900 of 900 Arabic and 2738 of 2738 Devanagari strings equal HarfBuzz; unshaped glyphs equal it for none.
7. **Pixels: pass**, at most 1.2% of ink.
8. **Controls: all noticed.** In a separate one-off, removing `€` from the fontTools cmap made the run exit 1 on `cmap_equal`.
9. **Card.** The recorded `check_command` fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`; the replacement prints 3.1.1.

Changes after the first run:

- The outline check first failed through a fault in `check.ts`, which misread fontTools' "move then line" shorthand. No limit changed.
- The pixel check first failed at up to 7.9%. FreeType fits outlines to the pixel grid at the size it draws. Drawing larger and shrinking roughly halved the worst difference each time: 7.9%, 4.1%, 2.2% and 1.2% at 1, 2, 4 and 8 times. The fixture uses 8 times; the 2% limit is unchanged, and 4 times would still fail it.
- Added: the splittable-character sweep (check 2) and the half-unit bound for single-part outlines (check 5).
- Cells were enlarged because two Arabic letters were cut off.

**2.x to 3.x**, read from the shipped 2.0.4 and 3.1.1 packages: 2.0.4 ships CommonJS and ES module builds and no types; 3.1.1 is ES module only, with types and new `fontkit/core`, `formats/*` and `shapers/*` entry points. Neither has a default export. In both, `open` returns a promise and never calls a callback, and `openSync` and `create` are synchronous. `require('fontkit')` still worked for 3.1.1 on Node 22.24.0, which can load ES modules that way.

**Licences:** fontkit, `restructure`, `unicode-properties`, `unicode-trie` and `fflate` ship MIT licence files. `brotli` 2.2.0 and `dfa` 2.0.0 declare MIT but ship no licence file.

Inspected `output/sheet.png`: the fontkit and FreeType rows look the same for all four fonts, nothing is cut off, and accents, dots and conjunct parts are in place. Missing characters are blank in the first three fonts and crossed boxes in the Japanese one. The Polish line from one Inter file has gaps where ż, ł, ę and ą belong and is complete from the family. The `𠮷` in a red label is a box because the machine's label font lacks it; labels are not part of the check.
