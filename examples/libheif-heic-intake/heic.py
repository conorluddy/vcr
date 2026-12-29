"""Small HEIC writer and reader, independent of libheif. Pictures are HEVC from FFmpeg's libx265, lossless."""
import struct
import subprocess

import numpy as np


def run(cmd, data=None):
    return subprocess.run(cmd, input=data, capture_output=True, check=True, timeout=60).stdout


CACHE = {}


def hevc(planes, pix_fmt, vui, work):
    """Encode planes (list of 2D arrays) losslessly; confirm with FFmpeg's own decoder. Returns the NAL units."""
    h, w = planes[0].shape
    raw = b"".join(p.astype("<u2" if "10" in pix_fmt else "u1").tobytes() for p in planes)
    key = (raw, pix_fmt, vui, planes[0].shape)
    if key in CACHE:
        return CACHE[key]
    path = f"{work}/tmp.hevc"
    size = f"{w}x{h}"
    run(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", pix_fmt, "-s", size, "-i", "-",
         "-frames:v", "1", "-c:v", "libx265", "-x265-params",
         f"lossless=1:keyint=1:ctu=32:info=0:log-level=none:pools=1:frame-threads=1{vui}", "-f", "hevc", path], raw)
    back = run(["ffmpeg", "-loglevel", "error", "-i", path, "-f", "rawvideo", "-"])
    if back != raw:
        raise SystemExit("FFmpeg did not return the input planes")
    stream = open(path, "rb").read().replace(b"\0\0\0\1", b"\0\0\1")
    CACHE[key] = [n for n in stream.split(b"\0\0\1") if n]
    return CACHE[key]


def box(kind, *parts, full=None):
    body = b"".join(parts)
    if full is not None:
        body = struct.pack(">I", full) + body
    return struct.pack(">I", 8 + len(body)) + kind.encode() + body


def hvcc(nals, chroma, depth):
    sets = {t: [n for n in nals if (n[0] >> 1) & 63 == t] for t in (32, 33, 34)}
    sps = sets[33][0].replace(b"\0\0\3", b"\0\0")
    out = b"\1" + sps[3:15] + struct.pack(">HBBBBHBB", 0xF000, 0xFC, 0xFC | chroma, 0xF8 | depth - 8, 0xF8 | depth - 8, 0, 0x0F, 3)
    for t, units in sets.items():
        out += struct.pack(">BH", 0x80 | t, len(units)) + b"".join(struct.pack(">H", len(n)) + n for n in units)
    return box("hvcC", out)


def ispe(w, h):
    return box("ispe", struct.pack(">II", w, h), full=0)


def irot(turns):
    return box("irot", bytes([turns]))


def imir(axis):
    return box("imir", bytes([axis]))


def nclx(primaries, transfer, matrix, full):
    return box("colr", b"nclx", struct.pack(">HHHB", primaries, transfer, matrix, full << 7))


def icc(profile):
    return box("colr", b"prof", profile)


def aux(urn):
    return box("auxC", urn.encode() + b"\0", full=0)


class Heic:
    """Collects items, then writes ftyp, meta and mdat."""

    def __init__(self, brand="heic"):
        self.brand, self.items, self.refs, self.primary = brand, [], [], 1

    def item(self, kind, data, props=(), hidden=False, idat=False):
        self.items.append((kind, data, list(props), hidden, idat))
        return len(self.items)

    def picture(self, planes, pix_fmt, work, props=(), hidden=False, vui=""):
        nals = hevc(planes, pix_fmt, vui, work)
        h, w = planes[0].shape
        slices = b"".join(struct.pack(">I", len(n)) + n for n in nals if (n[0] >> 1) & 63 < 32)
        chroma = {"gray": 0, "yuv4": 1}[pix_fmt[:4]] if pix_fmt[:7] != "yuv444p" else 3
        config = hvcc(nals, chroma, 10 if "10" in pix_fmt else 8)
        return self.item("hvc1", slices, [config, ispe(w, h), *props], hidden)

    def ref(self, kind, source, *targets):
        self.refs.append((kind, source, targets))

    def write(self, path):
        ipco, ipma, infe = [], b"", b""
        for number, (kind, _, props, hidden, _) in enumerate(self.items, 1):
            links = b""
            for p in props:
                if p not in ipco:
                    ipco.append(p)
                links += bytes([ipco.index(p) + 1 | (0x80 if p[4:8] in (b"hvcC", b"irot", b"imir") else 0)])
            if props:
                ipma += struct.pack(">HB", number, len(props)) + links
            infe += box("infe", struct.pack(">HH", number, 0) + kind.encode() + b"\0", full=0x02000000 | hidden)
        with_props = sum(1 for i in self.items if i[2])
        refs = b"".join(box(k, struct.pack(f">HH{len(t)}H", s, len(t), *t)) for k, s, t in self.refs)
        idat = b"".join(i[1] for i in self.items if i[4])

        def meta(start):
            iloc, at, inside = b"", start, 0
            for number, (_, data, _, _, in_idat) in enumerate(self.items, 1):
                iloc += struct.pack(">HHHHII", number, int(in_idat), 0, 1, inside if in_idat else at, len(data))
                inside, at = (inside + len(data), at) if in_idat else (inside, at + len(data))
            return box("meta", box("hdlr", b"\0\0\0\0pict" + bytes(13), full=0), box("pitm", struct.pack(">H", self.primary), full=0),
                       box("iloc", struct.pack(">BBH", 0x44, 0, len(self.items)), iloc, full=0x01000000),
                       box("iinf", struct.pack(">H", len(self.items)), infe, full=0),
                       box("iref", refs, full=0) if refs else b"",
                       box("iprp", box("ipco", *ipco), box("ipma", struct.pack(">I", with_props), ipma, full=0)),
                       box("idat", idat) if idat else b"", full=0)

        ftyp = box("ftyp", self.brand.encode(), bytes(4), b"mif1", self.brand.encode())
        start = len(ftyp) + len(meta(0)) + 8
        data = b"".join(i[1] for i in self.items if not i[4])
        with open(path, "wb") as f:
            f.write(ftyp + meta(start) + box("mdat", data))
        return start


