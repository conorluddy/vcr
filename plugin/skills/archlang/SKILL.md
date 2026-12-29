---
name: archlang
description: Compile a text floor plan (rooms, walls, doors, windows, furniture) to a dimensioned SVG, PNG or DXF with ArchLang, and animate one edited number. Load when a scene needs a measured plan. Some misplaced windows pass even --strict.
---

# ArchLang

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Property and renovation scenes. Drawings only: not permit documents or a code check.
- Evidence is partial: one flat in two states, 1.75.0, Linux x86_64. macOS is untested.
- Free line geometry: `makerjs`. Boxes and arrows: `d2`.

## Silent mistakes first
- **Use `walls from rooms`** and host openings on rooms. Overlaps and misplaced openings then exit 2.
- With typed walls and `at (x,y)`, these pass `--strict` with no message: a window on a partition, a window 50 or 200 mm off its wall line (the wall stays partly or wholly uncut), a false area in a label, a misspelt wall category, misspelt furniture with a `label`.
- **Always pass `--strict`.** Plain `compile` exits 0 and says nothing about a 7 m door in a 6 m wall or a false `dim` text.
- **Delete the old output first.** A failed compile leaves it in place.
- `grid 50` draws 5389 as 5400 (a warning). Leave it out for animation.

## Capability map
| Area | VCR |
| --- | --- |
| `compile` to SVG, PNG, DXF; `--strict`, `--json` | tested; DXF not opened in CAD |
| `compile()` and `lint()` from Node | tested |
| `impact --set NAME=n`, `describe` | tried by hand only |
| PDF, storeys, stairs, roofs, import, `fix`, `repair` | untested |

Reference: `archlang context`, or the [README](https://github.com/ChanMeng666/archlang).

## Install and doctor
```sh
pnpm add @chanmeng666/archlang@1.75.0 @resvg/resvg-js@2.6.2
pnpm exec archlang --version
```
- The unscoped `archlang` is a different project. Releases come almost daily, so pin.
- Never pass `--install`: it runs your package manager.

## Smoke test
```sh
cd examples/archlang-floor-plan && ./run.sh
# expect: archlang-floor-plan: OK
```
A `KNOWN FAIL` line comes before it.

## Recipe: a plan
```
plan "Flat" {
  units mm
  paper A3 landscape
  scale 1:100
  dims auto rooms
  let SPLIT = 5400
  room id=living at (0, 0) size SPLIT x 6000 label "Living" at (SPLIT / 2, 3000) uses living
  room id=bed at (SPLIT, 0) size 9000 - SPLIT x 6000 label "Bedroom" at (SPLIT + 1000, 400) uses bedroom
  walls from rooms exterior 200 partition 100
  door on living.bottom at 1500 from start width 900 swing into living
  door between living and bed at 2900 from start width 800 swing into bed
  window on living.left at center width 2000
  window on bed.top at center width 1500
}
```
Millimetres, y down. `from start` measures to the opening's centre.

## Recipe: animate one number
- Compile one SVG per frame with `SPLIT` replaced, then swap them from `t`. Elements kept their order over 48 frames; only layers have ids.
- **Pin every label** with `label "..." at (x, y)`; otherwise it jumps to dodge furniture. Use `dims auto rooms`: with `all`, the thickness figures jump between walls.
- **Crop with one fixed `viewBox`.** A whole A3 page at 1920x1080 gives 9.1 px figures (`TYPO-SIZE`); the fixture's crop gives 30. SVG units are millimetres.
- Area labels have 4.11:1 contrast; check `TYPO-CONTRAST`.
- Set `theme { font: "Inter, sans-serif" }` and load the font first (`TYPO-FONT-READY`). The CLI's PNG ignores it and uses Roboto.

## Troubleshooting
- **Boxes in a PNG:** Arabic is not in the embedded fonts. SVG gives no warning.
- **`W_ANNOTATION_OVERLAP`:** a pinned label sits on furniture; move it.

## Official docs
- [Repository](https://github.com/ChanMeng666/archlang)
- [npm](https://www.npmjs.com/package/@chanmeng666/archlang)
