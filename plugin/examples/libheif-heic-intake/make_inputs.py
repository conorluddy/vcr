"""Write the HEIC inputs and what each should decode to (output/in/truth.npz)."""
import colorsys
import io
import sys

import numpy as np
from PIL import Image

from heic import Heic, aux, exif_orientation, find_boxes, icc, imir, irot, ispe, nclx, p3_profile, to_rgb, to_ycc

OUT = sys.argv[1]
W, H, CELL, MARGIN = 192, 128, 16, 4
FULL = ":range=full:colorprim=1:transfer=13:colormatrix=6"
F_CELLS = {(4, r) for r in range(1, 7)} | {(5, 1), (6, 1), (7, 1), (5, 3), (6, 3)}


def picture(shift=0.0):
    """96 flat cells; hue runs across, value and saturation run down."""
    rgb = np.zeros((H, W, 3), np.uint8)
    for r in range(H // CELL):
        for c in range(W // CELL):
            colour = colorsys.hsv_to_rgb((c / 12 + shift) % 1, 0.45 + 0.05 * r, 0.95 - 0.08 * r)
            colour = (0.97, 0.97, 0.97) if (c, r) in F_CELLS else colour
            rgb[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL] = np.rint(np.array(colour) * 255)
    (y, cb, cr), stands_for = to_ycc(rgb)
    return [p.astype(np.uint8) for p in (y, cb[::2, ::2], cr[::2, ::2])], stands_for


def orientation_boxes():
    """Exif orientation -> irot/imir boxes, taken from files libavif (inside Pillow) writes."""
    table = {}
    for n in range(1, 9):
        exif, buffer = Image.Exif(), io.BytesIO()
        exif[0x0112] = n
        Image.new("RGB", (64, 48)).save(buffer, "AVIF", exif=exif)
        found = find_boxes(buffer.getvalue(), ("irot", "imir"))
        table[n] = [make(found[k][0]) for k, make in (("irot", irot), ("imir", imir)) if k in found]
    return table


def tiles(heic, planes, props, hidden=True):
    return [heic.picture([planes[0][y:y + 64, x:x + 64], *(p[y // 2:y // 2 + 32, x // 2:x // 2 + 32] for p in planes[1:])],
                         "yuv420p", OUT, props, hidden=hidden, vui=FULL) for y in (0, 64) for x in (0, 64, 128)]


planes, rgb = picture()
profile = p3_profile()
mask = np.zeros((H, W), bool)
for y in range(0, H, CELL):
    for x in range(0, W, CELL):
        mask[y + MARGIN:y + CELL - MARGIN, x + MARGIN:x + CELL - MARGIN] = True
truth = {"rgb": rgb, "mask": mask, "profile": np.frombuffer(profile, np.uint8)}
boxes = orientation_boxes()
print("irot/imir per Exif orientation, from libavif:", {n: [(b[4:8].decode(), b[8]) for b in v] for n, v in boxes.items()})
truth["boxes"] = np.array([[next((b[8] for b in boxes[n] if b[4:8] == k), -1) for k in (b"irot", b"imir")] for n in range(1, 9)])


def simple(name, props=(), exif=None, vui=FULL, source=planes, pix_fmt="yuv420p", brand="heic"):
    h = Heic(brand)
    main = h.picture(source, pix_fmt, OUT, props, vui=vui)
    if exif:
        h.ref("cdsc", h.item("Exif", exif_orientation(exif), hidden=True), main)
    h.write(f"{OUT}/{name}.heic")


for n in range(1, 9):
    simple(f"orient-{n}", [icc(profile), *boxes[n]], exif=n)
simple("exif-only-6", [icc(profile)], exif=6)
simple("nclx-p3", [nclx(12, 13, 6, 1)], vui=FULL.replace("prim=1", "prim=12"))
off = bytearray(profile)
off[71] += 1                                                  # white point in the header, one step off D50
simple("odd-profile", [icc(bytes(off))])
simple("wrong-irot", [icc(profile), irot(1)], exif=6)          # orientation 6 needs irot 3
simple("no-profile", [])

# Limited range stated only inside the HEVC stream (no colr box).
y, cb, cr = (p.astype(float) for p in planes)
limited = [np.rint(16 + y * 219 / 255), np.rint(128 + (cb - 128) * 224 / 255), np.rint(128 + (cr - 128) * 224 / 255)]
simple("limited", source=[p.astype(np.uint8) for p in limited], vui=":range=limited:colorprim=1:transfer=13:colormatrix=6")
back = [(limited[0] - 16) * 255 / 219, *(128 + (p - 128) * 255 / 224 for p in limited[1:])]
truth["limited"] = to_rgb(back[0], *(p.repeat(2, 0).repeat(2, 1) for p in back[1:]))     # what the rounded planes stand for

# Ten bits: every level 0..1023, eight pixels each, neutral chroma.
ramp = np.repeat(np.arange(1024, dtype=np.uint16), 8).reshape(32, 256).repeat(2, 0)
neutral = np.full((32, 128), 512, np.uint16)
truth["ramp"] = ramp
simple("ten-bit", [icc(profile)], source=[ramp, neutral, neutral], pix_fmt="yuv420p10le", brand="heix")
simple("hdr-pq", [nclx(9, 16, 9, 1)], source=[ramp, neutral, neutral], pix_fmt="yuv420p10le", brand="heix",
       vui=":range=full:colorprim=9:transfer=16:colormatrix=9")

# Alpha ramps across, holding 0 and 255.
alpha = np.rint(np.linspace(0, 255, W))[None].repeat(H, 0).astype(np.uint8)
truth["alpha"] = alpha
for name, linked in (("alpha", True), ("alpha-unlinked", False)):
    h = Heic()
    main = h.picture(planes, "yuv420p", OUT, [nclx(1, 13, 6, 1)], vui=FULL)
    plane = h.picture([alpha], "gray", OUT, [aux("urn:mpeg:hevc:2015:auxid:1")], hidden=not linked, vui=":range=full")
    if linked:
        h.ref("auxl", plane, main)
    h.write(f"{OUT}/{name}.heic")

# Phone-like: grid of six tiles cropped to 180x120, turned by irot, with profile, Exif, thumbnail and depth.
h = Heic()
parts = tiles(h, planes, [icc(profile)])
grid = h.item("grid", bytes([0, 0, 1, 2]) + (180).to_bytes(2, "big") + (120).to_bytes(2, "big"),
              [icc(profile), ispe(180, 120), *boxes[6]], idat=True)
h.ref("dimg", grid, *parts)
h.primary = grid
small = h.picture([planes[0][::2, ::2], planes[1][::2, ::2], planes[2][::2, ::2]], "yuv420p", OUT, [icc(profile), *boxes[6]], vui=FULL)
h.ref("thmb", small, grid)
depth = np.rint(np.linspace(20, 235, 96)[None] * np.linspace(0.6, 1, 64)[:, None]).astype(np.uint8)
truth["depth"] = depth
d = h.picture([depth], "gray", OUT, [aux("urn:mpeg:hevc:2015:auxid:2"), *boxes[6]], vui=":range=full")
h.ref("auxl", d, grid)
h.ref("cdsc", h.item("Exif", exif_orientation(6), hidden=True), grid)
start = h.write(f"{OUT}/phone.heic")
data = bytearray(open(f"{OUT}/phone.heic", "rb").read())
first = len(h.items[0][1])
data[start + first // 2:start + first // 2 + 64] = b"\xa5" * 64      # damage inside the first tile
open(f"{OUT}/phone-damaged.heic", "wb").write(data)

# Three separate pictures; the second is the primary one.
h = Heic()
for i in range(3):
    p, truth[f"multi{i + 1}"] = picture(i / 3)
    h.picture(p, "yuv420p", OUT, [icc(profile)], vui=FULL)
h.primary = 2
h.write(f"{OUT}/multi.heic")

# PNG for heif-enc: noise with alpha, so any loss shows.
rng = np.random.default_rng(7)
rgba = np.dstack([rng.integers(0, 256, (H, W, 3), np.uint8), alpha])
truth["rgba"] = rgba
Image.fromarray(rgba).save(f"{OUT}/enc-source.png", icc_profile=profile)
np.savez(f"{OUT}/truth.npz", **truth)
