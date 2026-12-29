"""Everything that uses xyzrender. Pictures and answers go to output/; judge.py decides what they are worth."""
import hashlib
import json
import logging
import math
import re
import subprocess
import sys
from collections import Counter
from importlib.metadata import version
from pathlib import Path

sockets = []
sys.addaudithook(lambda event, args: sockets.append(event) if event.startswith("socket.") else None)

import numpy as np  # noqa: E402
from resvg_py import svg_to_bytes  # noqa: E402
from xyzrender import build_config, load, render, render_gif  # noqa: E402

from molecules import ATOMS, benzene_sdf, to_xyz  # noqa: E402

OUT = Path("output")
SIZE, TILT, STEP = 800, -20, 15
warnings = []


class Keep(logging.Handler):
    def emit(self, record):
        warnings.append(record.getMessage())


logging.getLogger("xyzrender").addHandler(Keep(logging.WARNING))
logging.getLogger("xyzgraph").addHandler(Keep(logging.WARNING))


def write(name, text):
    path = OUT / "input" / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    return path


def viewport(atoms, margin=1.0):
    """Centre of the turn and a span that holds every atom at every angle, plus a margin in angstrom each side."""
    points = np.array([a[1:] for a in atoms])
    centre = points.mean(axis=0)
    return {"fixed_span": 2 * (float(np.linalg.norm(points - centre, axis=1).max()) + margin),
            "fixed_center": [float(centre[0]), float(centre[1])]}


def plain_ids(svg):
    """Gradient ids are random for each render; number them in order instead."""
    seen = {}
    return re.sub(r"x[0-9a-f]{32}", lambda m: seen.setdefault(m[0], f"id{len(seen)}"), svg)


