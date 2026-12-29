"""Runs CoACD and saves the parts; judges nothing. Usage: split.py JOB OUTPUT.json"""
import json
import subprocess
import sys
import time
from importlib.metadata import version
from pathlib import Path

import coacd
import numpy as np

from shapes import Shape, all_shapes, letter, plate, slotted_block

SWEEP = (0.02, 0.1, 0.2, 0.5)  # the default 0.05 comes from the "default" job
# A coarse search, for traps where only the preprocessing is in question.
QUICK = {"mcts_iterations": 20, "resolution": 500, "mcts_nodes": 5, "mcts_max_depth": 2}
TIME_LIMIT = 6


def run(vertices: np.ndarray, faces: np.ndarray, **settings) -> dict:
    started = time.monotonic()
    parts = coacd.run_coacd(coacd.Mesh(vertices, faces), **settings)
    seconds = time.monotonic() - started
    return {"seconds": seconds, "parts": [{"vertices": v.tolist(), "faces": f.tolist()} for v, f in parts]}


def unwelded(shape: Shape) -> tuple[np.ndarray, np.ndarray]:
    """What an STL, or a GLB with hard edges, looks like: no two triangles share a vertex."""
    return shape.vertices[shape.faces.ravel()], np.arange(shape.faces.size, dtype=np.int32).reshape(-1, 3)


def one_flipped(shape: Shape) -> np.ndarray:
    faces = shape.faces.copy()
    faces[5] = faces[5][::-1]
    return faces


def child(name: str) -> dict:
    """A case that may kill or hang the interpreter, or that is about what it prints."""
    try:
        done = subprocess.run([sys.executable, __file__, f"child:{name}"], capture_output=True, text=True, timeout=TIME_LIMIT)
        return {"code": done.returncode, "stdout": done.stdout, "stderr": done.stderr[-300:]}
    except subprocess.TimeoutExpired:
        return {"code": "timeout", "stdout": "", "stderr": ""}


def run_child(name: str) -> None:
    shape = letter()
    mesh = coacd.Mesh(shape.vertices, shape.faces)
    inside_out = coacd.Mesh(shape.vertices, shape.faces[:, ::-1])
    coacd.set_log_level("info" if name == "log-default" else "off")
    if name in ("log-default", "log-off"):
        coacd.run_coacd(mesh)
    elif name == "threshold-above-1":
        try:
            coacd.run_coacd(mesh, threshold=1.5)
        except Exception:
            print("caught")
    elif name == "narrow-slot":
        block = slotted_block()
        coacd.run_coacd(coacd.Mesh(block.vertices, block.faces))
    elif name == "inside-out-off":
        coacd.run_coacd(inside_out, preprocess_mode="off")
    elif name == "inside-out-auto":
        coacd.run_coacd(inside_out)


def traps() -> dict:
    shape = letter()
    loose, loose_faces = unwelded(shape)
    thin, slot, moved = plate(), slotted_block(), slotted_block(10 / 21)
    whole = {"threshold": 1.0}
    return {
        "unwelded-auto": run(loose, loose_faces, **whole),
        "unwelded-misspelt": run(loose, loose_faces, preprocess_mode="Off", **whole),
        "unwelded-off": run(loose, loose_faces, preprocess_mode="off", **whole),
        "flipped-auto": run(shape.vertices, one_flipped(shape), **whole),
        "on-100": run(shape.vertices, shape.faces, preprocess_mode="on", preprocess_resolution=100, **whole),
        "plate-on": run(thin.vertices, thin.faces, preprocess_mode="on", **whole),
        "missing-auto": run(shape.vertices, shape.faces[1:], threshold=0.1, preprocess_resolution=20, **QUICK),
        "missing-off": run(shape.vertices, shape.faces[1:], threshold=0.1, preprocess_mode="off", **QUICK),
        "inside-out": run(shape.vertices, shape.faces[:, ::-1]),
        "plain": run(shape.vertices, shape.faces),
        "seed-1": run(shape.vertices, shape.faces, seed=1),
        "max-2": run(shape.vertices, shape.faces, max_convex_hull=2),
        "max-2-no-merge": run(shape.vertices, shape.faces, max_convex_hull=2, merge=False),
        "threshold-0.3": run(shape.vertices, shape.faces, threshold=0.3),
        "narrow-slot-40-nodes": run(slot.vertices, slot.faces, mcts_nodes=40),
        "narrow-slot-moved": run(moved.vertices, moved.faces),
        "narrow-slot-0.1": run(slot.vertices, slot.faces, threshold=0.1),
        "real-metric-small": run(shape.vertices * 0.01, shape.faces, real_metric=True),
    }


def scaled() -> dict:
    results = {}
    _, ring, block = all_shapes()
    for shape, scale, offset in ((ring, 1000.0, 1e6), (block, 1000.0, 1e6), (block, 0.001, 10.0), (block, 0.001, 0.0)):
        results[f"{shape.name} x{scale:g} at {offset:g}"] = {
            "shape": shape.name, "scale": scale, "offset": offset, **run(shape.vertices * scale + offset, shape.faces)
        }
    return results


def main() -> None:
    job = sys.argv[1]
    if job.startswith("child:"):
        run_child(job.removeprefix("child:"))
        return
    coacd.set_log_level("off")
    if job == "default":
        results = {shape.name: run(shape.vertices, shape.faces) for shape in all_shapes()}
    elif job.startswith("sweep"):
        shapes = all_shapes()[:1] if job == "sweep-cup" else all_shapes()[1:]
        results = {f"{shape.name} {t:g}": run(shape.vertices, shape.faces, threshold=t) for shape in shapes for t in SWEEP if (shape.name, t) != ("cup", 0.02)}
    elif job == "scaled":
        results = scaled()
    else:
        results = traps()
        names = ("log-default", "log-off", "threshold-above-1", "inside-out-off", "inside-out-auto", "narrow-slot")
        results["children"] = {name: child(name) for name in names}
    threads = next(line.split()[1] for line in Path("/proc/self/status").read_text().splitlines() if line.startswith("Threads"))
    Path(sys.argv[2]).write_text(json.dumps({"coacd": version("coacd"), "threads": int(threads), "results": results}))


if __name__ == "__main__":
    main()
