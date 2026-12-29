# Art Institute of Chicago: one public-domain work and a detail by IIIF address

## Intent and scope

- Tool/version: Art Institute of Chicago API, `info.version` 1.17 in the responses; images from its IIIF Image API 2.0 server (`www.artic.edu/iiif/2`, errors name Cantaloupe). Hosted service. Checked 2026-12-29.
- Claim: fetch one public-domain work (artwork 27992, Seurat, "A Sunday on La Grande Jatte") and a cropped detail of it by IIIF address.
- Also observed: restricted record 6565 (`is_public_domain: false`), small public-domain record 4 (557x768), a missing image id, wrong artwork ids.
- Exclusions: search quality and counts, data dumps, other endpoints' data, tiles, rotation and formats other than JPEG, whether a public-domain flag is legally right, colour accuracy.
- Terms (from the responses' `info.license_text`): artworks and search responses are CC0 1.0 except `description` (CC BY 4.0); images resource CC0 1.0; places CC BY 4.0 with Getty names under the ODC Attribution License. Images: the docs say to use only public-domain works. Downloads stay in ignored `output/`.
- Identification: the docs ask for an `AIC-User-Agent` header naming the project and a contact email. Deviation: both headers here are `vcr-fixture/1.0`, with no email.
- Docs limits (https://api.artic.edu/docs/): anonymous 60 requests/minute; when downloading, one thread and about one second between images. A run makes 19 requests, 1.2 s apart.
- Environment: macOS 26.6 arm64, Node 22.19.0 (built-in `fetch`, no dependencies). ImageMagick (installed) measures the images; it is a checker, not the subject.

## Plan, before running

Exploratory `curl` requests were made before this plan was written, so the failing checks were already expected. The plan was written before the first `run.sh`.

- `./run.sh --record`, then `./run.sh` twice.
- Record 27992: `is_public_domain` true, an `image_id`, `license_text` naming CC0 and CC BY.
- `info.json`: width and height equal the record's `thumbnail` 9310x6237.
- `full/843,` is a JPEG that ImageMagick measures at 843x565 (6237 x 843 / 9310, rounded). Negative control: the same check on the `full/400,` file must fail.
- **The claim:** region `3000,2000,1200,800` at width 600, and `pct:50,50,10,10` at width 200, return JPEGs of 600 and 200 px wide.
- Fallback for a detail: crop `full/1686,` locally. It must match the same area of `full/843,` (RMSE under 0.08: same painting, different resampling); negative control: an area shifted by 200 px must score above 0.08 and at least twice the match.
- Statuses of the restricted, small, missing and wrong-id requests are recorded as observed.
- Stop: a network error or an unexpected status on the record, `info.json` or `full/843,` fails the run. A failed planned check is `KNOWN FAIL`, kept as `false` in `expected/`.

## Observation

Executed 2026-12-29 on `MAC-218F58.station`. `--record` once, then two verifying runs, one from a deleted `output/`.

**Partial.** The work downloads; the detail by IIIF address does not. Both crop requests answered 403 `text/plain` "Request blocked by IIIF allowlist policy." although `info.json` advertises `regionByPx` and `regionByPct`. The docs list only whole-image widths: 112, 200, 400, 600, 800, 843, plus 1200 and 1686 for public domain. The local crop of `full/1686,` passed. `output/detail-local.jpg` shows the crop: a seated woman and a reclining figure on the grass, a standing figure's legs and the edge of a parasol, in separate dabs of colour; `full/843,` shows the whole painting with its painted border.

Answers that look fine and are not (in `expected/observed.json`):

- Restricted record 6565: `full/843,` is served, 200, 843x1019. The flag in the record is the only guard.
- Restricted record 6565: `full/1686,` answers 307 to `full/843,`, so a redirect-following client gets 200 at half the width.
- Record 4 (original 557 px wide): `full/400,` works, `full/843,` is 403 "scales in excess of 100% are not allowed"; `full/1686,` redirects to the 843 address and ends in that 403.

Other refusals: `full/844,` and `full/2000,` 403 allowlist; missing image id 404; artwork `999999999` 404 JSON, `abc` 400 JSON.

Seen in exploratory requests, not asserted here because they come from a bot filter that may change: IIIF requests without `AIC-User-Agent` answered 403 with `cf-mitigated: challenge` (an HTML page), and so did `full/full` and `full/max` with it. `api.artic.edu` answered without the header.

What this does not establish: another network or IP (the filter may differ), Linux, tiles, any other work's image, or that the public-domain flag is correct.
