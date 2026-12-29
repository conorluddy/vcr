"""Planned faults and clean controls for `nakkash check`. Nothing here is rendered: some of these scenes flash."""
import json
import re
import subprocess
import sys
from pathlib import Path

BIN = sys.argv[1:]  # the command, with its network wrapper
OUT = Path("output/build/faults")
OUT.mkdir(parents=True, exist_ok=True)
FONT = "Inter-Bold"


def text(ident="t", words="Dana Okafor", size=22, x=100, y=200, fill="#FFFFFF", **more):
    return {"id": ident, "text": words, "font": f"{FONT} {size}", "fill": fill, "anchor": [0, 0], "position": [x, y], **more}


def rect(ident="r", size="200x100", x=100, y=300, fill="#C8102E", **more):
    return {"id": ident, "rect": size, "fill": fill, "anchor": [0, 0], "position": [x, y], **more}


def image(name, **more):
    return {"id": "i", "image": name, "box": [80, 80], "anchor": [0, 0], "position": [600, 200], **more}


def scene(*layers, **more):
    return {"nakkash": 1, "size": "960x540", "fps": 25, "dur": "2s", "bg": "#000000",
            "fonts": ["../inter-bold.ttf"], **more, "layers": list(layers)}


def grey(ratio):
    """The grey with this WCAG 2 contrast ratio on black, so luminance = ratio * 0.05 - 0.05."""
    level = ratio * 0.05 - 0.05
    value = round(255 * (1.055 * level ** (1 / 2.4) - 0.055))
    return f"#{value:02X}{value:02X}{value:02X}"


