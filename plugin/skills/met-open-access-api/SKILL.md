---
name: met-open-access-api
description: Fetch Met Museum object records, their public-domain flag and images over the keyless API. Load when museum artwork needs a per-object licence flag; not for broad multi-source image search or reproducible renders without a stored copy.
---

# The Met Collection API

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this SKILL.md; inside the VCR repository it is `pnpm vcr`.

## Wrong answers with no error
- Restricted object: HTTP 200, `isPublicDomain: false`, `primaryImage` and `primaryImageSmall` are `""`. Check both before download. `hasImages=true` search still lists such objects.
- Search ignores, with 200 and the unfiltered total: `isPublicDomain=true|false` (there is no such filter), `hasImage=true`, `hasImages=banana`, `isHighlight=TRUE`, `departmentId=999`. Filter on each record.
- `medium=paintings` matches nothing; `medium=Paintings` works.
- Search lists ids that the object endpoint 404s (`839296`, "Not a valid object"). Skip and continue.
- No results, or `offset=10000`: `objectIDs` is `null`, not `[]`.
- `measurements[]` order changes between requests. Select by `elementName` (`Overall`), never `[0]`.
- Image URLs redirect (302) to `images2.metmuseum.org`. `curl` without `-L` saves 0 bytes and exits 0.
- The pinned photo (436535) has a dark surround: 4000x3184, trimmed 3836x3011. Look, and crop, before compositing.

## Use cases and limits
- One museum's artwork with a per-record licence flag. Images are CC0 only where `isPublicDomain` is true; the flag is the Met's statement.
- For many sources use `openverse-api`; for materials, `ambientcg-api`.
- Keep the record JSON, image and object id together; the service is live.

## Capability map
Reference: https://metmuseum.github.io/. Exercised: `/public/collection/v1/objects/{id}`, `/public/collection/v1.1/search` (`q`, `hasImages`, `isHighlight`, `medium`, `departmentId`, `limit`, `offset`), image download. Untested: `/objects` listing, `/departments`, other filters, `additionalImages`, the CSV at https://github.com/metmuseum/openaccess.

`/v1/search` is retired (410). `/v1.1` returns 100 ids by default, at most 500 per page, and only the first 10,000.

## Install and doctor
Nothing to install; HTTPS GET with a generic `User-Agent`. Documented limit: 80 requests/second (no rate-limit header seen, not tested). `vcr doctor` does not check it. The smoke test needs Node and ImageMagick `magick`.

## Smoke test
```text
examples/met-object-image/run.sh
# expect: requests made: 24; ... failed checks: 0; ...  then  OK: met-object-image
```
Needs network; it fails if the API is unreachable. Tested on macOS arm64 only.

## Recipes
```text
GET  https://collectionapi.metmuseum.org/public/collection/v1.1/search?q=sunflowers&hasImages=true&limit=20
GET  https://collectionapi.metmuseum.org/public/collection/v1/objects/436535
curl -sSfL -o art.jpg "<primaryImage>"    # original 8.3 MB; primaryImageSmall 599x477, 272 KB
```

## Troubleshooting
- Unknown id: 404 `ObjectID not found`; non-numeric id: 400.
- Bad image path: 302 then 404 HTML; use `curl -f`.

## Official docs
https://metmuseum.github.io/ (no version string beyond the path; checked 2026-12-29).
