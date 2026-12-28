# geotiff.js band reads against GDAL and tifffile

## Intent and scope

- Tool/version: geotiff.js 3.0.5 (npm `geotiff`, MIT, published 2026-03-11 by `constantinius`, repository geotiffjs/geotiff.js).
- Claim: geotiff.js reads elevation and image bands from GeoTIFFs in Node and in Chromium into typed arrays whose values, geographic placement and nodata are right, so a scene can draw a relief map from them.
- Exclusions: JPEG, WebP and JPEG XL compression, palettes and `readRGB`, writing GeoTIFFs, external overviews, multi-range requests, real DEMs, reprojection, speed, other operating systems and browsers.
- Independent side: `make_inputs.py` writes every input (GDAL through rasterio, four by tifffile) and reads each back with both GDAL and tifffile/imagecodecs. Both must equal the source array before it becomes the reference. No geotiff.js code touches the references.
- Licences: geotiff MIT; its dependencies are MIT, Apache-2.0 (`lerc`, `web-worker`), CC0-1.0 (`xml-utils`), MIT with BSD-3-Clause (`zstddec`) or Zlib (`pako`). The Python wheels are used by the fixture only; rasterio's bundles GEOS (LGPL-2.1).
- Input: synthetic terrain, written for this fixture into ignored `output/`. Network: npm and PyPI at install only; HTTP reads use a loopback server.

## Plan, before running

`./run.sh --record`, then `./run.sh`. Every check is gating; one that fails stays as KNOWN FAIL.

1. `layouts`: every sample of every band equals the reference, with the expected typed-array class, for strips and tiles; uint8, uint16, int16, int32, float32, float64; none, PackBits, deflate, LZW, Zstandard, LERC; predictors 2 and 3; pixel and band interleaving; BigTIFF; sparse tiles; big-endian without a predictor.
2. `bigEndianPredictor`: the same for big-endian files with predictor 2 (int16) and 3 (float32). Reading the source suggests both will be wrong.
3. `placement`: `getBoundingBox()` equals GDAL's bounds for north-up, south-up, rotated and non-zero-tiepoint files.
4. `pixelIsPoint`: the same for a PixelIsPoint file. Reading the source suggests half a pixel of error.
5. `nodata`: `getGDALNoData()` finds as many cells as GDAL's mask for int16, float32 NaN and a fractional float32 value.
6. `scaleOffset`: stored values times the file's scale plus offset equal GDAL's.
7. `windows`: `window: [left, top, right, bottom]` and `tiff.readRasters({ bbox })` equal GDAL window reads.
8. `httpRange`: a cloud-optimised file read over ranges equals the reference, each overview equals GDAL's, and one tile costs a small part of the file.
9. `pool`: `Pool` reads equal single-threaded reads for every file, one at a time and all at once, with jobs shown to have reached the workers; a damaged tile rejects both ways.
10. `chromium`: 1, 2 and 9 give the same per-file results in Chromium.
11. `still`: a 1280x720 relief from the cloud-optimised DEM. Every cell drawn at the right place with the right height (heights packed into colour and read back from the screenshot); five peaks at the pixel Python computed from their longitude and latitude; markers placed by geotiff.js's own origin and resolution on the same pixels.
12. `unsupported`: LZMA and 64-bit integers reject with an error rather than return values.

Traps (recorded as observed behaviour, not pass or fail): one or both of `width`/`height`, bilinear over nodata, `bbox` on an image, row-first windows, a bbox past the edge, south-up bbox, asking for exactly an overview's size, a server that ignores ranges.

Wrong-input controls, which must be caught: one reference sample changed by 1; a relief drawn bottom-up.

Added after the first run: 13. `workarounds`, the corrections the guide gives (`cornerOrigin` for 3 and 4, `misread` to spot 2).

Stop conditions: the two Python readers disagree, or the reference is not reproducible.

## Observation

Executed 2026-12-28 on `vm`, Linux x86_64, Node 22.24.0, Chromium 159.0.8154.112; references by rasterio 1.5.2 (GDAL 3.12.2) and tifffile 2026.12.12. Partial: nine checks pass, four are KNOWN FAIL.

- Passed: 38 of 41 files are right in every sample, in Node and Chromium (2,086,094 samples in all 41); scale and offset; windows; ranges (one 128x128 tile of a 115,637-byte file took 5 requests and 7,498 bytes); pool; errors for LZMA and int64; the still; the workarounds.
- `pool` settles the card's open point: 0 samples differ from single-threaded reads over all 41 files, one at a time and all together, in Node and Chromium; both workers took jobs; a damaged tile rejects with the same message either way.
- KNOWN FAIL `bigEndianPredictor`: the three big-endian files with a predictor return wrong values without an error (96% to 100% of samples). Big-endian without a predictor is right.
- KNOWN FAIL `placement`: north-up, south-up and rotated files match GDAL. A file whose tiepoint is at cell 100,80 is placed 100 cells off, because `getOrigin()` ignores the tiepoint's cell.
- KNOWN FAIL `pixelIsPoint`: `getBoundingBox()` is half a cell off GDAL's.
- KNOWN FAIL `nodata`: with nodata typed as -9999.9 on float32, `getGDALNoData()` equals none of the 1,245 cells; `Math.fround()` of it equals all.
- Traps, all without an error: see `traps` in `expected/summary.json`.
- Controls: the changed sample was counted as 1 wrong; the bottom-up relief had 0 of 5 peaks in place.
- Changes after the first run: `still` first reported 1,544 wrong pixels, a mistake in the fixture (negative heights were packed without their sign), fixed in `page.ts` and `check.ts`. The fourth nodata file was first a hand-patched tag padded with NULs, which no writer produces; GDAL now writes it from `nodata=-9999.9`. `workarounds` was added.
- The relief still shows five star-shaped peaks, each inside its magenta square with its name and height, green lowland, and dark blue sea along the left and bottom edges with a clean nodata coastline.
- One-off probes outside the fixture: a Node process that used a `Pool` without `destroy()` was still running after 6 seconds, and exited at once with it. `vcr capture`'s file server always answers 200 (read in `packages/capture/src/capture-frames.ts`), so a ranged read needs `allowFullFile` with `blockSize` there.