def blink(half, size="960x540", fill="#FFFFFF", under=(), x=0, y=0):
    """A block shown and hidden every `half` frames."""
    keys = [[f, (f // half) % 2, "hold"] for f in range(0, 50, half)]
    return scene(*under, rect(size=size, x=x, y=y, fill=fill, anim={"opacity": keys}))


LONG = "Hold this line for readers"  # 26 characters: 1.3 s at 20 a second
ok_text = text()
# name: (scene, expected finding or None, expected exit codes); rows with no documented promise are in UNPROMISED.
FAULTS = {
    "shape rests across the right edge": (scene(ok_text, rect(x=860)), "E offscreen", {1}),
    "text runs into the edge margin": (scene(text(x=20)), "W unsafe", {0}),
    "faint text, 1.5:1": (scene(text(fill=grey(1.5))), "E contrast", {1}),
    "large text just under 3:1 (2.7)": (scene(text(size=40, fill=grey(2.7))), "E contrast", {1}),
    "small text just under 4.5:1 (4.1)": (scene(text(size=11, fill=grey(4.1))), "E contrast", {1}),
    "26 characters shown 0.4 s": (scene(text(words=LONG, span="0f-10f")), "W text_hold", {0}),
    "full-frame flashing, 6 a second": (blink(2), "E flash", {1}),
    "full-frame flashing, 4 a second": (blink(3), "E flash", {1}),
    "two texts on top of each other": (scene(text(), text("u", "Head of Research", y=206)), "W overlap", {0}),
    "misspelt layer key": (scene(text(opactiy=0.5)), "opactiy", {2}),
    "misspelt animated property": (scene(text(anim={"opactiy": "0 -> 1 @0-10f"})), "opactiy", {2}),
    "misspelt scene key": (scene(ok_text, durr="3s"), "durr", {2}),
    "unknown easing": (scene(text(anim={"x": "100 -> 140 @0-20f out-cubix"})), "out-cubix", {2}),
    "missing image": (scene(ok_text, image("nowhere.png")), "nowhere.png", {1, 2}),
    "image file that is not an image": (scene(ok_text, image("fake.png")), "fake.png", {1, 2}),
    "missing font": (scene({**ok_text, "font": "Nosuch Sans 22 700"}), "Nosuch Sans", {1, 2}),
    "letters the font lacks": (scene(text(words="Dana 日本")), "日", {1, 2}),
}
UNPROMISED = {
    "layer starts after the end": scene(ok_text, text("late", y=300, span="3s-4s")),
    "layer wholly off the canvas": scene(ok_text, text("gone", x=2000)),
    "text hidden behind a later shape": scene(ok_text, rect(size="300x100", x=80, y=140)),
    "text always at opacity 0": scene(ok_text, text("clear", y=300, opacity=0)),
    "red flashes, equal luminance, 6 a second": blink(2, fill="#FF0000", under=(rect("base", "960x540", 0, 0, "#7F7F7F"),)),
    "same key twice in one layer": json.dumps(scene(ok_text)).replace('"fill": "#FFFFFF"', '"fill": "#FFFFFF", "fill": "#FF0000"'),
    "missing image on a layer never shown": scene(ok_text, image("nowhere.png", span="3s-4s")),
    "2:1 picture stretched into a square box": scene(ok_text, image("wide.png")),
}
# Added after the first run, once the flash rule's grid of 4 x 4 cells had been read in the source.
STRIPES = [rect(f"s{i}", "120x540", i * 120, 0, "#FFFFFF", check={"unsafe": "intended"},
                anim={"opacity": [[f, (f // 2 + i) % 2, "hold"] for f in range(0, 50, 2)]}) for i in range(8)]
UNPROMISED["whole frame flashing as swapped stripes, 6 a second"] = scene(*STRIPES)
UNPROMISED["block of 3 % of the frame flashing, 6 a second"] = blink(2, size="160x90", x=160, y=90)
CONTROLS = {
    "shape inside the safe area": scene(ok_text, rect(x=700)),
    "large text just over 3:1 (3.4)": scene(text(size=40, fill=grey(3.4))),
    "small text just over 4.5:1 (5)": scene(text(size=11, fill=grey(5))),
    "26 characters shown 1.6 s": scene(text(words=LONG, span="0f-40f")),
    "full-frame pulse, 2 a second": blink(6),
    "flashing on a fifth of the frame": blink(2, size="430x240"),
    "two texts apart": scene(text(), text("u", "Head of Research", y=240)),
    "known key, easing, image and letters": scene(text(words="Zoë Müller", opacity=0.95, anim={"x": "100 -> 140 @0-20f out-cubic"}),
                                                   image("../logo.png")),
}


def check(name, data):
    path = OUT / (re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-") + ".json")
    path.write_text(data if isinstance(data, str) else json.dumps(data, ensure_ascii=False))
    done = subprocess.run([*BIN, "check", str(path)], capture_output=True, text=True, timeout=60)
    lines = [x for x in (done.stdout + done.stderr).strip().splitlines() if x]
    return done.returncode, lines


def main():
    from PIL import Image
    (OUT / "fake.png").write_text("not a picture")
    Image.new("RGB", (160, 80), (46, 196, 182)).save(OUT / "wide.png")
    rows, raw = [], {}
    for name, (data, sign, codes) in FAULTS.items():
        code, raw[name] = check(name, data)
        found = any(sign in x for x in raw[name])
        verdict = "caught" if found and code in codes else "missed" if not found else "caught, other exit code"
        rows.append([name, "fault", verdict, code])
    for name, data in UNPROMISED.items():
        code, raw[name] = check(name, data)
        clean = code == 0 and all(x.startswith("OK") for x in raw[name])
        rows.append([name, "not promised", "silent" if clean else "reported", code])
    for name, data in CONTROLS.items():
        code, raw[name] = check(name, data)
        clean = code == 0 and all(x.startswith("OK") for x in raw[name])
        rows.append([name, "control", "clean" if clean else "false alarm", code])
    Path("output/faults-raw.json").write_text(json.dumps(raw, indent=1, ensure_ascii=False) + "\n")
    Path("output/faults.json").write_text("[\n" + ",\n".join(" " + json.dumps(r) for r in rows) + "\n]\n")


main()
