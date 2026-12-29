"""output/contact.png: waveforms with the stated sync point and the measured moment, then the beat sheet placed two ways."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H, TOP, GAP = 760, 110, 24, 12


def row(d, left, y, width, low, high, seconds, marks):
    d.rectangle([left, y, left + width, y + H], fill="#161b22")
    at = np.linspace(0, len(high), width + 1).astype(int)
    for c in range(width):
        if at[c + 1] > at[c]:
            d.line([left + c, y + H / 2 * (1 - high[at[c] : at[c + 1]].max()), left + c, y + H / 2 * (1 - low[at[c] : at[c + 1]].min()) + 1], fill="#58a6ff")
    for t, colour, top in marks:
        x = left + t / seconds * width
        d.rectangle([x, y + (0 if top else H / 2), x + 1, y + (H if top is None else H / 2 if top else H)], fill=colour)


def draw(path, sounds, mixes):
    font = ImageFont.load_default(14)
    lines = (len(sounds) + 1) // 2
    image = Image.new("RGB", (W * 2 + GAP * 3, (lines + len(mixes)) * (H + TOP + GAP) + GAP), "#0d1117")
    d = ImageDraw.Draw(image)
    for i, (s, m, x) in enumerate(sounds):
        left, y = GAP + (i % 2) * (W + GAP), GAP + TOP + (i // 2) * (H + TOP + GAP)
        scale, sync = np.abs(x).max(), s["sync"]["at"]
        d.text((left, y - 20), f"{s['id']}: {m['seconds']:.2f} s; stated sync {1000 * sync:.0f} ms (green), measured {m['kind']} moment {1000 * sync + m['sync error']:.0f} ms (red)", fill="white", font=font)
        row(d, left, y, W, x.min(axis=0) / scale, x.max(axis=0) / scale, m["seconds"], [(sync, "#3fb950", True), (sync + m["sync error"] / 1000, "#ff5555", False)])
    y = GAP + TOP + lines * (H + TOP + GAP)
    for title, energy, cues in mixes:
        level = np.sqrt(energy)
        level = level / level.max()
        d.text((GAP, y - 20), f"{title} (green): " + ", ".join(f"{n} {b:g} s" for n, b in cues), fill="white", font=font)
        row(d, GAP, y, W * 2 + GAP, -level, level, len(energy) / 48000, [(b, "#3fb950", None) for _, b in cues])
        y += H + TOP + GAP
    image.save(path)
