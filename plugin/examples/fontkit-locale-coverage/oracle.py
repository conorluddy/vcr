"""Reads the fixture's fonts with fontTools and rasterises characters with FreeType.

Usage: oracle.py NODE_MODULES OUTPUT_DIR
"""
import io
import json
import sys
from importlib.metadata import version
from pathlib import Path

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from PIL import Image, ImageDraw, ImageFont

CELL, BASELINE, SIZE = 256, 170, 160
OVERSAMPLE = 8  # FreeType grid-fits at the size it draws; the error halves with each doubling (README)
modules, out = Path(sys.argv[1]), Path(sys.argv[2])
plan = json.loads((Path(__file__).parent / "plan.json").read_text())


def number(value: float) -> str:
    return repr(value)


def outlines(font: TTFont) -> list[str]:
    glyphs, paths = font.getGlyphSet(), []
    for name in font.getGlyphOrder():
        record = DecomposingRecordingPen(glyphs)
        glyphs[name].draw(record)
        pen = SVGPathPen(glyphs, number)
        record.replay(pen)
        paths.append(pen.getCommands())
    return paths


def describe(font: TTFont) -> dict:
    order = {name: i for i, name in enumerate(font.getGlyphOrder())}
    best = font.getBestCmap()
    variants = []
    for table in font["cmap"].tables:
        if table.format != 14:
            continue
        for selector, pairs in table.uvsDict.items():
            for code, name in pairs:  # no name: the default glyph
                variants.append([code, selector, order[name or best[code]]])
    return {
        "cmap": sorted([code, order[name]] for code, name in best.items()),
        "variants": sorted(variants),
        "units": font["head"].unitsPerEm,
        "ascent": font["hhea"].ascent,
        "descent": font["hhea"].descent,
        "advances": [font["hmtx"][name][0] for name in font.getGlyphOrder()],
        "outlines": outlines(font),
    }


files, unions, raster = {}, {}, {}
for key, family in plan["families"].items():
    directory = modules / family["dir"] / "files"
    main = directory / family["main"]
    font = TTFont(main)
    files[str(main)] = describe(font)
    if key == "inter":
        for flavor in ("ttf", "woff"):
            font.flavor = None if flavor == "ttf" else flavor
            target = out / f"inter-latin.{flavor}"
            font.save(target)
            files[str(target)] = describe(TTFont(target))
    if key == "japanese":
        shipped = main.with_suffix(".woff")
        files[str(shipped)] = describe(TTFont(shipped))
    union: set[int] = set()
    for path in directory.glob("*-400-normal.woff2"):
        union |= set(TTFont(path, lazy=True).getBestCmap())
    unions[key] = sorted(union)
    font.flavor = None
    buffer = io.BytesIO()
    font.save(buffer)
    raster[key] = ImageFont.truetype(io.BytesIO(buffer.getvalue()), SIZE * OVERSAMPLE, layout_engine=ImageFont.Layout.BASIC)

rows = plan["sheet"]
sheet = Image.new("L", (CELL * 8 * OVERSAMPLE, CELL * len(rows) * OVERSAMPLE), 255)
draw = ImageDraw.Draw(sheet)
for y, row in enumerate(rows):
    for x, character in enumerate(row["characters"]):
        draw.text(((x * CELL + 20) * OVERSAMPLE, (y * CELL + BASELINE) * OVERSAMPLE), character, font=raster[row["family"]], fill=0, anchor="ls")
sheet.reduce(OVERSAMPLE).save(out / "freetype.png")

instances = {}
settings = {**plan["variable"]["instances"], "wrong": plan["variable"]["wrong"]}
for name, location in settings.items():
    font = instancer.instantiateVariableFont(TTFont(modules / plan["variable"]["file"]), location)
    instances[name] = {"advances": [font["hmtx"][g][0] for g in font.getGlyphOrder()], "outlines": outlines(font),
                       "composite": [font["glyf"][g].isComposite() for g in font.getGlyphOrder()]}

(out / "oracle.json").write_text(json.dumps({
    "fonttools": version("fonttools"), "pillow": version("pillow"),
    "files": files, "unions": unions, "instances": instances,
}))
