"""Compares the bakes with formulas and limits. Writes output/result.json (facts) and output/measured.json (numbers)."""
import json
import math
import os
from importlib.metadata import version

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "output")
G, SPHERE, RADIUS, CELLS = 9.81, 0.3, 0.01, 24


def load(name, run="bake"):
    return dict(np.load(os.path.join(OUT, run, f"{name}.npz")))


def total_energy(b, height=0.0):
    """Kinetic + height + membrane energy per frame, from the material law in Newton's documentation. No bending, no contact."""
    q, v, tri, pose, mass = b["q"].astype(float) - [0, 0, height], b["v"].astype(float), b["tri"], b["pose"], b["mass"].astype(float)
    mu, lam = b["material"][:, 0].astype(float), (b["material"][:, 0] + b["material"][:, 1]).astype(float)
    e1, e2 = q[:, tri[:, 1]] - q[:, tri[:, 0]], q[:, tri[:, 2]] - q[:, tri[:, 0]]
    f0 = e1 * pose[:, 0, 0, None] + e2 * pose[:, 1, 0, None]
    f1 = e1 * pose[:, 0, 1, None] + e2 * pose[:, 1, 1, None]
    area = np.linalg.norm(np.cross(f0, f1), axis=-1)
    alpha = 1 + mu / lam
    membrane = mu / 2 * ((f0**2).sum(-1) + (f1**2).sum(-1) - 2) + lam / 2 * ((area - alpha) ** 2 - (1 - alpha) ** 2)
    return 0.5 * (mass[:, None] * v**2).sum((1, 2)) + G * (mass * q[:, :, 2]).sum(1) + (membrane * b["area"]).sum(1)


def rise(energy):
    """Largest climb above any earlier value."""
    return float((energy - np.minimum.accumulate(energy)).max())


def fall_error_mm(b):
    """Distance from g h^2 n(n+1)/2, the exact answer of the stepping rule the solver documents."""
    n = 60 * int(b["substeps"])
    h = 1 / n
    return float(np.abs(b["q"][-1, :, 2] - b["q"][0, :, 2] + G * h * h * n * (n + 1) / 2).max() * 1000)


def swing_facts(b):
    """Period against a hanging chain's first mode, 4 pi / 2.4048 sqrt(L/g); widest tip swing; energy climb over m g L."""
    q = b["q"].astype(float).reshape(181, 3, 21, 3)[:, 1]
    tip = q[:, -1, 0]
    cross = [i + tip[i] / (tip[i] - tip[i + 1]) for i in range(180) if tip[i] * tip[i + 1] < 0]
    period = 2 * (cross[-1] - cross[0]) / (len(cross) - 1) / 60
    expected = 4 * math.pi / 2.404825557695773 * math.sqrt(1 / G)
    return dict(period=period, expected=expected, period_error_percent=abs(period / expected - 1) * 100,
                widest_mm=float(np.abs(tip).max() * 1000), energy_rise=rise(total_energy(b)) / (b["mass"].sum() * G))


def catenary_facts(b):
    """Distance of the middle row from the inextensible catenary of the same length and span, and mean stretch."""
    p = b["q"][-1].astype(float).reshape(3, 41, 3)[1]
    low, high = 0.05, 5.0
    for _ in range(100):  # 2 a sinh(span / 2a) = length
        a = (low + high) / 2
        low, high = (a, high) if 2 * a * math.sinh(0.3 / a) > 1 else (low, a)
    curve = np.linspace(-0.02, 0.62, 20001)
    curve = np.stack([curve, a * (np.cosh((curve - 0.3) / a) - math.cosh(0.3 / a))], 1)
    away = max(np.hypot(*(curve - point[[0, 2]]).T).min() for point in p)
    stretch = np.linalg.norm(np.diff(p, axis=0), axis=1).sum() - 1
    return dict(sag=-p[20, 2], expected_sag=a * (math.cosh(0.3 / a) - 1), off_curve_mm=away * 1000,
                stretch_percent=stretch * 100, speed=float(np.abs(b["v"]).max()))


def drape_facts(b):
    q = b["q"].astype(float)
    corners = q[:, b["tri"]]
    inside = np.stack([corners.mean(2)] + [(corners[:, :, i] + corners[:, :, i - 1]) / 2 for i in range(3)])
    grid = q.reshape(len(q), CELLS + 1, CELLS + 1, 3)
    edges = np.concatenate([np.linalg.norm(np.diff(grid, axis=axis), axis=3).ravel() for axis in (1, 2)]) * CELLS
    energy = total_energy(b)
    return dict(vertex_gap_mm=(np.linalg.norm(q, axis=2).min() - SPHERE) * 1000,
                surface_gap_mm=(np.linalg.norm(inside, axis=3).min() - SPHERE) * 1000,
                stretch_percent=(edges.max() - 1) * 100, energy_rise_percent=rise(energy) / (energy[0] - energy[-1]) * 100,
                lowest=q[-1, :, 2].min(), highest=q[:, :, 2].max())


def drape_ok(d):
    return {"touches the sphere, never closer than its 10 mm radius less 1 mm": 9 <= d["vertex_gap_mm"] <= 11,
            "triangles stay outside the sphere": d["surface_gap_mm"] > 0,
            "grid edges stretch less than 5%": d["stretch_percent"] < 5,
            "energy climbs less than 1% of what the fall releases": 0 <= d["energy_rise_percent"] < 1}


