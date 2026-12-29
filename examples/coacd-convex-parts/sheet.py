"""Contact sheet: the input, its parts pulled apart, and a cut through the parts and through one hull with the ball at rest."""
import colorsys
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

import geometry as geo
from shapes import all_shapes

CELL, TOP = 420, 40
SCALE = {"cup": 300, "ring": 260, "letter": 300}
DROP = {"cup": 0.15, "ring": 0.45, "letter": 0.08}
BACK = (246, 245, 242)


def colour(k: int) -> np.ndarray:
    return np.array(colorsys.hsv_to_rgb((k * 0.381966) % 1, 0.55, 0.92)) * 255


def view(points: np.ndarray, middle: np.ndarray) -> np.ndarray:
    """Seen from above the front; third column grows towards the viewer."""
    p = points - middle
    turn, tip = np.radians(25), np.radians(38)
    x = p[:, 0] * np.cos(turn) - p[:, 1] * np.sin(turn)
    y = p[:, 0] * np.sin(turn) + p[:, 1] * np.cos(turn)
    return np.column_stack([x, p[:, 2] * np.cos(tip) + y * np.sin(tip), p[:, 2] * np.sin(tip) - y * np.cos(tip)])


def render(meshes: list[geo.Mesh], colours: list[np.ndarray], middle: np.ndarray, scale: float) -> Image.Image:
    image = np.full((CELL, CELL, 3), BACK, dtype=float)
    depth = np.full((CELL, CELL), -np.inf)
    light = np.array([-0.4, 0.6, 0.7]) / np.linalg.norm([-0.4, 0.6, 0.7])
    for (vertices, faces), tint in zip(meshes, colours):
        seen = view(vertices, middle)
        for triangle in seen[faces]:
            normal = np.cross(triangle[1] - triangle[0], triangle[2] - triangle[0])
            if normal[2] <= 1e-12:
                continue
            shade = 0.45 + 0.55 * max(float(normal @ light) / np.linalg.norm(normal), 0)
            xy = triangle[:, :2] * (scale, -scale) + CELL / 2
            x0, y0 = np.maximum(np.floor(xy.min(axis=0)).astype(int), 0)
            x1, y1 = np.minimum(np.ceil(xy.max(axis=0)).astype(int) + 1, CELL)
            if x0 >= x1 or y0 >= y1:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
            a, b, c = xy
            area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            v = ((gx - a[0]) * (c[1] - a[1]) - (gy - a[1]) * (c[0] - a[0])) / area
            w = ((b[0] - a[0]) * (gy - a[1]) - (b[1] - a[1]) * (gx - a[0])) / area
            z = triangle[0, 2] + v * (triangle[1, 2] - triangle[0, 2]) + w * (triangle[2, 2] - triangle[0, 2])
            window = depth[y0:y1, x0:x1]
            hit = (v >= 0) & (w >= 0) & (v + w <= 1) & (z > window)
            window[hit] = z[hit]
            image[y0:y1, x0:x1][hit] = tint * shade
    return Image.fromarray(image.astype(np.uint8))


def cut(parts: list[np.ndarray], colours: list[np.ndarray], middle: np.ndarray, ball: dict, radius: float, scale: float) -> Image.Image:
    """The plane y = middle, parts in colour, ball in black where Rapier left it."""
    across = (np.arange(CELL) + 0.5 - CELL / 2) / scale
    gx, gz = np.meshgrid(across + middle[0], middle[2] + 0.18 - across)
    points = np.column_stack([gx.ravel(), np.full(gx.size, middle[1]), gz.ravel()])
    image = np.full((CELL * CELL, 3), BACK, dtype=float)
    for part, tint in zip(parts, colours):
        image[geo.outside_distance(points, [geo.planes(part)]) <= 0] = tint
    inside = np.hypot(points[:, 0] - ball["x"], points[:, 2] - ball["z"]) <= radius
    image[inside] = 40
    return Image.fromarray(image.reshape(CELL, CELL, 3).astype(np.uint8))


def main() -> None:
    results = json.loads(Path("output/default-1.json").read_text())["results"]
    rest = {r["name"]: r for r in json.loads(Path("output/rest.json").read_text())["rest"]}
    font = ImageFont.load_default(size=17)
    sheet = Image.new("RGB", (CELL * 4, (CELL + TOP) * 3), BACK)
    draw = ImageDraw.Draw(sheet)
    grey = np.array([165.0, 170.0, 180.0])
    for row, shape in enumerate(all_shapes()):
        parts = [(np.array(p["vertices"]), np.array(p["faces"])) for p in results[shape.name]["parts"]]
        tints = [colour(k) for k in range(len(parts))]
        middle = (shape.vertices.min(axis=0) + shape.vertices.max(axis=0)) / 2
        apart = [(v + 0.45 * (v.mean(axis=0) - middle), f) for v, f in parts]
        ball = rest[shape.name]
        cells = [
            (f"{shape.name}: input", render([(shape.vertices, shape.faces)], [grey], middle, 250)),
            (f"{len(parts)} parts, pulled apart", render(apart, tints, middle, 190)),
            (f"cut through the parts, ball at {ball['parts'][0]['z']:.3f}", cut([v for v, _ in parts], tints, middle, ball["parts"][0], DROP[shape.name], SCALE[shape.name])),
            (f"cut through one hull, ball at {ball['hull'][0]['z']:.3f}", cut([shape.vertices], [grey], middle, ball["hull"][0], DROP[shape.name], SCALE[shape.name])),
        ]
        for column, (label, image) in enumerate(cells):
            top = row * (CELL + TOP)
            sheet.paste(image, (column * CELL, top + TOP))
            draw.text((column * CELL + 14, top + 12), label, fill=(30, 30, 30), font=font)
    sheet.save("output/sheet.png")


main()
