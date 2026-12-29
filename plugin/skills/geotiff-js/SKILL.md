---
name: geotiff-js
description: Read elevation or image bands from a GeoTIFF into typed arrays with geotiff.js, in Node or a browser scene. Load once geotiff.js is chosen to feed a relief, terrain or map scene; it covers the placement, nodata, resizing and byte-order traps that return wrong data without an error.
---

# geotiff.js

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Heights or bands in-process, row 0 at the top. Reprojecting and converting: `gdal`. Fetching heights: `elevation-eio`.
- Evidence: 3.0.5, Linux x86_64, Node and Chromium, synthetic files. Partial: 38 of 41 files matched GDAL in every sample.

## Silent failures
- **Big-endian file with predictor 2 or 3: wrong heights.** Refuse it when `!tiff.littleEndian` and `await image.fileDirectory.loadValue("Predictor")` is 2 or 3. Rewriting it with `gdal` is untested.
- **`getBoundingBox()` and `getOrigin()`** are half a cell off GDAL for PixelIsPoint files, and wrong when the tiepoint is not at cell 0,0. Use `cornerOrigin` from the example's `src/compare.ts` (unrotated files).
- **Nodata stays in the band.** Compare float32 with `Math.fround(image.getGDALNoData())`; -9999.9 matched no cell without it. Bilinear resizing blends nodata into land.
- **`width` alone returns empty bands.** With both, nearest picks rounded top-left cells, not centres as GDAL does. Read at full size and scale in the scene.
- **`bbox` works on `tiff.readRasters`, not on an image**, where it is ignored. Past the edge, cells are 0 unless you pass `fillValue`. South-up files give all zeros.
- **`window` is `[left, top, right, bottom]`** in cells, right and bottom exclusive. Row-first order is accepted.
- **Scale and offset are not applied.** They are strings in `await image.getGDALMetadata(0)`; without the band number they are missing.
- **Asking for an overview's exact size** thins the next finer one. Use `tiff.getImage(n)`.

## Capability map
| Area | VCR |
| --- | --- |
| `fromFile`, `fromUrl`, `fromArrayBuffer`, `readRasters`, `Pool` | tested |
| None, PackBits, deflate, LZW, Zstandard, LERC; strips, tiles, both interleavings, BigTIFF | tested |
| LZMA, 64-bit integers | reject with an error |
| JPEG, WebP, `readRGB`, `fromUrls`, `fromBlob`, `writeArrayBuffer`, `addDecoder` | untested |

Reference: [API docs](https://geotiffjs.github.io/geotiff.js/).

## Install and doctor
```sh
pnpm add geotiff@3.0.5
node -e "require.resolve('geotiff')"
```
`vcr doctor` does not probe project packages.

## Smoke test
```sh
cd examples/geotiff-js-band-read && ./run.sh
# expect: geotiff-js-band-read: OK
```
Four `KNOWN FAIL` lines come first. Needs Python 3.12 or later.

## Recipe
```js
const tiff = await fromUrl(url, { blockSize: 65536 });
const image = await tiff.getImage();
const [heights] = await image.readRasters();
const nodata = Math.fround(image.getGDALNoData()); // null becomes 0: check first
const column = (lon - originX) / stepX;            // origin from cornerOrigin
const row = (lat - originY) / stepY;               // stepY is negative
```
Finish loading before setting `window.__scene`, so `seek` stays synchronous. For maps see `DATA-SOURCE-LINE` and `DATA-MAP-CAMERA`.

`new Pool(2)` passed as `{ pool }` gave the same samples as one thread. Call `pool.destroy()`, or Node does not exit.

## Troubleshooting
- `Server responded with full file`: the server ignores ranges, as `vcr capture`'s does. Pass `allowFullFile: true` with `blockSize`; without `blockSize` it still fails. TypeScript needs a cast: `blockSize` is missing from the option type.

## Official docs
- [Repository and README](https://github.com/geotiffjs/geotiff.js)
- [npm](https://www.npmjs.com/package/geotiff)
