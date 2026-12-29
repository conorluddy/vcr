# Rasterio reads, reprojects and masks a terrain raster

## Intent and scope

- Tool/version: Rasterio 1.5.2 (PyPI wheel, BSD-3-Clause, published 2026-09-30, repository rasterio/rasterio). The wheel brings its own GDAL and PROJ; the versions that ran are under Observation.
- Claim: Rasterio reads elevation and image bands as numpy arrays (whole, windowed, resampled, reprojected, masked by a shape) with values and places right enough to feed a relief or terrain frame, offline and repeatably.
- Exclusions: real DEMs, remote files (`s3://`, `https://`), formats other than GeoTIFF, JPEG/WebP/LERC compression, rotated rasters, warped VRTs, `merge`, cubic and Lanczos kernels, datum shifts that need grid files, speed, macOS and Windows.
- Independent side: `inputs.py` writes every source file with tifffile, its geo tags by hand, from formulas in `field.py`. `judge.py` never imports Rasterio: it uses the formulas, numpy, tifffile, pyproj (with its own PROJ) and Pillow.
- Input: synthetic, written into ignored `output/`. Network: PyPI at install only.

## Plan, before running

`./run.sh --record`, then `./run.sh`. Every check is gating; one that fails stays as KNOWN FAIL.

1. `bands`: every sample equals the formula for uint8, uint16, int16, int32, float32 and float64, strips and tiles, deflate with predictors, big-endian, and three bands in two interleavings.
2. `windows`: windowed reads equal numpy slices of the formula array; the blocks of `block_windows` rebuild the band; `from_bounds` gives the cells the arithmetic gives; a window's transform places its first cell where the full raster does.
3. `placement`: `transform * (col, row)` is the cell's corner, `xy(row, col)` its centre, `index(x, y)` inverts it, for a north-up file, a tiepoint away from cell 0,0 and a PixelIsPoint file (whose tiepoint is a cell centre).
4. `nodata`: `read(masked=True)` hides exactly the cells the formula left out, for int16, float32 NaN and a fractional nodata on float32.
5. `decimated`: `out_shape` at a third of the size equals the block mean over valid cells (`average`), and own bilinear interpolation when enlarging (`bilinear`).
6. `reproject`: a raster holding each cell's own longitude and latitude, warped from EPSG:4326 to EPSG:32629, says where every output cell came from; pyproj says where it should have come from. Within 0.125 source cells by default (the documented `tolerance`) and within 0.001 with `tolerance=0`. Nearest picks the cell pyproj picks. Bilinear of a curved field equals own bilinear interpolation.
7. `coordinates`: `warp.transform` and `transform_bounds` equal pyproj in x, y order.
8. `shapeMask`: `mask` keeps exactly the cells whose centre is inside the polygon (own ray casting); `all_touched=True` keeps every cell the polygon overlaps; `crop=True` keeps the same cells at the same places.
9. `write`: files Rasterio writes, read by tifffile: samples, dtype, nodata, EPSG code, tiepoint, scale, tags and band names.
10. `overviews`: `build_overviews` with `average` equals block means, and `overview_level` reads them.
11. `repeat`: two processes give the same arrays; one and four warp threads give the same arrays; nothing changes with networking cut off.
12. `still`: a 1280x720 relief of the reprojected DEM. The centre of each of five snow caps, found in the PNG, is within 1.5 pixels of where pyproj puts that peak.

Traps (recorded as observed, not pass or fail): the default resampling kernel; an overview used silently by a decimated read; nodata not declared, then averaged; `reproject` on arrays without `src_nodata`; the fill outside the source; windows past the edge; fractional windows; band 0; swapped x/y; a shape in the wrong CRS; floats and large values written to int16; bad nodata for a dtype; a file with no CRS; `PROJ_DATA`, `PROJ_LIB` and `GDAL_DATA` set by another install; numbers wrapped by a cast.

Wrong-input controls, which must be caught: one source sample changed by 1; a georeference moved by half a cell; a relief drawn upside down.

Stop conditions: tifffile does not read back what it wrote, or a control is not caught.

Added after a first look at Rasterio's output, before the first full run: 13. `workarounds`, a window rounded outwards puts the data where its transform says.

## Observation

Executed 2026-12-29 on `vm`, Linux x86_64, Python 3.13.18; the wheel's GDAL is 3.12.2, PROJ 9.8.1, GEOS 3.14.1. Pass: all 13 checks, on the first full run, with no tolerance changed. The run takes about 9 seconds once the venv exists.

- Placement: warped cells came from within 0.058 source cells of the right place by default, and within 1e-12 with `tolerance=0`. pyproj and a hand-written Kruger series agree to 1e-8 degrees, so the reference does not rest on PROJ alone.
- Shape mask: 1,479 cells by the centre rule, 1,617 with `all_touched=True`, none different from the ray casting.
- Still: snow caps 0.22 to 0.76 pixels from their peaks.
- Controls: the changed sample was counted as 1; the raster moved by half a cell read 0.5 cells misplaced and is refused by the 0.125 limit; the upside-down relief had no cap at any peak.
- Without an error or a warning (`traps` in `expected/summary.json`): an array of the wrong shape is stretched to fill the file; int32 40,000 is written to int16 as -25,536; a raster with no CRS is warped as if it were already in the target CRS; a window from uneven bounds holds cells up to 0.6 of a cell from where `window_transform` says; a window past the edge comes back smaller; nodata that is not declared is averaged into 76 block means; swapped `index(lat, lon)` answers with a row and column outside the raster, and `sample` then answers 0.
- Another install's `PROJ_DATA` or `PROJ_LIB` replaces the wheel's own database: a copy with UTM 29N moved 1 km put the point 1 km off, silently; a folder without `proj.db` raised `CRSError`. `run.sh` therefore unsets both.
- The card's note about differing GDAL builds was not tested: only the wheel's GDAL ran.
- The relief shows a green island in dark blue sea, lit from the north-west, with five white snow caps, each centred in the orange ring pyproj placed, brown flanks and heights below. The coast steps at the DEM's cell size, because nodata has no partial cells.

One-off probes outside the fixture:

- 200 random triangles gave no cell different from the ray casting and exact overlap, with either edge rule. For a rectangle lying on cell edges, `all_touched=True` added nothing. With edges through cell centres, the row on the top edge and the row on the bottom edge both counted, but only one of the two columns did.
- `strace` over all of `subject.py` saw no internet socket. With `PROJ_NETWORK=ON`, a transform to EPSG:27700 tried to fetch a grid from cdn.proj.org, which this network refuses; without it the same call answered silently with no grid. How far off that answer is was not measured.

Licences, read from the installed files: Rasterio and affine BSD-3-Clause, attrs, pyparsing and pyproj MIT, click BSD-3-Clause, certifi MPL-2.0. The wheel also holds 28 shared libraries. GEOS among them is LGPL-2.1 (upstream licence), and the wheel carries no licence text for it: only Rasterio's own licence and GDAL's (`gdal_data/LICENSE.TXT`), which does not mention GEOS. That matters if the venv is redistributed, not for rendered frames.
