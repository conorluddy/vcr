"""What to draw, shared by draw.py and judge.py. No Cartopy here."""
R = 6378137.0
W, H = 960, 540
OUTSIDE, OCEAN, LAND, COAST = "#05080c", "#123a5a", "#6f8f5a", "#ffffff"
ROUTE, MARK = "#ff2020", "#20ff40"
TOKYO, SAN_FRANCISCO, AUCKLAND = (139.69, 35.69), (-122.42, 37.77), (174.76, -36.85)
MARKERS = {"tokyo": TOKYO, "san-francisco": SAN_FRANCISCO, "auckland": AUCKLAND}
MARK_RADIUS = 6  # pixels

# Half the projected width of the frame; half the height follows from 16:9.
FRAMES = {f"globe-{i}": ("ortho", ((110 + 24 * i + 180) % 360 - 180, 20), 1.1 * R * W / H) for i in range(8)}
FRAMES |= {
    "flat-equirectangular": ("eqc", (0, 0), 180.0),
    "flat-mercator": ("merc", (0, 0), 20037508.342789244),
    "flat-mollweide": ("moll", (0, 0), 18040095.696147293 * 1.1),
}


def units_per_pixel(name):
    return FRAMES[name][2] * 2 / W
