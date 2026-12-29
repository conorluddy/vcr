"""Draw every font's text with FreeType next to the allow-list's verdict: output/sheet.png (for looking at, not gating)."""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

import faults

HERE = Path(__file__).parent
FONTS = HERE / "output/fonts"
result = json.loads((HERE / "output/result.json").read_text())
label = ImageFont.truetype(str(FONTS / "good/JetBrainsMono-Bold/JetBrainsMono-Bold.ttf"), 15)
TEXT = {"NotoSansArabic-Regular.ttf": "مرحبا بالعالم", "NotoSansDevanagari-Regular.ttf": "नमस्ते दुनिया"}
rows = [(name, FONTS / "good" / Path(name).stem / name, row["allow_list"]["exit"], True, TEXT.get(name, faults.COPY))
        for name, row in result["good"].items()]
rows += [(name, FONTS / "broken" / name / faults.FAULTS[name][0], row["exit"], False, faults.COPY)
         for name, row in result["broken"].items()]
HIGH, WIDE = 58, 800
half = (len(rows) + 1) // 2
sheet = Image.new("RGB", (WIDE * 2, HIGH * half), "white")
draw = ImageDraw.Draw(sheet)
for i, (name, path, code, good, text) in enumerate(rows):
    x, y = WIDE * (i // half), HIGH * (i % half)
    right = (code == 0) == good
    draw.rectangle([x, y, x + WIDE - 2, y + HIGH - 2], fill="#e9f5ec" if right else "#fbe3e0")
    draw.text((x + 8, y + 5), name, font=label, fill="#222")
    draw.text((x + 8, y + 29), f"{'good' if good else 'broken'}, {'accepted' if code == 0 else 'refused'}", font=label, fill="#222")
    pen = x + 330
    try:
        face = ImageFont.truetype(str(path), 30)
        try:
            draw.text((pen, y + 10), text, font=face, fill="black")
        except OSError:  # one bad glyph stops the whole string, so draw letter by letter
            for char in text:
                try:
                    draw.text((pen, y + 10), char, font=face, fill="black")
                    pen += face.getlength(char)
                except OSError:
                    draw.rectangle([pen + 2, y + 16, pen + 14, y + 40], fill="#c0392b")
                    pen += 18
    except OSError as error:
        draw.text((pen, y + 18), f"FreeType: {error}", font=label, fill="#c0392b")
sheet.save(HERE / "output/sheet.png")
