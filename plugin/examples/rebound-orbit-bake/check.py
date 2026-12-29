"""Compare REBOUND's positions and the drawn frames with independent answers. Writes output/result.json."""
import contextlib
import io
import json
import math
import multiprocessing as mp
import sys
import time
import warnings
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import guard  # noqa: E402
import numpy as np  # noqa: E402
import rebound  # noqa: E402
from PIL import Image  # noqa: E402

import bake as B  # noqa: E402
import reference as R  # noqa: E402
import render as D  # noqa: E402
import scenes as S  # noqa: E402

OUT = HERE / "output"
LIMIT = 0.25
checks, wrong, traps, seen = {}, {}, {}, {}


def px(a, b, scale):
    """Largest difference on any axis, in pixels. NaN counts as infinitely wrong."""
    worst = np.abs(np.asarray(a) - np.asarray(b)).max() * scale
    return float(worst) if worst == worst else math.inf


def check(name, ok, **values):
    checks[name] = "PASS" if ok else "KNOWN FAIL"
    seen[name] = values


def reject(name, distance):
    wrong[name] = "rejected" if distance > LIMIT else "ACCEPTED"
    seen["wrong " + name] = distance


# Two bodies against Kepler's equation.
worst = {}
for case in S.KEPLER:
    e, m, inc, node, peri, mean = case
    times = [k * 10 * 2 * math.pi / math.sqrt(1 + m) / 240 for k in range(241)]
    rows, _ = B.bake(B.two_body(*case), times)
    truth = [R.kepler(1 + m, 1.0, e, inc, node, peri, mean, t) for t in times]
    worst[str(e)] = px(rows[:, 1] - rows[:, 0], truth, S.KEPLER_PX)
check("kepler", max(worst.values()) <= LIMIT, px=worst)

# Units: Earth for ten years, ignoring its own mass.
sim = rebound.Simulation()
sim.units = ("yr", "AU", "Msun")
seen["default dt after setting units"] = sim.dt
sim.add(m=1.0)
sim.add(a=1.0, e=0.0167)
times = [k / 24 for k in range(241)]
rows, _ = B.bake(sim, times)
truth = [R.kepler(S.G_YEARS, 1.0, 0.0167, 0, 0, 0, 0, t) for t in times]
off = px(rows[:, 1], truth, S.KEPLER_PX)
check("units", abs(sim.G / S.G_YEARS - 1) < 1e-6 and off <= LIMIT, G=sim.G, expected_G=S.G_YEARS, px=off)

# Star and four planets against DOP853, and what they conserve.
times = S.frame_times(24)
masses, x0, v0 = R.planets_start(S.PLANETS, S.G_YEARS)
truth, _ = R.integrate(masses, x0, v0, times, S.G_YEARS)
looser, _ = R.integrate(masses, x0, v0, times, S.G_YEARS, rtol=1e-11)
rows, stops = B.bake(B.planets(), times)
check("planets", px(rows, truth, S.PLANETS_PX) <= LIMIT, px=px(rows, truth, S.PLANETS_PX),
      reference_against_itself_px=px(truth, looser, S.PLANETS_PX))
sim, states = B.planets(), []
for t in times:
    sim.integrate(t)
    vel = np.zeros((sim.N, 3))
    sim.serialize_particle_data(vxvyvz=vel)
    states.append((B.read(sim), vel))
e0, l0 = R.energy(masses, *states[0], S.G_YEARS), R.angular_momentum(masses, *states[0])
drift_e = max(abs(R.energy(masses, x, v, S.G_YEARS) / e0 - 1) for x, v in states)
drift_l = max(np.linalg.norm(R.angular_momentum(masses, x, v) - l0) / np.linalg.norm(l0) for x, v in states)
centre = max(np.abs((masses[:, None] * x).sum(0) / masses.sum()).max() for x, _ in states) * S.PLANETS_PX
check("conserve", drift_e < 1e-6 and drift_l < 1e-6 and centre < LIMIT, energy=drift_e, angular_momentum=drift_l, centre_px=centre)

for name, options in {"degrees as radians": {"degrees": True}, "G left at 1 with years": {"years": False},
                      "planet masses left out": {"massless": True}, "no move_to_com": {"centre": False}}.items():
    reject(name, px(B.bake(B.planets(**options), times)[0], truth, S.PLANETS_PX))
late, late_stops = B.bake(B.planets(), times, exact=0)
reject("exact_finish_time=0", px(late, truth, S.PLANETS_PX))
traps["exact_finish_time=0 stops after the time asked for"] = max(a - b for a, b in zip(late_stops, times)) > 0
reject("WHFast, dt half the inner period, one jump to the end",
       px(B.bake(B.planets("whfast", 0.5), [times[-1]])[0][0], truth[-1], S.PLANETS_PX))

