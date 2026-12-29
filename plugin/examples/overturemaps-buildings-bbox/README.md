# Overture Maps: buildings for one small bounding box as GeoJSON

## Intent and scope

- Tool/version: `overturemaps` 2.2.0 (released 2026-12-18), Python 3.12.13, pins in `requirements.txt`.
- Claim: `overturemaps download --bbox <few city blocks> -t building -f geojson` writes a FeatureCollection in which every feature intersects the box and every geometry is valid.
- Box: `-71.064,42.354,-71.060,42.357` (xmin,ymin,xmax,ymax; downtown Boston, about 330 x 330 m). Release pinned to `2026-12-16.0`.
- Exclusions: every other type and theme; `--within`; positional accuracy, height accuracy and completeness against the ground; large areas; rendering; Linux.
- Known limit, decided before the run: Overture keeps only recent releases online (about 60 days; on 2026-12-29 only `2026-12-16.0` and `2026-11-18.0`), so this download cannot be repeated against the same release later. `run.sh` uses the pinned release while it is listed and otherwise the latest, saying which. `expected/` holds release-independent facts only: no counts, no ids.
- Data licence: building features are under ODbL (OpenStreetMap) and other source licences listed per feature in `sources`. Required attribution: `(c) OpenStreetMap contributors, Overture Maps Foundation`. Nothing downloaded is committed.
- Tool licences (dist metadata): overturemaps MIT; shapely BSD-3-Clause with a bundled LGPL GEOS; pyarrow Apache-2.0; numpy BSD-3-Clause and others; click, msgspec BSD-3-Clause; colorama BSD; pyfiglet MIT; tqdm MPL-2.0 AND MIT. No models.
- Network: anonymous HTTPS to `stac.overturemaps.org` and the public Overture S3 bucket. User-Agent for the catalogue is `overturemaps/2.2.0 Python/<version> (<system>)`. `HOME` and `XDG_CACHE_HOME` point into `output/`.
- `--bbox` is always passed. Without it the tool downloads the whole dataset; that was never run.

## Plan, before running

Written after installing 2.2.0, reading `cli.py`, `core.py`, `writers.py` and running `releases list` and `download --help`; before any download.

- `./run.sh --record`, look at `output/footprints.png`, then `./run.sh` twice, once with `output/` deleted.
- Download the box as `geojson`, `geojsonseq` and `geoparquet`, and a larger box (0.002 degrees more on each side) as `geojson`.
- Checks, by a hand-written geometry test in plain Python (`geometry.py`; not GEOS or shapely, which the tool uses to write GeoJSON):
  1. Version 2.2.0; download exits 0; file parses as a FeatureCollection and is under 5 MB.
  2. Count between 10 and 2000 (a few downtown blocks; wide on purpose).
  3. Every geometry is a Polygon or MultiPolygon.
  4. Every geometry is valid: rings closed, at least 4 positions, non-zero area, no ring crossing itself.
  5. Every feature's envelope overlaps the box (tolerance 1e-6 degrees).
  6. Every feature's polygon intersects the box. The source filters on each feature's stored `bbox` column, not on its geometry, so this can fail for an irregular outline at the edge.
  7. Every feature has a top-level `id`, `properties.sources` with a `dataset` and a `license` on each entry.
  8. Completeness: ids from the larger download whose polygon intersects the box are all in the small download.
  9. Same ids in `geojson`, `geojsonseq` and `geoparquet`.
  10. Features crossing the edge are whole, not clipped (at least one position lies outside the box).
- Negative control: check 5 and 6 run again with a box 0.02 degrees east must fail.
- Behaviours to probe, predicted from source and recorded as observed: lat,lon order; east < west; antimeridian box; open ocean; zero-area box; misspelt `--type`; unlisted release; `-f geojson` leaving a `<output>.state` file; dead proxies; unreachable S3 (`AWS_ENDPOINT_URL` at a closed port); a failure part-way through writing GeoJSON (injected, since it cannot be timed over the network).
- Stop: an unreachable catalogue fails the run. A download over 5 MB fails it. A failed check prints `KNOWN FAIL` and the result is partial. 300 s per command.

Added after the first `--record` run (probes only; no planned check changed): `AWS_ENDPOINT_URL` did not make S3 unreachable (all 102 features still arrived), so the unreachable-S3 probe now replaces the tool's S3 client with one pointed at a closed port, in-process, and the ignored variable is recorded separately.

## Observation

2026-12-29, `MAC-218F58.station`, macOS 26.6 (Darwin 25.6.0), arm64, CPU. `./run.sh --record`, one verify run, then a verify run from a deleted `output/` (venv rebuilt): all 13 planned checks passed and `expected/checks.json` matched. An earlier `--record` and one exploratory download of the same box (both after the plan) gave the same checks and count.

- Release `2026-12-16.0`: 102 buildings (101 Polygon, 1 MultiPolygon), 87,954 bytes of GeoJSON. The larger download held 366, of which the separate test found the same 102 intersecting the box.
- `output/footprints.png` shows street blocks of building outlines on a diagonal grid; outlines crossing the dashed box are whole, including two large ones reaching well below it, one with a circular courtyard.
- `sources` entries: OpenStreetMap ODbL-1.0 99, Esri Community Maps CC-BY-4.0 15, USGS Lidar LicenseRef-Public-Domain-US 13, Microsoft ML Buildings ODbL-1.0 1. The buildings theme as a whole is ODbL; Esri's CC BY 4.0 needs its own credit where used (Overture attribution page). `height` on 98 of 102, `names` on 21.
- The filter is by envelope. A box placed inside one building's envelope but clear of its outline still returned that building. The main box had no such case.
- Exit 0 with a valid, empty FeatureCollection: `lat,lon` order (no message) and open ocean (`No data found ...` on stderr).
- A zero-area box is accepted and returned features. East < west and an antimeridian box exit 2, so a box across 180 degrees needs two downloads. A misspelt type and an unlisted release exit 2.
- Each `-o` download also writes `<output>.state` (release, time, box, absolute output path), so it carries a local path; do not commit it.
- Dead proxies: exit 1, traceback, no file. With only the catalogue host exempted the download succeeded, so the S3 reads ignore `HTTP(S)_PROXY`; `AWS_ENDPOINT_URL` was ignored too. An offline rerun is not possible: the tool is a downloader and caches nothing.
- S3 client pointed at a closed port (injected): exit 1, no file.
- Reader raising after one batch (injected into the tool's writer): the GeoJSON is closed properly and parses with 5 features. A failed run can leave a valid-looking partial file, so check the exit code. A real mid-download network failure was not reproduced.
- Side effects: nothing new under `~/.cache`, `~/Library/Caches` or `~/Library/Application Support` (listing compared). The ImageMagick render step (outside the checks) wrote Inkscape caches under `output/home`.

Result: pass for this box. Not established: that features always intersect the box (they need not), other types or themes, `--within`, `--no-stac`, accuracy or completeness against the ground, large areas, Linux.
