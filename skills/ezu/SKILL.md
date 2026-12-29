---
name: ezu
description: Paint a watercolour-style map still from your own local .pmtiles with the ezu CLI, at an exact pixel size and offline. Load when a map should look hand-painted; not for continuous zoom.
---

# ezu

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Tested: 0.15.0, Linux x86_64, one watercolour style, at 1920x1080 and as 3x3 tiles. Towns landed within 0.22 px, joins did not show, and repeat and one-thread runs gave the same bytes.
- For continuous zoom use `maplibre-native`.

**These go wrong without an error:**
- A misspelt `layer` paints a map with no sea. `--strict` and `ezu check --strict` both accept it. Export the node with `--features water_f=out.geojson` and check that it has features.
- A misspelt property (`["get", "nme"]`) drops the labels. A misspelt node field is ignored.
- A missing tile, a zoom below the data or a swapped lat/lon box gives blank paper. Set `"on-missing": "error"` on the source.
- `fill-dabs` ignores `seed`, and the CLI has no seed flag. Change `seed` on `noise` nodes instead.
- Tiles cut with no buffer show their joins. tippecanoe's default size (80 of 4096 units) was enough here; its own archives are untested.

## Capability map
- Tested: `tile`, `bbox`, `frame`, `check`; `features`, `fill-dabs`, `line`, `circles`, `text`, `noise`, `stack` nodes.
- Untested: `tiles`, `translate` (MapLibre styles), `serve`, `legend`, `graph`, `frame --pages`, DEM and raster sources, pencil, risograph and stained glass.
- [CLI reference](https://github.com/reearth/ezu/blob/v0.15.0/docs/src/content/docs/reference/cli.mdx)

## Install and doctor
```sh
cargo install ezu-cli --version 0.15.0 --locked -j 2 --root ./tools   # took 10 minutes
./tools/bin/ezu --version   # ezu 0.15.0
```
`vcr doctor` reports what is present. Pin the version: before 1.0, a minor release may break styles.

## Smoke test
```sh
examples/ezu-painted-map/run.sh
# expect: ezu-painted-map: OK (ezu 0.15.0, plate 1920x1080, mosaic 1536x1536, 19/19 checks, 4/4 wrong inputs caught)
```

## Recipe
Start from the fixture's `style.json`. Paths are relative to the style file:
```json
"sources": {
  "glazing": { "type": "brush", "src": "file:watercolor_glazing.myb" },
  "inter": { "type": "font", "url": "file:inter.ttf" },
  "basemap": { "type": "pmtiles", "url": "file:tiles.pmtiles", "on-missing": "error" }
}
```
```sh
ezu frame --style style.json --center=-7.6,53.4 --scale 1750000 --dpi 96 --size-px 1920x1080 --out plate.png
```
- Use `frame` for an exact size. `bbox` paints every tile the box touches, so it covers more ground. Write `--center=` and `--bbox=` with the equals sign for negative numbers.
- The shipped styles read a hosted basemap. Pass `--pmtiles tiles.pmtiles` to use your own.
- Paint spreads: a `line` with `radius-px` 2 reached 4 px from its centre, and dabs scallop the coast.
- Wider `spacing-px` on `fill-dabs` is the main way to save time.
- Moving the camera over a finished still is untested; see `DATA-MAP-CAMERA`. ezu paints no credit line: add it later (`DATA-SOURCE-LINE`). OpenStreetMap data needs one.

## Troubleshooting
- `unknown field src` on a font: fonts take `url`, brushes take `src`.
- `font face #0 failed to parse`: WOFF2 is refused. Convert it to TTF.
- `char(s) not covered by the font stack were dropped`: only a warning; add a font that has them.

## Official docs
[Repository at v0.15.0](https://github.com/reearth/ezu/tree/v0.15.0), [determinism](https://github.com/reearth/ezu/blob/v0.15.0/docs/src/content/docs/concepts/tiles-and-determinism.mdx).
