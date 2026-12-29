---
name: mapcast
description: Turn a short JSON scene into a map clip or still (countries filled, coloured by data, camera moves) with the mapcast CLI. Load when a brief needs a country highlight or choropleth without scene code.
---

# mapcast

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Country highlights and data maps as MP4 or PNG, from JSON.
- Partial evidence: 0.1.1, Chromium 159, Linux x86_64, `paper` map, 640x360. macOS and real satellite tiles untested.
- No routes, arrows or alpha: use `d3` or `deck-gl`. Exact colours: `d3`.
- Rules: `DATA-MAP-CAMERA`, `DATA-DIRECT-LABEL`, `DATA-SOURCE-LINE`.

## Capability map
- **Tested**: `render`, `schema`, `highlights`, `data`, `pov`, static camera, MP4, PNG, GIF size.
- **Documented, untested**: `quick`, `mcp`, regions, flags, capitals, other camera moves, `effects`.

## Install and doctor
```text
pnpm add mapcast@0.1.1 playwright@1.64.1
node_modules/.bin/mapcast schema
```
If Playwright's Chromium is missing, mapcast downloads it unasked. Check `vcr doctor` first.

## Smoke test
```text
examples/mapcast-country-clip/run.sh
# expect: KNOWN FAIL: fills_within_8_of_ramp
# expect: KNOWN FAIL: fills_within_8_of_legend
# expect: KNOWN FAIL: video_matches_still_read_as_709
# expect: KNOWN FAIL: names_find_their_country_or_fail
# expect: KNOWN FAIL: pacific_pairs_framed_the_short_way
# expect: mapcast-country-clip: OK
```
Takes about 90 s.

## Silent failures (exit 0)
- **Wrong country**: "United Kingdom" fills a base on Cyprus, "Netherlands" Sint Maarten, "Cuba" Guantanamo Bay. Use ISO alpha-3 codes (`GBR`, `NLD`, `CUB`): 238 of 238 were right. Beginnings of names match too.
- **Colours shift**: fills blend with the ground, 18 to 37 of 255 off the ramp on paper, and differ from the legend. On satellite, equal values differ with the terrain.
- **Pacific pairs** go the long way: Japan with the USA spans 271 degrees. On paper, land far from the first country vanishes.
- **Cropping**: the USA shows no Alaska.
- **Disputed borders** follow the only country in the scene, else Natural Earth's view. Set `pov` and check it for the brief.
- **Bad input**: unknown keys are ignored, `null` counts as 0, values over `max` are clamped, a misspelt colour draws near-black, a late `start` never fills.
- A missing tile leaves a navy square and a warning.

Validate scenes with `mapcast schema` and `ajv`; it caught unknown keys and `null`, not the rest. Always look at a still.

## Recipe
```json
{ "width": 640, "height": 360, "duration": 1.25, "fps": 24,
  "basemap": "paper", "camera": "static", "pov": "default",
  "data": { "scheme": ["#ffe14d", "#b30000"], "min": 0, "max": 100,
            "values": { "ZMB": 20, "ZAF": 100 } } }
```
```text
MAPCAST_CACHE=$PWD/cache mapcast render scene.json -o clip.mp4
```
- Frames are seeked at `n / fps`; repeats matched under load.
- Data labels print the key, so a code shows as the code (from source).
- Use six-digit hex in `scheme`, and an even width.
- GIFs come out at half size.

## Offline and pinned
Borders come from Natural Earth's moving `master`. Put `ne_10m_admin_0_countries.geojson` from tag `v5.1.2` in `$MAPCAST_CACHE/natural-earth/`, as `run.sh` does; with it, no fetch was made. India alone also needs the `_ind` file.

## Delivery
The MP4 is tagged BT.601 (`bt470bg`). Read as tagged, fills matched the still within 2; read as BT.709, up to 13 off. Convert before mixing with BT.709 footage (untested).

Credit: the tool prints the line to use. Sentinel-2 imagery is CC BY 4.0.

## Troubleshooting
- `fetch failed` or `Download failed`: the cache lacks a file.

## Official docs
https://github.com/21prnv/mapcast
