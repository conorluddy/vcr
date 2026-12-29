"""Builds an original two-axis variable TrueType font for this fixture. Usage: makefont.py OUT.ttf"""
import sys

from fontTools.designspaceLib import DesignSpaceDocument
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.varLib import build


def rectangle(pen, x0, y0, x1, y1):
    pen.moveTo((x0, y0)); pen.lineTo((x0, y1)); pen.lineTo((x1, y1)); pen.lineTo((x1, y0)); pen.closePath()


def bowl(pen, x0, y0, x1, y1, clockwise):
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    ring = [(x0, cy), (x0, y1), (cx, y1), (x1, y1), (x1, cy), (x1, y0), (cx, y0), (x0, y0)]
    if not clockwise:
        ring = [ring[0]] + ring[1:][::-1]
    pen.moveTo(ring[0])
    for i in (1, 3, 5, 7):
        pen.qCurveTo(ring[i], ring[(i + 1) % 8])
    pen.closePath()


def drawGlyph(name, stem, widthScale):
    """Return (glyph, advance) for a letter with the given stem thickness and horizontal scale."""
    pen = TTGlyphPen(None)
    w = lambda value: round(value * widthScale)
    left, right, s = w(60), w(540), w(stem)
    if name == "L":
        pen.moveTo((left, 0)); pen.lineTo((left, 700)); pen.lineTo((left + s, 700))
        pen.lineTo((left + s, stem)); pen.lineTo((right, stem)); pen.lineTo((right, 0)); pen.closePath()
    elif name == "O":
        bowl(pen, left, 0, right, 700, True)
        bowl(pen, left + s, stem, right - s, 700 - stem, False)
    elif name == "T":
        rectangle(pen, left, 700 - stem, right, 700)
        rectangle(pen, w(300) - s // 2, 0, w(300) + s // 2, 700 - stem)
    elif name == "I":
        right = left + s
        rectangle(pen, left, 0, right, 700)
    elif name == "D":
        pen.moveTo((left, 0)); pen.lineTo((left, 700)); pen.lineTo((w(240), 700))
        pen.qCurveTo((right, 700), (right, 350)); pen.qCurveTo((right, 0), (w(240), 0)); pen.closePath()
        pen.moveTo((left + s, stem)); pen.lineTo((w(240), stem))
        pen.qCurveTo((right - s, stem), (right - s, 350)); pen.qCurveTo((right - s, 700 - stem), (w(240), 700 - stem))
        pen.lineTo((left + s, 700 - stem)); pen.closePath()
    elif name == "E":
        for y0, y1, x1 in ((0, stem, right), (350 - stem // 2, 350 + stem // 2, w(470)), (700 - stem, 700, right)):
            rectangle(pen, left + s, y0, x1, y1)
        rectangle(pen, left, 0, left + s, 700)
    advance = w(250) if name in (".notdef", "space") else right + left
    return pen.glyph(), advance


def master(stem, widthScale):
    names = [".notdef", "space", "D", "E", "I", "L", "O", "T"]
    builder = FontBuilder(1000, isTTF=True)
    builder.setupGlyphOrder(names)
    builder.setupCharacterMap({32: "space", **{ord(n): n for n in names[2:]}})
    drawn = {n: drawGlyph(n, stem, widthScale) for n in names}
    builder.setupGlyf({n: glyph for n, (glyph, _) in drawn.items()})
    glyf = builder.font["glyf"]
    builder.setupHorizontalMetrics({n: (adv, getattr(glyf[n], "xMin", 0)) for n, (_, adv) in drawn.items()})
    builder.setupHorizontalHeader(ascent=800, descent=-200)
    builder.setupNameTable({"familyName": "VCR Fixture Title", "styleName": "Regular",
                            "psName": "VCRFixtureTitle-Regular"})
    builder.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=800, usWinDescent=200)
    builder.setupPost()
    return builder.font


document = DesignSpaceDocument()
document.addAxisDescriptor(tag="wght", name="Weight", minimum=100, default=400, maximum=900,
                           map=[(100, 100), (400, 400), (650, 750), (900, 900)])
document.addAxisDescriptor(tag="wdth", name="Width", minimum=75, default=100, maximum=125)
for weight, width, stem, scale in ((400, 100, 90, 1.0), (100, 100, 30, 1.0), (900, 100, 190, 1.0),
                                   (400, 75, 90, 0.75), (400, 125, 90, 1.25)):
    document.addSourceDescriptor(font=master(stem, scale), location={"Weight": weight, "Width": width})
build(document)[0].save(sys.argv[1])
