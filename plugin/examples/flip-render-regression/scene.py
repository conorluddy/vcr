"""One 640x360 frame as 8-bit RGB, with defects of known place and strength."""
import numpy as np

W, H = 640, 360
CARD = (80, 90, 280, 250)      # x0, y0, x1, y1 (exclusive)
DISC = (470, 100, 8)           # x, y, radius
PANEL = (400, 210, 520, 270)
Y, X = np.mgrid[0:H, 0:W].astype(np.float64) + 0.5


def rect(x0, y0, x1, y1):
    """Pixel coverage of an axis-aligned box."""
    cx = np.clip(np.minimum(X + 0.5, x1) - np.maximum(X - 0.5, x0), 0, 1)
    cy = np.clip(np.minimum(Y + 0.5, y1) - np.maximum(Y - 0.5, y0), 0, 1)
    return cx * cy


def over(img, mask, colour):
    return img + mask[..., None] * (np.asarray(colour, float) - img)


def frame(shift=0, disc=1.0, panel=(0, 0, 0)):
    t = (X / W * 0.4 + Y / H * 0.6)[..., None]
    img = np.array([28.0, 36, 58]) * (1 - t) + np.array([52.0, 60, 92]) * t
    x0, y0, x1, y1 = CARD
    img = over(img, rect(x0 + shift, y0, x1 + shift, y1), (226, 164, 72))
    for i in range(3):  # lines of "text" on the card, which move with it
        img = over(img, rect(x0 + 20 + shift, y0 + 30 + 36 * i, x1 - 30 - 30 * i + shift, y0 + 42 + 36 * i), (58, 44, 40))
    cx, cy, r = DISC
    img = over(img, disc * np.clip(r + 0.5 - np.hypot(X - cx, Y - cy), 0, 1), (240, 240, 232))
    img = over(img, rect(*PANEL), np.array([120, 128, 124]) + np.array(panel))
    return np.round(img).astype(np.uint8)


def add(img, delta):
    return np.clip(img.astype(int) + delta, 0, 255).astype(np.uint8)


def dither(img):
    return add(img, np.random.default_rng(1).choice([-1, 1], img.shape))


def noise(img):
    return add(img, np.round(np.random.default_rng(2).normal(0, 2, img.shape)).astype(int))


def checkerboard(img, level):
    """+level and -level on alternate pixels of the panel."""
    x0, y0, x1, y1 = PANEL
    delta = np.zeros(img.shape, int)
    yy, xx = np.mgrid[y0:y1, x0:x1]
    delta[y0:y1, x0:x1] = np.where((xx + yy) % 2, level, -level)[..., None]
    return add(img, delta)


REFERENCE = frame()
DEFECTS = {  # name: (strengths, frame maker, known box for a strength)
    "shift": ([1, 2, 4, 8], lambda s: frame(shift=s), lambda s: (CARD[0], CARD[1], CARD[2] + s, CARD[3])),
    "disc": ([0.25, 0.5, 0.75, 1.0], lambda s: frame(disc=1 - s), lambda s: (DISC[0] - 9, DISC[1] - 9, DISC[0] + 9, DISC[1] + 9)),
    "colour": ([5, 10, 20, 40], lambda s: frame(panel=(s, 0, -s)), lambda s: PANEL),
}
SMALL = {"shift": 2, "disc": 1.0, "colour": 20}
