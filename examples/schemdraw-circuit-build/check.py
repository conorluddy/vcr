"""Writes the SVGs for every step and checks the circuit that comes back out of the finished file."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from xml.etree import ElementTree as ET

import schemdraw

import circuit
import netlist

HERE = Path(__file__).parent
OUT = HERE / "output"
# Typed by hand from the circuit diagram, not taken from circuit.py. Pin a is where the symbol's first lead starts.
HAND_NETLIST = [
    ["ground.a", "capacitor.b", "source.a"],
    ["source.b", "resistor.a"],
    ["resistor.b", "capacitor.a", "opamp.+"],
    ["opamp.-", "opamp.out"],
]
EXPECTED_NETS = sorted(sorted(net) for net in HAND_NETLIST)
EXPECTED_TEXTS = sorted(["Vin", "R1\n1.6 kΩ", "C1\n100 nF", "U1", "Vout"])


def viewbox(svg):
    return re.search(r'viewBox="([^"]+)"', svg)[1]


def with_canvas_of(svg, final):
    """Give a partial drawing the finished drawing's viewBox and size."""
    for name in ("viewBox", "width", "height"):
        value = re.search(rf' {name}="([^"]+)"', final)[1]
        svg = re.sub(rf' {name}="[^"]+"', f' {name}="{value}"', svg, count=1)
    return svg


def tag_steps(steps):
    """Mark each node of the finished SVG with the step that first drew it."""
    final = ET.fromstring(steps[-1])
    drawings = [[ET.tostring(node) for node in ET.fromstring(svg)] for svg in steps]
    for node in final:
        markup = ET.tostring(node)
        if node.tag != netlist.SVG + "style":
            node.set("data-step", str(next(i for i, drawing in enumerate(drawings) if markup in drawing)))
    return ET.tostring(final, encoding="unicode")


def in_process(code, **env):
    return subprocess.run([sys.executable, "-c", code], cwd=HERE, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1", **env}, capture_output=True, text=True, check=True).stdout


final = circuit.svg()
names = circuit.build()[1]
steps = [circuit.svg(steps=n + 1) for n in range(len(names))]
for folder, drawings in {"own-canvas": steps, "final-canvas": [with_canvas_of(s, final) for s in steps]}.items():
    (OUT / folder).mkdir(parents=True, exist_ok=True)
    for i, svg in enumerate(drawings):
        (OUT / folder / f"{i:02d}.svg").write_text(svg, encoding="utf-8")
(OUT / "circuit.svg").write_text(final, encoding="utf-8")
(OUT / "circuit-tagged.svg").write_text(tag_steps(steps), encoding="utf-8")
(OUT / "circuit-no-font-face.svg").write_text(re.sub(r"<style>.*?</style>", "", final, flags=re.S), encoding="utf-8")
(OUT / "circuit-default-font.svg").write_text(circuit.svg(font="sans-serif"), encoding="utf-8")

read = netlist.read((OUT / "circuit.svg").read_text(encoding="utf-8"))
broken = netlist.read(circuit.svg(resistor_shift=0.05))
ends = [p for wire in read["wires"] for p in wire] + [p for _, pins in read["parts"] for p in pins.values()]

# Each probe is one label at the right-hand edge, so nothing else can widen the canvas.
probes = ["1.6 kΩ", "Vout", "Oscillator output", "Comparator", "WiFi module", "mmmmmmmm", "WWWWWWWW", "MMMMMMMM", "OOOOOOOO", "wwwwwwww", "@@@@@@@@"]
(OUT / "probes").mkdir(exist_ok=True)
for i, text in enumerate(probes):
    for font in (circuit.FONT, "sans-serif"):
        dwg = schemdraw.Drawing(show=False)
        dwg.config(font=font)
        if font == circuit.FONT:
            dwg.add_svgdef(circuit.font_style())
        dwg.add(schemdraw.elements.Dot().label(text, loc="right"))
        dwg.save(str(OUT / "probes" / f"{i:02d}-{'inter' if font == circuit.FONT else 'default'}.svg"))
(OUT / "probes.json").write_text(json.dumps(probes, ensure_ascii=False))

draw = "import circuit, sys; sys.stdout.reconfigure(encoding='utf-8'); sys.stdout.write(circuit.svg())"
hidden = "import sys; sys.modules['matplotlib'] = None; " + draw
default = "import schemdraw, schemdraw.elements as e\nd = schemdraw.Drawing(show=False); d.add(e.Resistor()); s = d.get_imagedata('svg').decode()\nprint('matplotlib' if 'matplotlib' in s.lower() else 'svg')"

viewer = OUT / "viewer"
viewer.mkdir(exist_ok=True)
for name in ("xdg-open", "open"):
    (viewer / name).write_text('#!/bin/sh\necho "$1" >> "$VIEWER_LOG"\n')
    (viewer / name).chmod(0o755)


def opened(show):
    log = OUT / f"viewer-{show}.log"
    log.unlink(missing_ok=True)
    in_process(f"import schemdraw, schemdraw.elements as e\nschemdraw.use('svg')\nwith schemdraw.Drawing(show={show}) as d:\n e.Resistor()\nd.save('output/viewer/shown.svg')", PATH=f"{viewer}:{os.environ['PATH']}", VIEWER_LOG=str(log), TMPDIR=str(viewer))
    return len(log.read_text().splitlines()) if log.exists() else 0


boxes = [viewbox(s) for s in steps]
result = {
    "version": schemdraw.__version__,
    "parts": sorted(kind for kind, _ in read["parts"]),
    "nets": read["nets"],
    "nets_match_hand_netlist": read["nets"] == EXPECTED_NETS,
    "loop_closes_without_the_source": netlist.loop_without("source", read),
    "junction_dots_on_a_connection": all(any(netlist.near(c, p) for p in ends) for c, _ in read["dots"]),
    "resistor_moved_1_8_units": {"nets_match_hand_netlist": broken["nets"] == EXPECTED_NETS, "loop_closes": netlist.loop_without("source", broken), "nets": broken["nets"]},
    "texts": read["texts"],
    "texts_match": read["texts"] == EXPECTED_TEXTS,
    "same_bytes_in_a_new_process": in_process(draw) == final,
    "same_bytes_without_matplotlib": in_process(hidden) == final,
    "backend_when_not_pinned": in_process(default).strip(),
    "backend_when_not_pinned_without_matplotlib": in_process("import sys; sys.modules['matplotlib'] = None\n" + default).strip(),
    "viewer_opened": {"show=True": opened(True), "show=False": opened(False)},
    "steps": names,
    "viewboxes": [[round(float(v), 1) for v in box.split()] for box in boxes],
    "distinct_viewboxes": len(set(boxes)),
}
(OUT / "drawing.json").write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
must = ["nets_match_hand_netlist", "loop_closes_without_the_source", "junction_dots_on_a_connection", "texts_match", "same_bytes_in_a_new_process", "same_bytes_without_matplotlib"]
failed = [name for name in must if result[name] is not True]
if result["resistor_moved_1_8_units"]["nets_match_hand_netlist"]:
    failed.append("the broken circuit passed the netlist check")
if result["viewer_opened"] != {"show=True": 1, "show=False": 0}:
    failed.append("viewer")
if failed:
    sys.exit(f"FAIL: {failed}\n{json.dumps(result, indent=1, ensure_ascii=False)}")