def frames(name, **style):
    mol = load(OUT / "input" / f"{name}.xyz")
    config = viewport(ATOMS[name]) | {"canvas_size": SIZE}
    return [str(render(mol, config=config, orient=False, rot=f"x:{TILT},y:{k * STEP}", **style)) for k in range(360 // STEP)]


def png(svg, size=SIZE):
    return svg_to_bytes(svg_string=svg, width=size, height=size)


def digest(data):
    return hashlib.sha256(data).hexdigest()


for name, atoms in ATOMS.items():
    write(f"{name}.xyz", Path("caffeine.xyz").read_text() if name == "caffeine" else to_xyz(atoms))

FLAT = {"gradient": False, "fog": False, "hy": True}
sets = {"caffeine": frames("caffeine", **FLAT), "CHFClBr": frames("CHFClBr", **FLAT), "turn": frames("caffeine")}
hashes = {f"{name}-{k:02}": [digest(plain_ids(svg).encode()), digest(png(svg))] for name, svgs in sets.items() for k, svg in enumerate(svgs)}
if "--repeat" in sys.argv:
    print(json.dumps(hashes))
    sys.exit()

for name, svgs in sets.items():
    (OUT / name).mkdir(exist_ok=True)
    for k, svg in enumerate(svgs):
        (OUT / name / f"{k:02}.svg").write_text(svg)
        (OUT / name / f"{k:02}.png").write_bytes(png(svg))
tool = {"versions": {p: version(p) for p in ("xyzrender", "xyzgraph", "resvg_py", "rdkit", "numpy")}, "tilt": TILT, "step": STEP,
        "view": {name: viewport(ATOMS[name]) for name in ("caffeine", "CHFClBr")}, "hashes": hashes}

# The obvious loop: the same turn with nothing fixed.
mol = load(OUT / "input" / "caffeine.xyz")
(OUT / "plain").mkdir(exist_ok=True)
for k in range(360 // STEP):
    render(mol, orient=False, rot=f"x:{TILT},y:{k * STEP}", output=OUT / "plain" / f"{k:02}.svg")

# The same frames from the command line.
settings = write("view.json", json.dumps(viewport(ATOMS["caffeine"]) | {"canvas_size": SIZE}))
tool["cli_same"] = []
for k in (0, 5, 17):
    target = OUT / "input" / f"cli{k}.svg"
    subprocess.run([str(Path(sys.executable).parent / "xyzrender"), str(OUT / "input" / "caffeine.xyz"), "--config", str(settings), "--no-orient",
                    "--rot", f"x:{TILT},y:{k * STEP}", "-o", str(target)], check=True, capture_output=True)
    tool["cli_same"].append(plain_ids(target.read_text()) == plain_ids(sets["turn"][k]))

# Stills whose bonds the judge reads. Turned a little so that no two bonds share a line.
for name, atoms in ATOMS.items():
    view = viewport(atoms) | {"canvas_size": 1600}
    (OUT / "input" / f"bonds {name}.svg").write_text(str(render(OUT / "input" / f"{name}.xyz", config=view, orient=False, rot="x:-20,y:15", **FLAT)))
tool["bond_views"] = {name: viewport(atoms) for name, atoms in ATOMS.items()}


# Traps.
def attempt(path, **options):
    """What xyzrender does with an input: atoms and bond orders it draws, what it warns, or the error it raises."""
    warnings.clear()
    try:
        m = load(path, **options)
        svg = str(render(m))
    except Exception as error:  # noqa: BLE001
        return {"error": f"{type(error).__name__}: {str(error).replace(str(path), 'FILE')}"}
    orders = Counter(f"{float(d['bond_order']):g}" for _, _, d in m.graph.edges(data=True))
    return {"atoms": m.graph.number_of_nodes(), "bonds_by_order": dict(sorted(orders.items())), "circles": svg.count("<circle"),
            "warned": [w.split(";")[0] for w in dict.fromkeys(warnings)]}


benzene, water = ATOMS["benzene"], to_xyz(ATOMS["water"])
bohr = write("bohr.xyz", to_xyz(benzene, 1 / 0.529177210903))
heavy = [a for a in benzene if a[0] == "C"]
traps = {
    "benzene": attempt(OUT / "input" / "benzene.xyz"),
    "bohr read as angstrom": attempt(bohr), "bohr with bohr=True": attempt(bohr, bohr=True),
    "nanometres read as angstrom": attempt(write("nm.xyz", to_xyz(benzene, 0.1))),
    "two frames, water then ethene": attempt(write("frames.xyz", water + to_xyz(ATOMS["ethene"]))),
    "header says 2 atoms, file has 3": attempt(write("short.xyz", water.replace("3\n", "2\n", 1))),
    "header says 4 atoms, file has 3": attempt(write("long.xyz", water.replace("3\n", "4\n", 1))),
    "benzene without hydrogens": attempt(write("heavy.xyz", to_xyz(heavy))),
    "two carbons 1.95 apart": attempt(write("stretched.xyz", to_xyz([("C", 0, 0, 0), ("C", 1.95, 0, 0)]))),
    "two oxygens in one place": attempt(write("same.xyz", to_xyz([("O", 0, 0, 0), ("O", 0, 0, 0), ("H", 0.96, 0, 0)]))),
    "water stretched 1.6 times": attempt(write("wide.xyz", to_xyz(ATOMS["water"], 1.6))),
    "sdf": attempt(write("ok.sdf", benzene_sdf([2, 1] * 3))), "sdf with all ring bonds single": attempt(write("wrong.sdf", benzene_sdf([1] * 6))),
    "sdf wrong, rebuild=True": attempt(OUT / "input" / "wrong.sdf", rebuild=True),
    "sdf with two records": attempt(write("two.sdf", benzene_sdf([4] * 6) + benzene_sdf([1] * 6))),
}
for label, symbol in (("Xx", "Xx"), ("cl", "cl"), ("CL", "CL"), ("D", "D"), ("O1", "O1"), ("8", "8")):
    traps[f"element {label}"] = attempt(write("element.xyz", water.replace("O ", f"{symbol} ", 1)))
nitrate = [("N", 0, 0, 0)] + [("O", 1.25 * math.cos(a), 1.25 * math.sin(a), 0) for a in (0, 2 * math.pi / 3, 4 * math.pi / 3)]
traps["nitrate, charge=-1"] = attempt(write("nitrate.xyz", to_xyz(nitrate)), charge=-1)
tool["traps"] = traps

# The second format, drawn the same way.
aromatic = write("aromatic.sdf", benzene_sdf([4] * 6))
view = viewport(benzene)
same = [plain_ids(str(render(path, config=view, orient=False, rot="x:-20,y:15", hy=True))) for path in (aromatic, OUT / "input" / "benzene.xyz")]
pictures = OUT / "input"
(pictures / "bonds from sdf.svg").write_text(same[0])
(pictures / "bonds from xyz.svg").write_text(same[1])

# Orientation: left on, it chooses its own view, and undoes a turn made in the coordinates.
(pictures / "auto.svg").write_text(str(render(OUT / "input" / "CHFClBr.xyz", hy=True, fog=False, gradient=False)))
a = math.radians(40)
turned = [(s, x * math.cos(a) + z * math.sin(a), y, -x * math.sin(a) + z * math.cos(a)) for s, x, y, z in ATOMS["caffeine"]]
turned_file = write("turned.xyz", to_xyz(turned))
(pictures / "auto original.svg").write_text(str(render(mol)))
(pictures / "auto turned.svg").write_text(str(render(turned_file)))
(pictures / "fixed with auto.svg").write_text(str(render(mol, config=viewport(ATOMS["caffeine"]) | {"canvas_size": SIZE}, orient=True, hy=True)))
warnings.clear()
(pictures / "small span.svg").write_text(str(render(mol, config={"fixed_span": 6.0, "fixed_center": viewport(ATOMS["caffeine"])["fixed_center"]}, orient=False)))
tool["small_span_warned"] = list(warnings)
for name, path in (("no bonds", bohr), ("wrong bonds", OUT / "input" / "heavy.xyz")):
    (pictures / f"{name}.svg").write_text(str(render(path, config=view, orient=False)) if name == "wrong bonds" else str(render(path)))

# Output formats.
tool["animation"] = {}
for target in ("turn.mp4", "turn.png"):
    try:
        render_gif(OUT / "input" / "water.xyz", gif_rot="y", rot_frames=2, output=OUT / "input" / target)
        tool["animation"][target] = "written"
    except ValueError as error:
        tool["animation"][target] = str(error)
render(mol, config=viewport(ATOMS["caffeine"]) | {"canvas_size": SIZE}, orient=False, output=pictures / "still.png")

# Styles, and pictures for the other renderers.
for style in ("default", "tube", "vdw", "paton", "skeletal"):
    (pictures / f"style {style}.svg").write_text(str(render(mol, config=style, canvas_size=SIZE)))
view = viewport(ATOMS["caffeine"]) | {"canvas_size": SIZE}
for name, options in {"default": {}, "blur": {"dof": True}, "labels": {"idx": True}, "vdw": {"vdw": True}}.items():
    svg = str(render(mol, config=view, orient=False, rot=f"x:{TILT},y:75", **options))
    (pictures / f"other {name}.svg").write_text(svg)
    (pictures / f"other {name} resvg.png").write_bytes(png(svg))
(pictures / "clear.png").write_bytes(png(str(render(mol, config=view, orient=False, transparent=True))))
tool["sockets"] = sorted(set(sockets))
(OUT / "tool.json").write_text(json.dumps(tool, indent=1))
