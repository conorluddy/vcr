"""output/contact.png: waveform and spectrogram of nine takes, and the soundtrack placed two ways."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H, TOP, GAP = 600, 100, 22, 10


def wave_row(d, x, rate, left, y, span, marks):
    d.rectangle([left, y, left + W, y + H], fill="#161b22")
    for c in range(W):
        part = x[int(c * span * rate / W):int((c + 1) * span * rate / W)]
        if len(part):
            d.line([left + c, y + H / 2 * (1 - part.max()), left + c, y + H / 2 * (1 - part.min()) + 1], fill="#58a6ff")
    for seconds, colour in marks:
        at = left + int(seconds / span * W)
        d.rectangle([at, y, at + 1, y + H], fill=colour)


def spectrogram(x, rate, span):
    x = np.concatenate([np.zeros(512), x, np.zeros(int(span * rate) + 1024)])
    at = (np.arange(W) * span * rate / W).astype(int)
    p = np.abs(np.fft.rfft(x[at[:, None] + np.arange(1024)] * np.hanning(1024), axis=1))[:, :342] ** 2  # 0 to 16 kHz
    v = np.clip((10 * np.log10(p + 1e-9) + 30) / 75, 0, 1)[:, np.linspace(341, 0, H).astype(int)].T
    return Image.fromarray(np.dstack([255 * np.minimum(1, v * 1.6), 255 * v ** 2, 90 * np.sin(v * np.pi)]).astype("uint8"))


def draw(path, rows, cues, read):
    font = ImageFont.load_default(14)
    image = Image.new("RGB", (W * 2 + GAP * 3, (len(rows) + 2) * (H + TOP + GAP) + GAP), "#0d1117")
    d = ImageDraw.Draw(image)
    y = TOP + 4
    for name, file, m in rows:
        x, rate = read(file)
        span = max(0.1, m["seconds"] * 1.05)
        d.text((GAP, y - 19), f"{name}: {m['seconds']:.3f} s, {m['momentary']:.1f} LUFS max 400 ms, {m['tp']:.2f} dBTP, hit at {m['hit']:.0f} ms (red) | right: spectrogram, 0 to 16 kHz", fill="white", font=font)
        wave_row(d, x, rate, GAP, y, span, [(m["hit"] / 1000, "#ff5555")])
        image.paste(spectrogram(x, rate, span), (W + GAP * 2, y))
        y += H + TOP + GAP
    for title, file in (("file starts on the cues (green)", "output/sync-naive.wav"), ("hits on the cues (green)", "output/sync.wav")):
        x, rate = read(file)
        d.text((GAP, y - 19), f"soundtrack, {title}: " + ", ".join(f"{n} at {c:.1f} s" for n, c in cues), fill="white", font=font)
        wave_row(d, x, rate, GAP, y, 9, [(c, "#3fb950") for _, c in cues])
        y += H + TOP + GAP
    image.save(path)
