---
name: drawbot
description: Animate variable-font titles from Python with DrawBot on macOS, one page per frame. Load for CoreText type frames; DrawBot is silent about clamped axes, unknown tags and missing fonts.
---

# DrawBot

## Silent wrong answers (all observed, exit 0)
- Warnings are **off** by default. Turn them on: `from drawBot.misc import warnings; warnings.shouldShowWarnings = True` (stderr).
- A missing font path or name draws in LucidaGrande. Check `os.path.exists(font)` first.
- `wght=5000` draws as the maximum, `-50` as the minimum, and `fontVariations()` still returns 5000 / -50. Check ranges against `listFontVariations()`; warnings did not report clamping.
- A misspelt tag (`wgth`) draws the default and is echoed back. A static font ignores axes.
- `fontVariations(...)` does not reach `BezierPath.text("...", font=...)`. Pass a `FormattedString(..., fontVariations={...})`.
- `font()` and axes do not carry to the next `newPage`; set them on every page.
- `saveImage("a.png")` writes only the **last** page. Use `multipage=True` (`a_1.png`, ...).
- A misspelt option (`imageresolution=144`) is ignored.
- A 100.7x50.4 page gives a 100x50 PNG while `width()` says 100.7.
- GIF durations truncate to centiseconds: 1/30 s gives 30 ms, 0.029 s gives 20 ms, 0.005 s gives 0.
- MP4 takes the first page's duration for all (0.1, 0.5, 1.0 s became 3 frames at 10 fps).

## Use cases and limits
PNG sequences of CoreText type with axes as a function of the frame. macOS only; evidence is arm64, two axes, a fixture-built TrueType font. For cross-platform drawing use drawsvg or generativepy; to inspect shaping use harfbuzz.

## Capability map
[Official docs](https://drawbot.com/content/index.html): shapes, paths, color, canvas, text, variables, images, export. Exercised: `newPage`, `text`, `FormattedString`, `BezierPath.text`, `saveImage` PNG. Probed only: GIF, MP4. Untested: PDF, SVG, OpenType features, image filters, the app.

## Install and doctor
Not on PyPI; pin a commit in a Python 3.11+ venv. `vcr doctor` does not check it.
```text
pip install git+https://github.com/typemytype/drawbot@b07456f9f57d90ebacdde1566ca0af9f875792b1   # 3.132
```
Pulls all of pyobjc. The package bundles x86_64 GPL `ffmpeg` 3.2, `gifsicle`, `potrace`, `mkbitmap` (not covered by its BSD `license.txt`); GIF/MP4 ran here with Rosetta. Prefer PNG pages and your own ffmpeg.

## Smoke test
```text
cd examples/drawbot-variable-title && ./run.sh
# expect: drawbot-variable-title: OK
```

## Recipe
```python
drawBot.newDrawing()
for f in range(9):
    t = f / 8
    drawBot.newPage(960, 320)
    drawBot.text(drawBot.FormattedString("LO TIDE", font=fontPath, fontSize=160,
                 fontVariations={"wght": 100 + 800 * t, "wdth": 125 - 50 * t}), (60, 90))
drawBot.saveImage("out/frame.png", multipage=True)
```
Each frame depends only on `f`. Two processes gave identical pixels on one Mac; do not pin pixel hashes across macOS versions.

## Troubleshooting
- Text looks like a system sans: the font fell back; see above.
- `mp4 doesn't support odd pixel dimensions`: use even page sizes.

## Official docs
https://drawbot.com, https://github.com/typemytype/drawbot
