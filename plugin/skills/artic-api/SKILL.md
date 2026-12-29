---
name: artic-api
description: Fetch Art Institute of Chicago artwork records and public-domain images at the widths its IIIF server allows. Load when a museum painting or print is needed; not for crop-by-URL, which the server refused.
---

# Art Institute of Chicago API

## Use cases and limits
Traps seen 2026-12-29 (API 1.17, macOS arm64):
- **Restricted images are served.** Record 6565 has `is_public_domain: false`, yet `full/843,` returned 200, 843x1019. Check the flag yourself, every time.
- **Larger sizes redirect down.** `full/1686,` on 6565 answered 307 to `full/843,`; a redirect-following client gets 200 at half the width. Measure the file.
- **No crop by URL.** `3000,2000,1200,800/600,` and `pct:50,50,10,10/200,` returned 403 "blocked by IIIF allowlist policy", though `info.json` advertises region support.
- Small originals are not upscaled: record 4 (557 px wide) gave 200 at `400,`, 403 at `843,`, and `1686,` redirects into that 403. Read `thumbnail.width` first.

Widths in the docs: `112, 200, 400, 600, 800, 843,` and for public domain `1200, 1686,`. The fixture ran 400, 843, 1686. `844,` and `2000,` returned 403.

## Capability map
[API docs](https://api.artic.edu/docs/): collections, shop, mobile and publication resources; `/artworks/{id}`, `/artworks/search`, IIIF manifests, data dumps, IIIF images. Tested: artwork detail, `info.json`, JPEG downloads. Untested: search, manifests, dumps, tiles, rotation, other formats.

## Install and doctor
Nothing to install; `vcr doctor` does not check it. Send `AIC-User-Agent: <project>` on every request. In requests outside the fixture, the image server answered without it with a Cloudflare 403 challenge (`cf-mitigated: challenge`). The docs also ask for a contact email; the fixture sent none. Do not work around a challenge that persists.

Docs limits: 60 requests/minute anonymous; one download at a time, about 1 s apart.

## Smoke test
```text
examples/artic-iiif-detail/run.sh   # needs ImageMagick and network
# expect: checks: 9; failed: 2  then  OK: artic-iiif-detail (partial: ...)
```

## Recipes
```sh
H='AIC-User-Agent: vcr-fixture/1.0'
curl -H "$H" 'https://api.artic.edu/api/v1/artworks/27992?fields=id,title,is_public_domain,image_id,thumbnail'
# only if is_public_domain is true:
curl -f -H "$H" -o full.jpg 'https://www.artic.edu/iiif/2/2d484387-2509-5e8e-2c43-22f9981972eb/full/1686,/0/default.jpg'
magick full.jpg -crop 217x145+543+362 +repage detail.jpg   # the detail, cut locally
```
Record 27992 is 9310x6237, so a detail from 1686 px has 0.18 of the original resolution: that crop is 217x145. Without `-L`, curl saves a 307 body instead of following it, and `-f` does not fail on it: check the status.

Keep the record JSON with the file. Licence is per endpoint, in `info.license_text`: artworks CC0 except `description` (CC BY 4.0); places CC BY 4.0 plus Getty ODC attribution.

## Troubleshooting
- 403 `text/html` challenge: send `AIC-User-Agent`. `full/full` and `full/max` were challenged even with it (seen outside the fixture).
- 403 `text/plain` allowlist: use a documented width and `full` region.
- 404: unknown image id or artwork id; a non-numeric artwork id gave 400.

## Official docs
https://api.artic.edu/docs/ and https://iiif.io/api/image/2.1/
