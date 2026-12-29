---
name: fontspector
description: Check a supplied or pinned TTF before a scene uses it with the fontspector CLI and a tested allow-list of checks. Load when accepting a font file; use fontkit for coverage across locales and fonttools to repair or subset.
---

# fontspector

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
Evidence is partial: 1.9.3, Linux x86_64, TrueType outlines.
- **Exit 0 may mean nothing was judged.** `.woff2`, `.ttc` and `.TTF` files exit 0; so do an unknown `-c` id, ids joined by a comma, and a misspelt id in a profile. Unpack to `.ttf` and check that the report holds each id you asked for.
- **Don't gate on a built-in profile.** `universal` (the default) failed 8 of 8 good fonts; `opentype` reported nothing new for 19 of 31 faults.
- The allow-list refused 23 of 31 broken fonts and accepted 6 of 8 good ones.
- It missed a letter mapped to the wrong glyph, a wrong unitsPerEm, a zero-width letter, damaged outlines, a bad checksum, lost GSUB, duplicate family names and missing instances.
- `freetype_rasterizer` draws only U+2705. It passed a font in which FreeType refused 33 of 94 ASCII characters.

## Capability map
| Area | VCR |
| --- | --- |
| TOML profile, `--configuration`, `-c`, `-e`, `--json`, `--hotfix` | tested |
| `opentype`, `universal`, `googlefonts` profiles | tested as gates |
| Other profiles, plugins, HTML/CSV/Markdown reports, `--fix-sources`, OTF | untested |

Reference: [USING.md](https://github.com/fonttools/fontspector/blob/fontspector-v1.9.3/USING.md).

## Install and doctor
Take the [1.9.3 release](https://github.com/fonttools/fontspector/releases/tag/fontspector-v1.9.3) binary for your platform; `run.sh` pins the Linux one by sha256. `vcr doctor` runs `fontspector --version`.

## Smoke test
```sh
examples/fontspector-font-acceptance/run.sh | tail -1
# expect: fontspector-font-acceptance: OK
```

## Accept a font
Copy `acceptance.toml` from the example (19 checks) and configure it per font:
```toml
# font.toml: numbers, not characters
has_unicodes = [0x43, 0x61, 0x66, 0xE9]
has_features = ["kern"]   # only if the design needs it
[field_values]
"OS/2.usWeightClass" = 400
```
```sh
rm -f report.json
fontspector --skip-network -p acceptance.toml --configuration font.toml --json report.json Inter-Regular.ttf
```
- Without this configuration, or with a misspelt key or quoted characters, `has_unicodes` lets missing digits through.
- Exit 1 means FAIL or ERROR; `-e warn` lowers the bar. A crash exits 101 and writes no report, so delete the old one first.
- Report: `results` → file → section → checks with `check_id`, `worst_status` and `subresults` (`severity`, `code`, `message`).
- `opentype/fsselection` compares style bits with the file name. Fontsource's Inter 700 calls itself Regular and is refused as `Inter-Bold.ttf`.
- Then load it with fontTools `TTFont(path, checkChecksums=2)` and draw each letter with Pillow (`second_gate` in the example's `check.py`): it found 3 of the 8 misses. Look at a rendered line too.
- `ADAPT-FONT-COVERAGE` and `TYPO-FONT-SHIP` own coverage and licence travel.

## Troubleshooting
- `-c` matches part of an id: `-c unitsperem` ran two checks in `googlefonts`.
- Without `--skip-network`, `universal` posts the family name to namecheck.fontdata.com over HTTP; offline that is an ERROR and exit 1.
- `--hotfix` rewrites the input file. Work on a copy.

## Official docs
- [Repository](https://github.com/fonttools/fontspector), Apache-2.0
