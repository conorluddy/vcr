"""Everything that touches Molecular Nodes. Each mode runs in its own process: main, again, alone, control, traps, eevee, compositor, nocamera, badpath."""

import json
import sys
import time
import warnings
from pathlib import Path

CONNECTIONS = []
sys.addaudithook(lambda event, args: CONNECTIONS.append(str(args[1])) if event in ("socket.connect", "socket.getaddrinfo") else None)
warnings.filterwarnings("ignore", category=FutureWarning)

import bpy  # noqa: E402
import molecularnodes as mn  # noqa: E402
import numpy as np  # noqa: E402

import structure  # noqa: E402

OUT = Path(__file__).resolve().parent / "output"
FRAMES = 12
SIZE = (256, 144)
CHAIN_A, CHAIN_B, LIGAND = "#2F6FDE", "#E8743B", "#F2C14E"


def canvas(size, samples, view="Standard", denoise=False):
    # Naming the template empties the scene. A bare Canvas() keeps every molecule already loaded.
    cv = mn.Canvas(template="Molecular Nodes", engine=mn.scene.Cycles(samples=samples, device="CPU", denoise=denoise, denoise_gpu=False), resolution=size, view_transform=view, background=(0.012, 0.016, 0.03, 1))
    # The preset's compositor only overlays annotations. It wants a GPU, without which the process aborts, and it leaves a black pixel mid-frame.
    cv.scene.render.use_compositing = False
    cv.scene.cycles.seed = 7
    cv.scene.cycles.use_animated_seed = False
    return cv


def load(cv, name):
    mol = mn.Molecule.load(OUT / "in" / name)
    mol.update_with_scene = False  # the timeline turns the molecule; it must not also step through the models
    mol.frame = 0
    return mol


def turntable(cv, mol):
    """Turn the molecule about the vertical line through its centre, one key per frame, with a camera that never moves."""
    points = np.concatenate([mol.atoms.positions * mol.world_scale for _ in mol.universe.trajectory])  # every model
    centre = (points.min(axis=0) + points.max(axis=0)) / 2
    pivot = bpy.data.objects.new("pivot", None)
    cv.scene.collection.objects.link(pivot)
    pivot.location = centre
    mol.frame = 0
    mol.object.parent = pivot
    mol.object.location = -centre
    turned = []
    for frame in range(1, FRAMES + 1):
        angle = 2 * np.pi * (frame - 1) / FRAMES
        pivot.rotation_euler = (0, 0, angle)
        pivot.keyframe_insert("rotation_euler", frame=frame)
        c, s = np.cos(angle), np.sin(angle)
        turned.append((points - centre) @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]) + centre)
    cv.frame_range = (1, FRAMES)
    cv.scene.frame_set(1)
    cv.look_at(np.concatenate(turned), viewpoint=(78, 0, 0), margin=0.12)
    return centre


def styled(mol, material=None):
    given = {} if material is None else {"material": material}
    mol.set_color(CHAIN_A, "chainID A")
    mol.set_color(CHAIN_B, "chainID B")
    mol.set_color(LIGAND, "chainID C and element C")
    mol.add_style("cartoon", selection="protein", **given)
    mol.add_style("ball_and_stick", selection="resname UNL", **given)
    mol.add_style("spheres", selection="chainID C and not resname UNL", scale=0.4, **given)


def camera(cv, centre):
    cam = cv.camera
    bpy.context.view_layer.update()
    return dict(location=list(cam.camera.matrix_world.translation), euler=list(cam.camera.rotation_euler), lens=cam.lens, sensor=cam.camera_data.sensor_width, centre=centre.tolist())


def discs(name, out, moments):
    """Every atom as a small flat disc in its own colour."""
    cv = canvas((960, 540), 4)
    cv.background = (0, 0, 0, 1)
    mol = load(cv, name)
    codes = np.array(structure.codes(len(mol))) / 255
    mol["Color"] = np.column_stack([mn.color.srgb_to_linear(codes), np.ones(len(codes))])
    mol.add_style("spheres", scale=0.12, material=mn.material.Flat())
    centre = turntable(cv, mol)
    for label, frame, which in moments:
        mol.frame = which
        cv.snapshot(out / f"discs-{label}.png", frame=frame)
    return camera(cv, centre)


