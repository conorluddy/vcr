"""Records what DrawBot does with questionable input. Usage: probes.py FONT STATIC_FONT OUT_DIR"""
import contextlib
import io
import json
import os
import subprocess
import sys
from pathlib import Path

import drawBot
from drawBot.misc import warnings
from PIL import Image

font, staticFont = (str(Path(p).resolve()) for p in sys.argv[1:3])
os.makedirs(sys.argv[3], exist_ok=True)
os.chdir(sys.argv[3])


def ink(fontName=font, **axes):
    """Render one 'D' and return (alpha bytes, what fontVariations() returned)."""
    drawBot.newDrawing()
    drawBot.newPage(300, 300)
    drawBot.font(fontName, 200)
    returned = drawBot.fontVariations(**axes) if axes else None
    drawBot.text("D", (50, 50))
    drawBot.saveImage("ink.png")
    return Image.open("ink.png").getchannel("A").tobytes(), returned


def pathBounds():
    path = drawBot.BezierPath()
    path.text("D", font=font, fontSize=1000)
    contourPoints = [p for contour in path.contours for segment in contour for p in segment]
    return sorted(tuple(round(v) for v in p) for p in contourPoints)


def pages(durations=(None, None, None), size=(64, 64)):
    drawBot.newDrawing()
    for index, duration in enumerate(durations):
        drawBot.newPage(*size)
        if duration:
            drawBot.frameDuration(duration)
        drawBot.rect(10 * index, 0, 10, 10)


def gifDurationsMs(duration):
    pages([duration] * 3)
    drawBot.saveImage("probe.gif")
    image, out = Image.open("probe.gif"), []
    for frame in range(image.n_frames):
        image.seek(frame)
        out.append(image.info.get("duration"))
    return out


def mp4(durations):
    pages(durations)
    drawBot.saveImage("probe.mp4")
    return subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=r_frame_rate,nb_frames",
                           "-of", "csv=p=0", "probe.mp4"], capture_output=True, text=True, check=True).stdout.strip()


facts = {"warningsShownByDefault": warnings.shouldShowWarnings}
low, high, regular = ink(wght=100)[0], ink(wght=900)[0], ink()[0]
facts["control100And400And900AllDiffer"] = len({low, regular, high}) == 3
above, returned = ink(wght=5000)
facts["wght5000"] = {"sameAsMaximum900": above == high, "fontVariationsReturns": returned["wght"]}
below, returned = ink(wght=-50)
facts["wghtMinus50"] = {"sameAsMinimum100": below == low, "fontVariationsReturns": returned["wght"]}
typo, returned = ink(wgth=900)
facts["misspeltAxisWgth"] = {"sameAsDefault": typo == regular, "echoedByFontVariations": "wgth" in returned}
fallback = ink("LucidaGrande")[0]
facts["missingFontPathSameInkAsLucidaGrande"] = ink("nope/missing.ttf")[0] == fallback
facts["missingFontNameSameInkAsLucidaGrande"] = ink("NoSuchFont-Bold")[0] == fallback
facts["staticFontIgnoresWght"] = ink(staticFont, wght=100)[0] == ink(staticFont, wght=800)[0]

stderr = io.StringIO()
warnings.shouldShowWarnings = True
with contextlib.redirect_stderr(stderr):
    ink("nope/missing.ttf")
    ink(wgth=900)
warnings.shouldShowWarnings = False
facts["whenWarningsEnabled"] = [line.replace(os.path.dirname(font), "<dir>") for line in stderr.getvalue().splitlines()]

drawBot.newDrawing()
drawBot.newPage(10, 10)
before = pathBounds()
drawBot.fontVariations(wght=900)
facts["globalFontVariationsIgnoredByBezierPathText"] = pathBounds() == before

drawBot.newDrawing()
for number in range(2):
    drawBot.newPage(300, 300)
    if number == 0:
        drawBot.font(font, 200)
        drawBot.fontVariations(wght=900)
    drawBot.text("D", (50, 50))
drawBot.saveImage("state.png", multipage=True)
facts["fontStateCarriesToNextPage"] = (Image.open("state_1.png").getbbox() == Image.open("state_2.png").getbbox())

os.makedirs("single", exist_ok=True)
pages()
drawBot.saveImage("single/a.png")
facts["pngWithoutMultipage"] = {"files": sorted(os.listdir("single")),
                                "inkIsLastPage": Image.open("single/a.png").getbbox()[0] == 20}
pages([None], size=(100.7, 50.4))
drawBot.saveImage("fraction.png")
facts["page100.7x50.4"] = {"widthReported": drawBot.width(), "pngSize": list(Image.open("fraction.png").size)}
pages([None])
drawBot.saveImage("option.png", imageresolution=144)
facts["misspeltSaveOptionImageresolution144PngSize"] = list(Image.open("option.png").size)
facts["gifFrameDurationsMs"] = {name: gifDurationsMs(value) for name, value in
                                (("1/30s", 1 / 30), ("0.029s", 0.029), ("0.005s", 0.005))}
facts["mp4RateAndFrames"] = {"1/30s x6": mp4([1 / 30] * 6), "0.1,0.5,1.0s": mp4([0.1, 0.5, 1.0])}
pages([None], size=(65, 64))
try:
    drawBot.saveImage("odd.mp4")
    facts["mp4OddWidth"] = "written"
except Exception as error:  # the error type is the observation
    facts["mp4OddWidth"] = f"raised {type(error).__name__}"
print(json.dumps(facts, indent=2))
