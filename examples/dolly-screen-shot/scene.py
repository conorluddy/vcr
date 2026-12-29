"""Inputs, stage files and the reference camera. Nothing here reads Dolly's code or output."""
import json
import math
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFont, PngImagePlugin

FPS = 30
SHOT = (640, 360)
SCREEN = (1280, 800)
PLANE_W = 1.6
FOCAL_MM = 50.0
GATE_MM = 24.0
RECORDING_START = 1.0
RECORDING_FRAMES = 24
PATCHES = [(255, 0, 0), (0, 255, 0), (0, 0, 255), (18, 140, 126), (128, 128, 128), (240, 180, 60), (16, 16, 20)]
CELLS = 6


def patch_uv(i):
    return (0.12 + i * 0.125, 0.80)


def cell_uv(i):
    return (0.15 + i * 0.14, 0.22)


def draw_screen(number=None):
    """A UI with a white border; `number` adds the recording's binary frame counter."""
    w, h = SCREEN
    im = Image.new("RGB", SCREEN, (255, 255, 255))
    d = ImageDraw.Draw(im)
    d.rectangle((40, 40, w - 41, h - 41), fill=(28, 32, 44))
    for x in range(80, w - 40, 80):
        d.line((x, 40, x, h - 41), fill=(48, 54, 70), width=2)
    for y in range(80, h - 40, 80):
        d.line((40, y, w - 41, y), fill=(48, 54, 70), width=2)
    if number is None:
        d.text((100, 110), "Quarterly report", font=ImageFont.load_default(96), fill=(245, 245, 250))
        d.text((100, 260), "Revenue 128,400   Orders 3,912", font=ImageFont.load_default(44), fill=(170, 200, 255))
        for i in range(12):
            d.rectangle((100 + i * 88, 520 - 14 * (i % 5) - 60, 160 + i * 88, 540), fill=(90, 150, 240))
    else:
        for i in range(CELLS):
            cx, cy = cell_uv(i)[0] * w, cell_uv(i)[1] * h
            on = number >> i & 1
            d.rectangle((cx - 70, cy - 70, cx + 70, cy + 70), fill=(255,) * 3 if on else (0,) * 3)
        d.text((100, 380), f"Recording {number:02d}", font=ImageFont.load_default(96), fill=(245, 245, 250))
    for i, colour in enumerate(PATCHES):
        cx, cy = patch_uv(i)[0] * w, patch_uv(i)[1] * h
        d.rectangle((cx - 60, cy - 60, cx + 60, cy + 60), fill=colour)
    return im


def write_recording(path, fps, tagged=True):
    raw = b"".join(draw_screen(n).resize((640, 400), Image.BOX).tobytes() for n in range(RECORDING_FRAMES))
    tags = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"]
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "640x400", "-r", str(fps), "-i", "-",
         "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" + ("" if tagged else ",setparams=colorspace=unknown"),
         "-c:v", "libx264", "-crf", "6", *(tags if tagged else []), str(path)],
        input=raw, check=True)


# ---------------------------------------------------------------- stage files
KEYS = [  # time, easing into this key, bezier, position, target, roll
    (0.0, "linear", None, (-0.50, 0.30, 4.6), (0.05, 0.02, 0.0), -4.0),
    (0.4, "linear", None, (0.10, 0.10, 3.9), (0.00, 0.00, 0.0), 0.0),
    (0.8, "cubic_out", None, (1.10, -0.35, 4.1), (-0.05, 0.05, 0.0), 6.0),
    (1.2, "ease_in_out", None, (-0.90, 0.60, 4.2), (0.05, -0.05, 0.0), -7.0),
    (1.6, "expo_out", None, (0.70, 0.80, 4.4), (0.00, 0.00, 0.0), 3.0),
    (1.9, "ease_in_out", (0.2, 0.9, 0.3, 1.0), (0.00, 0.00, 3.7), (0.00, 0.00, 0.0), 0.0),
]
CLEAN = {
    "surface": {"virtual_resolution": [1280, 800], "subpixel_layout": "none", "subpixel_strength": 0, "glass_reflectivity": 0,
                "light_pool_intensity": 0},
    "film": {"bloom_intensity": 0, "exposure_ev": 0, "highlight_shoulder": 1.0, "vignette": 0, "grain_amount": 0,
             "chromatic_aberration": 0, "axial_ca": 0},
    "lens": {"focal_length_mm": FOCAL_MM, "aperture_fstop": 22, "focus_distance_m": 4.0, "max_coc_px": 0},
}


def keyframe(i, t, easing, bezier, pos, target, roll):
    key = {"id": f"k{i}", "t_sec": t, "easing": easing, "camera": {"position": list(pos), "target": list(target), "roll_deg": roll}}
    return key | ({"bezier": list(bezier)} if bezier else {})


def stage(states, keys, duration=2.0, look=CLEAN, background="void"):
    return {
        "schema_version": "0.2",
        "meta": {"name": "shot", "fps": FPS, "duration_sec": duration, "resolution": list(SHOT), "seed": 7},
        "stage": {"background_mode": background, "background_color": [0, 0, 0], "plane_width_m": PLANE_W, "corner_radius_px": 0, "bezel_mm": 0},
        **json.loads(json.dumps(look)),
        "states": [{"id": f"s{i}", "t_sec": t, "source": src, "transition": {"type": "cut", "duration_sec": 0}} for i, (t, src) in enumerate(states)],
        "keyframes": [keyframe(i, *k) for i, k in enumerate(keys)],
    }


def flat_key(distance, t=0.0):
    return (t, "linear", None, (0.0, 0.0, distance), (0.0, 0.0, 0.0), 0.0)


