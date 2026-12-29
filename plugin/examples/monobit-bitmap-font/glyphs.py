"""Hand-written fonts and hand-written readers. Nothing here imports monobit.

A font is {key: Glyph}; key is a Unicode code point, or a name for a glyph without one.
A Glyph is (ink pixels as {(x from the pen, y above the baseline)}, advance)."""
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def read_art(name):
    """The drawn source: [(key, header fields, rows)]."""
    entries = []
    for line in (ROOT / "fonts" / name).read_text().splitlines():
        if line.startswith("#"):
            continue
        if line[:2] == "U+" or line[:5] == "none:":
            head, *fields = line.split()
            key = int(head[2:], 16) if head[0] == "U" else head[5:]
            entries.append((key, dict(f.split("=") for f in fields), []))
        else:
            entries[-1][2].append(line)
    return entries


def ink(rows, left, bottom):
    return frozenset((left + x, bottom + len(rows) - 1 - y) for y, row in enumerate(rows) for x, c in enumerate(row) if c == "@")


def title():
    return {k: (ink(rows, int(f["left"]), int(f["bottom"])), int(f["advance"])) for k, f, rows in read_art("title.txt")}


def console(key="unicode"):
    return {(k if key == "unicode" else int(f["oem"], 16)): (ink(rows, 0, 0), 8) for k, f, rows in read_art("console.txt")}


def row_bytes(row):
    return bytes(int(row[i:i + 8].ljust(8, ".").replace("@", "1").replace(".", "0"), 2) for i in range(0, len(row), 8))


# writers

def write_bdf(path, comments=()):
    art = read_art("title.txt")
    out = ["STARTFONT 2.1", *(f"COMMENT {c}" for c in comments),
           "FONT -vcr-Fixture Title-medium-r-normal--11-110-72-72-p-50-iso10646-1", "SIZE 11 72 72", "FONTBOUNDINGBOX 10 11 -2 -3",
           "STARTPROPERTIES 5", 'FAMILY_NAME "Fixture Title"', "FONT_ASCENT 8", "FONT_DESCENT 3",
           'CHARSET_REGISTRY "ISO10646"', 'CHARSET_ENCODING "1"', "ENDPROPERTIES", f"CHARS {len(art)}"]
    for key, f, rows in art:
        width = len(rows[0]) if rows else 0
        name, code = (f"u{key:04X}", key) if isinstance(key, int) else (key, -1)
        out += [f"STARTCHAR {name}", f"ENCODING {code}", f"SWIDTH {round(int(f['advance']) * 1000 / 11)} 0", f"DWIDTH {f['advance']} 0",
                f"BBX {width} {len(rows)} {f['left']} {f['bottom']}", "BITMAP", *(row_bytes(r).hex().upper() for r in rows), "ENDCHAR"]
    Path(path).write_text("\n".join([*out, "ENDFONT", ""]))


def write_psf2(path, table=True):
    """With the Unicode table: 12 glyphs in drawn order. Without: 256 glyphs in code page 437 order."""
    art = read_art("console.txt")
    if table:
        cells = [b"".join(map(row_bytes, rows)) for _, _, rows in art]
    else:
        by_oem = {int(f["oem"], 16): b"".join(map(row_bytes, rows)) for _, f, rows in art}
        cells = [by_oem.get(i, bytes(16)) for i in range(256)]
    header = struct.pack("<4s7I", b"\x72\xb5\x4a\x86", 0, 32, int(table), len(cells), 16, 16, 8)
    tail = b"".join(chr(k).encode() + b"\xff" for k, _, _ in art) if table else b""
    Path(path).write_bytes(header + b"".join(cells) + tail)


def write_fnt_oem(path):
    """A bare Windows 2.0 bitmap font resource (what a .FON holds), OEM character set, 256 cells in code page 437 order.
    Bitmaps are stored column by column; one 8-pixel column per glyph here."""
    by_oem = {int(f["oem"], 16): b"".join(map(row_bytes, rows)) for _, f, rows in read_art("console.txt")}
    cells = [by_oem.get(i, bytes(16)) for i in range(256)] + [bytes(16)]
    face, table = b"Fixture OEM\0", 118
    first_bitmap = table + 4 * 257
    face_at = first_bitmap + 16 * 257
    head = struct.pack("<HI60s", 0x200, face_at + len(face), b"Drawn for VCR")
    head += struct.pack("<7H3BHB2HB2H4BH4IB", 0, 12, 96, 96, 12, 0, 0, 0, 0, 0, 400, 255, 8, 16, 0x30, 8, 8, 0, 255, 0, 32, 2, 0, face_at, 0, first_bitmap, 0)
    assert len(head) == table, len(head)
    offsets = b"".join(struct.pack("<HH", 8, first_bitmap + 16 * i) for i in range(257))
    Path(path).write_bytes(head + offsets + b"".join(cells) + face)


