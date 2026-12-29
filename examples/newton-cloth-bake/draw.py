"""Draws output/sheet.png from the baked positions: the drape, then side views of the two strips."""
import os

import numpy as np
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "output")
INK, PAPER = (30, 34, 44), (242, 239, 232)


def load(name):
    return dict(np.load(os.path.join(OUT, "bake", f"{name}.npz")))


def sphere_mesh(radius=0.3, rings=24, sides=48):
    a, b = np.meshgrid(np.linspace(0, np.pi, rings + 1), np.linspace(0, 2 * np.pi, sides, endpoint=False), indexing="ij")
    points = radius * np.stack([np.sin(a) * np.cos(b), np.sin(a) * np.sin(b), np.cos(a)], -1).reshape(-1, 3)
    quads = [(r * sides + s, r * sides + (s + 1) % sides, (r + 1) * sides + (s + 1) % sides, (r + 1) * sides + s)
             for r in range(rings) for s in range(sides)]
    return points, quads


def drape_panel(points, triangles, size):
    turn, tilt = np.radians(28), np.radians(22)
    right = np.array([np.cos(turn), np.sin(turn), 0])
    away = np.array([-np.sin(turn) * np.cos(tilt), np.cos(turn) * np.cos(tilt), -np.sin(tilt)])
    up = np.cross(right, away)
    light = np.array([-0.35, -0.55, 0.76])
    faces = []
    # The cloth lies 1 cm off the sphere: sorting sphere faces 6 cm further away keeps them from showing through it.
    for (p, polygons, colour, push) in ((*sphere_mesh(), (120, 128, 140), 0.06), (points, triangles, (206, 72, 52), 0)):
        for polygon in polygons:
            c = p[list(polygon)]
            n = np.cross(c[1] - c[0], c[2] - c[0])
            shade = 0.45 + 0.55 * abs(n @ light) / (np.linalg.norm(n) + 1e-12)
            faces.append(((c @ away).mean() + push, c, tuple(int(v * shade) for v in colour)))
    image = Image.new("RGB", (size * 2, size * 2), PAPER)
    pen = ImageDraw.Draw(image)
    for _, c, colour in sorted(faces, key=lambda f: -f[0]):  # far to near
        pen.polygon([(size + (v @ right) * size * 1.35, size + (0.02 - v @ up) * size * 1.35) for v in c], fill=colour)
    return image.resize((size, size), Image.LANCZOS)


def lines_panel(rows, size, scale, origin):
    image = Image.new("RGB", (size * 2, size * 2), PAPER)
    pen = ImageDraw.Draw(image)
    for points, colour, width in rows:
        pen.line([((origin[0] + x * scale) * 2 * size, (origin[1] - z * scale) * 2 * size) for x, z in points], fill=colour, width=width)
    return image.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    size, b = 400, load("drape")
    sheet = Image.new("RGB", (size * 4, size * 2 + 60), PAPER)
    pen = ImageDraw.Draw(sheet)
    for i, frame in enumerate((0, 8, 14, 22, 34, 50)):
        x, y = (i % 4) * size, (i // 4) * (size + 30)
        sheet.paste(drape_panel(b["q"][frame].astype(float), b["tri"], size), (x, y + 30))
        pen.text((x + 12, y + 8), f"drape, frame {frame} ({frame / 60:.2f} s)", fill=INK, font_size=16)
    swing, loose = (load(n)["q"].reshape(181, 3, 21, 3)[:, 1][:, :, [0, 2]] for n in ("swing", "swing_10_iterations"))
    rows = [(loose[f], (240, 170, 150), 4) for f in range(0, 181, 12)] + [(swing[f], INK, 3) for f in range(0, 181, 12)]
    sheet.paste(lines_panel(rows, size, 0.8, (0.5, 0.08)), (size * 2, size + 60))
    pen.text((size * 2 + 12, size + 38), "strip, 3 s: 40 iterations (dark), 10 (pink)", fill=INK, font_size=16)
    a, x = 0.16316827, np.linspace(0, 0.6, 200)
    curve = np.stack([x, a * (np.cosh((x - 0.3) / a) - np.cosh(0.3 / a))], 1)
    middle = [load(n)["q"][-1].reshape(3, 41, 3)[1][:, [0, 2]] for n in ("catenary", "catenary_soft")]
    rows = [(middle[1], (240, 170, 150), 6), (curve, (70, 130, 200), 14), (middle[0], INK, 4)]
    sheet.paste(lines_panel(rows, size, 1.2, (0.14, 0.25)), (size * 3, size + 60))
    pen.text((size * 3 + 12, size + 38), "catenary (blue), cloth (dark), tri_ke 10 (pink)", fill=INK, font_size=16)
    sheet.save(os.path.join(OUT, "sheet.png"))
