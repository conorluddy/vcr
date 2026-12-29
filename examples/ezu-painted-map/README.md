# Painted map still with ezu

## Intent and scope

- **Claim:** the `ezu` 0.15.0 command line paints a watercolour map still at an exact pixel size from the project's own local `.pmtiles`, with known geography in the right place, no visible tile seams, repeatable bytes and no network.
- **Not covered:** pencil, risograph and stained-glass styles, `ezu translate`, `ezu serve`, `ezu tiles`, DEM and raster sources, line labels, sprites, moving cameras, macOS, the Homebrew and prebuilt binaries, another CPU type.
- **Tool:** `ezu-cli` 0.15.0 from crates.io (released 2026-11-10, MIT OR Apache-2.0), built by cargo with `--locked` and two jobs into the ignored `output/`.
- **Input:** land is Natural Earth 1:50m from the npm package `world-atlas` 2.0.2 (Natural Earth is public domain, the package is ISC). The town and route coordinates in `geo.py` were typed from memory to four decimals; they are test marks, not survey data. The brush is the CC0 `watercolor_glazing.myb` in the `ezu` 0.15.0 crate. The label font is Inter from `@fontsource/inter` 6.0.0 (OFL-1.1), converted from WOFF2 to TTF. Archives are pinned by SHA-256 in `run.sh`; nothing third-party is committed.
- **Tiles:** `build_tiles.py` clips and writes them with the Python packages `mapbox-vector-tile` and `pmtiles`. tippecanoe is not on this machine, so that pairing is not tested.
- **Side effects:** writes only `output/`. The network is used for the build, PyPI and the pinned archives; every render runs with proxies pointed at a dead port.

## Plan, before running

The tool's source and CLI reference were read before this plan, so some traps below were expected. No render had been made.

`judge.py` never reads the tiles or anything ezu reports. It projects the source coordinates with its own spherical Web Mercator formula and compares pixels. Two pictures are judged: the *plate*, `ezu frame` at 1920x1080, centre -7.6,53.4, 1:1,750,000 at 96 dpi; and the *mosaic*, `ezu bbox` over -10.7,51.3,-5.3,55.5 at zoom 7 with 512 px tiles.

1. `size`: the plate is 1920x1080; the mosaic is the whole tiles that the slippy-map formula says cover the box.
2. `land-sea`: at every pixel more than 14 px from a coast, the paint is blue (B > R) for sea and not for land, for at least 99.9% of them. 14 px is the 7 px dab radius plus its size and position jitter (12.5 px), rounded up.
3. `offset`: sliding the true coast by up to 4 px each way, the best match is within 1 px of no shift.
4. `towns`: each town dot's centroid is within 1 px of its projected point. Pixels are found by painting again with the dots' opacity at 0 and taking the difference.
5. `route`: route pixels (same method) lie within 4 px of the projected line, and the line within 4 px of a route pixel.
6. `labels`: (same method) every town has one label, whose ink width is within 3 px of the width that fontTools gives for that text.
7. `seams`: across each tile edge in the mosaic, the mean step between neighbouring pixels is at most 1.25 times the median step of the 12 rows or columns on each side.
8. `repeat`: a second process writes the same PNG bytes, and so does a run with `--concurrency 1` and one Rayon thread, for plate and mosaic.
9. `seed`: a different paper-grain `seed` changes the picture; the same seed does not.
10. `offline`: every render above succeeds with dead proxies, and one more in an empty network namespace where `unshare` allows it. The same style pointed at the hosted basemap exits non-zero and writes no file, which shows that the block works.

Wrong inputs that must fail: the plate judged as if centred 0.05 degrees further east (3, 4); a style with a misspelt water layer (2); tiles cut with no buffer (7).

Traps recorded as facts, not checks: misspelt layer or source name; a missing tile; zoom above and below the data; the shipped style with no `--pmtiles`; a seed for the brush dabs; a missing font, a WOFF2 font, a letter the font lacks; the tile buffer that tippecanoe uses by default (5/256); extra ground around the requested box.

Stop conditions: the build fails, or a render needs the network.

## Observation

2026-12-29, Claude agent, `vm` (Linux x86_64, 4 cores), cargo and rustc 1.100.1, Python 3.13.

- **Result: pass**, 19 of 19 checks, and all four wrong-input tests failed as they should. Second runs, one-thread runs and the offline runs (one in an empty network namespace) wrote the same bytes.
- **Position:** town centroids are at most 0.22 px from the projected points. The painted coast matches best with no shift on the plate and 1 px on the mosaic; a trial with a flat fill matched best at 0. Beyond 14 px of a coast, 99.95% of pixels are right.
- **Route, a narrow pass:** ink reaches 3.99 px (plate) and 3.96 px (mosaic) from the line, against a limit of 4. The stroke has `radius-px` 2, so this brush paints about twice as wide as that number. Fainter ink, below the judge's threshold of 12 levels, goes a little further. On another machine this check could tip over.
- **Seams:** 0.68 to 1.09 with a 256-unit tile buffer, 0.68 to 1.09 with tippecanoe's default of 80, and 2.89 to 6.47 with no buffer, where the joins are easy to see.
- **Wrong inputs:** the plate judged from a centre 0.05 degrees east gives a 4 px shift and towns 7 px out; the misspelt layer drops land-sea agreement to 40%.
- **Traps:** see `expected/result.json`. Silent: a misspelt layer (also under `--strict` and `ezu check --strict`), a misspelt property, a misspelt node field, a `seed` on `fill-dabs`, a missing tile, a zoom below the data, a swapped lat/lon box. Refused: a misspelt source, a missing font, a WOFF2 font, the hosted basemap when offline. Letters the font lacks are dropped with a warning.
- **Extra ground:** `ezu bbox` paints whole tiles. The box asked for 5.4 by 4.2 degrees and the picture covers 8.4 degrees of longitude. `ezu frame` gives the exact size, but rounds the tile size, so the scale was 1:1750678 for 1:1750000.
- **Look:** mottled blue sea with a scalloped, soft coast, cream land, paler pools of wash, a faint red route, crisp dots and names. It reads as watercolour. The route is pale at this opacity.
- **Cost:** ezu took 10 minutes to build with two jobs. The fixture uses about 92 s of processor time. Every timed run was on a machine loaded by other work (load average 20, 160 s of wall time), so the time on an idle machine is not known.

### Changed after the first render

- **Style, after looking, before judging:** a layer of pale pools was added, the route went from radius 2 to 2.5, and the water dab spacing from 3 to 4 px, for looks and speed.
- **Route radius, after judging:** at 2.5 the first judged run failed `route` at 5.17 px. It went back to the planned 2, which passes. The tolerance was not changed.
- **Two judge mistakes:** `offset` counted matches instead of mismatches, so it returned -4,-4 for every picture; and `route` looked for ink under the town dots, which are painted on top. Points within 8 px of a dot are now left out.
- **Speed:** dab spacing went on to 5 (water) and 7 (land) with more opacity per dab, and `seed` moved from the plate to one 512 px tile. Wider spacing lets a dab reach 14.3 px, not 12.5; the 14 px margin stayed as planned.
- **Style:** `on-missing: error` was added after the traps showed its use. The trap for the default takes it out again.

Not shown: other brushes and styles, tippecanoe archives, macOS, or that another machine gives the same bytes.

The ezu crates declare MIT OR Apache-2.0 but ship no licence file; the texts are in the repository. No GPL or LGPL crate is in the build. No attribution is painted: Natural Earth asks for none, OpenStreetMap data does.
