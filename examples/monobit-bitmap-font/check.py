"""convert: write the hand-drawn fonts, run monobit's commands, read every result back. judge: compare the browser frames. summary: print it."""
import json
import re
import shutil
import subprocess
import sys
from importlib.metadata import version
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

import glyphs as g

OUT = g.ROOT / "output"
WORK = OUT / "fonts"
BIN = OUT / "venv" / "bin"
INK, PAPER = (0x39, 0xFF, 0x88), (0x10, 0x14, 0x18)
CP437 = ("label", "-char-from=cp437", "set", "-encoding=unicode")
LINES = "jVA fig Toél\n€─│┌█ gif"
BOX = "┌──┐ Ä\n│Ag│ ₧\n│é█│ V"
CLEAN = {"missing": [], "extra": [], "ink": [], "advance": []}

# name, BMFont, text, scale, filter, drawn source, rows PixiJS adds above the text (lineHeight - base), verdict wanted
CASES = [
    ("title_1x", "title/t.fnt", LINES, 1, "nearest", "title", 3, True),
    ("title_4x", "title/t.fnt", LINES, 4, "nearest", "title", 3, True),
    ("xml_4x", "xml/t.fnt", LINES, 4, "nearest", "title", 3, True),
    ("grid_4x", "grid/t.fnt", LINES, 4, "nearest", "title", 3, True),
    ("spacing_4x", "spacing/t.fnt", LINES, 4, "nearest", "title", 3, True),
    ("kerning_4x", "kerning/t.fnt", "VAVA", 4, "nearest", "title", 3, True),
    ("console_psf_2x", "console/t.fnt", BOX, 2, "nearest", "console", 0, True),
    ("console_oem_label_2x", "oem_label/t.fnt", BOX, 2, "nearest", "console", 0, True),
    ("console_fnt_label_2x", "fnt_label/t.fnt", BOX, 2, "nearest", "console", 4, True),
    ("console_oem_direct_2x", "oem/t.fnt", BOX, 2, "nearest", "console", 0, False),
    ("padding_4x", "padding/t.fnt", LINES, 4, "nearest", "title", 3, False),
    ("packed_4x", "packed/t.fnt", LINES, 4, "nearest", "title", 3, False),
    ("linear_4x", "title/t.fnt", LINES, 4, "linear", "title", 3, False),
    ("linear_spacing_4x", "spacing/t.fnt", LINES, 4, "linear", "title", 3, False),
    ("emoji_4x", "title/t.fnt", "A😀V", 4, "nearest", "title", 3, False),
    ("wrong_input_4x", "wrong/t.fnt", LINES, 4, "nearest", "title", 3, False),
]


def run(tool, *args):
    done = subprocess.run([BIN / tool, *map(str, args)], cwd=WORK, capture_output=True, text=True, timeout=60)
    print("$", tool, *args, "->", done.returncode, done.stderr.strip()[:300], file=sys.stderr)
    return done


def convert(source, *rest, silent=True):
    """Every conversion below has to exit 0; when silent, also without a word on stderr."""
    done = run("monobit-convert", source, *rest)
    assert done.returncode == 0, done.stderr
    assert not (silent and done.stderr), done.stderr
    return done


def bmfont(source, folder, *options, edit=(), silent=True):
    (WORK / folder).mkdir(exist_ok=True)
    convert(source, *edit, "to", f"{folder}/t.fnt", "-format=bmfont", *options, silent=silent)
    return g.read_bmfont(WORK / folder / "t.fnt")


def freetype(path, font):
    """The same comparison made by FreeType, through Pillow, for glyphs that have a code point."""
    face, seen = ImageFont.truetype(str(path), 11), {}
    for key in (k for k in font if isinstance(k, int)):
        image = Image.new("1", (40, 40))
        draw = ImageDraw.Draw(image)
        draw.fontmode = "1"
        draw.text((10, 20), chr(key), 1, face, anchor="ls")
        pixels = image.load()
        seen[key] = (frozenset((x - 10, 19 - y) for y in range(40) for x in range(40) if pixels[x, y]), int(face.getlength(chr(key))))
    return seen


def encoded(font):
    return {k: v for k, v in font.items() if isinstance(k, int)}


