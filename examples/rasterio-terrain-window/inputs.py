"""Write the source GeoTIFFs with tifffile and hand-written geo tags. No GDAL here."""

import sys
from pathlib import Path

import numpy as np
import tifffile

import field

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
G = field.GRID
SHAPE = (G["height"], G["width"])


def write(name, data, left=G["left"], top=G["top"], cell=G["cell"], epsg=4326, nodata=None, tiepoint=(0, 0), point=False, **options):
    geographic = epsg == 4326
    keys = [1024, 0, 1, 2 if geographic else 1, 1025, 0, 1, 2 if point else 1, 2048 if geographic else 3072, 0, 1, epsg or 0]
    tags = [
        (33550, "d", 3, (cell, cell, 0.0), True),
        (33922, "d", 6, (*map(float, tiepoint), 0.0, left, top, 0.0), True),
    ]
    if epsg:
        tags.append((34735, "H", 16, (1, 1, 0, 3, *keys), True))
    if nodata is not None:
        tags.append((42113, "s", 0, nodata, True))
    options.setdefault("photometric", "minisblack")
    tifffile.imwrite(out / f"{name}.tif", data, extratags=tags, metadata=None, **options)
    stored = tifffile.imread(out / f"{name}.tif")
    if not np.array_equal(stored, data, equal_nan=data.dtype.kind == "f"):
        sys.exit(f"tifffile did not read back {name}")


# 1. sample types and layouts
for dtype in ("uint8", "uint16", "int16", "int32", "float32", "float64"):
    write(f"band-{dtype}", field.cells(*SHAPE, dtype=dtype))
write("band-tiled-deflate", field.cells(*SHAPE), tile=(32, 48), compression="zlib", predictor=2)
write("band-float-predictor", field.cells(*SHAPE, dtype="float32"), compression="zlib", predictor=3)
write("band-bigendian", field.cells(*SHAPE), byteorder=">")
three = np.stack([field.cells(*SHAPE, band=b, dtype="uint16") for b in (1, 2, 3)])
write("three-planes", three, planarconfig="separate")
write("three-pixels", np.moveaxis(three, 0, -1), planarconfig="contig")

# 3. placement: the same raster located three ways
half = G["cell"] / 2
write("place-tiepoint", field.cells(*SHAPE), tiepoint=(40, 20), left=G["left"] + 40 * G["cell"], top=G["top"] - 20 * G["cell"])
write("place-point", field.cells(*SHAPE), point=True, left=G["left"] + half, top=G["top"] - half)

# 4. nodata
gone = field.hole(*SHAPE)
for name, dtype, value, text in (
    ("nodata-int16", "int16", -9999, "-9999"),
    ("nodata-nan", "float32", np.nan, "nan"),
    ("nodata-fraction", "float32", -9999.9, "-9999.9"),
    ("nodata-undeclared", "int16", -9999, None),
):
    write(name, np.where(gone, np.array(value, dtype), field.cells(*SHAPE, dtype=dtype)), nodata=text)

# 6. where did each cell come from: band 1 longitude, band 2 latitude, band 3 a curved field
lon = G["left"] + (np.arange(G["width"]) + 0.5) * G["cell"]
lat = G["top"] - (np.arange(G["height"]) + 0.5) * G["cell"]
lon, lat = np.meshgrid(lon, lat)
source = np.stack([lon, lat, field.curved(lon, lat)])
write("lonlat", source, planarconfig="separate")
write("no-crs", source, planarconfig="separate", epsg=None)

# 12. the terrain
dem_lon, dem_lat = np.meshgrid(-13 + (np.arange(800) + 0.5) * 0.01, 55 - (np.arange(350) + 0.5) * 0.01)
dem = field.ground(dem_lon, dem_lat)
dem = np.where(dem < 0, field.DEM_NODATA, dem).astype("float32")
write("dem", dem, left=-13.0, top=55.0, cell=0.01, nodata="-9999", tile=(128, 128), compression="zlib")

# Wrong inputs: the judge must refuse both
changed = field.cells(*SHAPE)
changed[30, 60] += 1
write("control-sample", changed)
write("control-shift", source, planarconfig="separate", left=G["left"] + half)
