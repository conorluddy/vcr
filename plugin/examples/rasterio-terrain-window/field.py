"""The formulas behind every raster: the right answers come from here, not from Rasterio."""

import numpy as np

# lon, lat, height in metres of the five peaks
PEAKS = [
    (-11.05, 53.72, 2100.0),
    (-9.95, 52.75, 1750.0),
    (-8.85, 53.62, 2350.0),
    (-7.75, 52.86, 1900.0),
    (-6.75, 53.66, 1650.0),
]
SNOW_LINE = 1400.0
DEM_NODATA = -9999.0

# The still: EPSG:32629 (UTM 29N), top-left corner and cell size in metres
FRAME = {"width": 1280, "height": 720, "left": 286_720.0, "top": 6_019_880.0, "cell": 333.0}


def ground(lon, lat):
    """Terrain height at a longitude and latitude; below zero is sea."""
    lon, lat = np.asarray(lon, float), np.asarray(lat, float)
    east = lon * np.cos(np.radians(53.3))
    land = 420.0 * np.exp(-(((lon + 8.95) / 2.6) ** 4) - ((lat - 53.25) / 0.92) ** 4) - 150.0
    ripple = 60.0 * np.sin(lon * 9.0) * np.cos(lat * 11.0)
    for peak_lon, peak_lat, top in PEAKS:
        away = (east - peak_lon * np.cos(np.radians(53.3))) ** 2 + (lat - peak_lat) ** 2
        near = np.exp(-away / (2 * 0.15**2))
        land = land * (1 - near) + top * near
        ripple = ripple * (1 - np.exp(-away / (2 * 0.4**2)))
    return land + ripple


def cells(height, width, band=1, dtype="int16"):
    """A band whose value names its row, column and band."""
    row, col = np.mgrid[0:height, 0:width]
    if dtype == "uint8":
        return ((row * 7 + col * 3 + band * 50) % 251).astype(dtype)
    value = row * 200 + col + band * 10_000
    if np.dtype(dtype).kind == "f":
        return (value / 8 - 700.25).astype(dtype)
    if dtype == "int32":
        return (value * 50_000 - 1_000_000_000).astype(dtype)
    if dtype == "uint16":
        return (value + 30_000).astype(dtype)
    return (value - 15_000).astype(dtype)


def hole(height, width):
    """Cells left out in the nodata files: a disc."""
    row, col = np.mgrid[0:height, 0:width]
    return (row - 20) ** 2 + (col - 40) ** 2 < 15**2


def curved(x, y):
    return 500 + 300 * np.sin(x * 2.1) * np.cos(y * 1.7)


# A concave shape in the coordinates of the 99x63 raster (corner -10, 54; cell 0.05)
SHAPE = [(-9.63, 53.71), (-7.32, 53.88), (-6.11, 52.04), (-7.93, 53.02), (-9.21, 51.57)]
GRID = {"left": -10.0, "top": 54.0, "cell": 0.05, "width": 99, "height": 63}
