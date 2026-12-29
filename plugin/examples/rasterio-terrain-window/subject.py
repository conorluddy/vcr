"""Everything Rasterio does. It reports arrays and numbers; judge.py decides."""

import json
import sys
import warnings
from pathlib import Path

import numpy as np
import rasterio
from rasterio import features, warp
from rasterio.crs import CRS
from rasterio.enums import Resampling
from rasterio.mask import mask
from rasterio.transform import from_origin
from rasterio.windows import Window, from_bounds

import field

data, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
arrays, facts, traps = {}, {}, {}
warnings.simplefilter("ignore")
UTM = "EPSG:32629"
WINDOWS = [(0, 0, 99, 63), (10, 5, 20, 30), (98, 62, 1, 1), (30, 31, 37, 4), (0, 40, 99, 1)]
G = field.GRID


def band(name, **options):
    with rasterio.open(data / f"{name}.tif") as src:
        return src.read(1, **options)


def attempt(action):
    """The value, or the error's class, so that a silent answer is told apart from a refusal."""
    try:
        with warnings.catch_warnings(record=True) as seen:
            warnings.simplefilter("always")
            value = action()
        return {"value": value, "warnings": sorted({w.category.__name__ for w in seen})}
    except Exception as error:  # noqa: BLE001 - the class is the observation
        return {"error": type(error).__name__, "message": str(error).splitlines()[0][:120].replace(str(data), "")}


# 1. bands
for path in sorted(data.glob("*.tif")):
    if path.stem.startswith(("band-", "three-", "control-sample")):
        with rasterio.open(path) as src:
            arrays[f"read/{path.stem}"] = src.read()

# 2. windows
with rasterio.open(data / "band-tiled-deflate.tif") as src:
    for i, window in enumerate(WINDOWS):
        arrays[f"window/{i}"] = src.read(1, window=Window(*window))
        facts[f"window/{i}/origin"] = list(src.window_transform(Window(*window)) * (0, 0))
    rebuilt = np.zeros(src.shape, src.dtypes[0])
    blocks = 0
    for _, window in src.block_windows(1):
        rebuilt[window.toslices()] = src.read(1, window=window)
        blocks += 1
    arrays["window/blocks"] = rebuilt
    facts["blocks"] = blocks
    # cells 20 to 39 across, 10 to 29 down
    found = from_bounds(-9.0, 52.5, -8.0, 53.5, src.transform)
    facts["fromBounds"] = [found.col_off, found.row_off, found.width, found.height]

# 3. placement
for name in ("band-int16", "place-tiepoint", "place-point"):
    with rasterio.open(data / f"{name}.tif") as src:
        x, y = src.xy(7, 33)
        facts[f"place/{name}"] = {
            "corner": list(src.transform * (33, 7)),
            "centre": [float(x), float(y)],
            "index": [int(v) for v in src.index(x, y)],
            "sample": int(next(src.sample([(x, y)]))[0]),
            "bounds": list(src.bounds),
        }

# 4. nodata
for name in ("nodata-int16", "nodata-nan", "nodata-fraction"):
    with rasterio.open(data / f"{name}.tif") as src:
        arrays[f"hidden/{name}"] = np.ma.getmaskarray(src.read(1, masked=True))
        plain = src.read(1)
        traps[f"{name}: cells equal to src.nodata in a plain read"] = int((plain == src.nodata).sum())

# 5. decimated and enlarged
small, large = (21, 33), (189, 297)
arrays["average"] = band("band-float32", out_shape=small, resampling=Resampling.average)
arrays["averageNodata"] = band("nodata-nan", out_shape=small, resampling=Resampling.average, masked=True).filled(np.nan)
arrays["bilinear"] = band("lonlat", out_shape=large, resampling=Resampling.bilinear)
with rasterio.open(data / "lonlat.tif") as src:
    arrays["bilinearCurved"] = src.read(3, out_shape=large, resampling=Resampling.bilinear)
arrays["trap/defaultKernel"] = band("band-float32", out_shape=small)
arrays["trap/undeclared"] = band("nodata-undeclared", out_shape=small, resampling=Resampling.average)

# 6. reproject: a 200x170 window of UTM 29N inside the source
target = from_origin(480_000, 5_960_000, 1100, 1100)


def warped(name, kernel, count=3, **options):
    result = np.full((count, 170, 200), np.nan)
    with rasterio.open(data / f"{name}.tif") as src:
        warp.reproject(rasterio.band(src, list(range(1, count + 1))), result, dst_transform=target, dst_crs=UTM, resampling=kernel, **options)
    return result


arrays["warp/default"] = warped("lonlat", Resampling.bilinear)
arrays["warp/exact"] = warped("lonlat", Resampling.bilinear, tolerance=0)
arrays["warp/nearest"] = warped("lonlat", Resampling.nearest, tolerance=0)
arrays["warp/threads"] = warped("lonlat", Resampling.bilinear, tolerance=0, num_threads=4)
arrays["warp/control-shift"] = warped("control-shift", Resampling.bilinear, tolerance=0)

