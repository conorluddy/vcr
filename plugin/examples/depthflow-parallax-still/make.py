"""Draws the still and its depth maps. White is near."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

W, H = 640, 360
BACK = (30, 32, 36)
# depth 0-255, rectangle x0 y0 x1 y1, plane colour, marker colour, marker centres
PLANES = [
    (0, (0, 0, W, H), BACK, (240, 40, 40), [(44, 30), (596, 30), (44, 330), (596, 330)]),
    (85, (60, 110, 190, 300), (70, 66, 60), (40, 220, 60), [(90, 140), (160, 140), (90, 270), (160, 270)]),
    (170, (240, 110, 370, 300), (52, 74, 78), (240, 60, 240), [(270, 140), (340, 140), (270, 270), (340, 270)]),
    (255, (420, 110, 530, 300), (40, 80, 190), (250, 220, 40), [(445, 140), (505, 140), (445, 270), (505, 270)]),
]
HALF = 7  # markers are 14 px squares
PATCHES = [(200, 200, 200), (120, 120, 120), (150, 60, 40), (60, 120, 60), (50, 60, 140), (190, 130, 40), (120, 60, 120), (40, 140, 150)]
PATCH_BOXES = [(100 + 56 * i, 38, 140 + 56 * i, 74) for i in range(8)]


def draw():
    image = np.zeros((H, W, 3), np.uint8)
    depth = np.zeros((H, W), np.uint8)
    for value, (x0, y0, x1, y1), colour, marker, centres in PLANES:
        image[y0:y1, x0:x1], depth[y0:y1, x0:x1] = colour, value
        for x, y in centres:
            image[y - HALF : y + HALF, x - HALF : x + HALF] = marker
    for colour, (x0, y0, x1, y1) in zip(PATCHES, PATCH_BOXES):
        image[y0:y1, x0:x1] = colour
    return image, depth


if __name__ == "__main__":
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    image, depth = draw()
    save = lambda array, name: Image.fromarray(array).save(out / name)
    save(image, "still.png")
    save(depth, "depth.png")
    save(255 - depth, "inverted.png")
    save(depth.astype(np.uint16) * 257, "depth16.png")
    save(depth[::2, ::2], "half.png")  # same shape, half the size
    Image.fromarray(depth).resize((360, 360), 0).save(out / "square.png")  # squeezed, as a square model output would be
    save(image[:, 80:560], "still43.png")  # a 4:3 still and its own map
    save(depth[:, 80:560], "depth43.png")