def swing_ok(s):
    return {"period within 2% of a hanging chain": s["period_error_percent"] < 2,
            "never swings wider than 10% over its start": s["widest_mm"] < 22,
            "energy climbs less than 0.1% of m g L": s["energy_rise"] < 0.001}


def catenary_ok(c):
    return {"within 5 mm of the catenary": c["off_curve_mm"] < 5, "stretch under 0.2%": c["stretch_percent"] < 0.2,
            "at rest": c["speed"] < 0.001}


def same(a, b):
    return bool(np.array_equal(a, b))


hero = load("drape")
measured = {
    "fall_error_mm": {n: fall_error_mm(load(n)) for n in ("fall", "fall_100_substeps", "fall_from_100m")},
    "swing": swing_facts(load("swing")), "swing_10_iterations": swing_facts(load("swing_10_iterations")),
    "catenary": catenary_facts(load("catenary")), "catenary_5x5": catenary_facts(load("catenary_5x5")),
    "catenary_soft": catenary_facts(load("catenary_soft")),
    "drape": drape_facts(hero), "drape_2x10": drape_facts(load("drape_2x10")),
}
stiff, stiffer, drag = (load(n)["q"] for n in ("strip_1e3", "strip_1e6", "strip_drag"))
folds = np.linalg.norm(load("drape_8_substeps")["q"] - hero["q"][:31], axis=2).max(1) * 1000
board, wide = load("drape_default_bending")["q"], load("drape_default_radius")["q"]
measured["careless"] = {
    "strip_length_ke_1e3": -float(stiff[..., 2].min()), "strip_length_ke_1e6": -float(stiffer[..., 2].min()),
    "fold_difference_mm_at_frames_10_20_30": [float(folds[i]) for i in (10, 20, 30)],
    "lowest_point_default_bending": float(board[-1, :, 2].min()), "lowest_point_drape_same_frame": float(hero["q"][30, :, 2].min()),
    "default_radius_highest_point": float(wide[..., 2].max()),
    "default_radius_final_gap_mm": float((np.linalg.norm(wide[-1], axis=1).min() - SPHERE) * 1000),
    "self_contact_default_width_after_one_frame": float(np.ptp(load("self_contact_default")["q"][-1, :, 0])),
    "no_collide_closest_mm": float(np.linalg.norm(load("drape_no_collide")["q"], axis=2).min() * 1000),
}
measured["seconds"] = {n: float(load(n)["seconds"]) for n in ("drape", "swing", "catenary")}
measured["cpu_over_wall"] = float(hero["cpu"] / hero["seconds"])
warm = os.path.join(OUT, "compile", "warm.npz")
measured["compile_seconds"] = float(np.load(warm)["seconds"])

m, careless = measured, measured["careless"]
failed = lambda checks: sorted(name for name, passed in checks.items() if not passed)  # noqa: E731
result = {
    "versions": {name: version(name) for name in ("newton", "warp-lang", "numpy")},
    "checks": {
        "every baked number is finite": all(np.isfinite(load(n)["q"]).all() for n in ("fall", "swing", "catenary", "drape")),
        "free fall within 1 mm of the stepped formula after 1 s": m["fall_error_mm"]["fall"] < 1,
        "swing": swing_ok(m["swing"]), "catenary": catenary_ok(m["catenary"]), "drape": drape_ok(m["drape"]),
        "second process on one core gives the same bytes": same(hero["q"], load("drape", "again")["q"]),
        "24 fps and 60 fps bakes share every common frame, bytes equal": same(hero["q"][::5], load("drape24")["q"][::2]),
    },
    "wrong inputs that must fail": {
        "swing with the default 10 iterations": failed(swing_ok(m["swing_10_iterations"])),
        "catenary with 4 substeps, 5 iterations": failed(catenary_ok(m["catenary_5x5"])),
        "catenary with tri_ke 10": failed(catenary_ok(m["catenary_soft"])),
        "drape with 2 substeps, 10 iterations": failed(drape_ok(m["drape_2x10"])),
        "free fall with 100 substeps is over 50 mm off": m["fall_error_mm"]["fall_100_substeps"] > 50,
        "free fall from 100 m up is over 50 mm off": m["fall_error_mm"]["fall_from_100m"] > 50,
    },
    "accepted without an error": {
        "tri_ke 1000 times higher changes the strip's length by under 2 mm": abs(careless["strip_length_ke_1e3"] - careless["strip_length_ke_1e6"]) < 0.002,
        "that strip is still over 3% too long": careless["strip_length_ke_1e6"] > 1.03,
        "tri_drag and tri_lift 50 change nothing": same(stiff, drag),
        "8 substeps instead of 12 moves folds by over 50 mm within 30 frames": bool(folds.max() > 50),
        "default edge_ke keeps the sheet's edge above the sphere's centre": careless["lowest_point_default_bending"] > 0,
        "default particle_radius throws the sheet over 0.3 m up": careless["default_radius_highest_point"] > 0.62,
        "default self-contact margin blows a 1 m sheet past 2 m in one frame": careless["self_contact_default_width_after_one_frame"] > 2,
        "no collide() call lets the sheet pass through the sphere": careless["no_collide_closest_mm"] < 200,
    },
    "refused": {"no color() call": str(load("uncoloured")["message"])},
}
json.dump(result, open(os.path.join(OUT, "result.json"), "w"), indent=2, default=lambda value: value.item())
json.dump(measured, open(os.path.join(OUT, "measured.json"), "w"), indent=2, default=lambda value: value.item())
