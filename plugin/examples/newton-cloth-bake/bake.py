"""Bakes cloth positions with Newton's SolverVBD on the CPU. usage: bake.py OUT_DIR [--one-core] SCENE...
Metres, kilograms, seconds, Z up. One .npz per scene: positions (frames, vertices, 3) and what check.py needs."""
import math
import os
import sys
import time

import numpy as np
import warp as wp

HERE = os.path.dirname(os.path.abspath(__file__))
wp.config.kernel_cache_dir = os.path.join(HERE, "output", "warp-cache")
wp.config.log_level = wp.LOG_WARNING


def refuse_network(event, _):
    if event in ("socket.connect", "socket.getaddrinfo"):
        raise RuntimeError(f"network use during a bake: {event}")


sys.addaudithook(refuse_network)
import newton  # noqa: E402  (after the cache is redirected)

GRAVITY = 9.81
DENSITY = 0.2  # kg per square metre
SPHERE_RADIUS = 0.3
J0_ROOT = 2.404825557695773  # first zero of the Bessel function J0


def cloth(columns, rows, cell, pins=(), sphere=False, pos=(0, 0, 0), color=True, edit=None):
    settings = dict(tri_ke=1000.0, tri_ka=0.0, tri_kd=0.0, edge_ke=1e-7, edge_kd=0.0, particle_radius=0.01)
    settings.update(edit or {})
    builder = newton.ModelBuilder()  # Z up, gravity -9.81
    builder.add_cloth_grid(pos=wp.vec3(*pos), rot=wp.quat_identity(), vel=wp.vec3(0, 0, 0), dim_x=columns, dim_y=rows,
                           cell_x=cell, cell_y=cell, mass=DENSITY * cell * cell, **settings)
    for index in pins:
        builder.particle_mass[index] = 0.0  # zero mass holds a vertex still
    if sphere:
        builder.add_shape_sphere(-1, radius=SPHERE_RADIUS)
    if color:
        builder.color(include_bending=True)
    model = builder.finalize(device="cpu")
    model.soft_contact_ke, model.soft_contact_kd, model.soft_contact_mu = 1000.0, 0.1, 0.3
    return model


def bake(model, frames, fps=60, substeps=10, iterations=40, start=None, keep_speed=1.0, contacts=True, **solver):
    """Positions and velocities at frame 0..frames. keep_speed < 1 brakes the cloth once per frame."""
    if substeps % 2:
        raise ValueError("substeps must be even: the recorded frame has to end on the state it started from")
    engine = newton.solvers.SolverVBD(model, iterations=iterations, **solver)
    now, after, control = model.state(), model.state(), model.control()
    pipeline = newton.CollisionPipeline(model) if contacts and model.shape_count else None
    touching = pipeline.contacts() if pipeline else None
    if start is not None:
        now.particle_q.assign(np.asarray(start, np.float32))
    positions, speeds = [now.particle_q.numpy().copy()], [now.particle_qd.numpy().copy()]
    with wp.ScopedCapture(device="cpu") as recording:  # records one frame, does not run it
        for _ in range(substeps):
            now.clear_forces()
            if pipeline:
                pipeline.collide(now, touching)
            engine.step(now, after, control, touching, 1.0 / fps / substeps)
            now, after = after, now
    for _ in range(frames):
        wp.capture_launch(recording.graph)
        if keep_speed < 1.0:
            now.particle_qd.assign(now.particle_qd.numpy() * keep_speed)
        positions.append(now.particle_q.numpy().copy())
        speeds.append(now.particle_qd.numpy().copy())
    return np.array(positions), np.array(speeds)


def fall(substeps, height=0.0):
    """A free 6 x 6 cloth for one second."""
    q, _ = bake(cloth(6, 6, 0.1, pos=(0, 0, height)), 60, substeps=substeps, iterations=2)
    return dict(q=q, substeps=substeps)


def bessel_j0(x):
    total = term = np.ones_like(x)
    for k in range(1, 40):
        term = term * -((x / 2) ** 2) / k**2
        total = total + term
    return total


def swing(iterations):
    """A 1 m strip held along its top edge, released at rest in the hanging chain's first swing shape."""
    n, amplitude = 20, 0.02
    cell = 1.0 / n
    model = cloth(n, 2, cell, pins=[row * (n + 1) for row in range(3)])
    x = amplitude * bessel_j0(J0_ROOT * np.sqrt(1 - np.arange(n + 1) * cell))
    z = -np.concatenate([[0], np.cumsum(np.sqrt(cell**2 - np.diff(x) ** 2))])
    q, v = bake(model, 180, iterations=iterations, start=[[x[i], row * cell, z[i]] for row in range(3) for i in range(n + 1)])
    return dict(q=q, v=v, **energy_inputs(model))


