"""The schematic, as an ordered list of (element name, element) added one at a time.

A sine source drives an RC low-pass; a unity-gain op-amp buffers the capacitor voltage.
"""
import base64
from pathlib import Path

import schemdraw
import schemdraw.elements as elm

schemdraw.use("svg")  # Otherwise the backend depends on whether Matplotlib is importable.

FONT = "VCR Inter"
FILES = Path(__file__).parent / "node_modules/@fontsource/inter/files"


def font_style():
    """An @font-face carried inside the SVG, so the file needs no installed font."""
    faces = []
    for subset, unicode_range in (("latin", "U+0000-00FF"), ("greek", "U+0370-03FF")):
        data = base64.b64encode((FILES / f"inter-{subset}-400-normal.woff2").read_bytes()).decode()
        faces.append(f'@font-face{{font-family:"{FONT}";src:url(data:font/woff2;base64,{data}) format("woff2");unicode-range:{unicode_range}}}')
    return f"<style>{''.join(faces)}</style>"


def build(steps=None, font=FONT, resistor_shift=0.0):
    """Return a Drawing holding the first `steps` elements. `resistor_shift` breaks the circuit on purpose."""
    dwg = schemdraw.Drawing(show=False)
    dwg.config(font=font)
    if font == FONT:
        dwg.add_svgdef(font_style())
    placed = {}
    parts = [
        ("V1", lambda: elm.SourceSin().up().label("$V_{in}$")),
        ("R1", lambda: elm.Resistor().at((resistor_shift, 3)).right().label("R1\n1.6 kΩ")),
        ("C1", lambda: elm.Capacitor().at((3, 3)).down().label("C1\n100 nF", loc="bottom")),
        ("return", lambda: elm.Line().to((0, 0))),
        ("ground", lambda: elm.Ground()),
        ("node", lambda: elm.Dot().at((3, 3))),
        ("tap", lambda: elm.Line().at((3, 3)).right(2)),
        ("U1", lambda: elm.Opamp(leads=True).right().anchor("in2").label("U1", loc="center", ofst=(0.1, 0))),
        ("feedback up", lambda: elm.Line().at(placed["U1"].in1).up(1)),
        ("feedback over", lambda: elm.Line().right().tox(placed["U1"].out)),
        ("feedback down", lambda: elm.Line().down().toy(placed["U1"].out)),
        ("output", lambda: elm.Line().at(placed["U1"].out).right(1)),
        ("output pin", lambda: elm.Dot(open=True).label("$V_{out}$", loc="right")),
    ]
    for name, make in parts[:steps]:
        placed[name] = dwg.add(make())
    return dwg, [name for name, _ in parts]


def svg(**options):
    return build(**options)[0].get_imagedata("svg").decode()
