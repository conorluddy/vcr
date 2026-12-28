"""Two contact sheets: the reveal inside the finished SVG, and each step fitted to its own canvas."""
from pathlib import Path

from PIL import Image

OUT = Path(__file__).parent / "output"
for name, pattern in {"contact": "frames/frame-*.png", "contact-own-canvas": "own-*.png"}.items():
    frames = sorted(OUT.glob(pattern))
    assert len(frames) == 13, (pattern, len(frames))
    sheet = Image.new("RGB", (4 * 484, 4 * 274), "#888")
    for i, frame in enumerate(frames):
        sheet.paste(Image.open(frame).convert("RGB").resize((480, 270), Image.Resampling.LANCZOS), (i % 4 * 484 + 2, i // 4 * 274 + 2))
    sheet.save(OUT / f"{name}.png")
