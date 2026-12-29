"""Drawn test stills. Nothing here comes from a photograph."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 320, 180
RED, WIRE = (225, 45, 35), (15, 15, 20)
WIRE_ENDS = ((86, 168), (196, 64))
DISC = (20, 60, 76, 116)      # tight box, right and bottom exclusive
TITLE_AT, TITLE = (208, 24), "LAUNCH"


def background(w=W, h=H, seed=7):
    y, x = np.mgrid[0:h, 0:w]
    base = 120 + 50 * (1 - y / h) + 8 * np.sin(x / 23.0) + 6 * np.sin((x + 2 * y) / 31.0)
    noise = np.random.default_rng(seed).integers(-3, 4, (h, w))
    grey = base + noise
    return np.clip(np.stack([grey * 0.72, grey * 0.88, grey], -1), 0, 255).astype(np.uint8)


def main(disc_x=DISC[0], wire=True):
    """Returns the still, the disc box, the title box and the protection mask."""
    img = Image.fromarray(background())
    d = ImageDraw.Draw(img)
    if wire:
        d.line(WIRE_ENDS, fill=WIRE, width=3)
    disc = (disc_x, DISC[1], disc_x + 56, DISC[3])
    d.ellipse((disc[0], disc[1], disc[2] - 1, disc[3] - 1), fill=RED)
    font = ImageFont.load_default(size=26)
    title = tuple(int(v) for v in d.textbbox(TITLE_AT, TITLE, font=font))
    d.text(TITLE_AT, TITLE, fill=(255, 255, 255), font=font)
    mask = Image.new("RGB", img.size)
    m = ImageDraw.Draw(mask)
    for b in (disc, title):
        m.rectangle((b[0] - 5, b[1] - 5, b[2] + 4, b[3] + 4), fill="white")
    return img, disc, title, mask


def trouble():
    """Everything caire should not be given unprotected: a facade, a face, a disc, a title."""
    img = Image.fromarray(background(seed=9))
    d = ImageDraw.Draw(img)
    d.rectangle((20, 40, 119, 165), fill=(150, 120, 100))
    for x in range(26, 112, 16):
        for y in range(48, 160, 20):
            d.rectangle((x, y, x + 9, y + 12), fill=(60, 60, 75))
    d.ellipse((150, 50, 219, 139), fill=(222, 180, 150))
    for x in (168, 194):
        d.ellipse((x, 78, x + 8, 86), fill=(30, 30, 30))
    d.arc((168, 95, 202, 122), 20, 160, fill=(150, 40, 40), width=3)
    d.ellipse((240, 90, 295, 145), fill=RED)
    d.text((160, 10), "KEEP STRAIGHT", fill=(255, 255, 255), font=ImageFont.load_default(size=20))
    return img
