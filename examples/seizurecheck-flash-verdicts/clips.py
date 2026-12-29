"""Clips by formula, each with the verdict planned before the tool saw it.

fails: rule sets planned to fail. W WCAG 2.3.1, T Trace 2024, S ISO 9241-391, I ITU-R BT.1702-3, O Ofcom.
These clips flash. Write them to output/ only.
"""
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ALL = "WTSIO"
SMALL, WIDE, FULL = (480, 270), (640, 360), (1920, 1080)
BT709 = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"]
PQ = ["-color_primaries", "bt2020", "-color_trc", "smpte2084", "-colorspace", "bt2020nc"]


def grey(v):
    return (v, v, v)


def square(hold, frames):
    """Colour index per frame: the two states in turn, `hold` frames each."""
    return [(n // hold) % 2 for n in range(frames)]


def burst(transitions, hold, lead=4, tail=3):
    """Still, then exactly this many transitions `hold` frames apart, then still."""
    return [0] * lead + [(n // hold + 1) % 2 for n in range((transitions - 1) * hold + 1)] + [transitions % 2] * tail


def paint(size, colour, boxes, back=(0, 0, 0)):
    f = np.empty((size[1], size[0], 3), np.uint8)
    f[:] = back
    for x, y, w, h in boxes or [(0, 0, *size)]:
        f[y:y + h, x:x + w] = colour
    return f


def stripes(width, period):
    f = np.full((360, 640, 3), 40, np.uint8)
    x = np.arange(width)
    f[:, :width][:, (x % period) >= period // 2] = 200
    return f


F7, F6 = burst(7, 4), burst(6, 4)
A, B = grey(60), grey(160)
RED, TEAL = (205, 78, 78), (40, 133, 133)
# name: (size, fps, two states, boxes or None for the whole frame, order, planned failures)
FLAT = {
    "rate 3 a second, 24 fps": (SMALL, 24, (A, B), None, square(4, 72), ""),
    "rate 4 a second, 24 fps": (SMALL, 24, (A, B), None, square(3, 72), ALL),
    "rate 3 a second, 60 fps": (SMALL, 60, (A, B), None, square(10, 150), ""),
    "rate 4.3 a second, 60 fps": (SMALL, 60, (A, B), None, square(7, 150), ALL),
    "every frame, 60 fps": (SMALL, 60, (A, B), None, square(1, 60), ALL),
    "6 transitions": (SMALL, 30, (A, B), None, F6, ""),
    "7 transitions": (SMALL, 30, (A, B), None, F7, ALL),
    "step 0.0999": (SMALL, 30, (grey(0), grey(89)), None, F7, ""),
    "step 0.1022": (SMALL, 30, (grey(0), grey(90)), None, F7, ALL),
    "darker state 0.791": (SMALL, 30, (grey(230), grey(243)), None, F7, ALL),
    "darker state 0.807": (SMALL, 30, (grey(232), grey(246)), None, F7, ""),
    "red share 0.8003": (SMALL, 30, (RED, TEAL), None, F7, ALL),
    "red share 0.7985": (SMALL, 30, ((204, 78, 78), (0, 135, 135)), None, F7, ""),
    "red distance 0.1996": (SMALL, 30, (RED, (48, 133, 133)), None, F7, ""),
    "area 24.9% of 341x256": (FULL, 30, (A, B), [(900, 500, 148, 147)], F7, ""),
    "area 25.0% of 341x256": (FULL, 30, (A, B), [(900, 500, 176, 124)], F7, ""),
    "area 25.1% of 341x256": (FULL, 30, (A, B), [(900, 500, 148, 148)], F7, "W"),
    "area 25.1% in two pieces": (FULL, 30, (A, B), [(800, 480, 148, 74), (980, 640, 148, 74)], F7, "W"),
    "area 24.9% twice, far apart": (FULL, 30, (A, B), [(300, 500, 148, 147), (1300, 500, 148, 147)], F7, ""),
    "area under 416x416 quarter": (FULL, 30, (A, B), [(900, 500, 208, 207)], F7, "W"),
    "area at 416x416 quarter": (FULL, 30, (A, B), [(900, 500, 208, 208)], F7, "WT"),
    "area 25.0% of the frame": (WIDE, 30, (A, B), [(100, 100, 320, 180)], F7, "WT"),
    "area 25.1% of the frame": (WIDE, 30, (A, B), [(100, 100, 320, 181)], F7, ALL),
    "short, 9 frames": (SMALL, 30, (A, B), None, square(1, 9), ALL),
    "short, 5 frames": (SMALL, 25, (A, B), None, square(1, 5), ""),
    "stripes, whole frame": (WIDE, 30, "stripes", (640, 20), [0] * 60, "SIO"),
    "stripes, 7 pairs": (WIDE, 30, "stripes", (630, 90), [0] * 60, "IO"),
    "stripes, 39% of the frame": (WIDE, 30, "stripes", (248, 20), [0] * 60, ""),
}
RECORDED = {
    "7 transitions in 1.000 s": (SMALL, 30, (A, B), None, burst(7, 5)),
    "dark red and black": (SMALL, 30, ((0, 0, 0), (100, 0, 0)), None, F7),
}

# 8-bit narrow-range luma codes, 16 and the one named. BT.1886 reaches 20 cd/m2 at 100, Ofcom's table at 90.
SDR = {
    "sdr video 16-89": (89, "tv", BT709, ""), "sdr video 16-90": (90, "tv", BT709, "SO"),
    "sdr video 16-99": (99, "tv", BT709, "SO"), "sdr video 16-100": (100, "tv", BT709, ALL),
    "sdr video 16-99, no colour tags": (99, None, [], "SO"), "sdr video 16-99, tagged full range": (99, "pc", BT709, ALL),
}
# cd/m2 pairs; T is not judged for HDR
HDR = {"pq 0-19 cd/m2": (0, 19, ""), "pq 0-21 cd/m2": (0, 21, "WSIO"), "pq 200-220 cd/m2": (200, 220, ""), "pq 200-230 cd/m2": (200, 230, "WSIO")}


def pq_code(nits):
    """10-bit narrow-range luma code of a neutral grey (SMPTE ST 2084, constants from memory)."""
    y = (nits / 10000) ** (2610 / 16384)
    v = ((3424 / 4096 + 2413 / 128 * y) / (1 + 2392 / 128 * y)) ** (2523 / 32)
    return round(64 + 876 * v)


def states(spec):
    size, _, colours, boxes = spec[:4]
    return [stripes(*boxes)] if colours == "stripes" else [paint(size, c, boxes) for c in colours]


def ffmpeg(args, data=None):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-nostdin", *map(str, args)] if data is None else ["ffmpeg", "-v", "error", "-y", *map(str, args)], input=data, check=True)


def write(path, frames, order, fps, pix="rgb24", out=("-c:v", "ffv1", "-pix_fmt", "bgr0")):
    """Raw frames to a file; lossless RGB unless told otherwise."""
    h, w = frames[0].shape[:2]
    data = b"".join(frames[i].tobytes() for i in order)
    ffmpeg(["-f", "rawvideo", "-pix_fmt", pix, "-s", f"{w}x{h}", "-r", fps, "-i", "-", *out, path], data)
    return path


def luma_clip(path, codes, order, fps, pix, tags):
    """A grey Y'CbCr clip from exact luma codes, FFV1."""
    w, h = SMALL
    ten = pix.endswith("10le")
    kind, mid = (np.dtype("<u2"), 512) if ten else (np.dtype("u1"), 128)
    planes = [np.concatenate([np.full(w * h, c, kind), np.full(w * h // 2, mid, kind)]).tobytes() for c in codes]
    ffmpeg(["-f", "rawvideo", "-pix_fmt", pix, "-s", f"{w}x{h}", "-r", fps, *tags, "-i", "-", "-c:v", "ffv1", *tags, path],
           b"".join(planes[i] for i in order))
    return path


def timed(path, folder, holds):
    """One frame per entry in holds (seconds), black-grey pairs in turn, variable frame rate."""
    for i, c in enumerate((A, B)):
        Image.fromarray(paint(SMALL, c, None)).save(folder / f"state{i}.png")
    lines = ["ffconcat version 1.0"]
    for n, s in enumerate(holds):
        lines += [f"file state{n % 2}.png", f"duration {s}"]
    listing = folder / f"{Path(path).stem}.ffconcat"
    listing.write_text("\n".join(lines) + "\n")
    ffmpeg(["-f", "concat", "-i", listing, "-c:v", "ffv1", "-pix_fmt", "bgr0", "-fps_mode", "vfr", path])
    return path


def credits_frames(step, count):
    tall = Image.new("RGB", (640, 360 + step * count + 40))
    d = ImageDraw.Draw(tall)
    for i, y in enumerate(range(20, tall.height, 34)):
        d.text((320, y), f"Camera operator {i}    Robin Example", fill=(255, 255, 255), font_size=22, anchor="mt")
    a = np.asarray(tall)
    return [a[n * step:n * step + 360] for n in range(count)]


def caption_frames():
    im = Image.new("RGB", (640, 360), grey(40))
    blank = np.asarray(im).copy()
    ImageDraw.Draw(im).text((320, 300), "PRESS START TO CONTINUE", fill=(255, 255, 255), font_size=28, anchor="mt")
    return [blank, np.asarray(im)]


def moving_patch(count=28):
    """A patch over 31% of the frame that flashes 5 times a second and moves its own width in 12.5 frames."""
    out = []
    for n in range(count):
        f = paint(WIDE, grey(60), None)
        f[:, n * 16:n * 16 + 200] = 20 if (n // 3) % 2 else 200
        out.append(f)
    return out
