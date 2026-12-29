"""Write the GeoTIFF inputs, read each back with GDAL and tifffile, and save the references."""
import json
import sys
from pathlib import Path

import numpy as np
import rasterio
import tifffile
from affine import Affine
from rasterio.enums import Resampling
from rasterio.windows import Window, from_bounds

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
W, H = 203, 157
NORTH_UP = Affine(0.01, 0, -4.5, 0, -0.01, 54.25)
rng = np.random.default_rng(7)
rows, cols = np.mgrid[0:H, 0:W]
surface = 900 * np.exp(-(((cols - 140) / 40) ** 2 + ((rows - 50) / 25) ** 2)) + cols * 1.7 - rows * 2.3
cases = []


def terrain(dtype, bands=1):
    noise = rng.normal(0, 12, (bands, H, W))
    data = np.stack([surface * (1 + 0.3 * b) - 90 * b for b in range(bands)]) + noise
    if dtype.startswith("uint8"):
        data = (data - data.min()) / np.ptp(data) * 255
    elif dtype.startswith("uint"):
        data = (data - data.min()) * 30
    return data.astype(dtype)


def reference(name):
    """Both readers must agree, bit for bit, before a file is used."""
    with rasterio.open(out / f"{name}.tif") as src:
        gdal = src.read()
        planar = src.interleaving.name if src.interleaving else "pixel"
    page = tifffile.TiffFile(out / f"{name}.tif").pages[0]
    other = page.asarray()
    if other.ndim == 2:
        other = other[None]
    elif planar == "pixel":
        other = np.moveaxis(other, -1, 0)
    other = other.astype(other.dtype.newbyteorder("="))
    assert gdal.dtype == other.dtype and gdal.shape == other.shape, name
    # tifffile fills sparse tiles from GDAL_NODATA too, so no case is exempt.
    assert gdal.tobytes() == other.tobytes(), f"{name}: GDAL and tifffile disagree"
    return gdal


def save(name, group, source=None):
    data = reference(name)
    if source is not None:
        assert data.tobytes() == source.astype(data.dtype).tobytes(), f"{name}: not the source array"
    data.astype(data.dtype.newbyteorder("<")).tofile(out / f"{name}.bin")
    with rasterio.open(out / f"{name}.tif") as src:
        corners = [src.transform * c for c in ((0, 0), (src.width, 0), (0, src.height), (src.width, src.height))]
        xs, ys = zip(*corners)
        cases.append({
            "id": name, "group": group, "width": src.width, "height": src.height, "bands": src.count,
            "dtype": src.dtypes[0], "transform": list(src.transform)[:6],
            "bounds": [min(xs), min(ys), max(xs), max(ys)],
            "invalidCells": int((src.dataset_mask() == 0).sum()),
            "scale": src.scales[0], "offset": src.offsets[0],
        })
    return data


def gdal_case(name, dtype, bands=1, group="layouts", data=None, transform=NORTH_UP, tags=None, scale=None, env=None, **options):
    data = terrain(dtype, bands) if data is None else data
    with rasterio.Env(**(env or {})):
        with rasterio.open(out / f"{name}.tif", "w", driver="GTiff", width=data.shape[2], height=data.shape[1],
                           count=data.shape[0], dtype=dtype, crs="EPSG:4326", transform=transform, **options) as dst:
            if tags:
                dst.update_tags(**tags)
            if scale:
                dst.scales, dst.offsets = [scale[0]] * data.shape[0], [scale[1]] * data.shape[0]
            dst.write(data)
    return save(name, group, data)


TILES = dict(tiled=True, blockxsize=64, blockysize=64)
STRIPS = dict(blockysize=13)
gdal_case("strip-u8-none", "uint8", **STRIPS)
gdal_case("strip-u8-packbits", "uint8", compress="packbits", **STRIPS)
gdal_case("strip-i16-deflate-p2", "int16", compress="deflate", predictor=2, **STRIPS)
gdal_case("tile-i16-none", "int16", **TILES)
gdal_case("tile-i16-deflate-p2", "int16", compress="deflate", predictor=2, **TILES)
gdal_case("tile-i16-lzw-p2", "int16", compress="lzw", predictor=2, **TILES)
gdal_case("tile-u16-zstd-p2", "uint16", compress="zstd", predictor=2, **TILES)
gdal_case("tile-i32-deflate-p2", "int32", compress="deflate", predictor=2, **TILES)
gdal_case("strip-f32-deflate-p3", "float32", compress="deflate", predictor=3, **STRIPS)
gdal_case("tile-f32-lzw-p3", "float32", compress="lzw", predictor=3, **TILES)
gdal_case("tile-f32-zstd-p3", "float32", compress="zstd", predictor=3, **TILES)
gdal_case("tile-f32-deflate-p2", "float32", compress="deflate", predictor=2, **TILES)
gdal_case("tile-f64-deflate-p3", "float64", compress="deflate", predictor=3, **TILES)
gdal_case("tile-f32-lerc", "float32", compress="lerc", max_z_error=0, **TILES)
gdal_case("tile-f32-lerc-zstd", "float32", compress="lerc_zstd", max_z_error=0, **TILES)
gdal_case("rgb-u8-pixel-deflate-p2", "uint8", 3, photometric="RGB", interleave="pixel", compress="deflate", predictor=2, **TILES)
gdal_case("four-i16-pixel-lzw-p2", "int16", 4, interleave="pixel", compress="lzw", predictor=2, **STRIPS)
gdal_case("three-i16-band-deflate-p2", "int16", 3, interleave="band", compress="deflate", predictor=2, **TILES)
gdal_case("two-f32-band-zstd-p3", "float32", 2, interleave="band", compress="zstd", predictor=3, **TILES)
gdal_case("two-f32-pixel-deflate-p3", "float32", 2, interleave="pixel", compress="deflate", predictor=3, **TILES)
gdal_case("bigtiff-i16-deflate", "int16", compress="deflate", BIGTIFF="YES", **TILES)
gdal_case("bigendian-i16-deflate", "int16", compress="deflate", ENDIANNESS="BIG", **TILES)
gdal_case("noise-u8-lzw-one-strip", "uint8", data=rng.integers(0, 256, (1, 512, 512), dtype="uint8"), compress="lzw", blockysize=512)