def write_hex(path):
    Path(path).write_text("".join(f"{k:04X}:{b''.join(map(row_bytes, rows)).hex().upper()}\n" for k, _, rows in read_art("console.txt")))


# readers

def from_bits(data, width, height, left, bottom):
    stride = (width + 7) // 8
    return frozenset((left + x, bottom + height - 1 - y) for y in range(height) for x in range(width) if data[y * stride + x // 8] >> (7 - x % 8) & 1)


def read_bdf(path):
    font, comments, glyph = {}, [], None
    lines = iter(Path(path).read_text().splitlines())
    for line in lines:
        word, _, rest = line.partition(" ")
        if word == "COMMENT":
            comments.append(rest)
        elif word == "STARTCHAR":
            glyph = {"name": rest}
        elif word in ("ENCODING", "DWIDTH", "BBX") and glyph is not None:
            glyph[word] = [int(v) for v in rest.split()]
        elif word == "BITMAP":
            w, h, left, bottom = glyph["BBX"]
            data = b"".join(bytes.fromhex(next(lines)) for _ in range(h)) if w else b""
            key = glyph["ENCODING"][0] if glyph["ENCODING"][0] >= 0 else glyph["name"]
            assert key not in font, key
            font[key] = (from_bits(data, w, h, left, bottom) if w else frozenset(), glyph["DWIDTH"][0])
    return font, comments


def read_psf2(path):
    """Returns [(characters from the Unicode table or None, glyph)] by position."""
    data = Path(path).read_bytes()
    magic, _, offset, flags, count, size, height, width = struct.unpack_from("<4s7I", data)
    assert magic == b"\x72\xb5\x4a\x86"
    table = data[offset + count * size:].split(b"\xff") if flags & 1 else [b""] * count
    return [(table[i].decode() if flags & 1 else None, (from_bits(data[offset + i * size:], width, height, 0, 0), width)) for i in range(count)]


def read_hex(path):
    font = {}
    for line in Path(path).read_text().splitlines():
        if line and line[0] != "#":
            key, _, bits = line.partition(":")
            data = bytes.fromhex(bits)
            font[int(key, 16)] = (from_bits(data, len(data) // 2, 16, 0, 0), len(data) // 2)
    return font


def read_fnt(path):
    """A BMFont text descriptor: {tag: [fields]}, quotes removed."""
    import shlex
    tags = {}
    for line in Path(path).read_text().splitlines():
        word, *fields = shlex.split(line)
        tags.setdefault(word, []).append(dict(f.split("=", 1) for f in fields))
    return tags


def read_bmfont(path):
    """Ink of every char cut from the page images: any pixel with alpha counts. Also the set of RGBA values met."""
    from PIL import Image
    tags = read_fnt(path)
    base = int(tags["common"][0]["base"])
    pages = [Image.open(Path(path).parent / p["file"]).convert("RGBA") for p in tags["page"]]
    font, colours = {}, set()
    for page in pages:
        colours |= {c for _, c in page.getcolors(1 << 20)}
    for c in tags["char"]:
        v = {k: int(x) for k, x in c.items()}
        page = pages[v["page"]]
        pixels = set()
        for y in range(v["height"]):
            for x in range(v["width"]):
                inside = v["x"] + x < page.width and v["y"] + y < page.height
                if inside and page.getpixel((v["x"] + x, v["y"] + y))[3]:
                    pixels.add((v["xoffset"] + x, base - 1 - (v["yoffset"] + y)))
        font[v["id"]] = (frozenset(pixels), v["xadvance"])
    return font, tags, colours, [p.size for p in pages]


def draw(font, text, kerning=()):
    """Reference drawing: ink pixels of a line, pen starting at 0, y above the baseline."""
    pen, pixels, previous = 0, set(), None
    for ch in text:
        pen += dict(kerning).get((previous, ch), 0)
        shape, advance = font[ord(ch)]
        pixels |= {(pen + x, y) for x, y in shape}
        pen, previous = pen + advance, ch
    return pixels, pen


def differences(expected, actual):
    """Keys missing, keys extra, keys whose ink differs, keys whose advance differs."""
    both = expected.keys() & actual.keys()
    label = lambda keys: sorted(f"U+{k:04X}" if isinstance(k, int) else k for k in keys)
    return {"missing": label(expected.keys() - actual.keys()), "extra": label(actual.keys() - expected.keys()),
            "ink": label(k for k in both if expected[k][0] != actual[k][0]), "advance": label(k for k in both if expected[k][1] != actual[k][1])}
