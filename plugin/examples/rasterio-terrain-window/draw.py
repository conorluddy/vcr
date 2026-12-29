"""Draw the relief from Rasterio's arrays with numpy and Pillow. Peak rings and names are placed by pyproj."""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from pyproj import Transformer

import field

arrays, out = np.load(Path(sys.argv[1]) / "arrays.npz"), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
F = field.FRAME
height = arrays["dem"].astype(float)
sea = np.isnan(height)
land = np.where(sea, 0, height)
STOPS = [0, 250, 700, 1399]
INK = np.array([[58, 104, 72], [122, 148, 86], [176, 142, 92], [120, 92, 80]], float)
colour = np.stack([np.interp(land, STOPS, INK[:, c]) for c in range(3)], -1)
south, east = np.gradient(land, F["cell"])
normal = np.stack([-east * 9, south * 9, np.ones_like(land)], -1)
normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
light = np.array([-0.55, 0.55, 0.63])  # from the north-west, above
shade = 0.35 + 0.8 * np.clip(normal @ (light / np.linalg.norm(light)), 0, 1)
picture = np.clip(colour * shade[..., None], 0, 235)
picture[land >= field.SNOW_LINE] = 255
picture[sea] = (24, 48, 74)
picture = picture.astype("uint8")
Image.fromarray(picture[::-1]).save(out / "control-upside-down.png")

image = Image.fromarray(picture)
pen = ImageDraw.Draw(image)
Image.fromarray(picture).save(out / "relief-plain.png")
to_utm = Transformer.from_crs(4326, 32629, always_xy=True)
for lon, lat, top in field.PEAKS:
    x, y = to_utm.transform(lon, lat)
    px, py = (x - F["left"]) / F["cell"], (F["top"] - y) / F["cell"]
    pen.ellipse([px - 58, py - 58, px + 58, py + 58], outline=(255, 176, 46), width=3)
    pen.text((px, py + 66), f"{top:,.0f} m", fill=(255, 255, 255), font=ImageFont.load_default(24), anchor="ma", stroke_width=3, stroke_fill=(20, 30, 40))
image.save(out / "relief.png")
