"""Draw the network and a growing route from the GeoJSON files alone, with Pillow. Pace is even in metres."""

import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from own import haversine

SIZE, GROUND, STREET, ROUTE = (960, 540), (244, 240, 230), (188, 180, 166), (208, 52, 44)
CENTRE, SCALE = (-19.9925, 45.0034), 60000  # pixels per degree of latitude


def pixel(point):
    x = (point[0] - CENTRE[0]) * math.cos(math.radians(CENTRE[1]))
    return SIZE[0] / 2 + x * SCALE, SIZE[1] / 2 - (point[1] - CENTRE[1]) * SCALE


def upto(points, metres):
    """The part of a line up to a distance along it."""
    done = [points[0]]
    for a, b in zip(points, points[1:]):
        hop = haversine(a, b)
        if hop >= metres:
            t = metres / hop
            return [*done, (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)]
        metres -= hop
        done.append(b)
    return done


def frame(network, route, t, label=""):
    big = Image.new("RGB", [2 * s for s in SIZE], GROUND)
    ink = ImageDraw.Draw(big)

    def stroke(points, colour, width):
        at = [tuple(2 * v for v in pixel(p)) for p in points]
        ink.line(at, fill=colour, width=2 * width, joint="curve")
        for x, y in at:
            ink.ellipse([x - width, y - width, x + width, y + width], fill=colour)

    for feature in network["features"]:
        stroke(feature["geometry"]["coordinates"], STREET, 6)
    line = route["features"][0]
    if t > 0:
        stroke(upto(line["geometry"]["coordinates"], t * line["properties"]["metres"]), ROUTE, 8)
    image = big.resize(SIZE, Image.LANCZOS)
    if label:
        ImageDraw.Draw(image).text((24, 20), label, fill=(60, 56, 50), font=ImageFont.load_default(22))
    return image


if __name__ == "__main__":
    data, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    network = json.loads((data / "network.geojson").read_text())
    sheet = Image.new("RGB", (SIZE[0] * 2, SIZE[1] * 4))
    for column, name in enumerate(("shortest", "quickest")):
        route = json.loads((data / f"{name}.geojson").read_text())
        about = route["features"][0]["properties"]
        for row, t in enumerate((0, 0.33, 0.66, 1)):
            image = frame(network, route, t, f"{name}  {about['metres'] * t:.0f} m of {about['metres']:.0f} m, {about['seconds']:.0f} s")
            image.save(out / f"{name}-{round(t * 100)}.png")
            sheet.paste(image, (SIZE[0] * column, SIZE[1] * row))
    sheet.resize((SIZE[0] * 3 // 2, SIZE[1] * 3), Image.LANCZOS).save(out / "sheet.png")
