"""Contact sheet: waveform with the true, detected and energy-gate spans for each condition."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from judge import best_gate, gate

RATE, WIDTH, LEFT, ROW = 16000, 1800, 250, 104
INK, WAVE, TRUE, FOUND, GATE = "#222222", "#9aa3ad", "#2e7d32", "#1565c0", "#e08a00"


def main(out):
    audio, truth = np.load(out / "audio.npz"), json.loads((out / "truth.json").read_text())
    got = json.loads((out / "spans.json").read_text())
    jfk = np.fromfile(out / "jfk.f32", np.float32)
    int16 = [[round(a), round(b)] for a, b in got["awkward_spans"]["int16"]]
    rows = [(label, audio[n], truth.get(n), got["jit"][n]) for label, n in (
        ("digital silence", "silence"), ("pink noise, 20 dB down", "pink20"), ("pink noise, 10 dB down", "pink10"),
        ("pink noise, as loud", "pink0"), ("music bed, 20 dB down", "music20"), ("music bed, 10 dB down", "music10"),
        ("music bed, as loud", "music0"), ("-60 dBFS peak", "level-60"),
        ("words, normal speed", "word"), ("words, fast", "fast"), ("words cut to 200 ms", "cropped"),
        ("music bed only", "only_music"), ("sung-vowel synth only", "only_lead"), ("breaths only", "only_breaths"))]
    rows.insert(8, ("room floor, int16 samples", audio["room"], truth["room"], int16))
    rows.append(("real voice (JFK), no truth", jfk, None, got["jfk"]["jit"]))
    image = Image.new("RGB", (WIDTH, 50 + ROW * len(rows)), "white")
    draw, font, big = ImageDraw.Draw(image), ImageFont.load_default(17), ImageFont.load_default(20)
    for x, text, colour in ((LEFT, "true speech", TRUE), (LEFT + 200, "silero-vad", FOUND),
                            (LEFT + 400, "energy gate, best threshold found by looking at the truth (-40 dBFS where there is none)", GATE)):
        draw.rectangle((x, 18, x + 28, 30), fill=colour)
        draw.text((x + 36, 12), text, fill=INK, font=big)
    longest = max(len(r[1]) for r in rows)
    scale = (WIDTH - LEFT - 20) / longest
    for index, (label, samples, true, found) in enumerate(rows):
        top = 50 + index * ROW
        draw.line((0, top, WIDTH, top), fill="#dddddd")
        draw.text((12, top + 26), label, fill=INK, font=font)
        columns = int(len(samples) * scale)
        peak = max(np.abs(samples).max(), 1e-9)
        for c in range(columns):
            part = samples[int(c / scale):int((c + 1) / scale)]
            draw.line((LEFT + c, top + 32 - 26 * part.max() / peak, LEFT + c, top + 32 - 26 * part.min() / peak), fill=WAVE)
        gated = gate(samples, best_gate(samples, true)[0] if true else -40)
        for lane, (spans, colour) in enumerate(((true or [], TRUE), (found, FOUND), (gated, GATE))):
            y = top + 64 + 12 * lane
            for a, b in spans:
                draw.rectangle((LEFT + a * scale, y, LEFT + b * scale, y + 8), fill=colour)
    image.save(out / "contact.png")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