def frames(cv, folder, order):
    folder.mkdir(parents=True, exist_ok=True)
    for frame in order:
        cv.snapshot(folder / f"{frame:04d}.png", frame=frame)


def scene():
    cv = canvas(SIZE, 16)
    mol = load(cv, "fixture.pdb")
    styled(mol)
    return cv, mol, turntable(cv, mol)


def still(cv, path):
    cv.resolution, cv.samples, cv.engine.denoise = (640, 360), 32, True
    cv.snapshot(path, frame=2)
    cv.resolution, cv.samples, cv.engine.denoise = SIZE, 16, False


def facts(mol):
    mesh = mol.object.data
    get = lambda name: mol.named_attribute(name).tolist()  # noqa: E731
    return dict(
        position=np.array(mol.position).tolist(), element=get("atomic_number"), chain=get("chain_id"), sec_struct=get("sec_struct"),
        bonds=sorted(sorted(e.vertices) for e in mesh.edges), models=mol.universe.trajectory.n_frames,
    )


def drawn(mol):
    """Points in the geometry that would be rendered."""
    bpy.context.view_layer.update()
    done = mol.object.evaluated_get(bpy.context.evaluated_depsgraph_get()).evaluated_geometry()
    return sum(len(getattr(part, field)) for part, field in ((done.mesh, "vertices"), (done.pointcloud, "points")) if part)


def attempt(call):
    """What a call does: its result, exception type and warnings."""
    with warnings.catch_warnings(record=True) as seen:
        warnings.simplefilter("always")
        try:
            value, error = call(), None
        except Exception as problem:
            value, error = None, f"{type(problem).__name__}: {str(problem)[:160]}"
    return dict(value=value, error=error, warnings=[str(w.message)[:200] for w in seen if w.category is UserWarning])


def main():
    result = {}
    cv = canvas(SIZE, 16)
    for name in ("fixture.pdb", "fixture.cif", "swapped.pdb"):
        mol = mn.Molecule.load(OUT / "in" / name)
        result[name] = facts(mol)
        mol.update_with_scene = False
        mol.frame = 1
        result[name]["second"] = np.array(mol.position).tolist()
        bpy.data.objects.remove(mol.object)
    result["camera"] = discs("fixture.pdb", OUT, [("turn1", 1, 0), ("turn5", 5, 0), ("model2", 1, 1)])

    cv = canvas((960, 540), 4)
    cv.background = (0, 0, 0, 1)
    mol = load(cv, "fixture.pdb")
    styled(mol, mn.material.Flat())
    result["flat_camera"] = camera(cv, turntable(cv, mol))
    cv.snapshot(OUT / "flat.png", frame=1)
    cv.view_transform = "AgX"
    cv.snapshot(OUT / "flat-agx.png", frame=1)

    cv, mol, _ = scene()
    began = time.time()
    frames(cv, OUT / "frames", range(1, FRAMES + 1))
    result["seconds_per_frame"] = (time.time() - began) / FRAMES
    still(cv, OUT / "still.png")
    cv.animation(OUT / "turntable.mp4", fps=12)
    result["versions"] = dict(blender=bpy.app.version_string, molecularnodes=__import__("importlib.metadata").metadata.version("molecularnodes"))
    result["device"], result["connections"] = cv.scene.cycles.device, CONNECTIONS
    (OUT / "main.json").write_text(json.dumps(result))


def again():
    cv, *_ = scene()
    still(cv, OUT / "again" / "still.png")
    frames(cv, OUT / "again", range(FRAMES, 0, -1))


