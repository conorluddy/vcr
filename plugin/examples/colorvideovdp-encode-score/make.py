"""Writes the master clips and every damaged copy. Usage: make.py <output directory>"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT = Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
W, H, N, FPS = 320, 180, 12, 24
PATCH = (slice(24, 88), slice(236, 300))  # y, x
KR_KB = {"bt709": (0.2126, 0.0722), "smpte170m": (0.299, 0.114), "bt2020nc": (0.2627, 0.0593)}


def scene(t):
    """Display-encoded RGB in 0 to 1: sky ramp, moving texture, title, coloured blocks."""
    y, x = np.mgrid[0:H, 0:W].astype(float)
    ramp = 0.30 + 0.22 * y / H
    img = np.stack([ramp * 0.80, ramp * 0.95, ramp * 1.15], 2)
    ground = y > 120
    tex = 0.38 + 0.10 * np.sin((x + 2 * t) * 0.9) * np.sin(y * 0.7) + 0.08 * np.sin((x + 2 * t) * 0.21 + y * 0.13)
    img[ground] = (tex[..., None] * np.array([1.0, 0.85, 0.6]))[ground]
    pic = Image.fromarray(np.uint8(img * 255 + 0.5))
    d = ImageDraw.Draw(pic)
    d.text((14, 12), "Encode test", font=ImageFont.load_default(26), fill=(240, 240, 235))
    d.rectangle((24 + 2 * t, 62, 64 + 2 * t, 102), fill=(200, 40, 40))
    d.ellipse((120, 60 + t, 164, 104 + t), fill=(40, 160, 90))
    d.rectangle((184, 128, 224, 168), fill=(60, 80, 200))
    return np.where(np.asarray(pic) == np.uint8(img * 255 + 0.5), img, np.asarray(pic) / 255)


def planes(rgb, matrix="bt709", bits=8, full=False):
    """RGB in 0 to 1 to 4:2:0 planes, straight from the definition of the matrix."""
    kr, kb = KR_KB[matrix]
    y = rgb @ [kr, 1 - kr - kb, kb]
    u, v = (rgb[..., 2] - y) / (2 * (1 - kb)), (rgb[..., 0] - y) / (2 * (1 - kr))
    k = 2 ** (bits - 8)
    ys, yo, cs = (2**bits - 1, 0, 2**bits - 1) if full else (219 * k, 16 * k, 224 * k)
    half = lambda c: c.reshape(H // 2, 2, W // 2, 2).mean((1, 3))
    return [np.rint(p).astype(int) for p in (y * ys + yo, half(u) * cs + 128 * k, half(v) * cs + 128 * k)]


def write(name, frames, bits=8, matrix="bt709", trc="bt709", prim="bt709", rng="tv", fps=FPS):
    dtype = np.uint8 if bits == 8 else "<u2"
    raw = b"".join(np.clip(p, 0, 2**bits - 1).astype(dtype).tobytes() for f in frames for p in f)
    h, w = frames[0][0].shape
    fmt = "yuv420p" if bits == 8 else "yuv420p10le"
    tags = ["-color_range", rng, "-colorspace", matrix, "-color_trc", trc, "-color_primaries", prim]
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", fmt, "-s", f"{w}x{h}", "-r", str(fps), *tags, "-i", "-",
                    "-c:v", "ffv1", *tags, str(OUT / f"{name}.mkv")], input=raw, check=True)


def encode(src, name, *args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(OUT / f"{src}.mkv"), *args, str(OUT / name)], check=True)


def edit(frames, f):
    """f(planes, t) changes a copy of each frame."""
    out = [[p.copy() for p in fr] for fr in frames]
    for t, fr in enumerate(out):
        f(fr, t)
    return out


rgb = [scene(t) for t in range(N)]
ref = [planes(f) for f in rgb]
write("ref", ref)
for crf in (8, 18, 28, 38, 48):
    encode("ref", f"crf{crf}.mp4", "-c:v", "libx264", "-crf", str(crf), "-threads", "1", "-x264-params", "threads=1:lookahead_threads=1:sliced_threads=0")

noise = np.random.default_rng(7).standard_normal((N, H, W))


def add_noise(s):
    def f(fr, t):
        fr[0] += np.rint(noise[t] * s).astype(int)
    return f


def add_u(k):
    def f(fr, t):
        fr[1] += k
    return f


def band(step):
    def f(fr, t):
        sky = np.zeros((H, W), bool)
        sky[:120] = True
        flat = planes(scene_sky)[0]
        sky &= np.abs(fr[0] - flat) <= 1  # only the ramp, not the title or the shapes
        fr[0][sky] = (fr[0][sky] // step) * step + step // 2
    return f


def flicker(a):
    def f(fr, t):
        fr[0][PATCH] += a if t % 2 else -a
    return f


def static(a):
    def f(fr, t):
        fr[0][PATCH] += a
    return f


yy = np.mgrid[0:H, 0:W][0]
ramp = 0.30 + 0.22 * yy / H
scene_sky = np.stack([ramp * 0.80, ramp * 0.95, ramp * 1.15], 2)
for s in (2, 4, 8):
    write(f"noise{s}", edit(ref, add_noise(s)))
    write(f"flicker{s}", edit(ref, flicker(s)))
for k in (4, 8, 16):
    write(f"chroma{k}", edit(ref, add_u(k)))
    write(f"band{k}", edit(ref, band(k)))
write("static8", edit(ref, static(8)))

# Traps
write("tag601", ref, matrix="smpte170m")
write("true601", [planes(f, "smpte170m") for f in rgb], matrix="smpte170m")
write("ref10", [planes(f, bits=10) for f in rgb], bits=10)
write("full10", [planes(f, bits=10, full=True) for f in rgb], bits=10, rng="pc")
encode("ref", "full8.mp4", "-vf", "scale=out_range=full", "-pix_fmt", "yuvj420p", "-c:v", "libx264", "-crf", "8")
write("half", ref[: N // 2])
write("late", ref[1:] + ref[-1:])
write("fps30", ref, fps=30)
write("smaller", [[p[: p.shape[0] // 2, : p.shape[1] // 2] for p in f] for f in ref])

# HDR: absolute light in BT.2020, PQ (SMPTE ST 2084 constants, written as the standard's fractions)
M1, M2, C1, C2, C3 = 2610 / 16384, 2523 / 4096 * 128, 3424 / 4096, 2413 / 4096 * 32, 2392 / 4096 * 32


def pq(nits):
    p = (np.clip(nits, 0, 10000) / 10000) ** M1
    return ((C1 + C2 * p) / (1 + C3 * p)) ** M2


def light(t, hot=3000):
    y, x = np.mgrid[0:H, 0:W].astype(float)
    img = scene(t) ** 2.2 * 200
    img[(x - 90) ** 2 + (y - 40) ** 2 < 14**2] = 1000
    img[(x - 268) ** 2 + (y - 50) ** 2 < 14**2] = hot
    return img


HDR = {"bits": 10, "matrix": "bt2020nc", "trc": "smpte2084", "prim": "bt2020"}
hdr = lambda f: [planes(pq(f(t)), "bt2020nc", 10) for t in range(N)]
write("hdr", hdr(light), **HDR)
write("hdrclip203", hdr(lambda t: np.minimum(light(t), 203)), **HDR)
write("hdrhot1600", hdr(lambda t: light(t, 1600)), **HDR)
for crf in (20, 32, 44):
    encode("hdr", f"hdrcrf{crf}.mp4", "-c:v", "libx265", "-crf", str(crf), "-x265-params", "log-level=error:pools=1:frame-threads=1",
           "-color_range", "tv", "-colorspace", "bt2020nc", "-color_trc", "smpte2084", "-color_primaries", "bt2020")
