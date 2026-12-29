"""Give ezu one wrong or awkward input at a time and record what it does. Usage: traps.py EZU WORK_DIR FACTS.json"""
import json, pathlib, subprocess, sys

import numpy as np
from PIL import Image

ezu, work, facts_path = sys.argv[1], pathlib.Path(sys.argv[2]), sys.argv[3]
style = (work / "style.json").read_text()
LENIENT = (', "on-missing": "error"', "")
SHIPPED = (work / "shipped.json").read_text().replace("file:brushes/", "file:")


def run(name, args, *edits, text=style, command="tile"):
    for old, new in edits:
        assert old in text, old
        text = text.replace(old, new)
    path, out = work / f"trap-{name}.json", work / f"trap-{name}.png"
    path.write_text(text)
    out.unlink(missing_ok=True)
    args = args + ([str(path)] if command == "check" else ["--style", str(path), "--out", str(out)])
    done = subprocess.run([ezu, command, *args], capture_output=True, text=True, timeout=120, env=ENV)
    return done.returncode, (np.asarray(Image.open(out).convert("RGB")).astype(int) if out.exists() else None), done.stderr


import os
ENV = {**os.environ, "NO_COLOR": "1"}
TILE = ["--tile", "7/60/41"]
WATER = '"water_f": { "op": "features", "source": "basemap", "layer": "water" }'
_, base, _ = run("base", TILE)
sea = lambda px: bool((px[..., 2] > px[..., 0]).any())
facts = {}


def describe(name, code, px, log):
    facts[name] = {
        "refused": code != 0, "wrote_file": px is not None, "warned": " WARN " in log,
        "same_as_correct": bool(px is not None and px.shape == base.shape and (px == base).all()),
        "sea_painted": sea(px) if px is not None else None,
    }


misspelt = (WATER, WATER.replace('"layer": "water"', '"layer": "watr"'))
describe("correct", 0, base, "")
describe("layer_misspelt", *run("layer", TILE + ["--strict"], misspelt))
code, _, log = run("layer-check", ["--strict"], misspelt, command="check")
facts["layer_misspelt"]["check_strict_refuses"] = code != 0
for name, edit in (("right", []), ("misspelt", [misspelt])):
    out = work / f"trap-features-{name}.geojson"
    run(f"features-{name}", TILE + ["--features", f"water_f={out}"], *edit)
    facts["correct" if name == "right" else "layer_misspelt"]["exported_water_features"] = len(json.loads(out.read_text())["features"])
describe("source_misspelt", *run("source", TILE, (WATER, WATER.replace('"basemap"', '"basemp"'))))
describe("property_misspelt", *run("property", TILE, ('["get", "name"]', '["get", "nme"]')))
describe("field_misspelt", *run("field", TILE, ('"radius-px": 7,', '"radius-px": 7, "hardnes": 1,')))
describe("dab_seed", *run("dab-seed", TILE, ('"radius-px": 7,', '"radius-px": 7, "seed": 3,')))
describe("tile_missing_default", *run("missing", ["--tile", "7/0/0"], LENIENT))
describe("tile_missing_on_missing_error", *run("missing-error", ["--tile", "7/0/0"]))
describe("zoom_4_below_data_default", *run("z4", ["--tile", "4/7/5"], LENIENT))
describe("zoom_4_below_data_on_missing_error", *run("z4-error", ["--tile", "4/7/5"]))
describe("zoom_9_above_data", *run("z9", ["--tile", "9/241/165"]))
describe("lat_lon_swapped_box_default", *run("swapped", ["--bbox=53.3,-7,53.4,-6", "--zoom", "7"], LENIENT, command="bbox"))
describe("shipped_style_hosted_basemap_blocked", *run("shipped", TILE, text=SHIPPED))
describe("shipped_style_local_archive", *run("shipped-local", TILE + ["--pmtiles", str(work / "tiles.pmtiles")], text=SHIPPED))
describe("font_file_missing", *run("font", TILE, ("inter.ttf", "nofont.ttf")))
describe("font_woff2", *run("woff2", TILE, ("inter.ttf", "inter.woff2")))
describe("letters_not_in_font", *run("letters", TILE, ('["get", "name"]', '["concat", ["get", "name"], " \u6771\u4eac"]')))
json.dump(facts, open(facts_path, "w"), indent=1)
