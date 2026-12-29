"""Bake three systems with REBOUND and draw them: render.py <folder> [reverse]. Frame k depends only on time k."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import guard  # noqa: E402, F401  first: refuses any network use
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

import bake as B  # noqa: E402
import scenes as S  # noqa: E402

W, H = 1920, 1080
FINE = 10  # baked times per frame in scenes with trails
COLOURS = [(255, 214, 120), (120, 200, 255), (255, 130, 120), (140, 255, 170), (210, 160, 255)]
TRAIL = 0.3  # brightest a trail may be, so a body is told from it
SCENES = {  # px per unit, seconds of the clip per unit, first frame, frames, trail in frames, body radii
    "planets": (S.PLANETS_PX, 1 / S.YEARS_PER_SECOND, 96, 48, 40, [16, 8, 8, 8, 8]),
    "eight": (S.EIGHT_PX, 5 / S.EIGHT_T, 60, 48, 36, [12, 12, 12]),
    "ring": (S.RING_PX, S.SECONDS / S.RING_T, 217, 24, 0, [40, 8] + [2] * S.RING_N),
}


def samples(scene):
    """Baked times per frame: only a scene with trails needs the ones in between."""
    return FINE if SCENES[scene][4] else 1


def moments(scene):
    """Sample times up to the last drawn frame."""
    _, rate, first, count, _, _ = SCENES[scene]
    fine = samples(scene)
    return [i / (S.FPS * fine) / rate for i in range((first + count - 1) * fine + 1)]


def disc(frame, x, y, r, colour):
    """Antialiased disc centred on a fractional pixel position (pixel centres are at .5)."""
    x0, x1, y0, y1 = max(0, int(x - r - 2)), min(W, int(x + r + 3)), max(0, int(y - r - 2)), min(H, int(y + r + 3))
    if x0 >= x1 or y0 >= y1:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1] + 0.5
    cover = np.clip(r + 0.5 - np.hypot(xx - x, yy - y), 0, 1)[..., None]
    frame[y0:y1, x0:x1] = frame[y0:y1, x0:x1] * (1 - cover) + np.array(colour) * cover


def draw(scene, rows, index):
    px, _, _, _, length, radii = SCENES[scene]
    frame = np.zeros((H, W, 3))
    at = rows[index][:, :2] * [px, -px] + [W / 2, H / 2]
    if length:
        back = np.arange(max(0, index - length * FINE), index)
        past = rows[back][..., :2] * [px, -px] + [W / 2, H / 2]
        fade = TRAIL * (1 - (index - back) / (length * FINE))
        for body in range(1 if scene == "planets" else 0, len(radii)):
            for (x, y), f in zip(past[:, body], fade):
                x0, y0 = int(x), int(y)
                patch = frame[max(0, y0 - 1):y0 + 2, max(0, x0 - 1):x0 + 2]
                np.maximum(patch, np.array(COLOURS[body]) * f, out=patch)
    for body, r in enumerate(radii):
        colour = COLOURS[body] if body < 5 and scene != "ring" else (255, 236, 200) if body < 2 else (150, 190, 255)
        disc(frame, *at[body], r, colour)
    return Image.fromarray(np.round(frame).astype(np.uint8))


def main():
    out = Path(sys.argv[1])
    out.mkdir(parents=True)
    make = {"planets": B.planets, "eight": lambda: B.cartesian(S.EIGHT), "ring": B.ring}
    for scene, (_, _, first, count, _, _) in SCENES.items():
        rows, _ = B.bake(make[scene](), moments(scene))
        np.save(out / f"{scene}.npy", rows)
        order = range(first, first + count)
        for k in reversed(order) if "reverse" in sys.argv else order:
            draw(scene, rows, k * samples(scene)).save(out / f"{scene}-{k:03d}.png", compress_level=1)
    (out / "network.json").write_text(json.dumps(guard.CALLS))


if __name__ == "__main__":
    main()
