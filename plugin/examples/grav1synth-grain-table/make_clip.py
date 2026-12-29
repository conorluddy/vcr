"""Write the raw test clips: eight flat grey steps, a horizontal ramp and a moving title.

usage: make_clip.py OUT_DIR
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H, FRAMES, FPS = 640, 360, 48, 24
STEPS = [32, 56, 80, 104, 128, 152, 176, 200]
STEP_W, STEP_H = 80, 160  # steps fill the top 160 rows


def title_mask(offset: int) -> np.ndarray:
    im = Image.new("L", (W, 100), 0)
    ImageDraw.Draw(im).text((40 + offset, 20), "GRAIN, SIGNALLED", font=ImageFont.load_default(48), fill=255)
    return np.asarray(im, dtype=np.float64) / 255


def frame(n: int, ends: bool) -> np.ndarray:
    y = np.zeros((H, W))
    levels = [0, 0, 80, 104, 128, 152, 255, 255] if ends else STEPS
    for i, level in enumerate(levels):
        y[:STEP_H, i * STEP_W:(i + 1) * STEP_W] = level
    y[STEP_H:260] = np.linspace(24, 224, W)
    m = title_mask(n * 3)
    y[260:] = 40 * (1 - m) + 210 * m
    return y


def write(path: Path, bits: int, ends: bool = False) -> None:
    dtype = np.uint8 if bits == 8 else np.dtype("<u2")
    scale = 1 << (bits - 8)
    grey = np.full((H // 2, W // 2), 128 * scale, dtype)
    with path.open("wb") as f:
        for n in range(FRAMES):
            f.write(np.rint(frame(n, ends) * scale).astype(dtype).tobytes())
            f.write(grey.tobytes() * 2)


if __name__ == "__main__":
    out = Path(sys.argv[1])
    write(out / "clip8.yuv", 8)
    write(out / "clip10.yuv", 10)
    write(out / "full8.yuv", 8, ends=True)
