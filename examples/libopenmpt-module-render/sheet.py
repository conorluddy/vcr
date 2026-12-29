"""One picture per run: waveform per side with the expected starts, a spectrogram, and the first notes enlarged."""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

WIDTH, SIDE_HEIGHT, SPECTRUM_HEIGHT, MARGIN = 1500, 90, 170, 26
SPECTRUM_TOP_HZ = 1000


def draw_sheet(path: Path, views: dict) -> None:
    block = MARGIN * 3 + SIDE_HEIGHT * 4 + SPECTRUM_HEIGHT
    sheet = Image.new("RGB", (WIDTH, block * len(views)), "white")
    draw = ImageDraw.Draw(sheet)
    for index, (kind, view) in enumerate(views.items()):
        top = index * block
        length = len(view["samples"]) / view["rate"]
        draw.text((6, top + 6), f"{kind.upper()}: left (blue) over right (orange), {length:.2f} s; red marks = starts from the score", "black")
        draw_waves(draw, view, 0, length, top + MARGIN)
        top += MARGIN + SIDE_HEIGHT * 2
        draw.text((6, top + 6), f"Both sides, 0 to {SPECTRUM_TOP_HZ} Hz; red dashes = pitch from the score", "black")
        sheet.paste(spectrogram(view), (0, top + MARGIN))
        for note in view["expected"]:
            y = top + MARGIN + SPECTRUM_HEIGHT * (1 - note["hz"] / SPECTRUM_TOP_HZ)
            draw.line([(note["start"] / length * WIDTH, y - 5), (note["stop"] / length * WIDTH, y - 5)], "red")
        top += MARGIN + SPECTRUM_HEIGHT
        draw.text((6, top + 6), "First 2 s", "black")
        draw_waves(draw, view, 0, 2, top + MARGIN)
    sheet.save(path)


def draw_waves(draw: ImageDraw.ImageDraw, view: dict, start: float, stop: float, top: int) -> None:
    rate, peak = view["rate"], abs(view["samples"]).max()
    part = view["samples"][int(start * rate):int(stop * rate)]
    for side, colour in enumerate(("#2a6fb0", "#d9822b")):
        centre = top + SIDE_HEIGHT * side + SIDE_HEIGHT // 2
        for x, column in enumerate(np.array_split(part[:, side], WIDTH)):
            low, high = column.min() / peak, column.max() / peak
            draw.line([(x, centre - high * SIDE_HEIGHT * 0.46), (x, centre - low * SIDE_HEIGHT * 0.46)], colour)
    for note in view["expected"]:
        if start <= note["start"] < stop:
            x = (note["start"] - start) / (stop - start) * WIDTH
            draw.line([(x, top), (x, top + 8)], "red")


def spectrogram(view: dict) -> Image.Image:
    size, signal = 4096, view["samples"].sum(axis=1)
    padded = np.pad(signal, size // 2)
    centres = np.linspace(0, len(signal) - 1, WIDTH).astype(int)
    bins = int(SPECTRUM_TOP_HZ * size / view["rate"])
    power = np.array([np.abs(np.fft.rfft(padded[c:c + size] * np.hanning(size)))[:bins] for c in centres]).T
    level = np.clip(1 + 20 * np.log10(power / power.max() + 1e-9) / 60, 0, 1)
    return Image.fromarray((255 * (1 - level[::-1])).astype("uint8")).resize((WIDTH, SPECTRUM_HEIGHT)).convert("RGB")
