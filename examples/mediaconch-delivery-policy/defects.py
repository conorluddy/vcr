"""Policies with one mistake each, and the master that each was meant to refuse."""
import re

HEIGHT = '<rule name="height" tracktype="Video" occurrence="1" value="Height" operator="=">720</rule>'
COUNT = '  <rule name="one audio track" tracktype="General" occurrence="1" value="AudioCount" operator="=">1</rule>\n'


def height(old: str, new: str):
    return lambda text: text.replace(HEIGHT, HEIGHT.replace(old, new))


def empty(text: str) -> str:
    return text[:text.index("  <rule")] + "</policy>\n"


# name: (target master, edit of its family's policy)
DEFECTS = {
    "no-rules": ("web-height-718", empty),
    "attribute-tracktype-misspelt": ("web-height-718", height("tracktype=", "tracktyp=")),
    "attribute-operator-misspelt": ("web-height-718", height("operator=", "operater=")),
    "attribute-value-misspelt": ("web-height-718", height(" value=", " valeu=")),
    "attribute-occurrence-misspelt": ("web-audio-second-wrong", lambda t: t.replace(COUNT, "").replace('"Audio" occurrence', '"Audio" occurence')),
    "element-misspelt": ("web-height-718", lambda t: t.replace(HEIGHT, HEIGHT.replace("<rule", "<rul").replace("</rule", "</rul"))),
    "operator-word": ("web-height-718", height('operator="="', 'operator="equals"')),
    "operator-double": ("web-height-718", height('operator="="', 'operator="=="')),
    "field-misspelt": ("web-height-718", height('"Height"', '"Heigth"')),
    "field-misspelt-must-not-exist": ("web-right", lambda t: t.replace(HEIGHT, '<rule name="no colour range" tracktype="Video" occurrence="1" value="color_range" operator="must not exist"/>')),
    "tracktype-lower-case": ("web-height-718", height('"Video"', '"video"')),
    "value-with-unit": ("web-height-718", height(">720<", ">720 pixels<")),
    "value-short-number": ("web-rate-29.97", lambda t: t.replace(">30.000<", ">30<")),
    "limit-with-unit": ("web-right", lambda t: t.replace(HEIGHT, '<rule name="bit rate" tracktype="General" occurrence="1" value="OverallBitRate" operator="&lt;=">800 kb/s</rule>')),
    "root-type-or": ("web-height-718", lambda t: t.replace('type="and"', 'type="or"')),
    "level-info": ("web-height-718", height("operator=", 'level="info" operator=')),
    "level-warn": ("web-height-718", height("operator=", 'level="warn" operator=')),
    "track-any": ("web-audio-second-wrong", lambda t: t.replace(COUNT, "").replace('"Audio" occurrence="1"', '"Audio"')),
    "track-first-only": ("web-audio-second-wrong", lambda t: t.replace(COUNT, "")),
    "track-all-field-absent": ("mov-second-aac", lambda t: re.sub(r' *<rule name="audio codec".*\n', "", t).replace(COUNT, "").replace('"Audio" occurrence="1"', '"Audio" occurrence="all"')),
    "not-a-policy": ("web-height-718", lambda t: "<delivery><height>720</height></delivery>\n"),
    "malformed": ("web-height-718", lambda t: t.replace("</policy>", "")),
    "empty-file": ("web-height-718", lambda t: ""),
    "missing-file": ("web-height-718", None),
}