sparse = terrain("int16")
sparse[0, :64, 64:128] = -32768
gdal_case("sparse-i16-nodata", "int16", data=sparse, nodata=-32768, SPARSE_OK=True, compress="deflate", **TILES)
assert 0 in tifffile.TiffFile(out / "sparse-i16-nodata.tif").pages[0].databytecounts

gdal_case("bigendian-i16-deflate-p2", "int16", group="bigEndianPredictor", compress="deflate", predictor=2, ENDIANNESS="BIG", **TILES)
gdal_case("bigendian-f32-deflate-p3", "float32", group="bigEndianPredictor", compress="deflate", predictor=3, ENDIANNESS="BIG", **TILES)


def tifffile_case(name, dtype, bands=1, group="layouts", byteorder="<", tiepoint=(0, 0, 0, -4.5, 54.25, 0), **options):
    data = terrain(dtype, bands)
    array = data[0] if bands == 1 else (data if options.get("planarconfig") == "separate" else np.moveaxis(data, 0, -1))
    keys = (1, 1, 0, 3, 1024, 0, 1, 2, 1025, 0, 1, 1, 2048, 0, 1, 4326)  # geographic, PixelIsArea, EPSG:4326
    tifffile.imwrite(out / f"{name}.tif", array, byteorder=byteorder, photometric="minisblack", metadata=None, **options,
                     extratags=[(33550, "d", 3, (0.01, 0.01, 0.0), True), (33922, "d", 6, tiepoint, True), (34735, "H", 16, keys, True)])
    save(name, group, data)


tifffile_case("tifffile-i16-deflate-p2", "int16", tile=(64, 64), compression="deflate", predictor=2)
tifffile_case("tifffile-f32-lzw-p3", "float32", rowsperstrip=13, compression="lzw", predictor=3)
tifffile_case("tifffile-three-u16-zstd-separate", "uint16", 3, tile=(64, 64), compression="zstd", predictor=2, planarconfig="separate")
tifffile_case("tifffile-bigendian-i16-lzw-p2", "int16", group="bigEndianPredictor", byteorder=">", tile=(64, 64), compression="lzw", predictor=2)

# Placement. GDAL turns every georeferencing form into one corner-based transform.
gdal_case("place-north-up", "int16", group="placement", **TILES)
gdal_case("place-south-up", "int16", group="placement", transform=Affine(0.01, 0, -4.5, 0, 0.01, 52.68), **TILES)
gdal_case("place-rotated", "int16", group="placement", transform=Affine.translation(-4.5, 54.25) * Affine.rotation(20) * Affine.scale(0.01, -0.01), **TILES)
tifffile_case("place-tiepoint-at-centre", "int16", group="placement", tile=(64, 64), tiepoint=(100, 80, 0, -3.5, 53.45, 0))
gdal_case("place-pixel-is-point", "int16", group="pixelIsPoint", tags={"AREA_OR_POINT": "Point"}, **TILES)

# Nodata and scale.
holes = np.hypot(rows - 100, cols - 60) < 20
for name, dtype, value in (("nodata-i16", "int16", -32768), ("nodata-f32-nan", "float32", np.nan), ("nodata-f32-fraction", "float32", -9999.9)):
    data = terrain(dtype)
    data[0, holes] = value
    gdal_case(name, dtype, group="nodata", data=data, nodata=float(np.float32(value)) if dtype == "float32" else value, **TILES)
# The same value given as -9999.9, which is how a person types it: the tag then holds a double no float32 can equal.
data = terrain("float32")
data[0, holes] = -9999.9
gdal_case("nodata-f32-typed", "float32", group="nodata", data=data, nodata=-9999.9, **TILES)
gdal_case("scale-i16", "int16", group="scaleOffset", scale=(0.25, -100.0), **TILES)

