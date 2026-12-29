"""Build copies of good fonts with one deliberate fault each, and prove each fault without fontspector.

Every fault is (base, change, proof). `proof` re-reads a saved file with fontTools or struct and says
whether the fault is there; it must be true for the broken copy and false for the untouched base.
"""
from __future__ import annotations

import copy
import shutil
import struct
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.sfnt import calcChecksum

COPY = "Café 24/7: Motion & Type"  # the production's text; needs é, digits and capitals


def load(path: Path) -> TTFont:
    return TTFont(path, recalcBBoxes=False, recalcTimestamp=False, lazy=False)


def save(font: TTFont, path: Path) -> None:
    font.flavor = None
    font.save(path, reorderTables=None)


def cmap_tables(font):
    return [t for t in font["cmap"].tables if t.isUnicode()]


def unmap(*codepoints):
    def change(f):
        for t in cmap_tables(f):
            for c in codepoints:
                t.cmap.pop(c, None)
    return change


def remap(src, dst):
    def change(f):
        for t in cmap_tables(f):
            t.cmap[src] = t.cmap[dst]
    return change


def blank(char):
    def change(f):
        name = f.getBestCmap()[ord(char)]
        g = f["glyf"][name]
        g.__dict__.clear()
        g.numberOfContours = 0
    return change


def is_blank(char):
    return lambda p: load(p)["glyf"][load(p).getBestCmap()[ord(char)]].numberOfContours == 0


def put(table, **values):
    def change(f):
        for key, value in values.items():
            setattr(f[table], key, value)
    return change


def has(table, **values):
    return lambda p: all(getattr(load(p)[table], k) == v for k, v in values.items())


def scale_vertical(table, *fields, by):
    def change(f):
        for field in fields:
            setattr(f[table], field, round(getattr(f[table], field) * by))
    return change


def drop(tag):
    def change(f):
        del f[tag]
    return change


def lacks(tag):
    return lambda p: tag not in load(p)


def set_name(name_id, text):
    def change(f):
        for r in f["name"].names:
            if r.nameID == name_id:
                r.string = text
    return change


def drop_name(name_id):
    def change(f):
        f["name"].names = [r for r in f["name"].names if r.nameID != name_id]
    return change


def duplicate_name(name_id, text):
    def change(f):
        r = copy.copy(next(r for r in f["name"].names if r.nameID == name_id))
        r.string = text
        f["name"].names.append(r)
    return change


def name_strings(path, name_id):
    return [r.toUnicode() for r in load(path)["name"].names if r.nameID == name_id]


def drop_kern(f):
    gpos = f["GPOS"].table
    keep = [i for i, r in enumerate(gpos.FeatureList.FeatureRecord) if r.FeatureTag != "kern"]
    moved = {old: new for new, old in enumerate(keep)}
    gpos.FeatureList.FeatureRecord = [gpos.FeatureList.FeatureRecord[i] for i in keep]
    gpos.FeatureList.FeatureCount = len(keep)
    for s in gpos.ScriptList.ScriptRecord:
        for ls in [s.Script.DefaultLangSys, *[r.LangSys for r in s.Script.LangSysRecord]]:
            if ls:
                ls.FeatureIndex = [moved[i] for i in ls.FeatureIndex if i in moved]
                ls.FeatureCount = len(ls.FeatureIndex)


def feature_tags(path, table):
    f = load(path)
    return {r.FeatureTag for r in f[table].table.FeatureList.FeatureRecord} if table in f else set()


def zero_advance(char):
    def change(f):
        name = f.getBestCmap()[ord(char)]
        f["hmtx"][name] = (0, f["hmtx"][name][1])
    return change


def advance(path, char):
    f = load(path)
    return f["hmtx"][f.getBestCmap()[ord(char)]][0]


def axis(**values):
    def change(f):
        for key, value in values.items():
            setattr(f["fvar"].axes[0], key, value)
    return change


def axis_of(path):
    a = load(path)["fvar"].axes[0]
    return a.minValue, a.defaultValue, a.maxValue


def drop_instances(f):
    f["fvar"].instances = []


def instance_outside(f):
    f["fvar"].instances[-1].coordinates["wght"] = 1500


# --- byte-level damage: (offset, length) of a table from the sfnt directory, read with struct ---
def directory(data):
    out = {}
    for i in range(struct.unpack(">H", data[4:6])[0]):
        tag, checksum, offset, length = struct.unpack(">4sLLL", data[12 + 16 * i:28 + 16 * i])
        out[tag.decode()] = (12 + 16 * i, checksum, offset, length)
    return out


def table_sum_ok(path, tag):
    data = Path(path).read_bytes()
    _, checksum, offset, length = directory(data)[tag]
    body = data[offset:offset + length]
    if tag == "head":
        body = body[:8] + b"\0\0\0\0" + body[12:]
    return calcChecksum(body) == checksum


def wrong_checksum(data):
    record = directory(data)["glyf"][0]
    data[record + 4:record + 8] = b"\xde\xad\xbe\xef"


