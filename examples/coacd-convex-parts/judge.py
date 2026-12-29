"""Checks the saved parts with geometry.py and Rapier's resting positions. Usage: judge.py [bake]"""
import json
import math
import sys
from pathlib import Path

import numpy as np

import geometry as geo
from shapes import CUP_FLOOR, CUP_HEIGHT, CUP_INNER, CUP_OUTER, LETTER_BASE, LETTER_HEIGHT, RING_RADIUS, SIDES, TUBE_RADIUS, Shape, all_shapes, plate, slotted_block

OUT = Path("output")
DEFAULT_THRESHOLD = 0.05
# CoACD's iso-surface level (its source, dmc_thres), in preprocessing voxels.
LEVEL_SET = 0.55
SHAPES = {shape.name: shape for shape in all_shapes()}
KNOWN_FAIL = {"scale and position", "ball rests as in the real shape: ring"}

# name: (shape, ball radius, start, resting height with the real shape, with one hull)
DROPS = {
    "cup": ("cup", 0.15, (0.05, 0.02, 1.4), CUP_FLOOR + 0.15, CUP_HEIGHT + 0.15),
    "ring": ("ring", 0.45, (0.02, 0.01, 0.8), math.sqrt((TUBE_RADIUS + 0.45) ** 2 - RING_RADIUS**2), TUBE_RADIUS + 0.45),
    "ring, small ball": ("ring", 0.2, (0.02, 0.01, 0.8), -1 + 0.2, TUBE_RADIUS + 0.2),
    "letter": ("letter", 0.08, (0.3, 0.15, 1.2), LETTER_BASE + 0.08, LETTER_HEIGHT + 0.08),
}
# Every drop is repeated from these offsets; the letter's are squeezed to its slot width.
OFFSETS = ((0.0, 0.0), (0.03, 0.02), (-0.05, 0.01), (0.01, -0.06), (-0.02, -0.03))


def load(name: str) -> dict:
    return json.loads((OUT / f"{name}.json").read_text())


def meshes(entry: dict) -> list[geo.Mesh]:
    return [(np.array(p["vertices"]), np.array(p["faces"], dtype=np.int32)) for p in entry["parts"]]


def fit(shape: Shape, parts: list[np.ndarray]) -> dict:
    """How well a list of convex point sets stands in for the shape."""
    rng = np.random.default_rng(7)
    low, high = shape.vertices.min(axis=0), shape.vertices.max(axis=0)
    points = rng.uniform(low, high, (40000, 3))
    hulls = [geo.planes(p) for p in parts]
    gap = points[shape.gap(points)]
    filled = gap[geo.outside_distance(gap, hulls) <= 0]
    solid = points[shape.solid(points)]
    surface = geo.surface_samples(shape.vertices, shape.faces, 6000, rng)
    depth = geo.surface_distance(filled[:1200], shape.vertices, shape.faces).max() if len(filled) else 0.0
    return {
        "parts": len(parts),
        "solid_covered": float((geo.outside_distance(solid, hulls) <= 0).mean()),
        "surface_gap": float(max(geo.outside_distance(surface, hulls).max(), 0) / shape.length),
        "gap_filled": len(filled) / len(gap),
        "gap_depth": float(depth / shape.length),
    }


def covers(f: dict) -> bool:
    return f["solid_covered"] >= 0.995 and f["surface_gap"] <= 0.01


def leaves_gap(f: dict, threshold: float = DEFAULT_THRESHOLD) -> bool:
    return f["gap_depth"] <= threshold / 2 and f["gap_filled"] <= 0.2


def growth(entry: dict, shape: Shape) -> float:
    """How far the parts stick out past the input's bounding box, as a share of the longest side."""
    points = np.concatenate([v for v, _ in meshes(entry)])
    out = np.concatenate([points.max(axis=0) - shape.vertices.max(axis=0), shape.vertices.min(axis=0) - points.min(axis=0)])
    return float(out.max() / shape.length)


