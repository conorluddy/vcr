"""One picture: the sound, the known cues, the captions as given and as suba wrote them; then the error of every cue."""
import json

import numpy as np
import pysubs2
from PIL import Image, ImageDraw, ImageFont

from cases import OUT, RATE, SOUND, WORK, build, plain

INK, MUTED, GOOD, BAD, PAPER = "#1b1f24", "#7a828c", "#1f7a4d", "#c4351c", "#ffffff"
sheet = Image.new("RGB", (1500, 1130), PAPER)
draw, font, small = ImageDraw.Draw(sheet), ImageFont.load_default(20), ImageFont.load_default(15)


def load(name):
    return [(e.start / 1000, e.end / 1000, plain(e.text)) for e in pysubs2.load(str(WORK / name))]


def lane(y, label, lines, known, since, until):
    draw.text((20, y), label, INK, small)
    for s, e, text in lines:
        if e > since and s < until:
            true = known.get(text)
            colour = MUTED if known is TRUTH_ONLY else GOOD if true and abs(true[0] - s) <= 0.25 and abs(true[1] - e) <= 0.25 else BAD
            draw.rectangle((180 + (max(s, since) - since) * 1290 / (until - since), y, 180 + (min(e, until) - since) * 1290 / (until - since) - 1, y + 18), colour)


def panel(top, title, group, samples, truth, since, until):
    draw.text((20, top), title, INK, font)
    part = np.abs(np.asarray(samples[int(since * RATE) : int(until * RATE)], np.float32))
    for x, block in enumerate(np.array_split(part, 1290)):
        h = block.max() / 32768 * 60
        draw.line((180 + x, top + 62 - h, 180 + x, top + 62 + h), MUTED)
    draw.text((20, top + 52), "sound", INK, small)
    known = {plain(t): (s, e) for s, e, t in truth}
    lane(top + 105, "known times", truth, TRUTH_ONLY, since, until)
    lane(top + 131, "captions given", load(f"{group}.in.srt"), known, since, until)
    lane(top + 157, "suba's output", load(f"{group}.srt"), known, since, until)
    for k in range(int(since), int(until) + 1, 10):
        draw.text((172 + (k - since) * 1290 / (until - since), top + 180), f"{k} s", MUTED, small)


TRUTH_ONLY = {}
films, sound = build()[0], SOUND
panel(20, "Captions 7.3 s late (green: within 0.25 s of the known time)", "offset-late", sound["clip"], films["clip"][1], 0, 70)
panel(250, "A scene of 43 s is missing from the video at 222.8 s: suba cuts at 180.1 s", "scene_removed-audio", sound["removed"], films["removed"][1], 165, 235)
panel(480, "44.8 s of another programme inserted at 222.8 s: no captions belong there", "scene_added-audio", sound["added"], films["added"][1], 205, 285)

draw.text((20, 715), "Error of each cue's start, in seconds (band: the 0.25 s limit)", INK, font)
for row, (label, name, film) in enumerate((("frame rate, long", "frame_rate-long-23.976-on-25", "long"), ("0.2% drift, clip", "drift-clip-0.2%", "clip"), ("0.1% drift, long", "drift-long-0.1%", "long"))):
    y, truth = 805 + row * 120, films[film][1]
    known, length = {plain(t): s for s, _, t in truth}, truth[-1][1]
    draw.rectangle((180, y - 12, 1470, y + 12), "#e3efe8")
    draw.text((20, y - 9), label, INK, small)
    draw.text((140, y - 53), "+1", MUTED, small), draw.text((140, y + 38), "-1", MUTED, small)
    for s, _, text in load(f"{name}.srt"):
        error = s - known[text]
        x, dot = 180 + known[text] / length * 1290, y - error * 48
        draw.ellipse((x - 2, dot - 2, x + 2, dot + 2), GOOD if abs(error) <= 0.25 else BAD)
sheet.save(OUT / "contact.png")
print("output/contact.png", json.dumps(sheet.size))
