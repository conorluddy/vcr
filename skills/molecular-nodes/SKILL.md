---
name: molecular-nodes
description: Render a protein structure file (PDB or mmCIF) as a 3D still or turntable with Molecular Nodes in Python, without a window. Load before the first render, because the defaults abort without a GPU, leave a black pixel mid-frame, and show the wrong model.
---

# Molecular Nodes

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Protein stills and turntables. For flat small molecules use `xyzrender`.
- Validated: 520.3.0, bpy 5.2.6, Cycles on CPU, 112 atoms, Linux x86_64. A GPU, EEVEE and macOS are untested.
- **GPL-3.0-or-later**, as are nodebpy and Blender. Rendered pictures are a separate matter for a person to judge.

## Silent failures
| Case | What happens |
| --- | --- |
| No GPU | first render aborts, exit 134, even with Cycles on CPU |
| Preset compositor | one black pixel mid-frame |
| Second `Canvas()` | keeps earlier molecules; name the template |
| Several models | scene frame 1 shows model 2 |
| Misspelt selection | styles **every** atom, with a warning |
| Selection matching nothing | draws nothing, no warning |
| mmCIF helix id without `HELX` | drawn as loop |
| Ligand without `CONECT`, or in mmCIF | bonds missing |
| Altlocs | first kept, not likeliest |
| Nanometres | ten times too small |

Check `mol.select("chainID B").sum()` before styling.

## Capability map
[Documentation](https://bradyajohnston.github.io/MolecularNodes/)

| Area | VCR |
| --- | --- |
| `Molecule.load`, `add_style`, `set_color`, `Canvas.snapshot`, `animation` | tested |
| `cartoon`, `ball_and_stick`, `spheres` | tested |
| `Molecule.fetch` | needs a network; keep files in the project |
| `record`, surfaces, trajectories, density, annotations | untested |

## Install and doctor
```sh
python3.13 -m venv .venv
.venv/bin/pip install "molecularnodes[bpy]==520.3.0" bpy==5.2.6 databpy==0.13.0
.venv/bin/python -c "import molecularnodes"
```
Python 3.13 only; 1.6 GB installed. `vcr doctor` does not check it.

## Smoke test
```sh
cd examples/molecular-nodes-structure-render && ./run.sh
# expect: molecular-nodes-structure-render: OK
```

## Turntable
```python
import bpy, math, molecularnodes as mn, numpy as np

cv = mn.Canvas(template="Molecular Nodes", engine=mn.scene.Cycles(samples=32, device="CPU"),
               resolution=(640, 360), view_transform="Standard")
cv.scene.render.use_compositing = False   # also drops annotations
cv.scene.cycles.seed = 7
mol = mn.Molecule.load("protein.pdb")
mol.update_with_scene = False   # timeline must not step through models
mol.frame = 0   # first model
mol.set_color("#2F6FDE", "chainID A")
mol.add_style("cartoon", selection="protein")

p = np.array(mol.position)
centre = (p.min(0) + p.max(0)) / 2
pivot = bpy.data.objects.new("pivot", None)
cv.scene.collection.objects.link(pivot)
pivot.location, mol.object.parent, mol.object.location = centre, pivot, -centre
n, swept = 48, []
for k in range(n):
    a = 2 * math.pi * k / n
    pivot.rotation_euler = (0, 0, a)
    pivot.keyframe_insert("rotation_euler", frame=k + 1)
    c, s = math.cos(a), math.sin(a)
    swept.append((p - centre) @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]) + centre)
cv.look_at(np.concatenate(swept), viewpoint=(78, 0, 0), margin=0.12)   # once
for k in range(1, n + 1):
    cv.snapshot(f"{k:04d}.png", frame=k)
```
- Any frame alone, or in another order, gave the same pixels.
- `look_at` on each frame moves the camera, so the size pulses.
- One unit is 10 angstrom, axes as in the file.
- The default transform, AgX, shifts given colours: `vcr rules info LIGHT-TONEMAP-EXPLICIT`.
- No 360 degree frame: `vcr rules info DELIVERY-LOOP-SEAM`.

## Troubleshooting
- **"Couldn't open libEGL.so.1":** compositing is on, or the engine is EEVEE, the default.
- **Dark smudge on a helix's cut end:** seen in the cartoon; more samples do not help.

## Official docs
- [Repository](https://github.com/BradyAJohnston/MolecularNodes), [520.3.0](https://pypi.org/project/molecularnodes/520.3.0/)
