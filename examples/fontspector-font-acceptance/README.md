# Fontspector as VCR's font-acceptance step

## Intent and scope
Claim: a short list of fontspector checks, run on a TTF before a scene uses it, accepts good shipped fonts and
refuses copies with one deliberate fault each. The question behind it: which of fontspector's checks matter to
someone who receives a font rather than makes one, and what gets past them?

- Tool: fontspector 1.9.3, official Linux x86_64 release binary, sha256 pinned in `run.sh`. Released 2026-12-04.
  Apache-2.0 per the repository's `LICENSE`; the archive holds only the binary, no licence file. It links the
  system's libssl 3 and libz.
- Judge: fontTools 4.69.1 (MIT) with brotli 1.2.1 (MIT), and FreeType through Pillow 13.0.0 (MIT-CMU).
- Fonts, all OFL 1.1: five `@fontsource` families (Inter, Noto Sans Arabic, Noto Sans Devanagari, EB Garamond,
  Archivo Black) and `@fontsource-variable/recursive`, unpacked from WOFF2 to TTF by fontTools, plus the
  JetBrains Mono Bold TTF in `examples/fonttools-subset-instance/fonts`.
- Network: the binary, PyPI and npm at install. fontspector itself always runs with every proxy variable pointed at
  a dead port. Its `universal` profile holds one network check, `fontdata_namecheck`, which posts the family name
  over plain HTTP to a third party. `--skip-network` turns it off.

Not covered: OTF (CFF) outlines, colour fonts, CJK, several fonts judged as one family, source files, plugins, the
HTML, CSV, Markdown and badge reports, `--fix-sources`, macOS and Windows.

## Plan
The command line, the profile format and which checks react to which fault were explored first, on four "chosen" fonts:
Inter Regular, JetBrains Mono Bold, Noto Sans Arabic, Recursive variable. `acceptance.toml` was then written from what
was learnt. These checks were fixed after that exploration and before the first run of `run.sh`:

1. Every fault is real: fontTools or `struct` finds it in the broken copy and not in the untouched font (`faults.py`).
2. The allow-list accepts all eight good fonts. Four, the "held" ones, played no part in choosing it.
3. The allow-list refuses all 31 broken copies.
4. Every id in `acceptance.toml` produced a result (a misspelt id is only a log line).
5. Recorded facts, not pass or fail: FAIL and WARN counts on good fonts for `opentype`, `universal` and `googlefonts`;
   what each profile newly reports per fault; exit codes for inputs and command lines that ought to be refused; exit
   code by level; report keys; whether `--hotfix` edits its input.

"Newly reports" means a level, check id and code the untouched font did not already have. A fault that only adds an
item to a finding the good font already had counts as unreported, because nobody would notice it.

Two checks were seen in exploration to fail a good font and were left out: `base_has_width` (Recursive's fraction slash
really has no width) and `opentype/varfont/valid_default_instance_nameids` (Recursive's instance names).

## Run
```
./run.sh --record   # after a deliberate change
./run.sh            # about 40 s; the first run also downloads a 20 MB archive
```
`output/checks.log` lists every check, `output/result.json` every finding, `output/sheet.png` draws each font.

## Observation (2026-12-29, Linux x86_64, Python 3.12.3)
Result: **partial**. Checks 1 and 4 pass; checks 2 and 3 are KNOWN FAIL.

**Profiles as gates.** `universal`, the default, exits 1 on all eight good fonts (1 to 5 FAIL, 7 to 10 WARN each). So does
`googlefonts` (4 to 14 FAIL). `opentype` exits 1 on three of eight and reports nothing new for 19 of the 31 faults.

**Allow-list on good fonts: 6 of 8 accepted.** Both refusals are held fonts, and both findings are true statements:
- Fontsource's Inter 700 file calls itself "Inter Regular", with the Regular bit set and weight class 700. The check
  compares the bits with the style in the *file name*, so it speaks up only because the file is called `Inter-Bold.ttf`.
- Archivo Black's `sTypoAscender` is 878 and its À reaches 885 of 1000 units. The WARN is upstream's level; the FAIL is
  the override in `acceptance.toml`, which is also what refuses `all-vertical-metrics-halved`.

**Allow-list on broken copies: 23 of 31 refused.** Missed, and who does see them:

| Fault | Reported by |
| --- | --- |
| M drawn as N (wrong cmap target) | nothing here |
| wrong table checksum | fontTools `checkChecksums=2` |
| a quarter of the outline data overwritten | the three profiles crash (exit 101, no report); fontTools; FreeType |
| M with no advance width | `base_has_width`; Pillow's `getlength` |
| unitsPerEm 1000 on a 2048 design (text twice the size) | `googlefonts/vertical_metrics`, which also fails Noto Sans Arabic |
| GSUB removed | WARN `unreachable_glyphs` |
| two different family names | ERROR in `googlefonts/font_names` and `googlefonts/weightclass` |
| variable font without instances | `opentype/varfont/valid_default_instance_nameids` |

Three of the 23 are caught indirectly. A missing `gvar` shows as an ERROR from `overlaps_bit`. A truncated file is refused
only because `has_features` cannot find `kern`: `opentype` alone exits 0 on it. A bold file supplied as
`Inter-Regular.ttf` is refused only by `field_values`, which was told to expect weight class 400.

`freetype_rasterizer` passed the overwritten font. Its source renders one character, U+2705, which text fonts lack;
FreeType itself refused 33 of the 94 printable ASCII characters in that file.

**Accepted without being judged (exit 0).** `.woff2`, `.ttc`, `.TTF` and `.txt` files (only file names matching
`*.[ot]tf` are read; the family checks then pass on an empty list); an unknown `-c` id; two ids joined by a comma; an id
outside the chosen profile; a misspelt id in a TOML profile; and `has_unicodes` with no configuration, a misspelt key,
characters instead of numbers, or a table for another file name. A WOFF2, TTC, text or empty file *named* `.ttf` exits 1,
as do a missing file and an unknown profile.

**Second gate (added after the first run).** The first run showed what the list misses, so `second_gate` in `check.py`
was added: fontTools with checksums on, then each letter drawn by FreeType. It finds 3 of the 8 misses and nothing wrong with
the seven good fonts it ran on. It was not run on Devanagari, whose marks have no width of their own. It does not change
checks 2 and 3. The FreeType refusal count was added at the same time.

**Wrong-input proof (once, by hand).** `WRONG_INPUT=good-as-broken` hands the untouched font to every broken slot: all 31
"fault is real" checks failed and the allow-list refused 0 of 31. The refusals come from the faults, not the harness.

**Repeatability.** Same result with three cores kept busy (61 s instead of 38 s).

**Looking at it.** In `sheet.png` green rows are right verdicts and red rows wrong ones. The red rows show "Notion" for
"Motion", an M overprinted by the next letter, text at twice the size, and red blocks where FreeType refuses a letter. The row
without é still shows é, because the shaper builds it from e and an accent: a picture does not prove coverage.

Revisit when fontspector changes version: check ids, levels and the accidental catches may all move.
