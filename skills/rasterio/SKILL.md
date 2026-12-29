---
name: rasterio
description: Read, window, resample, reproject or mask a GeoTIFF as numpy arrays with Rasterio for a relief, terrain or map frame in Python. Load once Rasterio is chosen; it covers the shape, CRS, window, nodata and PROJ_DATA traps that return wrong data without an error.
---

# Rasterio

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Raster values into a Python scene. File to file from the shell: `gdal`. Fetching heights: `elevation-eio`. JavaScript: `geotiff-js`.
- Evidence: 1.5.2, Linux x86_64, small synthetic GeoTIFFs, checked against formulas, tifffile and pyproj.

## Silent failures
- **Writing an array of the wrong shape stretches it to fill the file.** Assert `array.shape == dst.shape` first.
- **Writing casts.** int32 40000 becomes -25536 in int16; 1.7 becomes 1.
- **A raster with no CRS is warped as if already in the target CRS.** Stop when `src.crs is None`.
- **`PROJ_DATA` or `PROJ_LIB` from another install replaces the wheel's data**: an altered copy moved a point 1 km. Unset both before Python starts.
- **Bounds off the cell grid** give a window up to 0.6 cells from its `window_transform`. Round outwards as in the recipe.
- **A window past the edge comes back smaller.** `boundless=True` keeps the size; the fill is 0 when no nodata is declared.
- **Nodata stays in a plain read.** Use `masked=True`. If the file does not declare it, averages blend it in. `reproject` on arrays needs `src_nodata`.
- **Order:** `index(x, y)` returns row, col; `xy(row, col)` returns x, y, always longitude first. Swapped input gives a cell outside the raster, and `sample` answers 0 there.
- **Resizing** is nearest unless you pass `resampling`, and reads from an overview if the file has one.
- **`mask()`** writes 0 outside the shape when no nodata is set. A shape in another CRS masks everything with only a warning; `crop=True` raises.

## Placement
- `transform * (col, row)` is a cell's corner; `xy` its centre. PixelIsPoint files come out right.
- `mask` keeps cells whose centre is inside; `all_touched=True` adds every cell the shape overlaps.
- `reproject` may be off by up to `tolerance` (0.125 source cells); 0 makes it exact.
- Bands count from 1; `read(0)` raises.

## Capability map
| Area | VCR |
| --- | --- |
| `open`, `read`, `windows`, `transform`, `mask`, `warp.reproject`, `build_overviews`, writing GeoTIFF | tested |
| `WarpedVRT`, `merge`, `features.shapes`, `fill`, remote files, other formats, the `rio` CLI | untested |

## Install and doctor
```sh
uv pip install rasterio==1.5.2
python -c "import rasterio; print(rasterio.__version__)"
# expect: 1.5.2
```
`vcr doctor` does not probe Python packages. The wheel bundles GDAL, PROJ and GEOS (LGPL-2.1).

## Smoke test
```sh
cd examples/rasterio-terrain-window && ./run.sh
# expect: rasterio-terrain-window: OK
```

## Recipe
```python
import numpy as np, rasterio
from rasterio import warp
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.windows import from_bounds

with rasterio.open("dem.tif") as src:
    assert src.crs is not None and src.nodata is not None
    w = from_bounds(-9.02, 52.51, -8.03, 53.48, src.transform)
    w = w.round_offsets(op="floor").round_lengths(op="ceil")
    part = src.read(1, window=w, masked=True)
    place = src.window_transform(w)
    frame = np.zeros((720, 1280), "float32")
    warp.reproject(rasterio.band(src, 1), frame,
        dst_transform=from_origin(286720, 6019880, 333, 333),
        dst_crs="EPSG:32629", dst_nodata=np.nan,
        resampling=Resampling.bilinear)
```
Sea is then NaN. Shade with numpy, draw with Pillow (tested); `pyvista` is untested. For maps see `DATA-SOURCE-LINE`.

## Troubleshooting
- `CRSError` on any EPSG code: `PROJ_DATA` names a folder without `proj.db`.

## Official docs
- [Documentation](https://rasterio.readthedocs.io/)
- [Repository](https://github.com/rasterio/rasterio)
