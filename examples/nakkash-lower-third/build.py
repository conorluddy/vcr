"""Build inputs in output/build: the font as TTF, the logo, the scene, its transparent twin and the wrong scenes."""
import json
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image

out = Path("output/build")
out.mkdir(parents=True, exist_ok=True)
font = TTFont(sys.argv[1])
font.flavor = None
# The npm file holds the bold outlines (weight class 700) but calls itself Inter-Regular; nakkash finds a face by name.
for ident, value in {2: "Bold", 4: "Inter Bold", 6: "Inter-Bold"}.items():
    font["name"].setName(value, ident, 3, 1, 0x409)
font.save(out / "inter-bold.ttf")

QUADS = [(230, 57, 70), (42, 157, 143), (69, 123, 157), (244, 162, 97)]


def logo(path: Path, quads) -> None:
    image = Image.new("RGB", (80, 80))
    for i, colour in enumerate(quads):
        image.paste(colour, (i % 2 * 40, i // 2 * 40, i % 2 * 40 + 40, i // 2 * 40 + 40))
    image.save(path)


logo(out / "logo.png", QUADS)
logo(out / "logo-mirrored.png", [QUADS[1], QUADS[0], QUADS[3], QUADS[2]])
text = Path("scenes/lower-third.json").read_text()
(out / "main.json").write_text(text)


def variant(name: str, layer: str | None, **changes) -> None:
    scene = json.loads(text)
    if layer is None:
        del scene["bg"]
        scene.update(changes)
    else:
        next(x for x in scene["layers"] if x["id"] == layer).update(changes)
    (out / f"{name}.json").write_text(json.dumps(scene))


variant("no-bg", None)
variant("alpha", None, bg="#00000000")
variant("wrong-place", "plate", position=[56, 380])
variant("wrong-ease", "plate", anim={"scale-x": "0 -> 1 @0-16f in-out-cubic"})
variant("wrong-colour", "pip", fill="#2EC4C6")
variant("wrong-size", "title", font="Inter-Bold 46")
variant("wrong-time", "marker", anim={"x": "48 -> 128 @2-42f cubic(.65,0,.35,1)"})
variant("wrong-image", "logo", image="logo-mirrored.png")