# Frame times: exact stops, and the same picture at every rate and in any order.
exact = stops == times
agree, whfast = {}, {}
for fps in (25, 30, 60):
    here = S.frame_times(fps)
    other, there = B.bake(B.planets(), here)
    exact = exact and there == here
    shared = [(i, i * 24 // fps) for i in range(len(here)) if i * 24 % fps == 0]
    agree[str(fps)] = px(other[[i for i, _ in shared]], rows[[j for _, j in shared]], S.PLANETS_PX)
    seen[f"24 and {fps} fps bytes equal"] = bool(np.array_equal(other[[i for i, _ in shared]], rows[[j for _, j in shared]]))
order = np.random.default_rng(5).permutation(len(times))
mixed, there = B.bake(B.planets(), [times[i] for i in order])
exact = exact and there == [times[i] for i in order]
agree["shuffled"] = px(mixed, rows[order], S.PLANETS_PX)
jump, _ = B.bake(B.planets(), [times[-1]])
agree["one jump"] = px(jump[0], rows[-1], S.PLANETS_PX)
check("frame-times", exact and max(agree.values()) <= LIMIT, exact=exact, px=agree)
for dt in (0.5, 0.1, 0.05, 0.02, 0.01, 0.001):
    whfast[str(dt)] = {"24 fps": px(B.bake(B.planets("whfast", dt), times)[0], truth, S.PLANETS_PX),
                       "one jump": px(B.bake(B.planets("whfast", dt), [times[-1]])[0][0], truth[-1], S.PLANETS_PX)}
seen["WHFast dt in years, px"] = whfast
traps["WHFast with a long dt looks right frame by frame and wrong in one jump"] = (
    whfast["0.5"]["24 fps"] <= LIMIT < whfast["0.5"]["one jump"])

# Figure-eight: back at the start after one period, and all three on one path.
times = [k * S.EIGHT_T / 240 for k in range(481)]
rows, _ = B.bake(B.cartesian(S.EIGHT), times)
back = px(rows[240:], rows[:241], S.EIGHT_PX)
follow = max(px(rows[80:, i], rows[:-80, j], S.EIGHT_PX) for i, j in ((0, 2), (1, 0), (2, 1)))
check("figure-eight", max(back, follow) <= LIMIT, period_px=back, same_path_px=follow)

# 3-4-5 problem: DOP853 as planned, then the 34-digit Taylor series that taylor.py wrote.
times = [k * S.PYTHAGORAS_T / 240 for k in range(241)]
bodies = np.array(S.PYTHAGORAS)
start = np.c_[bodies[:, 1:3], np.zeros(3)]
dop, _ = R.integrate(bodies[:, 0], start, 0 * start, times)
truth = np.load(OUT / "taylor.npy")
rows, _ = B.bake(B.cartesian(S.PYTHAGORAS), times)
thrown = int(np.linalg.norm(rows[-1], axis=1).argmax()) == 0 and int(np.linalg.norm(truth[-1], axis=1).argmax()) == 0
check("pythagorean", px(rows, dop, S.PYTHAGORAS_PX) <= LIMIT and thrown, px=px(rows, dop, S.PYTHAGORAS_PX),
      lightest_thrown_out=thrown, dop853_against_taylor_px=px(dop, truth, S.PYTHAGORAS_PX))
early = sum(t <= 55 for t in times)
rates = {"24": (px(rows[:early], truth[:early], S.PYTHAGORAS_PX), px(rows, truth, S.PYTHAGORAS_PX))}
for fps in (25, 30, 60):
    here = [k * S.PYTHAGORAS_T / (fps * 10) for k in range(fps * 10 + 1)]
    other, _ = B.bake(B.cartesian(S.PYTHAGORAS), here)
    shared = [(i, i * 24 // fps) for i in range(len(here)) if i * 24 % fps == 0]
    gaps = [(here[i], px(other[i], truth[j], S.PYTHAGORAS_PX)) for i, j in shared]
    rates[str(fps)] = (max(g for t, g in gaps if t <= 55), max(g for _, g in gaps))
seen["3-4-5 against Taylor, px"] = {k: {"to t = 55": a, "to t = 70": b} for k, (a, b) in rates.items()}
checks["pythagorean-to-55"] = "PASS" if max(a for a, _ in rates.values()) <= LIMIT else "KNOWN FAIL"

# Ring of massless particles round a planet with a moon.
sim = B.ring()
masses = [p.m for p in sim.particles]
x0, v0 = np.array([p.xyz for p in sim.particles]), np.array([p.vxyz for p in sim.particles])
own = np.array([[a * math.cos(f), a * math.sin(f), 0] for a, f in S.ring_starts()])
times = [k * S.RING_T / 240 for k in range(241)]
truth, _ = R.integrate(masses, x0, v0, times)
rows, _ = B.bake(sim, times)
off = px(rows, truth, S.RING_PX)
check("ring", off <= LIMIT and px(x0[2:], own, S.RING_PX) < 1e-6, px=off, particles=len(rows[0]) - 2)
moonless = rebound.Simulation()
moonless.add(m=1.0)
for a, f in S.ring_starts():
    moonless.add(a=a, f=f)
calm, _ = B.bake(moonless, [S.RING_T])
seen["what the moon does to the ring, px"] = px(rows[-1][2:] - rows[-1][0], calm[0][1:], S.RING_PX)
lazy = rebound.Simulation()
lazy.add(m=1.0)
lazy.add(m=S.RING_MOON[0], a=S.RING_MOON[1])
lazy.add(a=1.0)
seen["ring particle placed without primary, px"] = px(lazy.particles[2].xyz, (1, 0, 0), S.RING_PX)


def centre_of(image, x, y, r):
    """Centroid of what is brighter than any trail, in a window round the expected place."""
    x0, y0, x1, y1 = int(x - r - 3), int(y - r - 3), int(x + r + 4), int(y + r + 4)
    light = np.asarray(image.crop((x0, y0, x1, y1))).max(2).astype(float)
    if light.max() < 200:
        return None
    weight = np.clip(light / light.max() - D.TRAIL, 0, None)
    yy, xx = np.mgrid[y0:y1, x0:x1] + 0.5
    return (weight * xx).sum() / weight.sum(), (weight * yy).sum() / weight.sum()


# The drawn frames, measured from pixels and compared with DOP853, not with REBOUND.
drawn = {}
eight = np.array(S.EIGHT)
starts = {"planets": (*R.planets_start(S.PLANETS, S.G_YEARS), S.G_YEARS), "ring": (masses, x0, v0, 1.0),
          "eight": (eight[:, 0], np.c_[eight[:, 1:3], np.zeros(3)], np.c_[eight[:, 3:5], np.zeros(3)], 1.0)}
for scene, (scale, rate, first, count, _, radii) in D.SCENES.items():
    m, x, v, G = starts[scene]
    frames = range(first, first + count)
    truth, _ = R.integrate(m, x, v, [k / S.FPS / rate for k in frames], G)
    errors, lost = [], 0
    for k, where in zip(frames, truth):
        image = Image.open(OUT / "frames" / f"{scene}-{k:03d}.png")
        at = where[:, :2] * [scale, -scale] + [D.W / 2, D.H / 2]
        size = np.array(radii)
        for i, r in enumerate(radii):
            gap = np.abs(at - at[i]).max(1) - size - r
            gap[i] = 99
            inside = r + 5 < at[i][0] < D.W - r - 5 and r + 5 < at[i][1] < D.H - r - 5
            if gap.min() < 6 or not inside:  # another body is in the window, or the frame edge cuts it
                continue
            got = centre_of(image, *at[i], r)
            lost += got is None
            if got:
                errors.append(max(abs(got[0] - at[i][0]), abs(got[1] - at[i][1])))
    drawn[scene] = {"measured": len(errors), "lost": lost, "worst_px": max(errors)}
check("drawn", all(d["worst_px"] <= 0.5 and d["lost"] == 0 and d["measured"] > 100 for d in drawn.values()), **drawn)

files = sorted(p.name for p in (OUT / "frames").iterdir())
same = [(OUT / "frames" / f).read_bytes() == (OUT / "again" / f).read_bytes() for f in files]
check("repeat", all(same) and len(files) == 124, identical=sum(same), files=len(files))

# Traps.
def encounter(integrator, dt=None):
    sim = rebound.Simulation()
    sim.integrator = integrator
    if dt:
        sim.dt = dt
    sim.add(m=1.0)
    sim.add(m=1e-3, a=1.0)
    sim.add(m=1e-3, a=1.25, e=0.2, omega=0.3, M=1.5)
    sim.move_to_com()
    return sim


sim = encounter("ias15")
times = [k / 4 for k in range(241)]
truth, _ = R.integrate([p.m for p in sim.particles], [p.xyz for p in sim.particles], [p.vxyz for p in sim.particles], times)
near = {"closest approach": float(np.linalg.norm(truth[:, 1] - truth[:, 2], axis=1).min())}
with warnings.catch_warnings(record=True) as caught:
    warnings.simplefilter("always")
    for name, dt in (("ias15", None), ("whfast", 0.05), ("whfast", 0.001), ("mercurius", 0.05), ("trace", 0.05)):
        near[f"{name} dt={dt}"] = px(B.bake(encounter(name, dt), times)[0], truth, S.KEPLER_PX)
    seen["close encounter, px"] = near
    traps["WHFast goes wrong in a close encounter with no warning"] = near["whfast dt=0.05"] > LIMIT and not caught
    lost = B.bake(B.cartesian(S.EIGHT, "whfast", 0.01), [1.0])[0]
traps["WHFast on the figure-eight gives NaN with only a warning"] = bool(np.isnan(lost).any()) and len(caught) > 0

sim = rebound.Simulation()
traps["defaults"] = f"G={sim.G} dt={sim.dt} {sim.integrator} collision={sim.collision}"
sim.add(m=1.0)
sim.add(m=1.0)
sim.integrate(1.0)
traps["two bodies at one point give NaN and no error"] = sim.particles[0].x != sim.particles[0].x

sim = B.two_body(*S.KEPLER[2])
sim.integrate(10 * 2 * math.pi / math.sqrt(1.5))
seen["centre drift in 10 orbits without move_to_com, px"] = float(np.linalg.norm(sim.com().xyz)) * S.KEPLER_PX


def meet(collision, radius, queue, resolve="merge"):
    sim = rebound.Simulation()
    sim.collision = collision
    if resolve:
        sim.collision_resolve = resolve
    sim.add(m=1.0, r=radius, name="A")
    sim.add(m=1e-3, r=radius, x=0.5, vx=-1.0, name="B")
    sim.add(m=1e-6, r=radius, a=3.0, name="C")
    try:
        sim.integrate(1.0)
        queue.put([p.name for p in sim.particles])
    except rebound.Collision:
        queue.put("raises Collision")


mp.set_start_method("fork")
# A head-on collision can stop the clock, so each runs in its own process and all are given three seconds.
crashes = {"collision left off": ("none", 0.1), "collision=direct, r left at 0": ("direct", 0.0),
           "collision=direct, no resolver": ("direct", 0.1, None), "merged": ("direct", 0.1)}
jobs = {}
for name, (collision, radius, *resolve) in crashes.items():
    queue = mp.Queue()
    jobs[name] = (mp.Process(target=meet, args=(collision, radius, queue, *resolve)), queue)
    jobs[name][0].start()
end = time.monotonic() + 3
for name, (job, queue) in jobs.items():
    job.join(max(0, end - time.monotonic()))
    if job.is_alive():
        job.kill()
        traps["head-on, " + name] = "never returns"
    else:
        traps["head-on, " + name] = queue.get()
    job.join()


def random_x(seed, queue):
    sim = rebound.Simulation()
    if seed is not None:
        sim.rand_seed = seed
    sim.add(m=1.0)
    sim.add(a=1.0, M="uniform")
    queue.put(sim.particles[1].x)


def draws(seed):
    queue, got = mp.Queue(), []
    for _ in range(2):
        job = mp.Process(target=random_x, args=(seed, queue))
        job.start()
        got.append(queue.get())
        job.join()
    return got[0] == got[1]


traps["'uniform' repeats without rand_seed"] = draws(None)
traps["'uniform' repeats with rand_seed"] = draws(7)


def error_of(action):
    try:
        action()
        return "accepted"
    except Exception as error:
        return type(error).__name__


sim = rebound.Simulation()
traps["misspelt integrator"] = error_of(lambda: setattr(sim, "integrator", "whfats"))
traps["misspelt setting (sim.colision = 'direct')"] = error_of(lambda: setattr(sim, "colision", "direct"))
sim.add(m=1.0)
traps["units set after a particle"] = error_of(lambda: setattr(sim, "units", ("yr", "AU", "Msun")))

network = guard.CALLS + sum((json.loads((OUT / d / "network.json").read_text()) for d in ("frames", "again")), [])
check("offline", not network, calls=network)
with contextlib.redirect_stdout(io.StringIO()):
    lookup = error_of(lambda: rebound.Simulation().add("Earth"))
traps["sim.add('Earth') goes to the network"] = lookup == "RuntimeError" and len(guard.CALLS) > 0

result = {"rebound": rebound.__version__, "checks": checks, "wrong inputs": wrong, "traps": traps}
(OUT / "result.json").write_text(json.dumps(result, indent=1) + "\n")
(OUT / "measured.json").write_text(json.dumps(seen, indent=1) + "\n")

sheet = Image.new("RGB", (1920, 1080), (40, 40, 40))
picks = [("planets", 96), ("planets", 119), ("planets", 143), ("eight", 60), ("eight", 83), ("eight", 107), ("ring", 217), ("ring", 228), ("ring", 240)]
for i, (scene, k) in enumerate(picks):
    sheet.paste(Image.open(OUT / "frames" / f"{scene}-{k:03d}.png").resize((636, 358), Image.LANCZOS), (i % 3 * 642, i // 3 * 361))
sheet.save(OUT / "contact.png")
for name, state in checks.items():
    if state != "PASS":
        print(f"{state}: {name}")
