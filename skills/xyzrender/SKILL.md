---
name: xyzrender
description: Draw a small molecule from XYZ or SDF coordinates as SVG or PNG, or turn it as a frame sequence, with xyzrender in Python. Load once xyzrender is chosen; plain rotation loops change scale, and wrong units or missing hydrogens give wrong bonds.
---

# xyzrender

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Molecule stills, and turns as one SVG or PNG per frame. For cinematic 3D use `molecular-nodes`.
- Validated on small molecules, 0.4.1, Linux x86_64; no movie.

## Check the chemistry first
| Input | What you get |
| --- | --- |
| XYZ in bohr, even with `--bohr` | loose atoms, no bonds, only a charge warning. Convert to angstrom yourself (untested) |
| Hydrogens missing | benzene with three triple bonds, **no warning** |
| Several frames or records | the first only, no warning |
| Header count too low | atoms dropped, no warning |
| SDF with wrong bonds | drawn as written; `load(path, rebuild=True)` works them out again |
| `cl`, `CL`, `D`, `O1` | an error; write `Cl`, `H`, `O` |

Compare `load(path).graph.edges(data="bond_order")` with a bond list you trust. Hydrogens on carbon are hidden; `hy=True` shows them.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| `load`, `render`, `--config`, `--rot` | [README](https://github.com/aligfellow/xyzrender#readme) | tested |
| Presets `tube`, `vdw`, `skeletal`; `dof`, `idx`, `transparent` | README | drawn once |
| `render_gif`, `--gif-rot` | README | writes `.gif` only, so encode frames with `ffmpeg`; quality untested |
| Proteins, crystals, orbitals, surfaces, overlays, SMILES, PDF | README | untested |

## Install and doctor
```sh
python3.12 -m venv .venv && .venv/bin/pip install xyzrender==0.4.1
.venv/bin/xyzrender --version
```
It also installs CairoSVG (LGPL-3.0). `vcr doctor` checks for the command.

## Smoke test
```sh
cd examples/xyzrender-molecule-turn && ./run.sh
# expect: xyzrender-molecule-turn: OK
```
Needs Playwright's Chromium.

## Turn with a fixed canvas
Without the `fixed_` keys, 24 frames had 12 canvas sizes and its scale varied by a factor of 1.18. The keys are in the source, not the README; recheck them after an upgrade.

```python
import numpy as np
from xyzrender import load, render

mol = load("caffeine.xyz")
points = np.array([p for _, p in mol.graph.nodes(data="position")])
centre = points.mean(axis=0)               # hidden atoms too
reach = np.linalg.norm(points - centre, axis=1).max() + 1.0   # angstrom
view = {"fixed_span": 2 * reach, "fixed_center": [*map(float, centre[:2])], "canvas_size": 800}
for k in range(24):
    svg = str(render(mol, config=view, orient=False, rot=f"x:-20,y:{k * 15}"))
    open(f"{k:02}.svg", "w").write(svg)
```
- **Always pass `orient=False`** (`--no-orient`). Auto-orientation overrides the view, and undoes a turn made in the coordinates.
- `rot` steps apply left to right; y is up, z towards you, positive anticlockwise.
- Command line: put the three keys in a JSON file and pass `--config view.json --no-orient --rot x:-20,y:15`.
- The canvas is square. Too small a span cuts atoms off without a warning; `vdw` spheres need more margin (untested).
- Fog follows each frame's depth, so far atoms fade and return. `fog=False` keeps colours steady.
- Don't render the 360 degree frame: `vcr rules info DELIVERY-LOOP-SEAM`. For spin near text: `MOTION-CAM-005`.

## PNG and other renderers
- `output="x.png"` renders at 300 dpi: an 800 canvas became 2500 x 2500. Rasterise the SVG at your size instead; `sharp`, Chromium and resvg agreed.
- `transparent=True` gives a clear background.

## Troubleshooting
- **SVG differs on every run:** gradient ids are random. PNGs repeat.
- **Labels of far atoms cover near ones** when the molecule is edge-on. Label a still.
- **`tube` shows no double bonds:** use the default or `skeletal`.

## Official docs
- [Repository and README](https://github.com/aligfellow/xyzrender)
- [0.4.1](https://pypi.org/project/xyzrender/0.4.1/)