def do_convert():
    shutil.rmtree(WORK, ignore_errors=True)
    shutil.rmtree(OUT / "cache", ignore_errors=True)
    WORK.mkdir(parents=True)
    title, console = g.title(), g.console()
    licence = ["Drawn for VCR", "Second line of the notice"]
    g.write_bdf(WORK / "title.bdf", licence)
    g.write_psf2(WORK / "console.psf")
    g.write_psf2(WORK / "oem.psf", table=False)
    g.write_hex(WORK / "console.hex")
    g.write_fnt_oem(WORK / "oem.fnt")
    wrong = (WORK / "title.bdf").read_text()
    wrong = wrong.replace("BBX 5 7 0 0\nBITMAP\n20\n50", "BBX 5 7 0 0\nBITMAP\n20\n70", 1).replace("ENCODING 86\nSWIDTH 545 0\nDWIDTH 6 0", "ENCODING 86\nSWIDTH 545 0\nDWIDTH 7 0", 1)
    (WORK / "wrong.bdf").write_text(wrong)

    facts = {"hand_written_bdf": {"own_reader": g.differences(title, g.read_bdf(WORK / "title.bdf")[0]), "freetype": g.differences(encoded(title), freetype(WORK / "title.bdf", title))}}

    # 1. BDF to BDF
    convert("title.bdf", "to", "again.bdf")
    back, comments = g.read_bdf(WORK / "again.bdf")
    facts["bdf_to_bdf"] = {"glyphs": len(back), "own_reader": g.differences(title, back), "freetype": g.differences(encoded(title), freetype(WORK / "again.bdf", title)), "comments": comments}

    # 2. Cell formats
    convert("console.psf", "to", "from_psf.hex")
    convert("console.hex", "to", "from_hex.psf", "-count=0", "-raw")
    convert("console.hex", "to", "from_hex.bdf")
    convert("console.hex", "to", "default.psf")
    raw, default = g.read_psf2(WORK / "from_hex.psf"), g.read_psf2(WORK / "default.psf")
    facts["psf_to_hex"] = g.differences(console, g.read_hex(WORK / "from_psf.hex"))
    facts["hex_to_psf_count0_raw"] = g.differences(console, {ord(text[0]): glyph for text, glyph in raw})
    facts["hex_to_bdf"] = g.differences(console, g.read_bdf(WORK / "from_hex.bdf")[0])
    facts["hex_to_psf_default"] = {"glyphs": len(default), "characters_in_unicode_table": sum(bool(text) for text, _ in default),
                                     "drawn_characters_at_their_position": sum(k < 256 and default[k][1] == glyph for k, glyph in console.items()),
                                     "slots_holding_the_solid_block": sum(glyph == console[0x2588] for _, glyph in default)}
    refused = run("monobit-convert", "title.bdf", "to", "title.hex")
    facts["proportional_to_hex"] = {"exit": refused.returncode, "says": refused.stderr.strip()}

    # 3. BMFont
    sheets = {}
    for folder, options in {"title": (), "xml": ("-descriptor=xml",), "grid": ("-grid",), "spacing": ("-spacing=2,2",), "padding": ("-padding=2,2,2,2",), "packed": ("-packed",), "sized": ("-image-size=128,128",)}.items():
        if folder == "xml":
            (WORK / folder).mkdir()
            convert("title.bdf", "to", "xml/t.fnt", "-format=bmfont", *options)
            continue
        font, tags, colours, sizes = bmfont("title.bdf", folder, *options)
        sheets[folder] = {"chars": len(font), "pages": [f"{w}x{h}" for w, h in sizes], **g.differences(title, font)}
        if folder == "title":
            facts["bmfont_colours"] = sorted(",".join(map(str, c)) for c in colours)
            facts["bmfont_common"] = {k: tags["common"][0][k] for k in ("lineHeight", "base")}
            facts["bmfont_page_file"] = tags["page"][0]["file"]
            facts["bmfont_xoffset_of_j"] = next(c["xoffset"] for c in tags["char"] if c["id"] == "106")
    facts["bmfont"] = sheets
    bmfont("title.bdf", "rerun")
    convert("title.bdf", "to", "rerun/t.fnt", "-format=bmfont", "-overwrite")
    facts["bmfont_second_run_with_overwrite"] = {"now_points_at": g.read_fnt(WORK / "rerun/t.fnt")["page"][0]["file"], "png_files": len(list((WORK / "rerun").rglob("*.png")))}

    # 4. Kerning, which BDF cannot hold: monobit's own text format, one pair added by hand
    convert("title.bdf", "to", "title.yaff")
    yaff = (WORK / "title.yaff").read_text()
    at = yaff.index("right-bearing: 1", yaff.index("'V':"))
    (WORK / "kerning.yaff").write_text(yaff[:at] + "right-bearing: 1\n    right-kerning: 'A' -2" + yaff[at + 16:])
    facts["kerning"] = [f"{k['first']} {k['second']} {k['amount']}" for k in bmfont("kerning.yaff", "kerning")[1]["kerning"]]
    convert("kerning.yaff", "to", "kerning.bdf")
    facts["kerning_to_bdf"] = "kern" if re.search("kern", (WORK / "kerning.bdf").read_text(), re.I) else "dropped, no warning"

    # 5. Fonts that carry no character set
    bmfont("console.psf", "console")
    direct = bmfont("oem.psf", "oem")[0]
    facts["oem_direct_ids"] = {"unicode": g.differences(console, direct)["missing"], "code_page_437": g.differences(g.console("oem"), {k: v for k, v in direct.items() if k in g.console("oem")})}
    for source, folder in (("oem.psf", "oem_label"), ("oem.fnt", "fnt_label")):
        font = bmfont(source, folder, edit=CP437, silent=False)[0]
        drop = 4 if source == "oem.fnt" else 0
        font = {k: (frozenset((x, y + drop) for x, y in shape), advance) for k, (shape, advance) in font.items()}
        facts[f"{folder}_ids"] = {**g.differences(console, {k: v for k, v in font.items() if k in console}), "other_chars_with_ink": sum(bool(v[0]) for k, v in font.items() if k not in console)}

    # 6. PCF, read by FreeType
    done = convert("title.bdf", "exclude", "-chars=😀", "to", "title.pcf")
    facts["pcf"] = {"warned": bool(done.stderr), "wrong_in_freetype": g.differences({k: v for k, v in encoded(title).items() if k not in (0x20, 0x1F600)}, freetype(WORK / "title.pcf", {k: 1 for k in encoded(title) if k not in (0x20, 0x1F600)}))["ink"]}

    convert("title.bdf", "subset", "-chars=A,V,g", "to", "latin.pcf")
    facts["pcf"]["latin_only_wrong_in_freetype"] = g.differences({k: title[k] for k in (0x41, 0x56, 0x67)}, freetype(WORK / "latin.pcf", {0x41: 1, 0x56: 1, 0x67: 1}))["ink"]

    # 7. monobit-banner
    def banner(font, text):
        done = run("monobit-banner", "--font", font, "--ink=@", "--paper=.", text)
        rows = done.stdout.splitlines()
        return done, {(x, -y) for y, row in enumerate(rows) for x, c in enumerate(row) if c == "@"}

    def settle(pixels):
        left, top = min(x for x, _ in pixels), max(y for _, y in pixels)
        return {(x - left, y - top) for x, y in pixels}

    done, pixels = banner("title.yaff", "jVA fig")
    facts["banner_yaff_matches_drawing"] = settle(pixels) == settle(g.draw(title, "jVA fig")[0])
    done, pixels = banner("title.yaff", "Q")
    facts["banner_missing_character"] = {"exit": done.returncode, "stderr": done.stderr, "ink_drawn": len(pixels)}
    done, pixels = banner("title.bdf", "A")
    facts["banner_bdf"] = {"exit": done.returncode, "says": done.stderr.strip()}
    done = run("monobit-convert", "title.bdf", "render", "-text=jVA fig")
    pixels = {(x, -y) for y, row in enumerate(done.stdout.splitlines()) for x, c in enumerate(row) if c == "@"}
    facts["render_bdf_matches_drawing"] = settle(pixels) == settle(g.draw(title, "jVA fig")[0])

    facts["wrong_input"] = {"bdf": g.differences(title, g.read_bdf(WORK / "wrong.bdf")[0]), "bmfont": g.differences(title, bmfont("wrong.bdf", "wrong")[0])}
    facts["version_command"] = run("monobit-convert", "--version").stdout.strip()
    facts["version_installed"] = version("monobit")
    (OUT / "facts.json").write_text(json.dumps(facts, indent=1, ensure_ascii=False))
    (OUT / "cases.json").write_text(json.dumps([dict(zip(("name", "font", "text", "scale", "filter"), c), font=f"fonts/{c[1]}") for c in CASES], ensure_ascii=False))