def find_boxes(data, kinds, containers=("meta", "iprp", "ipco")):
    """Return {kind: payload} for boxes at any depth inside the given containers."""
    found, at = {}, 0
    while at + 8 <= len(data):
        size, kind = struct.unpack(">I4s", data[at:at + 8])
        kind = kind.decode("latin1")
        if size < 8:
            break
        body = data[at + 8:at + size]
        if kind in kinds:
            found[kind] = body
        if kind in containers:
            found.update(find_boxes(body[4:] if kind == "meta" else body, kinds, containers))
        at += size
    return found


def exif_orientation(value):
    tiff = b"MM\0\x2a\0\0\0\x08\0\1" + struct.pack(">HHIHH", 0x0112, 3, 1, value, 0) + bytes(4)
    return struct.pack(">I", 6) + b"Exif\0\0" + tiff


# --- colour ---------------------------------------------------------------------------------------------------------

D65, D50 = np.array([0.3127, 0.3290]), np.array([0.9642, 1.0, 0.8249])
PRIMARIES = {"p3": [(0.680, 0.320), (0.265, 0.690), (0.150, 0.060)], "srgb": [(0.64, 0.33), (0.30, 0.60), (0.15, 0.06)]}


def xyz(xy):
    return np.array([xy[0] / xy[1], 1, (1 - xy[0] - xy[1]) / xy[1]])


def rgb_to_xyz(name):
    m = np.array([xyz(p) for p in PRIMARIES[name]]).T
    return m * np.linalg.solve(m, xyz(D65))


def p3_to_srgb(rgb8):
    v = np.asarray(rgb8) / 255
    linear = np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
    out = np.clip(linear @ (np.linalg.inv(rgb_to_xyz("srgb")) @ rgb_to_xyz("p3")).T, 0, 1)
    return np.where(out <= 0.0031308, out * 12.92, 1.055 * out ** (1 / 2.4) - 0.055) * 255


def p3_profile():
    """Minimal ICC v4 matrix profile for Display P3 with the sRGB curve."""
    bradford = np.array([[0.8951, 0.2664, -0.1614], [-0.7502, 1.7135, 0.0367], [0.0389, -0.0685, 1.0296]])
    scale = np.diag((bradford @ D50) / (bradford @ xyz(D65)))
    colorants = np.linalg.inv(bradford) @ scale @ bradford @ rgb_to_xyz("p3")
    s15 = lambda values: struct.pack(f">{len(values)}i", *[round(float(v) * 65536) for v in values])
    text = lambda t: b"mluc" + struct.pack(">IIIHHII", 0, 1, 12, 0x656E, 0x5553, 2 * len(t), 28) + t.encode("utf-16-be")
    curve = b"para" + bytes(4) + struct.pack(">HH", 3, 0) + s15([2.4, 1 / 1.055, 0.055 / 1.055, 1 / 12.92, 0.04045])
    tags = [(b"desc", text("Fixture Display P3")), (b"cprt", text("No rights reserved")), (b"wtpt", b"XYZ " + bytes(4) + s15(D50))]
    tags += [(k, b"XYZ " + bytes(4) + s15(colorants[:, i])) for i, k in enumerate((b"rXYZ", b"gXYZ", b"bXYZ"))]
    tags += [(k, curve) for k in (b"rTRC", b"gTRC", b"bTRC")]
    table, body, at = b"", b"", 128 + 4 + 12 * len(tags)
    for key, value in tags:
        value += bytes(-len(value) % 4)
        table += key + struct.pack(">II", at + len(body), len(value))
        body += value
    total = at + len(body)
    header = struct.pack(">I4sI4s4s4s", total, bytes(4), 0x04300000, b"mntr", b"RGB ", b"XYZ ") + struct.pack(">6H", 2026, 1, 1, 0, 0, 0)
    header += b"acsp" + bytes(28) + s15(D50)
    return header + bytes(128 - len(header)) + struct.pack(">I", len(tags)) + table + body


def to_rgb(y, cb, cr):
    """BT.601 full range."""
    green = y - (0.114 * 1.772 * (cb - 128) + 0.299 * 1.402 * (cr - 128)) / 0.587
    return np.clip(np.stack([y + 1.402 * (cr - 128), green, y + 1.772 * (cb - 128)], -1), 0, 255)


def to_ycc(rgb):
    """BT.601 full range, rounded; returns the three planes and the RGB those rounded planes stand for."""
    r, g, b = (rgb[..., i].astype(float) for i in range(3))
    y = np.rint(0.299 * r + 0.587 * g + 0.114 * b)
    cb, cr = np.rint(128 + (b - y) / 1.772), np.rint(128 + (r - y) / 1.402)
    return (y, cb, cr), to_rgb(y, cb, cr)