def cup_by_hand() -> list[np.ndarray]:
    """A floor disc and a wall cut into ten wedges, for comparison."""
    angles = 2 * np.pi * np.arange(SIDES + 1) / SIDES
    circle = np.stack([np.cos(angles), np.sin(angles)], axis=1)

    def at(radius: float, rows: slice, z: float) -> np.ndarray:
        xy = circle[rows] * radius
        return np.column_stack([xy, np.full(len(xy), z)])

    pieces = [np.concatenate([at(CUP_OUTER, slice(None), 0), at(CUP_OUTER, slice(None), CUP_FLOOR)])]
    cuts = [round(k * SIDES / 10) for k in range(11)]
    for a, b in zip(cuts, cuts[1:]):
        rows = slice(a, b + 1)
        pieces.append(np.concatenate([at(r, rows, z) for r in (CUP_INNER, CUP_OUTER) for z in (CUP_FLOOR, CUP_HEIGHT)]))
    return pieces


def bake() -> None:
    results = load("default-1")["results"]
    drops = []
    for name, (shape_name, radius, start, _, _) in DROPS.items():
        shape = SHAPES[shape_name]
        parts = [{"vertices": p["vertices"]} for p in results[shape_name]["parts"]]
        mesh = [{"vertices": shape.vertices.tolist(), "faces": shape.faces.tolist()}]
        hull = [{"vertices": shape.vertices.tolist()}]
        colliders = {"parts": parts, "hull": hull, "mesh": mesh}
        if shape_name == "ring":
            colliders["fine"] = [{"vertices": p["vertices"]} for p in load("sweep-rest")["results"]["ring 0.02"]["parts"]]
        squeeze = 0.2 if shape_name == "letter" else 1.0
        starts = [(start[0] + squeeze * dx, start[1] + dy, start[2]) for dx, dy in OFFSETS]
        drops.append({"name": name, "radius": radius, "starts": starts, "colliders": colliders})
    (OUT / "drops.json").write_text(json.dumps({"drops": drops}))


def highest_on_ring(threshold: float) -> float:
    """Resting height if every part stands off the tube by the most the threshold allows."""
    reach = TUBE_RADIUS + 0.45 + threshold / 2 * SHAPES["ring"].length
    return math.sqrt(reach**2 - RING_RADIUS**2)


def same_after_undo(entry: dict, plain: dict, length: float) -> bool:
    a, b = meshes(entry), meshes(plain)
    return len(a) == len(b) and all(
        p.shape == q.shape and np.abs((p - entry["offset"]) / entry["scale"] - q).max() <= 1e-6 * length for (p, _), (q, _) in zip(a, b)
    )


