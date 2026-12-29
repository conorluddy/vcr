---
name: cma-open-access-api
description: Search the Cleveland Museum of Art Open Access API for CC0 works, read a record and download its image. Load when a museum artwork file with a machine-readable licence is needed; misspelled filters are silently ignored.
---

# Cleveland Museum of Art Open Access API

## Use cases and limits
Silent wrong answers first; all of these are HTTP 200:
- `cc0` is a flag. `cc0=0` and `cc0=false` return **only Copyrighted works**, not everything. So does `copyrighted=0`. Never build the parameter from a boolean.
- `ccO`, `CC0`, `license=cc0` and `share_license_status=CC0` are ignored: you get the unfiltered set. Confirm the filter appears in `info.parameters` and check `share_license_status == "CC0"` on every item.
- `has_image=true` is echoed back but filters nothing. Use `has_image=1`.
- `type=painting` returns 0 results; `type=Painting` works.
- `images.web.filesize` is not the served size (stated 402404, served 405819 for record 94979). Do not verify downloads with it; decode the file and compare width and height, which matched.
- A CC0 work can have no image, and a Copyrighted one had none: both give `images: {}`. Test for `images.web.url`.

For crop or resize by URL see `artic-api`; for mixed open licences, `openverse-api`. Partial evidence: macOS arm64, `web` rendition only; licence labels are the museum's and were not checked.

## Capability map
[Official docs](https://openaccess-api.clevelandart.org/): `/api/artworks/` search and `/api/artworks/{id or accession}` (exercised); `/api/creators/`, `/api/exhibitions/`, the `collectiononline` zip, TIFF and metadata endpoints, and the data repository (untested). Also untested: `print` and `full` downloads, date, dimension and `updated_since` filters.

## Install and doctor
Nothing to install, no key. `vcr doctor` does not check it. Send a generic `User-Agent`.

## Smoke test
```text
examples/cma-cc0-record-image/run.sh
# expect: requests made: 22; failed checks: 1
#         KNOWN FAIL webByteCountEqualsRecordFilesize: got 405819, record says 402404
#         OK: cma-cc0-record-image
```
The request count rises with retries.

## Recipes
```text
GET /api/artworks/?q=horse&cc0&has_image=1&limit=100&fields=id,share_license_status,images
GET /api/artworks/94979          # record; .data.images.web.url
```
Keep the record JSON beside the downloaded file, with the query and date: search results are live.

## Troubleshooting
- 504 from a query: retry with back-off; the same query answered later. The fixture waits 10, 20 and 30 seconds.
- 500: an unknown name in `fields`.
- 404 `{"detail":"Artwork not found"}`: wrong id.
- `limit=0` and `limit=5000` both return 1000 records; set `limit` explicitly and page with `skip`.

## Official docs
https://openaccess-api.clevelandart.org/ and https://github.com/ClevelandMuseumArt/openaccess (dataset CC0; images CC0 only where the record says so).