# Window references from GDAL.
with rasterio.open(out / "place-north-up.tif") as src:
    src.read(1, window=Window(50, 30, 90, 70)).astype("<i2").tofile(out / "window.bin")
    bbox = [-3.7, 53.2, -3.1, 53.9]
    win = from_bounds(*bbox, src.transform)
    src.read(1, window=win.round_offsets().round_lengths()).astype("<i2").tofile(out / "window-bbox.bin")
    src.read(1, out_shape=(39, 50), resampling=Resampling.nearest).astype("<i2").tofile(out / "resampled.bin")
with rasterio.open(out / "place-south-up.tif") as src:
    south = [-3.7, 53.0, -3.1, 53.5]
    top, left = round((53.0 - 52.68) / 0.01), round((-3.7 + 4.5) / 0.01)
    src.read(1, window=Window(left, top, 60, 50)).astype("<i2").tofile(out / "window-south.bin")

# Relief: a coastline of nodata sea and five peaks at known places, as a cloud-optimised file.
RW, RH = 640, 360
relief_transform = Affine(1 / 400, 0, -5.0, 0, -1 / 400, 54.0)
PEAKS = [("Alder", 110, 70, 610), ("Birch", 215, 250, 930), ("Cedar", 340, 120, 1210), ("Damson", 455, 285, 760), ("Elm", 540, 60, 1040)]
ry, rx = np.mgrid[0:RH, 0:RW]
field = 60 + 45 * np.sin(rx / 23) * np.cos(ry / 31) + 30 * np.sin((rx + 2 * ry) / 17)
for i, (_, c, r, height) in enumerate(PEAKS):
    d = np.hypot((rx - c) / (1.0 + 0.15 * i), ry - r)
    ridge = 1 + 0.25 * np.cos(5 * np.arctan2(ry - r, rx - c) + i)
    field += height * 0.75 * np.exp(-d / (34 * ridge))
relief = np.round(field).astype("int16")
for _, c, r, height in PEAKS:
    relief[r, c] = height
    near = relief[r - 14:r + 15, c - 14:c + 15]
    assert (near == near.max()).sum() == 1 and near.max() == height, "a peak must be the only maximum near itself"
coast = 18 + 14 * np.sin(rx / 41) + 9 * np.sin(rx / 13)
relief[(RH - ry) < coast] = -32768
relief[rx < 12 + 8 * np.sin(ry / 19)] = -32768
with rasterio.open(out / "relief-source.tif", "w", driver="GTiff", width=RW, height=RH, count=1, dtype="int16", crs="EPSG:4326",
                   transform=relief_transform, nodata=-32768) as dst:
    dst.write(relief[None])
import rasterio.shutil
rasterio.shutil.copy(out / "relief-source.tif", out / "relief-cog.tif", driver="COG", compress="deflate", predictor="YES", blocksize=128,
                     overview_resampling="average")
save("relief-cog", "httpRange", relief[None])
overviews = []
with rasterio.open(out / "relief-cog.tif") as src:
    levels = src.overviews(1)
    peaks = []
    for name, c, r, height in PEAKS:
        lon, lat = src.transform * (c + 0.5, r + 0.5)
        assert src.index(lon, lat) == (r, c)
        peaks.append({"name": name, "lon": lon, "lat": lat, "col": c, "row": r, "height": height})
for level in range(len(levels)):
    with rasterio.open(out / "relief-cog.tif", overview_level=level) as src:
        data = src.read(1)
        assert data.tobytes() == tifffile.TiffFile(out / "relief-cog.tif").series[0].levels[level + 1].asarray().tobytes()
        data.astype("<i2").tofile(out / f"relief-overview-{level}.bin")
        overviews.append({"width": src.width, "height": src.height})

# Files geotiff.js has no decoder or typed array for, and one with a damaged tile.
with rasterio.open(out / "unsupported-lzma.tif", "w", driver="GTiff", width=W, height=H, count=1, dtype="int16", transform=NORTH_UP, compress="lzma", **TILES) as dst:
    dst.write(terrain("int16"))
with rasterio.open(out / "unsupported-int64.tif", "w", driver="GTiff", width=W, height=H, count=1, dtype="int64", transform=NORTH_UP, **TILES) as dst:
    dst.write(terrain("int64"))
damaged = bytearray((out / "tile-i16-deflate-p2.tif").read_bytes())
start = tifffile.TiffFile(out / "tile-i16-deflate-p2.tif").pages[0].dataoffsets[4]
damaged[start:start + 40] = b"\xff" * 40
(out / "damaged.tif").write_bytes(damaged)

(out / "manifest.json").write_text(json.dumps({
    "writers": {"rasterio": rasterio.__version__, "gdal": rasterio.__gdal_version__, "tifffile": tifffile.__version__, "numpy": np.__version__},
    "cases": cases, "bbox": bbox, "southBbox": south, "overviews": overviews, "peaks": peaks,
}, indent=1))