# 7. coordinates
lons, lats = [-9.0, -8.2, -6.4], [53.0, 52.1, 53.9]
facts["transform"] = [list(v) for v in warp.transform("EPSG:4326", UTM, lons, lats)]
facts["transformBounds"] = list(warp.transform_bounds("EPSG:4326", UTM, -9.5, 52.0, -6.0, 54.0, densify_pts=21))

# 8. mask by a shape
shape = {"type": "Polygon", "coordinates": [[*field.SHAPE, field.SHAPE[0]]]}
with rasterio.open(data / "band-int16.tif") as src:
    for key, options in (("centre", {}), ("touched", {"all_touched": True})):
        arrays[f"mask/{key}"] = mask(src, [shape], nodata=-32768, **options)[0][0]
    cropped, place = mask(src, [shape], nodata=-32768, crop=True)
    arrays["mask/crop"] = cropped[0]
    facts["cropOrigin"] = list(place * (0, 0))
    traps["mask: value outside the shape when the file declares no nodata"] = int(mask(src, [shape])[0][0][0, 0])
    metres = {"type": "Polygon", "coordinates": [[(500_000, 5_800_000), (600_000, 5_800_000), (600_000, 5_900_000)]]}
    traps["mask: shape in UTM metres on a degree raster"] = attempt(lambda: int(mask(src, [metres])[0].any()))
    traps["mask: the same with crop=True"] = attempt(lambda: int(mask(src, [metres], crop=True)[0].any()))
    traps["features.rasterize: the same, cells burnt"] = attempt(lambda: int(features.rasterize([metres], src.shape, transform=src.transform).sum()))

# 9. write
UTM_ORIGIN = from_origin(500_000, 5_900_000, 30, 30)


def profile(dtype, nodata=None, count=1, **more):
    return {"driver": "GTiff", "width": 99, "height": 63, "count": count, "dtype": dtype, "crs": UTM, "transform": UTM_ORIGIN, "nodata": nodata, **more}


for dtype, nodata in (("uint8", 255), ("int16", -9999), ("int32", -2147483648), ("float32", -9999.9), ("float64", float("nan"))):
    with rasterio.open(out / f"written-{dtype}.tif", "w", **profile(dtype, nodata, count=2, tiled=True, blockxsize=32, blockysize=32, compress="deflate")) as dst:
        for b in (1, 2):
            dst.write(field.cells(63, 99, band=b, dtype=dtype), b)
        dst.update_tags(PROJECT="terrain test")
        dst.set_band_description(1, "height")
        dst.set_band_description(2, "slope")


def stored(dtype, values, nodata=None):
    def action():
        path = out / "scratch.tif"
        block = np.zeros((63, 99), np.asarray(values).dtype)
        block[0, : len(values)] = values
        with rasterio.open(path, "w", **profile(dtype, nodata)) as dst:
            dst.write(block, 1)
        with rasterio.open(path) as src:
            return src.read(1)[0, : len(values)].tolist()

    return attempt(action)


traps["write: floats 1.7, -1.7 into int16"] = stored("int16", [1.7, -1.7])
traps["write: int32 40000, 70000 into int16"] = stored("int16", np.array([40000, 70000], "int32"))
traps["write: nodata -9999 on uint8"] = stored("uint8", np.array([1], "uint8"), nodata=-9999)
traps["write: nodata 0.5 on int16"] = stored("int16", np.array([1], "int16"), nodata=0.5)


def misshapen(values):
    """Write an array whose shape is not the file's; count file cells equal to the cell the caller meant."""
    path = out / "scratch.tif"
    with rasterio.open(path, "w", **profile("int16")) as dst:
        dst.write(values, 1)
    with rasterio.open(path) as src:
        got = src.read(1)
    return {"distinctValuesOf6237": int(np.unique(got).size), "lastCell": int(got[-1, -1])}


traps["write: a 99x63 array into a 63x99 file"] = attempt(lambda: misshapen(field.cells(63, 99).T))
traps["write: a 10x10 array into a 63x99 file"] = attempt(lambda: misshapen(field.cells(10, 10)))


def written_nodata(dtype, value):
    with rasterio.open(out / "scratch.tif", "w", **profile(dtype, value)) as dst:
        dst.write(np.ones((63, 99), dtype), 1)
    with rasterio.open(out / "scratch.tif") as src:
        return src.nodata


traps["write: nodata read back for 0.5 on int16"] = attempt(lambda: written_nodata("int16", 0.5))

# 10. overviews: a base of random-looking cells whose overview differs from any thinning
with rasterio.open(out / "overviews.tif", "w", **{**profile("float32"), "width": 96, "height": 64, "tiled": True, "blockxsize": 32, "blockysize": 32}) as dst:
    dst.write(field.cells(64, 96, dtype="float32"), 1)
with rasterio.open(out / "overviews.tif", "r+") as dst:
    dst.build_overviews([2, 4], Resampling.average)
for level in (0, 1):
    with rasterio.open(out / "overviews.tif", overview_level=level) as src:
        arrays[f"overview/{level}"] = src.read(1)
