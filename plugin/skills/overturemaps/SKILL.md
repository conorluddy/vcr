---
name: overturemaps
description: Download Overture Maps features for one small bounding box with the overturemaps CLI. Load for building footprints as GeoJSON; wrong box order returns an empty file with exit 0.
---

# overturemaps

## Use cases and limits
Silent wrong answers (observed with 2.2.0):
- `--bbox` is `xmin,ymin,xmax,ymax` (**lon,lat**). A Boston box given as lat,lon wrote an empty FeatureCollection, exit 0, no message. Open ocean also exits 0, with `No data found` on stderr. Assert a feature count.
- The filter tests each feature's **envelope**, not its outline: a box inside a building's envelope but clear of the building still returned it. Filter the geometry yourself if it must intersect.
- Features are whole, never clipped to the box.
- A reader error part-way through (injected) left a well-formed GeoJSON with only the first batch. Check the exit code before using the file.
- **Without `--bbox` or `--within` it downloads the whole dataset** (from the source and help text; never run). Always pass one.

Releases stay online about 60 days (two were listed on 2026-12-29), so keep the file with the scene; `-r` cannot bring it back later. A box across 180 degrees is refused: split it.

Validated: `building` for one 330 x 330 m box, macOS arm64. For OpenStreetMap streets, routing or place names use osmnx; for a finished poster, prettymapp.

## Capability map
[CLI docs](https://github.com/OvertureMaps/overturemaps-py/blob/v2.2.0/docs/cli.md). Exercised: `download` with `--bbox`, `-t building`, `-f geojson|geojsonseq|geoparquet`, `-r`, `-o`; `releases list`. Untested: other types, `--within`, `--no-stac`, `gers`, `changelog`, `releases check`, the Python API.

## Install and doctor
`vcr doctor` does not check it. In a project venv (Python 3.11+):
```text
pip install overturemaps==2.2.0
overturemaps releases list
```

## Smoke test
```text
cd examples/overturemaps-buildings-bbox && ./run.sh   # needs network
# expect: OK: overturemaps-buildings-bbox
```

## Recipe
```text
overturemaps download --bbox=-71.064,42.354,-71.060,42.357 \
  -t building -f geojson -r <release> -o buildings.geojson
```
That box gave 102 buildings, 88 KB, from `2026-12-16.0`. Use `--bbox=` with `=` for negative numbers. A `buildings.geojson.state` file appears beside the output, holding its absolute path; do not commit it.

`id` is top-level; `properties.sources` lists `dataset` and `license`. `height` was present on 98 of 102, `names` on 21: provide defaults. Null properties are omitted.

## Licences
Tool MIT; data is separate. Buildings are ODbL as a theme: credit `(c) OpenStreetMap contributors, Overture Maps Foundation`. This box also held CC-BY-4.0 (Esri Community Maps) and public-domain (USGS) sources; credit what `sources` names, per the [attribution page](https://docs.overturemaps.org/attribution/).

## Troubleshooting
- `Release '...' is no longer available`: run `releases list` and pick a listed one.
- `Could not fetch STAC catalog`: no network or a blocked proxy (exit 1). Data reads go to S3 and ignored `HTTPS_PROXY` and `AWS_ENDPOINT_URL` here.
- `xmin ... must be less than or equal to xmax`: corners swapped, or the box crosses 180 degrees.

## Official docs
https://docs.overturemaps.org, https://github.com/OvertureMaps/overturemaps-py
