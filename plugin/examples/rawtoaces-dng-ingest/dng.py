"""Writes small uncompressed Bayer DNGs with known answers, and holds the colour maths of the README."""
import struct

import colour
import numpy as np

AP0 = colour.RGB_COLOURSPACES["ACES2065-1"]
TO_AP0 = np.asarray(AP0.matrix_XYZ_to_RGB)
ACES_WHITE = colour.xy_to_XYZ(AP0.whitepoint)

# Sensor 320x216: 16 masked columns, 8 masked rows, active area 304x208, default crop 288x192 (6x4 patches of 48).
W, H, LEFT, TOP, INSET, CELL, COLS, ROWS = 320, 216, 16, 8, 8, 48, 6, 4
BLACK, WHITE = 512, 16383
HEADROOM = 6.0  # a patch meant as ACES 1.0 sits at 1/6 of the sensor range
SURROUND = (0.05, 0.6, 0.6)  # raw fractions outside the default crop, so a wrong crop shows as cyan

# An invented camera: XYZ (Y = 1) to raw for illuminant A and for D65.
CM_A = np.array([[0.95, -0.35, -0.05], [-0.45, 1.30, 0.17], [-0.06, 0.20, 0.55]])
CM_D65 = np.array([[0.80, -0.20, -0.08], [-0.40, 1.20, 0.20], [-0.05, 0.15, 0.60]])
RATIONAL = 1_000_000


def rounded(m):  # what the file can hold
    return np.round(np.asarray(m) * RATIONAL) / RATIONAL


def scaled(cm, white):
    return rounded(cm / (cm @ white).max())


def adapt(xyz, white):
    return np.asarray(xyz) @ np.asarray(colour.adaptation.matrix_chromatic_adaptation_VonKries(white, ACES_WHITE, "Bradford")).T


def to_aces(xyz, white):
    return adapt(xyz, white) @ TO_AP0.T


def chart_xyz():
    """24 colours under the ACES white: 18 mixes of linear Rec.709 primaries, then 6 greys from 1 to 0.03."""
    rgb709 = colour.RGB_COLOURSPACES["ITU-R BT.709"]
    d65 = colour.xy_to_XYZ(rgb709.whitepoint)
    hues = [(1, 0, 0), (1, 1, 0), (0, 1, 0), (0, 1, 1), (0, 0, 1), (1, 0, 1)]
    mixes = [np.array(h) * top + low for top, low in ((0.6, 0.05), (0.15, 0.02), (0.3, 0.3)) for h in hues]
    return np.array([adapt(np.asarray(rgb709.matrix_RGB_to_XYZ) @ m, d65) for m in mixes]
                    + [ACES_WHITE * v for v in (1, 0.5, 0.25, 0.18, 0.09, 0.03)])


def raw_of(xyz, cm):
    return np.asarray(xyz) @ cm.T / HEADROOM


def picture(patches):
    """24 raw triples -> the upright 192x288x3 picture."""
    return np.asarray(patches, float).reshape(ROWS, COLS, 3).repeat(CELL, 0).repeat(CELL, 1)


# DNG Orientation -> how the stored picture is made from the upright one.
STORE = {1: lambda p: p, 2: lambda p: p[:, ::-1], 3: lambda p: p[::-1, ::-1], 4: lambda p: p[::-1],
         5: lambda p: p.swapaxes(0, 1), 6: lambda p: np.rot90(p, 1), 7: lambda p: np.rot90(p, 2).swapaxes(0, 1),
         8: lambda p: np.rot90(p, -1)}


def write(path, patches, neutral, matrices, *, orientation=1, tag=None, baseline=0.0, make="VCR", model="Test Chart"):
    """matrices: [(EXIF light source, 3x3)], one or two. tag overrides the orientation written in the file."""
    pic = STORE[orientation](picture(patches))
    h, w = pic.shape[0] + 2 * INSET, pic.shape[1] + 2 * INSET
    active = np.tile(np.array(SURROUND), (h, w, 1))
    active[INSET:-INSET, INSET:-INSET] = pic
    full = np.zeros((h + TOP, w + LEFT, 3))
    full[TOP:, LEFT:] = active
    yy, xx = np.mgrid[: full.shape[0], : full.shape[1]]
    channel = (yy % 2) + (xx % 2)  # RGGB
    mosaic = np.take_along_axis(full, channel[..., None], 2)[..., 0]
    codes = np.clip(np.round(BLACK + mosaic * (WHITE - BLACK)), 0, WHITE).astype("<u2").tobytes()

    H_, W_ = full.shape[:2]
    text = lambda s: (2, s.encode() + b"\0")
    short = lambda *v: (3, struct.pack(f"<{len(v)}H", *v))
    long = lambda *v: (4, struct.pack(f"<{len(v)}I", *v))
    byte = lambda *v: (1, bytes(v))
    rational = lambda v, signed: (10 if signed else 5, b"".join(
        struct.pack("<iI" if signed else "<II", round(float(x) * RATIONAL), RATIONAL) for x in np.ravel(v)))
    tags = {254: long(0), 256: long(W_), 257: long(H_), 258: short(16), 259: short(1), 262: short(32803),
            271: text(make), 272: text(model), 273: long(0), 274: short(tag or orientation), 277: short(1), 278: long(H_),
            279: long(len(codes)), 284: short(1), 33421: short(2, 2), 33422: byte(0, 1, 1, 2),
            50706: byte(1, 4, 0, 0), 50707: byte(1, 1, 0, 0), 50708: text(f"{make} {model}"), 50710: byte(0, 1, 2),
            50711: short(1), 50713: short(1, 1), 50714: long(BLACK), 50717: long(WHITE),
            50719: long(INSET, INSET), 50720: long(pic.shape[1], pic.shape[0]),
            50728: rational(neutral, False), 50730: rational([baseline], True),
            50829: long(TOP, LEFT, H_, W_)}
    for (light, cm), tag_m, tag_l in zip(matrices, (50721, 50722), (50778, 50779)):
        tags[tag_m], tags[tag_l] = rational(cm, True), short(light)
    size = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 10: 8}
    offset = 8 + 2 + 12 * len(tags) + 4
    extra = b""
    fields = {}
    for tag in sorted(tags):
        kind, data = tags[tag]
        if len(data) > 4:
            fields[tag] = (kind, len(data) // size[kind], struct.pack("<I", offset + len(extra)))
            extra += data + b"\0" * (len(data) % 2)
        else:
            fields[tag] = (kind, len(data) // size[kind], data.ljust(4, b"\0"))
    fields[273] = (4, 1, struct.pack("<I", offset + len(extra)))
    ifd = struct.pack("<H", len(fields)) + b"".join(
        struct.pack("<HHI", tag, k, n) + v for tag, (k, n, v) in fields.items()) + struct.pack("<I", 0)
    path.write_bytes(b"II*\0" + struct.pack("<I", 8) + ifd + extra + codes)
