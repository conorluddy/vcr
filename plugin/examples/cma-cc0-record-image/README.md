# Cleveland Museum of Art: CC0 search, one record, one image

## Intent and scope

- Tool/version: Cleveland Museum of Art Open Access API (`https://openaccess-api.clevelandart.org/api/artworks/`), live hosted service; no version in the path or responses. The docs page's changelog is the only version list. Checked 2026-12-29.
- Claim: an anonymous `cc0` search returns only works whose `share_license_status` is `CC0`; one pinned record (id 94979, accession 1915.534) gives licence and image fields; its `web` image downloads and matches what the record states (pixel size and byte count).
- Exclusions: search counts and ordering, licence accuracy at the museum, `print` and `full` downloads, the dataset dump, creators and exhibitions endpoints, rate limits under load, `copyrighted` works' reuse rights.
- Terms: keyless. Dataset CC0; images CC0 only where `share_license_status` is `CC0` (the docs' own wording). `User-Agent: vcr-fixture/1.0`.
- Environment: macOS 26 (Darwin 25.6.0) arm64, Node 22.19.0 (global `fetch`), `sips` as the independent decoder. No install.
- Output: `output/` (ignored): `web.jpg`, `record.json`, `metrics.json`.

## Plan, before running

Written before the first run of this fixture, after exploratory requests against the live API and its docs page. Those requests already showed that the record's `filesize` does not match the CDN's `content-length`; the byte check stays because it is what a consumer would use to verify a download.

`./run.sh --record`, then `./run.sh` twice, and once from a deleted `output/`.

Claim checks (pass or `KNOWN FAIL`):

1. `cc0` search (`q=horse`, `limit=100`): non-empty, every item `CC0`.
2. `cc0&has_image=1`: non-empty, every item `CC0` with `images.web.url`.
3. Record 94979: `CC0`, `copyright` null, `web`, `print`, `full` each with url, width, height, filesize.
4. Downloaded `web.jpg` is a JPEG whose `sips` width and height equal the record's exactly.
5. Downloaded byte count equals the record's `images.web.filesize` exactly (the field is stated in bytes).

Negative controls (the run fails if any passes): check 1 applied to the unfiltered search, and check 4 applied with the record's `print` dimensions.

Behaviour probes, recorded as observed and diffed: wrong id; a `Copyrighted` work (124245); a `CC0` work with no image (145413); `cc0=0`, `cc0=false`, `copyrighted=0`; misspelled filters (`ccO`, `CC0`, `license=cc0`, `share_license_status=CC0`); `has_image=true`; lower-case `type`; an unknown `fields` name; `limit` of 0 and above 1000.

Stop conditions: 5xx is retried up to 4 times with back-off; an API that stays unreachable exits 3 and `run.sh` fails, because nothing was verified.

## Observation

Executed 2026-12-29 on `MAC-218F58.station` (macOS 26, arm64, Node 22.19.0). `./run.sh --record` (25 requests including retries), then `./run.sh` twice, the first from a deleted `output/` (22 requests each); all printed OK.

- Checks 1 to 4 passed. `web.jpg` decodes to 748x893, as the record states; `magick identify` agreed with `sips`.
- **Check 5 is a `KNOWN FAIL`:** the record states `filesize` 402404, the CDN served 405819 bytes. Do not use `filesize` to verify a download. Result: partial.
- Both negative controls failed their wrong input, as required.
- Looked at `output/web.jpg`: an oil portrait of a man in a dark cap and pink-lined banyan, hands clasped beside two books, matching the record (Nathaniel Hurd, c. 1765, J. S. Copley).
- Silent wrong answers, all HTTP 200: `cc0=0`, `cc0=false` and `copyrighted=0` return only `Copyrighted` works; `ccO`, `CC0`, `license=cc0` and `share_license_status=CC0` are ignored and return the unfiltered total (`info.parameters` omits them); `has_image=true` is echoed in `info.parameters` but filters nothing; lower-case `type=painting` returns 0 results.
- Errors: wrong id 404 `{"detail":"Artwork not found"}`; an unknown `fields` name 500. The `Copyrighted` record 124245 and the image-less `CC0` record 145413 both answer 200 with `images: {}`.
- `limit=0` and `limit=5000` both return 1000 records.
- Not established: that the licence labels are right, `print` and `full` downloads, anything on Linux, rate limits under load. No rate-limit headers or documented limit were seen. Some uncached queries answered 504 (with `retry-after: 120`) and succeeded on a later attempt.