def reference(text, scale, source, drop):
    font = g.title() if source == "title" else g.console()
    line = 11 if source == "title" else 16
    baseline = 8 if source == "title" else 16
    image = Image.new("RGB", (480, 160), PAPER)
    kerning = {("V", "A"): -2}.items() if text == "VAVA" else ()
    for row, words in enumerate(text.split("\n")):
        for x, y in g.draw(font, words, kerning)[0]:
            left, top = 16 + x * scale, 16 + (drop + row * line + baseline - 1 - y) * scale
            image.paste(INK, (left, top, left + scale, top + scale))
    return image


def do_judge():
    facts = json.loads((OUT / "facts.json").read_text())
    capture = json.loads((OUT / "capture.json").read_text())
    shutil.rmtree(OUT / "reference", ignore_errors=True)
    (OUT / "reference").mkdir()
    exact, colours, frames, counts = {}, {}, {}, {}
    for index, (name, _, text, scale, _, source, drop, _) in enumerate(CASES):
        frame = Image.open(OUT / "frames" / f"frame-{index:04d}.png").convert("RGB")
        wanted = reference(text, scale, source, drop)
        wanted.save(OUT / "reference" / f"{name}.png")
        frames[name] = frame
        counts[name] = sum(a != b for a, b in zip(frame.get_flattened_data(), wanted.get_flattened_data()))
        exact[name] = counts[name] == 0
        colours[name] = {c for _, c in frame.getcolors(1 << 20)} <= {INK, PAPER}
    (OUT / "pixel-differences.json").write_text(json.dumps(counts, indent=1))
    same = lambda a, b: list(frames[a].get_flattened_data()) == list(frames[b].get_flattened_data())
    skipped = Image.new("RGB", (480, 160), PAPER)
    skipped.paste(reference("AV", 4, "title", 3))
    browser = {"matches_reference_exactly": exact, "cases_as_wanted": all(exact[c[0]] == c[7] for c in CASES),
               "only_two_colours": {k: colours[k] for k in ("title_4x", "linear_4x")},
               "linear_edges_change_with_spacing": not same("linear_4x", "linear_spacing_4x"),
               "emoji_left_out_entirely": list(frames["emoji_4x"].get_flattened_data()) == list(skipped.get_flattened_data()),
               "every_case_same_in_shuffled_order": capture["shuffled_matches_sequential"]}
    b = facts["bmfont"]
    held = {
        "hand_written_bdf_read_the_same_by_freetype": facts["hand_written_bdf"] == {"own_reader": CLEAN, "freetype": CLEAN},
        "bdf_to_bdf_keeps_every_glyph": facts["bdf_to_bdf"]["own_reader"] == facts["bdf_to_bdf"]["freetype"] == CLEAN,
        "psf_and_hex_keep_every_glyph": facts["psf_to_hex"] == facts["hex_to_psf_count0_raw"] == facts["hex_to_bdf"] == CLEAN,
        "bmfont_keeps_every_encoded_glyph": all(b[k] == {**b[k], "missing": ["ornament"], "extra": [], "ink": [], "advance": []} for k in ("title", "grid", "spacing")),
        "bmfont_ink_is_white_on_clear": facts["bmfont_colours"] == ["0,0,0,0", "255,255,255,255"],
        "kerning_reaches_bmfont": facts["kerning"] == ["86 65 -2"],
        "code_page_font_right_after_labelling": all(facts[k] == {**CLEAN, "other_chars_with_ink": 0} for k in ("oem_label_ids", "fnt_label_ids")),
        "pixijs_draws_wanted_cases_exactly": all(exact[c[0]] for c in CASES if c[7]),
        "banner_and_render_match_drawing": facts["banner_yaff_matches_drawing"] and facts["render_bdf_matches_drawing"],
        "wrong_input_is_caught": facts["wrong_input"]["bmfont"]["ink"] == ["U+0041"] and facts["wrong_input"]["bmfont"]["advance"] == ["U+0056"] and not exact["wrong_input_4x"],
        "psf_default_export_keeps_characters": facts["hex_to_psf_default"]["characters_in_unicode_table"] >= 12,
        "padding_keeps_pixels": b["padding"]["ink"] == [],
        "code_page_font_right_without_labelling": exact["console_oem_direct_2x"],
        "bdf_keeps_all_comments": len(facts["bdf_to_bdf"]["comments"]) == 2,
        "image_size_is_honoured": b["sized"]["pages"] == ["128x128"],
        "banner_opens_bdf": facts["banner_bdf"]["exit"] == 0,
    }
    failed = [k for k, v in held.items() if not v]
    print(json.dumps({"passed": f"{len(held) - len(failed)} of {len(held)}", "failed": failed, "checks": held, "browser": browser, "facts": facts}, indent=1, ensure_ascii=False))
    sheet = Image.new("RGB", (480 * 4 + 12, 160 * 4 + 12), (90, 90, 90))
    for index, (name, *_) in enumerate(CASES):
        tile = frames[name].copy()
        ImageDraw.Draw(tile).text((4, 146), name, (255, 255, 255))
        sheet.paste(tile, (index % 4 * 484, index // 4 * 164))
    sheet.save(OUT / "contact-sheet.png")


if __name__ == "__main__":
    if sys.argv[1] == "convert":
        do_convert()
    elif sys.argv[1] == "judge":
        do_judge()
    else:
        result = json.loads((g.ROOT / "expected" / "result.json").read_text())
        print("checks passed:", result["passed"])
        for name in result["failed"]:
            print("KNOWN FAIL:", name)
