"""DrawBot side. Usage: render.py FONT OUT_DIR. Writes OUT_DIR/frame_N.png and OUT_DIR/drawbot.json."""
import hashlib
import json
import sys
from pathlib import Path

import drawBot
from drawBot.drawBotSettings import __version__
from fontTools.pens.recordingPen import RecordingPen
from PIL import Image

from scene import FONT_SIZE, FRAME_COUNT, ORIGIN, PAGE, TITLE, axesAt

font, out = str(Path(sys.argv[1]).resolve()), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)


def glyphFacts(character, axes):
    text = drawBot.FormattedString(character, font=font, fontSize=1000, fontVariations=axes)
    path, pen = drawBot.BezierPath(), RecordingPen()
    path.text(text)
    path.drawToPen(pen)
    return {"outline": pen.value, "advance": text.size().width}


frames = []
drawBot.newDrawing()
for frame in range(FRAME_COUNT):
    axes = axesAt(frame)
    drawBot.newPage(*PAGE)
    drawBot.text(drawBot.FormattedString(TITLE, font=font, fontSize=FONT_SIZE, fontVariations=axes), ORIGIN)
    frames.append({"page": [drawBot.width(), drawBot.height()],
                   "glyphs": {c: glyphFacts(c, axes) for c in sorted(set(TITLE))}})
drawBot.saveImage(str(out / "frame.png"), multipage=True)

for number, facts in enumerate(frames, start=1):
    pixels = Image.open(out / f"frame_{number}.png").convert("RGBA").tobytes()
    facts["pixelSha256"] = hashlib.sha256(pixels).hexdigest()

(out / "drawbot.json").write_text(json.dumps({"version": __version__, "pageCount": drawBot.pageCount(), "frames": frames}))
