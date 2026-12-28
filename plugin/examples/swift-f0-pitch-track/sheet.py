"""Contact sheet: true curve against tracked curve, with voicing and error, 6 s per row."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, ROW, LEFT, RIGHT = 1800, 250, 90, 20
INK, SOFT, TRUE, TRACK, BAD = "#20242a", "#d9dde2", "#9aa3ad", "#0b62c4", "#d1361f"


def draw(panels, path, sr, row_s=6.0):
    rows = [(name, truth, r, m, a) for name, truth, r, m in panels for a in np.arange(0, len(truth.f0) / sr - 1e-6, row_s)]
    img = Image.new("RGB", (W, 70 + ROW * len(rows)), "white")
    d = ImageDraw.Draw(img)
    big, small = ImageFont.load_default(20), ImageFont.load_default(14)
    d.text((LEFT, 12), "SwiftF0 against the pitch the audio was built from", INK, big)
    x = LEFT
    for colour, label in ((TRUE, "true pitch (thick)"), (TRACK, "tracked, voiced frame"), (BAD, "tracked, more than 50 cents off or voiced where the truth is silent"), (INK, "bars: true voicing over tracked voicing")):
        d.rectangle((x, 46, x + 14, 58), fill=colour)
        d.text((x + 20, 44), label, INK, small)
        x += 40 + d.textlength(label, small)
    for i, (name, truth, r, m, a) in enumerate(rows):
        top = 80 + i * ROW
        on = truth.f0[truth.f0 > 0]
        lo, hi = np.log2(on.min()) - 0.3, np.log2(on.max()) + 0.3
        px = lambda t: LEFT + (t - a) / row_s * (W - LEFT - RIGHT)
        py = lambda f: top + 185 - (np.log2(f) - lo) / (hi - lo) * 175
        for f in (110, 220, 440, 880):
            if lo < np.log2(f) < hi:
                d.line((LEFT, py(f), W - RIGHT, py(f)), fill=SOFT)
                d.text((LEFT - 62, py(f) - 8), f"{f} Hz", INK, small)
        d.text((8, top), name, INK, small)
        for s in range(int(a), int(a + row_s) + 1):
            d.line((px(s), top + 185, px(s), top + 191), fill=INK)
            d.text((px(s) - 8, top + 216), f"{s} s", INK, small)
        t = np.arange(a, min(a + row_s, len(truth.f0) / sr), 0.002)
        f = truth.at(t)
        for t0, t1, f0, f1 in zip(t, t[1:], f, f[1:]):
            if f0 > 0 and f1 > 0:
                d.line((px(t0), py(f0), px(t1), py(f1)), fill=TRUE, width=8)
            if f0 > 0:
                d.rectangle((px(t0), top + 194, px(t1), top + 201), fill=INK)
        for ts, p, c in zip(r.timestamps, r.pitch_hz, r.confidence):
            if a <= ts < a + row_s and c >= 0.5:
                true = truth.at([ts])[0]
                bad = true == 0 or abs(1200 * np.log2(p / true)) > 50
                y = float(np.clip(py(p), top, top + 185))
                d.ellipse((px(ts) - 2, y - 2, px(ts) + 2, y + 2), fill=BAD if bad else TRACK)
                d.rectangle((px(ts - 0.008), top + 204, px(ts + 0.008), top + 211), fill=TRACK)
    img.save(path)
