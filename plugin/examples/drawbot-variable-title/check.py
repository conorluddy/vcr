"""Checks DrawBot's facts against HarfBuzz. Usage: check.py FONT DIR_A DIR_B [--wrong-location]"""
import json
import subprocess
import sys
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.basePen import BasePen
from PIL import Image

from scene import FONT_SIZE, FRAME_COUNT, ORIGIN, PAGE, TITLE, axesAt

OUTLINE_TOLERANCE_UNITS = 1.0
ADVANCE_TOLERANCE_UNITS = 1.0
INK_TOLERANCE_PX = 2.0


class Contours(BasePen):
    """Normalises any outline to contours of line and cubic segments, each a list of points."""

    def __init__(self):
        super().__init__(None)
        self.contours = []

    def _moveTo(self, point):
        self.start, self.segments = point, []

    def _lineTo(self, point):
        self.segments.append([point])

    def _curveToOne(self, one, two, three):
        self.segments.append([one, two, three])

    def _closePath(self):
        if self._getCurrentPoint() != self.start:
            self.segments.append([self.start])
        if self.segments:
            self.contours.append(self.segments)

    _endPath = _closePath


def contourDifference(a, b):
    """Largest coordinate difference, allowing a different start point. None if structures differ."""
    if len(a) != len(b):
        return None
    best = None
    for shift in range(len(b)):
        rotated = b[shift:] + b[:shift]
        if [len(s) for s in a] != [len(s) for s in rotated]:
            continue
        worst = max(abs(p - q) for s, t in zip(a, rotated) for m, n in zip(s, t) for p, q in zip(m, n))
        best = worst if best is None else min(best, worst)
    return best


def outlineDifference(recording, hbFont, glyphId):
    ours, theirs = Contours(), Contours()
    for operator, points in recording:
        getattr(ours, operator)(*points)
    hbFont.draw_glyph_with_pen(glyphId, theirs)
    if len(ours.contours) != len(theirs.contours):
        return None
    differences = [contourDifference(a, b) for a, b in zip(ours.contours, theirs.contours)]
    return None if None in differences else max(differences, default=0.0)


def shapeTitle(hbFont, text):
    buffer = hb.Buffer()
    buffer.add_str(text)
    buffer.guess_segment_properties()
    hb.shape(hbFont, buffer)
    return list(zip(buffer.glyph_infos, buffer.glyph_positions))


def predictedInkBox(hbFont):
    """Pixel box (left, top, right, bottom) of the title at 72 ppi, from HarfBuzz outlines."""
    scale, pen, xs, ys = FONT_SIZE / 1000, 0, [], []
    for info, position in shapeTitle(hbFont, TITLE):
        extents = hbFont.get_glyph_extents(info.codepoint)
        if extents.width:
            xs += [pen + extents.x_bearing, pen + extents.x_bearing + extents.width]
            ys += [extents.y_bearing, extents.y_bearing + extents.height]
        pen += position.x_advance
    return [ORIGIN[0] + min(xs) * scale, PAGE[1] - ORIGIN[1] - max(ys) * scale,
            ORIGIN[0] + max(xs) * scale, PAGE[1] - ORIGIN[1] - min(ys) * scale]


def pixelSize(path):
    out = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", str(path)],
                         capture_output=True, text=True, check=True).stdout.split()
    return [int(out[out.index("pixelWidth:") + 1]), int(out[out.index("pixelHeight:") + 1])]


def main():
    fontPath, dirA, dirB = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
    offset = 1 if "--wrong-location" in sys.argv else 0
    first = json.loads((dirA / "drawbot.json").read_text())
    second = json.loads((dirB / "drawbot.json").read_text())
    face = hb.Face(hb.Blob.from_file_path(fontPath))
    outline, advance, ink, matched, areas, widths = [], [], [], [], [], []
    for index, frame in enumerate(first["frames"]):
        hbFont = hb.Font(face)
        hbFont.set_variations(axesAt((index + offset) % FRAME_COUNT))
        for character, facts in frame["glyphs"].items():
            glyphId = hbFont.get_nominal_glyph(ord(character))
            difference = outlineDifference(facts["outline"], hbFont, glyphId)
            matched.append(difference is not None and difference <= OUTLINE_TOLERANCE_UNITS)
            outline.append(difference)
            advance.append(abs(facts["advance"] - hbFont.get_glyph_h_advance(glyphId)))
        image = Image.open(dirA / f"frame_{index + 1}.png").convert("RGBA").getchannel("A")
        box = image.getbbox()
        ink.append(max(abs(a - b) for a, b in zip(box, predictedInkBox(hbFont))))
        widths.append(box[2] - box[0])
        areas.append(sum(value * count for value, count in enumerate(image.histogram())) / 255)

    checks = {
        "1_ninePagesAt960x320": first["pageCount"] == FRAME_COUNT and len(first["frames"]) == FRAME_COUNT
        and all(f["page"] == list(PAGE) for f in first["frames"]),
        "2_outlinesMatchHarfBuzzWithin1Unit": all(matched),
        "3_advancesMatchHarfBuzzWithin1Unit": max(advance) <= ADVANCE_TOLERANCE_UNITS,
        "4_ninePngsAt960x320AndInkWithin2px": len(list(dirA.glob("frame_*.png"))) == FRAME_COUNT
        and all(pixelSize(dirA / f"frame_{n}.png") == list(PAGE) for n in range(1, FRAME_COUNT + 1))
        and max(ink) <= INK_TOLERANCE_PX,
        "5_framesDifferAndWidthAndAreaChange": len({f["pixelSha256"] for f in first["frames"]}) == FRAME_COUNT
        and widths[0] != widths[-1] and areas[0] != areas[-1],
        "6_twoProcessesSameFactsAndPixels": first == second,
    }
    measured = {
        "glyphComparisons": len(outline), "glyphComparisonsMatched": sum(matched),
        "maxOutlineDifferenceUnits": max((d for d in outline if d is not None), default=None),
        "maxAdvanceDifferenceUnits": max(advance), "maxInkBoxDifferencePx": max(ink),
        "inkWidthsPx": widths, "inkAreasPx": [round(a) for a in areas],
    }
    print(json.dumps({"drawBotVersion": first["version"], "checks": checks,
                      "glyphComparisons": len(outline)}, indent=2))
    print(json.dumps(measured), file=sys.stderr)
    return 0 if all(checks.values()) else 1


sys.exit(main())