def scrambled_glyf(data):
    _, _, offset, length = directory(data)["glyf"]
    data[offset + length // 4:offset + length // 2] = b"\xff" * (length // 2 - length // 4)


def truncated(data):
    del data[len(data) * 6 // 10:]


def lost_tables(path):
    data = Path(path).read_bytes()
    return any(o + n > len(data) for _, _, o, n in directory(data).values())


STATIC, VARIABLE = "Inter-Regular.ttf", "Recursive-Variable.ttf"
VERT = ("ascent", "descent")

# id: (base, table change (or the name of another good font to supply instead) or None, byte change or None, proof)
FAULTS = {
    # the text cannot be set
    "text-letter-unmapped": (STATIC, unmap(ord("é")), None, lambda p: ord("é") not in load(p).getBestCmap()),
    "ascii-gap": (STATIC, unmap(*range(0x30, 0x3A)), None, lambda p: ord("7") not in load(p).getBestCmap()),
    "letter-blank": (STATIC, blank("M"), None, is_blank("M")),
    "digit-blank": (STATIC, blank("7"), None, is_blank("7")),
    "letter-mapped-to-wrong-glyph": (STATIC, remap(ord("M"), ord("N")), None,
                                     lambda p: load(p).getBestCmap()[ord("M")] == load(p).getBestCmap()[ord("N")]),
    "letter-zero-advance": (STATIC, zero_advance("M"), None, lambda p: advance(p, "M") == 0),
    # metrics
    "upem-out-of-range": (STATIC, put("head", unitsPerEm=20000), None, has("head", unitsPerEm=20000)),
    "upem-1000-not-2048": (STATIC, put("head", unitsPerEm=1000), None, has("head", unitsPerEm=1000)),
    "hhea-typo-mismatch": (STATIC, scale_vertical("hhea", *VERT, by=0.5), None,
                           lambda p: load(p)["hhea"].ascent != load(p)["OS/2"].sTypoAscender),
    "all-vertical-metrics-halved": (
        STATIC, lambda f: (scale_vertical("hhea", *VERT, by=0.5)(f),
                           scale_vertical("OS/2", "sTypoAscender", "sTypoDescender", by=0.5)(f)), None,
        lambda p: load(p)["hhea"].ascent < load(p)["glyf"][load(p).getBestCmap()[ord("M")]].yMax),
    "win-metrics-too-small": (STATIC, scale_vertical("OS/2", "usWinAscent", "usWinDescent", by=0.5), None,
                              lambda p: load(p)["OS/2"].usWinAscent < load(p)["head"].yMax),
    # names and style
    "family-name-empty": (STATIC, set_name(1, ""), None, lambda p: name_strings(p, 1) == [""]),
    "family-name-missing": (STATIC, drop_name(1), None, lambda p: name_strings(p, 1) == []),
    "family-name-duplicated": (STATIC, duplicate_name(1, "Other Family"), None, lambda p: len(name_strings(p, 1)) == 2),
    "weight-class-900-on-regular": (STATIC, put("OS/2", usWeightClass=900), None, has("OS/2", usWeightClass=900)),
    "bold-file-named-regular": (STATIC, "Inter-Bold.ttf", None, lambda p: load(p)["OS/2"].usWeightClass == 700),
    "bold-flag-on-regular": (STATIC, put("OS/2", fsSelection=0b10100000), None, has("OS/2", fsSelection=0b10100000)),
    "embedding-restricted": (STATIC, put("OS/2", fsType=2), None, has("OS/2", fsType=2)),
    # layout
    "gpos-removed": (STATIC, drop("GPOS"), None, lacks("GPOS")),
    "kern-feature-removed": (STATIC, drop_kern, None, lambda p: "kern" not in feature_tags(p, "GPOS")),
    "gsub-removed": (STATIC, drop("GSUB"), None, lacks("GSUB")),
    # variable
    "axis-default-above-max": (VARIABLE, axis(defaultValue=1200), None, lambda p: axis_of(p)[1] > axis_of(p)[2]),
    "axis-min-above-max": (VARIABLE, axis(minValue=1100), None, lambda p: axis_of(p)[0] > axis_of(p)[2]),
    "instances-removed": (VARIABLE, drop_instances, None, lambda p: load(p)["fvar"].instances == []),
    "instance-outside-axis": (VARIABLE, instance_outside, None,
                              lambda p: load(p)["fvar"].instances[-1].coordinates["wght"] > axis_of(p)[2]),
    "gvar-removed": (VARIABLE, drop("gvar"), None, lacks("gvar")),
    "stat-removed": (VARIABLE, drop("STAT"), None, lacks("STAT")),
    "weight-class-not-axis-default": (VARIABLE, put("OS/2", usWeightClass=700), None, has("OS/2", usWeightClass=700)),
    # damaged bytes
    "table-checksum-wrong": (STATIC, None, wrong_checksum, lambda p: not table_sum_ok(p, "glyf")),
    "outline-bytes-overwritten": (STATIC, None, scrambled_glyf, lambda p: not table_sum_ok(p, "glyf")),
    "file-truncated": (STATIC, None, truncated, lost_tables),
}


def build(sources: dict[str, Path], out: Path) -> dict[str, dict]:
    """Write bases and broken copies. Each lives in its own directory so family checks see one file."""
    shutil.rmtree(out, ignore_errors=True)
    result = {}
    for name, src in sources.items():
        (out / "good" / Path(name).stem).mkdir(parents=True)
        if src.suffix == ".ttf":
            shutil.copy(src, out / "good" / Path(name).stem / name)
        else:
            save(load(src), out / "good" / Path(name).stem / name)
    for fault, (base, change, bytes_change, proof) in FAULTS.items():
        good = out / "good" / Path(base).stem / base
        target = out / "broken" / fault / base
        target.parent.mkdir(parents=True)
        if isinstance(change, str):
            shutil.copy(out / "good" / Path(change).stem / change, target)
        elif change:
            font = load(good)
            change(font)
            save(font, target)
        else:
            data = bytearray(good.read_bytes())
            bytes_change(data)
            target.write_bytes(data)
        result[fault] = {"path": target, "base": base, "fault_present": bool(proof(target)), "base_clean": not proof(good)}
    return result