def energy_inputs(model):
    return dict(mass=model.particle_mass.numpy(), tri=model.tri_indices.numpy(), pose=model.tri_poses.numpy(),
                area=model.tri_areas.numpy(), material=model.tri_materials.numpy())


def catenary(substeps, iterations, stiffness=1000.0):
    """A 1 m strip whose ends are 0.6 m apart, started as a V and braked until it rests."""
    n, length, span = 40, 1.0, 0.6
    cell = length / n
    model = cloth(n, 2, cell, pins=[row * (n + 1) + i for row in range(3) for i in (0, n)], edit=dict(tri_ke=stiffness))
    s = np.arange(n + 1) / n
    z = -math.sqrt((length / 2) ** 2 - (span / 2) ** 2) * (1 - np.abs(2 * s - 1))
    start = [[s[i] * span, row * cell, z[i]] for row in range(3) for i in range(n + 1)]
    q, v = bake(model, 120, substeps=substeps, iterations=iterations, start=start, keep_speed=0.8)
    return dict(q=q[-1:], v=v[-1:])


DRAPE = dict(tri_ke=500.0, tri_ka=500.0, tri_kd=0.05, edge_ke=1e-4)
CELLS = 24


def drape(fps=60, substeps=12, frames=50, iterations=20, contacts=True, edit=None, **solver):
    """A 1 m square cloth let go 2 cm above a sphere of radius 0.3 m at the origin."""
    model = cloth(CELLS, CELLS, 1 / CELLS, sphere=True, pos=(-0.5, -0.5, 0.32), edit={**DRAPE, **(edit or {})})
    q, v = bake(model, frames, fps, substeps, iterations, contacts=contacts, **solver)
    return dict(q=q, v=v, **energy_inputs(model))


def strip(stiffness, iterations=10, substeps=2, edit=None):
    """A 1 m strip dropped from rest, held along its top edge."""
    model = cloth(20, 2, 0.05, pins=[row * 21 for row in range(3)], edit=dict(tri_ke=stiffness, **(edit or {})))
    hanging = [[0, row * 0.05, -i * 0.05] for row in range(3) for i in range(21)]
    return dict(q=bake(model, 60, substeps=substeps, iterations=iterations, start=hanging)[0])


def uncoloured():
    try:
        bake(cloth(4, 4, 0.1, color=False), 1)
        return dict(message="no error")
    except ValueError as error:
        return dict(message=str(error))


def warm():
    """Compiles every kernel the other scenes use."""
    drape(frames=1)
    drape(frames=1, contacts=False, particle_enable_self_contact=True)
    return {}


SCENES = {
    "warm": warm,
    "drape": drape,
    "drape24": lambda: drape(fps=24, substeps=30, frames=20),
    "fall": lambda: fall(10),
    "swing": lambda: swing(40),
    "catenary": lambda: catenary(10, 40),
    # deliberately wrong or careless inputs
    "fall_100_substeps": lambda: fall(100),
    "fall_from_100m": lambda: fall(10, height=100.0),
    "swing_10_iterations": lambda: swing(10),
    "catenary_5x5": lambda: catenary(4, 5),
    "catenary_soft": lambda: catenary(10, 40, stiffness=10.0),
    "drape_2x10": lambda: drape(substeps=2, iterations=10),
    "drape_no_collide": lambda: drape(frames=30, contacts=False),
    "drape_8_substeps": lambda: drape(substeps=8, frames=30),
    "drape_default_bending": lambda: drape(frames=30, edit=dict(edge_ke=None)),
    "drape_default_radius": lambda: drape(frames=30, edit=dict(particle_radius=None)),
    "self_contact_default": lambda: drape(frames=1, contacts=False, particle_enable_self_contact=True),
    "strip_1e3": lambda: strip(1e3),
    "strip_1e6": lambda: strip(1e6),
    "strip_drag": lambda: strip(1e3, edit=dict(tri_drag=50.0, tri_lift=50.0)),
    "uncoloured": uncoloured,
}

if __name__ == "__main__":
    out, names = sys.argv[1], sys.argv[2:]
    if names[0] == "--one-core":
        names = names[1:]
        if hasattr(os, "sched_setaffinity"):
            os.sched_setaffinity(0, {min(os.sched_getaffinity(0))})
    os.makedirs(out, exist_ok=True)
    for name in names:
        wall, cpu = time.perf_counter(), time.process_time()
        arrays = SCENES[name]()
        np.savez(os.path.join(out, f"{name}.npz"), seconds=time.perf_counter() - wall, cpu=time.process_time() - cpu, **arrays)
