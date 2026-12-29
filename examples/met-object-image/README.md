# Met object record, licence flag and image

## Intent and scope

- Tool/version: The Met Collection API, `https://collectionapi.metmuseum.org/public/collection/v1/` (and `/v1.1/search`), live service, no version string beyond the path. Checked 2026-12-29.
- Claim: anonymously, one pinned object (436535) returns a record with `isPublicDomain: true` and image URLs, and the image those URLs serve is a JPEG of that work.
- Exclusions: search relevance, counts and ordering; `additionalImages`; bulk CSV; whether a flag is legally right; the rate limit under load; museum site pages; Linux.
- Terms: no account or key. Docs (https://metmuseum.github.io/) ask for at most 80 requests per second. `User-Agent: vcr-fixture/1.0`. Images are kept in ignored `output/` only.
- Environment: macOS arm64, Node 22 (global `fetch`), ImageMagick `magick` for decoding. No installs.

## Plan, before running

Written from the documentation, before this fixture or its author called the API (the batch lead had already seen object 436535 answer 200).

- `./run.sh --record`, then `./run.sh`.
- Claim checks on object 436535 (id, title and accession number are the documentation's example object):
  1. HTTP 200; `objectID` 436535, title `Wheat Field with Cypresses`, artist `Vincent van Gogh`, `accessionNumber` `1993.132`, `isPublicDomain` true.
  2. `primaryImage` and `primaryImageSmall` are https URLs on `images.metmuseum.org`.
  3. Both download as `image/jpeg` and ImageMagick decodes them as JPEG. Original: both edges at least 2000 px (documented as high resolution). Small: long edge shorter than the original's.
  4. Small and original aspect ratios agree within 1% (rounding to whole pixels is under 0.5% at these sizes).
  5. Original aspect ratio agrees with the record's `measurements` width/height within 3% (independent of the image host; margin for trimming at the canvas edge).
- Negative controls: the same check function must reject a restricted object's record, and must reject the right image with width and height swapped.
- Observed behaviour, recorded and not part of the claim: a restricted object, a wrong id, a non-numeric id, and how the search endpoints treat unknown or misspelled parameters.
- Failure handling: network errors and 429/5xx are retried 3 times with back-off; if still unreachable the script exits 3 and `run.sh` exits 1. A failed claim check prints `KNOWN FAIL` and stays `false` in `expected/metrics.json`.

## Observation

Executed 2026-12-29 on macOS 26 (Darwin 25.6.0) arm64, Node 22.19.0. **Pass**: 7/7 claim checks and 2/2 negative controls; 24 requests a run. Original 4000x3184 (8,291,194 bytes), small 599x477 (272,007 bytes).

Seen: both files show Van Gogh's wheat field, cypresses at the right, under a swirling sky. The photograph is not cropped to the paint: a near-black surround frames the canvas and its raw edges. A 15% fuzz trim of the original gives 3836x3011, whose aspect is within 1% of the record's 93.4 x 73.2 cm; the untrimmed 1.256 passed the 3% check with the surround in it.

Changes made after the first runs, all to observed behaviour, none to a claim check:
- `measurements[]` order is not stable. The first record run saw `Glazing` first and the next run `Overall` first, which failed the diff. A manual loop of 6 fetches saw `Overall` first once. The fixture now asserts the sorted names. Select by `elementName`.
- The dark-surround observation was added after looking at the picture.

Outside the fixture, seen once while probing (not reproduced by `run.sh`): search also listed ids 704667 and 696949, which returned 404; `www.metmuseum.org/about-the-met/policies-and-documents/open-access` answered a scripted GET with HTTP 429 and a "Vercel Security Checkpoint" page, so the image policy page was not read. No public-domain object with an empty `primaryImage` was found in the handful sampled.

Not established: that the flag is legally right, that other records' images are cropped alike, `additionalImages`, search relevance, or the 80 requests/second limit (documented; no rate-limit header seen; not load-tested).