def traps():
    result = {}
    cv = canvas(SIZE, 4)
    for name in ("bare.pdb", "altloc.pdb", "hydrogens.pdb", "nanometres.pdb", "helix-named-h1.cif", "fixture.cif"):
        mol = None
        seen = attempt(lambda: facts(mn.Molecule.load(OUT / "in" / name)))
        result[name] = {**seen["value"], "warnings": seen["warnings"]}
    result["broken.pdb"] = attempt(lambda: len(mn.Molecule.load(OUT / "in" / "broken.pdb")))
    result["missing file"] = attempt(lambda: len(mn.Molecule.load(OUT / "in" / "nothing-here.pdb")))

    def fresh(**style):
        mol = mn.Molecule.load(OUT / "in" / "fixture.pdb")
        mol.add_style("spheres", **style)
        return drawn(mol)

    result["styles"] = {
        "all atoms": attempt(fresh),
        "chain B": attempt(lambda: fresh(selection="chainID B")),
        "matches nothing": attempt(lambda: fresh(selection="resname ZZZ")),
        "misspelt": attempt(lambda: fresh(selection="chian B")),
        "wrong colour": attempt(lambda: fresh(color="bluish")),
        "wrong option": attempt(lambda: fresh(radius=2)),
        "wrong style": attempt(lambda: bool(mn.Molecule.load(OUT / "in" / "fixture.pdb").add_style("cartoons"))),
    }

    # Which model does scene frame n show, and does a second snapshot show the same as the first?
    first = np.array(json.loads(json.dumps(result["fixture.cif"]["position"])))
    mol = mn.Molecule.load(OUT / "in" / "fixture.pdb")
    shown = lambda: 1 if np.abs(np.array(mol.position) - first).max() < 1e-4 else 2  # noqa: E731
    result["model after load"] = shown()
    result["scene frame after load"] = cv.scene.frame_current
    cv.snapshot(OUT / "snap1.png")
    result["model after one snapshot"] = shown()
    models = {}
    for frame in (0, 1, 2, 3, 99):
        cv.scene.frame_set(frame)
        models[str(frame)] = shown()
    result["model at scene frame"] = models

    # look_at on every frame, the loop in the documentation of record()
    distances = []
    mol = mn.Molecule.load(OUT / "in" / "bare.pdb")
    mol.add_style("cartoon")
    for angle in range(0, 360, 45):
        cv.look_at(mol, viewpoint=(78, 0, angle))
        bpy.context.view_layer.update()
        middle = np.array(mol.position).mean(axis=0)
        distances.append(float(np.dot(middle - np.array(cv.camera.camera.location), cv.camera.basis[2])))
    result["look_at distance"] = [min(distances), max(distances)]

    # The preset's compositor, moved to the CPU, on an empty scene
    cv.clear()
    cv.snapshot(OUT / "compositor-off.png")
    cv.scene.render.use_compositing, cv.scene.render.compositor_device = True, "CPU"
    cv.snapshot(OUT / "compositor-on.png")
    cv.scene.render.use_compositing = False

    began = time.time()
    result["fetch"] = attempt(lambda: len(mn.Molecule.fetch("4OZS", cache=OUT / "cache")))
    result["fetch seconds"] = time.time() - began
    result["fetch connections"] = len(CONNECTIONS)
    cv.clear()
    mn.Molecule.load(OUT / "in" / "bare.pdb")
    default = mn.Canvas()
    result["molecules after a second Canvas()"] = len(mn.session.get_session().entities)
    result["default canvas"] = [default.engine.name, list(default.resolution)]
    default.engine = mn.scene.Cycles()
    result["default Cycles"] = [default.engine.samples, default.engine.device]
    (OUT / "traps.json").write_text(json.dumps(result))


def simple(change):
    """A render that is expected to go wrong. The exit code is read by run.sh's caller, judge.py."""
    cv = canvas((160, 90), 2)
    mol = load(cv, "fixture.pdb")
    mol.add_style("spheres")
    cv.look_at(mol)
    change(cv)
    print("finished")


def no_camera(cv):
    cv.scene.camera = None
    cv.snapshot(OUT / "nocamera.png")


def preset_compositor(cv):
    cv.scene.render.use_compositing = True  # as the preset leaves it, on the GPU
    cv.snapshot(OUT / "compositor.png")


def eevee(cv):
    cv.engine = "EEVEE"
    cv.snapshot(OUT / "eevee.png")


MODES = {
    "main": main,
    "again": again,
    "alone": lambda: frames(scene()[0], OUT / "alone", [9]),
    "control": lambda: discs("swapped.pdb", OUT / "control", [("turn1", 1, 0)]),
    "traps": traps,
    "eevee": lambda: simple(eevee),
    "compositor": lambda: simple(preset_compositor),
    "nocamera": lambda: simple(no_camera),
    "badpath": lambda: simple(lambda cv: cv.snapshot(OUT / "no-such-folder" / "x.png")),
}
for folder in ("again", "alone", "control"):
    (OUT / folder).mkdir(exist_ok=True)
MODES[sys.argv[1]]()