def judge() -> None:
    first = load("default-1")
    default = first["results"]
    sweep = load("sweep-cup")["results"] | load("sweep-rest")["results"]
    fits = {name: fit(shape, [v for v, _ in meshes(default[name])]) for name, shape in SHAPES.items()}
    one_hull = {name: fit(shape, [shape.vertices]) for name, shape in SHAPES.items()}
    problems = [geo.part_problem(part, SHAPES[name].length) for name in SHAPES for part in meshes(default[name])]
    counts = {name: {"0.05": len(default[name]["parts"])} | {k.split()[1]: len(v["parts"]) for k, v in sweep.items() if k.startswith(name)} for name in SHAPES}
    swept = {k: fit(SHAPES[k.split()[0]], [v for v, _ in meshes(e)]) for k, e in sweep.items()}
    volumes = {n: sum(geo.volume(*m) for m in meshes(default[n])) / geo.volume(s.vertices, s.faces) for n, s in SHAPES.items()}
    repeats = [load(f"default-{n}") for n in (1, 2, 4)]
    part_bytes = [json.dumps({k: v["parts"] for k, v in r["results"].items()}) for r in repeats]
    scale_cases = {k: same_after_undo(e, default[e["shape"]], SHAPES[e["shape"]].length) for k, e in load("scaled")["results"].items()}
    scale_counts = {k: len(e["parts"]) for k, e in load("scaled")["results"].items()}
    rest = {r["name"]: r for r in load("rest")["rest"]}
    physics = {}
    for name, (shape_name, _, _, real, on_hull) in DROPS.items():
        r, tolerance = rest[name], 0.025 * SHAPES[shape_name].length
        physics[name] = {
            "parts rest inside": all(abs(b["z"] - real) <= tolerance and b["speed"] < 0.01 for b in r["parts"]),
            "hull holds it on top": all(abs(b["z"] - on_hull) <= 0.01 for b in r["hull"]),
            "mesh collider rests inside": sum(abs(b["z"] - real) <= tolerance for b in r["mesh"]),
        }

    checks = {
        "every part convex and closed": not any(problems),
        "parts cover the shape": all(covers(f) for f in fits.values()),
        "gap left empty": all(leaves_gap(f) for f in fits.values()),
        "one hull fills the gap": all(f["gap_filled"] >= 0.99 for f in one_hull.values()),
        "fewer or equal parts as the threshold rises": all(
            c == sorted(c, reverse=True) for c in ([n for _, n in sorted(v.items(), key=lambda kv: float(kv[0]))] for v in counts.values())
        ),
        "same bytes with 1, 2 and 4 threads": len(set(part_bytes)) == 1,
        "scale and position": all(scale_cases.values()),
        **{f"ball rests as in the real shape: {name}": p["parts rest inside"] for name, p in physics.items()},
        "ring ball no higher than the threshold allows, 0.05": max(b["z"] for b in rest["ring"]["parts"]) <= highest_on_ring(0.05),
        "ring ball no higher than the threshold allows, 0.02": max(b["z"] for b in rest["ring"]["fine"]) <= highest_on_ring(0.02),
        "one hull holds the ball on top": all(p["hull holds it on top"] for p in physics.values()),
    }

    letter = SHAPES["letter"]
    pieces = [v for v, _ in meshes(default["letter"])]
    dented = meshes(default["cup"])[0]
    dented[0][0] += 0.2 * (dented[0].mean(axis=0) - dented[0][0])
    wrong_input = {
        "one hull instead of parts fails the gap check": not leaves_gap(one_hull["cup"]),
        "a missing part fails the cover check": not covers(fit(letter, pieces[1:])),
        "a dented part fails the convex check": geo.part_problem(dented, 1.0) is not None,
    }

    t = load("traps")["results"]
    children = t["children"]
    slot = slotted_block()
    thin = plate()
    trap_fits = {
        "plain": fits["letter"],
        **{k: fit(letter, [v for v, _ in meshes(t[k])]) for k in ("missing-auto", "missing-off", "max-2", "threshold-0.3")},
        **{k: fit(slot if k != "narrow-slot-moved" else slotted_block(10 / 21), [v for v, _ in meshes(t[k])]) for k in t if k.startswith("narrow-slot")},
    }
    grown = {k: growth(t[k], letter) for k in ("unwelded-auto", "unwelded-misspelt", "unwelded-off", "flipped-auto", "on-100")} | {"plate-on": growth(t["plate-on"], thin)}
    predicted = {resolution: LEVEL_SET / (2 * resolution) for resolution in (50, 100)}
    traps = {
        "unwelded triangles are remeshed 0.55% of the length bigger": abs(grown["unwelded-auto"] - predicted[50]) < 2e-4,
        "so is a mesh with one flipped triangle": abs(grown["flipped-auto"] - predicted[50]) < 2e-4,
        "resolution 100 halves that": abs(grown["on-100"] - predicted[100]) < 2e-4,
        "a misspelt preprocess_mode acts as auto without a word": t["unwelded-misspelt"]["parts"] == t["unwelded-auto"]["parts"],
        "off leaves unwelded triangles their size": grown["unwelded-off"] < 1e-6,
        "one missing triangle: auto returns a hollow shell": trap_fits["missing-auto"]["solid_covered"] < 0.5,
        "one missing triangle: off still fills the shape": covers(trap_fits["missing-off"]),
        "inside-out input: auto gives the usual parts": t["inside-out"]["parts"] == t["plain"]["parts"],
        "inside-out input with off: still running after 6 s": children["inside-out-off"]["code"] == "timeout" and children["inside-out-auto"]["code"] == 0,
        "slot of 4% between two candidate cuts: still running after 6 s": children["narrow-slot"]["code"] == "timeout",
        "same slot moved onto a candidate cut: finishes, slot empty": leaves_gap(trap_fits["narrow-slot-moved"]),
        "same slot with mcts_nodes=40: finishes, slot empty": leaves_gap(trap_fits["narrow-slot-40-nodes"]),
        "same slot at threshold 0.1: filled": trap_fits["narrow-slot-0.1"]["gap_filled"] > 0.99,
        "letter at threshold 0.3: one part, slots filled": trap_fits["threshold-0.3"]["gap_filled"] > 0.99,
        "max_convex_hull=2 fills a slot": trap_fits["max-2"]["gap_filled"] > 0.4,
        "max_convex_hull=2 with merge=False is ignored": len(t["max-2-no-merge"]["parts"]) > 2,
        "another seed gives other parts": t["seed-1"]["parts"] != t["plain"]["parts"],
        "real_metric on a 1 cm mesh: one part": len(t["real-metric-small"]["parts"]) == 1,
        "threshold 1.5 kills the process, not an exception": children["threshold-above-1"]["code"] == -6 and "caught" not in children["threshold-above-1"]["stdout"],
        "the log goes to standard output": "[info]" in children["log-default"]["stdout"] and not children["log-default"]["stderr"],
        "log level off is silent": children["log-off"]["stdout"] == "",
    }

    failed = [name for name, ok in checks.items() if not ok]
    result = {"coacd": first["coacd"], "checks": checks, "known_fail": sorted(KNOWN_FAIL), "wrong_input": wrong_input, "traps": traps}
    (OUT / "result.json").write_text(json.dumps(result, indent=2) + "\n")
    measured = {
        "fits": fits, "one_hull": one_hull, "parts_by_threshold": counts, "sweep": swept, "cup_by_hand": fit(SHAPES["cup"], cup_by_hand()),
        "part_volume_over_shape": volumes, "smallest_part": {n: min(geo.volume(*m) for m in meshes(default[n])) for n in SHAPES},
        "most_vertices": {n: max(len(v) for v, _ in meshes(default[n])) for n in SHAPES},
        "threads_seen": [r["threads"] for r in repeats], "seconds": {n: [r["results"][n]["seconds"] for r in repeats] for n in SHAPES},
        "scale": scale_cases, "scale_parts": scale_counts, "rest": load("rest"), "expected_rest": {k: v[3:] for k, v in DROPS.items()},
        "physics": physics, "ring_ceiling": [highest_on_ring(t) for t in (0.05, 0.02)], "traps": trap_fits, "growth": grown, "seconds_missing": t["missing-auto"]["seconds"],
        "log_lines": len(children["log-default"]["stdout"].splitlines()), "abort": children["threshold-above-1"]["stderr"],
    }  # fmt: skip
    (OUT / "measured.json").write_text(json.dumps(measured, indent=1) + "\n")

    for name, f in fits.items():
        print(f"{name}: {f['parts']} parts, solid covered {f['solid_covered']:.2%}, gap filled {f['gap_filled']:.1%} at most {f['gap_depth']:.4f} L deep; one hull fills {one_hull[name]['gap_filled']:.0%}")
    for name, (_, _, _, real, _) in DROPS.items():
        spans = {k: f"{min(b['z'] for b in v):.4f} to {max(b['z'] for b in v):.4f}" for k, v in rest[name].items() if k != "name"}
        fine = f", parts at threshold 0.02 {spans['fine']}" if "fine" in spans else ""
        print(f"ball in {name}, {len(OFFSETS)} drops: by hand {real:.4f}, parts {spans['parts']}, one hull {spans['hull']}{fine}")
    inside = sum(p["mesh collider rests inside"] for p in physics.values())
    print(f"for comparison, the input as a Rapier triangle mesh: {inside} of {len(OFFSETS) * len(DROPS)} drops rest as in the real shape")
    for name in failed:
        print(("KNOWN FAIL: " if name in KNOWN_FAIL else "FAIL: ") + name)
    wrong = [n for n, ok in (wrong_input | traps).items() if not ok]
    if wrong or set(failed) != KNOWN_FAIL:
        print("not as recorded:", wrong or sorted(set(failed) ^ KNOWN_FAIL))


bake() if sys.argv[1:] == ["bake"] else judge()