with rasterio.open(out / "overviews.tif") as src:
    arrays["trap/nearestOverOverview"] = src.read(1, out_shape=(32, 48))

# Bounds that do not fall on cell edges, as given and rounded outwards
with rasterio.open(data / "lonlat.tif") as src:
    loose = from_bounds(-9.02, 52.51, -8.03, 53.48, src.transform)
    whole = loose.round_offsets(op="floor").round_lengths(op="ceil")
    for key, window in (("loose", loose), ("whole", whole)):
        arrays[f"fraction/{key}"] = src.read([1, 2], window=window)
        facts[f"fraction/{key}"] = list(src.window_transform(window))[:6]

# Other traps
with rasterio.open(data / "band-int16.tif") as src:
    past = Window(90, 55, 20, 20)
    traps["window past the edge: shape of a 20x20 read"] = list(src.read(1, window=past).shape)
    filled = src.read(1, window=past, boundless=True)
    traps["window past the edge, boundless: shape and fill with no nodata"] = [*filled.shape, int(filled[-1, -1])]
    traps["window past the edge, boundless: inside cells kept"] = bool((filled[:8, :9] == src.read(1)[55:, 90:]).all())
    traps["window at column -5: shape"] = attempt(lambda: list(src.read(1, window=Window(-5, 0, 10, 10)).shape))
    traps["window as (0, 200) column slice of 99: shape"] = attempt(lambda: list(src.read(1, window=((0, 10), (0, 200))).shape))
    traps["read(0)"] = attempt(lambda: src.read(0).shape)
    x, y = src.xy(7, 33)
    traps["index(lat, lon) swapped"] = attempt(lambda: [int(v) for v in src.index(y, x)])
    traps["sample((lat, lon)) swapped"] = attempt(lambda: int(next(src.sample([(y, x)]))[0]))
    traps["sample outside with masked=True hidden"] = attempt(lambda: bool(np.ma.getmaskarray(next(src.sample([(y, x)], masked=True)))[0]))
    traps["read(1) - 20000 on int16: right, then what numpy gives"] = [int(src.read(1)[0, 0]) - 20000 - 20000, int((src.read(1) - np.int16(20000) - np.int16(20000))[0, 0])]

with rasterio.open(data / "no-crs.tif") as src:
    traps["no CRS: src.crs"] = str(src.crs)
    here = from_origin(-9.0, 53.0, 0.05, 0.05)  # degrees, though the target CRS is in metres
    traps["no CRS: reproject to UTM, first cell at -9, 53 'metres'"] = attempt(lambda: warp.reproject(rasterio.band(src, 1), np.zeros((5, 5)), dst_transform=here, dst_crs=UTM)[0][0, 0].round(6).item())
traps["no CRS: reproject from an array"] = attempt(lambda: warp.reproject(np.ones((5, 5)), np.zeros((5, 5)), src_transform=target, dst_transform=target, dst_crs=UTM)[0][0, 0].item())
write_bare = {k: v for k, v in profile("int16").items() if k not in ("crs", "transform")}


def bare():
    with rasterio.open(out / "scratch.tif", "w", **write_bare) as dst:
        dst.write(np.ones((63, 99), "int16"), 1)
    with rasterio.open(out / "scratch.tif") as src:
        return [str(src.crs), list(src.transform)[:6]]


traps["no CRS or transform given when writing"] = attempt(bare)

# reproject on arrays, where nothing carries the nodata value: columns of 100 beside columns of -9999
flat = np.full((40, 40), 100.0, "float32")
flat[:, 20:] = -9999
place = from_origin(500_000, 5_900_000, 100, 100)
finer = from_origin(499_000, 5_901_000, 50, 50)
for key, options in (("forgotten", {}), ("given", {"src_nodata": -9999})):
    result, _ = warp.reproject(flat, np.full((120, 120), 7, "float32"), src_transform=place, src_crs=UTM, dst_transform=finer, dst_crs=UTM, resampling=Resampling.bilinear, **options)
    blend = (result != 100) & (result != -9999) & (result != 0)
    traps[f"reproject arrays, src_nodata {key}: blended cells, value outside the source"] = [int(blend.sum()), float(result[0, 0])]

# 12. the DEM on the frame's grid
F = field.FRAME
frame = from_origin(F["left"], F["top"], F["cell"], F["cell"])
with rasterio.open(data / "dem.tif") as src:
    heights = np.zeros((F["height"], F["width"]), "float32")
    warp.reproject(rasterio.band(src, 1), heights, dst_transform=frame, dst_crs=CRS.from_epsg(32629), dst_nodata=np.nan, resampling=Resampling.bilinear)
    arrays["dem"] = heights

np.savez(out / "arrays.npz", **arrays)
versions = {"rasterio": rasterio.__version__, "gdal": rasterio.__gdal_version__, "proj": rasterio.__proj_version__, "geos": rasterio.__geos_version__}
(out / "facts.json").write_text(json.dumps({"facts": facts, "traps": traps, "versions": versions, "windows": WINDOWS}, indent=1))
