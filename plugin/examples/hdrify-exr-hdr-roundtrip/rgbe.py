"""Radiance RGBE written from the format's published formula: value = (m + 0.5) * 2^(e - 136)."""
import re
import numpy as np


def to_bytes(rgb):
    peak = rgb.max(-1)
    mant, exp = np.frexp(peak.astype(np.float64))
    scale = np.where(peak > 1e-32, mant * 256.0 / np.maximum(peak, 1e-32), 0.0)
    out = np.zeros(rgb.shape[:2] + (4,), np.uint8)
    out[..., :3] = np.floor(rgb * scale[..., None])
    out[..., 3] = np.where(peak > 1e-32, exp + 128, 0)
    return out


def header(h, w):
    return f"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {h} +X {w}\n".encode()


def encode_flat(rgb):
    return header(*rgb.shape[:2]) + to_bytes(rgb).tobytes()


def encode_rle(rgb):
    h, w = rgb.shape[:2]
    out = bytearray(header(h, w))
    for row in to_bytes(rgb):
        out += bytes([2, 2, w >> 8, w & 255])
        for c in range(4):
            line, i = row[:, c], 0
            while i < w:
                n = 1
                while i + n < w and n < 127 and line[i + n] == line[i]:
                    n += 1
                if n > 2:
                    out += bytes([128 + n, line[i]])
                else:
                    n = min(2, w - i)
                    out += bytes([n]) + line[i:i + n].tobytes()
                i += n
    return bytes(out)


def decode(data):
    """Returns (h, w, 3) float64. Scanlines starting 2, 2, <128 are run-length coded, as the format defines."""
    m = re.search(rb"\n\n-Y (\d+) \+X (\d+)\n", data)
    h, w = int(m[1]), int(m[2])
    p = m.end()
    px = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        if 8 <= w < 32768 and data[p] == 2 and data[p + 1] == 2 and data[p + 2] < 128:
            if data[p + 2] << 8 | data[p + 3] != w:
                raise ValueError(f"scanline {y}: run-length header has the wrong width")
            p += 4
            for c in range(4):
                x = 0
                while x < w:
                    n = data[p]
                    if n > 128:
                        px[y, x:x + n - 128, c] = data[p + 1]
                        x, p = x + n - 128, p + 2
                    else:
                        px[y, x:x + n, c] = np.frombuffer(data, np.uint8, n, p + 1)
                        x, p = x + n, p + 1 + n
        else:
            px[y] = np.frombuffer(data, np.uint8, 4 * w, p).reshape(w, 4)
            p += 4 * w
    scale = np.where(px[..., 3] > 0, 2.0 ** (px[..., 3].astype(int) - 136), 0.0)
    return (px[..., :3] + 0.5) * scale[..., None]