# ---------------------------------------------------------------- reference camera
def bezier_ease(x1, y1, x2, y2, x):
    lo, hi = 0.0, 1.0
    for _ in range(60):
        s = (lo + hi) / 2
        lo, hi = (s, hi) if 3 * (1 - s) ** 2 * s * x1 + 3 * (1 - s) * s * s * x2 + s**3 < x else (lo, s)
    return 3 * (1 - s) ** 2 * s * y1 + 3 * (1 - s) * s * s * y2 + s**3


EASE = {
    "linear": lambda x: x,
    "cubic_out": lambda x: 1 - (1 - x) ** 3,
    "ease_in_out": lambda x: 4 * x**3 if x < 0.5 else 1 - (2 - 2 * x) ** 3 / 2,
    "expo_out": lambda x: 1.0 if x >= 1 else 1 - 2 ** (-10 * x),
}


def pose(keys, t, owner="arriving"):
    """Camera at time t. `owner` says whether the arriving or the departing key's easing shapes a segment."""
    if t >= keys[-1][0]:
        a = b = keys[-1]
        w = 0.0
    else:
        n = max(i for i, k in enumerate(keys) if k[0] <= t + 1e-9)
        a, b = keys[n], keys[n + 1]
        x = min(1.0, max(0.0, (t - a[0]) / (b[0] - a[0])))
        ruler = b if owner == "arriving" else a
        w = bezier_ease(*ruler[2], x) if ruler[2] else EASE[ruler[1]](x)
    mix = lambda p, q: np.asarray(p, float) * (1 - w) + np.asarray(q, float) * w
    return mix(a[3], b[3]), mix(a[4], b[4]), float(mix(a[5], b[5]))


def project(points_uv, camera, size, focal=FOCAL_MM):
    """Screen uv (0,0 top left) to picture pixels (pixel centres at .5) through a pinhole with a 24 mm high gate."""
    eye, target, roll = camera
    w, h = size
    uv = np.asarray(points_uv, float)
    plane_h = PLANE_W * SCREEN[1] / SCREEN[0]
    world = np.stack([(uv[:, 0] - 0.5) * PLANE_W, (0.5 - uv[:, 1]) * plane_h, 0 * uv[:, 0]], 1)
    z = (target - eye) / np.linalg.norm(target - eye)
    x = np.cross(z, (0.0, 1.0, 0.0))
    x /= np.linalg.norm(x)
    y = np.cross(x, z)
    rel = world - eye
    cx, cy, cz = rel @ x, rel @ y, rel @ z
    # Positive roll turns the camera anticlockwise, so the picture turns clockwise.
    a = math.radians(roll)
    rx, ry = cx * math.cos(a) + cy * math.sin(a), cy * math.cos(a) - cx * math.sin(a)
    scale = focal / GATE_MM * h
    return np.stack([w / 2 + scale * rx / cz, h / 2 - scale * ry / cz], 1)


CORNERS = [(0, 0), (1, 0), (1, 1), (0, 1)]


# ---------------------------------------------------------------- odd inputs for the probes
def write_inputs(frames):
    frames.mkdir(parents=True)
    screen = draw_screen()
    screen.save(frames / "screen.png")
    screen.resize((1280, 720)).save(frames / "wide.png")
    screen.save(frames / "screen.jpg")
    clear = screen.convert("RGBA")
    clear.putalpha(Image.new("L", SCREEN, 0))
    clear.save(frames / "clear.png")
    for value in (45455, 100000):
        gamma = PngImagePlugin.PngInfo()
        gamma.add(b"gAMA", value.to_bytes(4, "big"))
        screen.save(frames / f"gama-{value}.png", pnginfo=gamma)
    screen.save(frames / "wide-gamut.png", icc_profile=wide_gamut_profile())
    Image.new("RGB", SCREEN, (128, 128, 128)).save(frames / "grey.png")
    write_recording(frames / "rec.mp4", 30)
    write_recording(frames / "rec24.mp4", 24)
    write_recording(frames / "untagged.mp4", 30, tagged=False)


def wide_gamut_profile():
    """A minimal matrix ICC profile with Display P3 primaries (D50-adapted, typed from memory) and gamma 2.2."""
    s15 = lambda v: int(round(v * 65536)).to_bytes(4, "big", signed=True)
    xyz = lambda *v: b"XYZ \0\0\0\0" + b"".join(map(s15, v))
    text = b"desc\0\0\0\0" + (3).to_bytes(4, "big") + b"P3\0" + b"\0" * 81
    curve = b"curv\0\0\0\0" + (1).to_bytes(4, "big") + int(2.2 * 256).to_bytes(2, "big") + b"\0\0"
    tags = {b"desc": text, b"cprt": b"text\0\0\0\0none\0\0\0\0", b"wtpt": xyz(0.9642, 1.0, 0.8249), b"rXYZ": xyz(0.5151, 0.2412, -0.0011),
            b"gXYZ": xyz(0.2920, 0.6922, 0.0419), b"bXYZ": xyz(0.1571, 0.0666, 0.7841), b"rTRC": curve, b"gTRC": curve, b"bTRC": curve}
    table, body, offset = b"", b"", 132 + 12 * len(tags)
    for name, data in tags.items():
        data += b"\0" * (-len(data) % 4)
        table += name + (offset + len(body)).to_bytes(4, "big") + len(data).to_bytes(4, "big")
        body += data
    size = offset + len(body)
    head = size.to_bytes(4, "big") + b"\0\0\0\0" + bytes([2, 0x40, 0, 0]) + b"mntrRGB XYZ " + b"\0" * 12 + b"acsp"
    head = (head + b"\0" * 28 + s15(0.9642) + s15(1.0) + s15(0.8249)).ljust(128, b"\0")
    return head + len(tags).to_bytes(4, "big") + table + body
