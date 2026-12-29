"""Everything REBOUND does in this fixture: build a system, then read positions at the frame times."""
import math

import numpy as np
import rebound

import scenes as S


def read(sim):
    n = sim.N
    out = np.zeros((n, 3))
    sim.serialize_particle_data(xyz=out)
    return out


def bake(sim, times, exact=1):
    """Positions at each time, plus sim.t at each stop."""
    rows, stops = [], []
    for t in times:
        sim.integrate(t, exact_finish_time=exact)
        rows.append(read(sim))
        stops.append(sim.t)
    return np.array(rows), stops


def two_body(e, m, inc, node, peri, mean, integrator="ias15", dt=None):
    sim = rebound.Simulation()
    sim.integrator = integrator
    if dt:
        sim.dt = dt
    sim.add(m=1.0)
    sim.add(m=m, a=1.0, e=e, inc=inc, Omega=node, omega=peri, M=mean)
    return sim


def planets(integrator="ias15", dt=None, years=True, massless=False, degrees=False, centre=True):
    sim = rebound.Simulation()
    if years:
        sim.units = ("yr", "AU", "Msun")
    sim.integrator = integrator
    if dt:
        sim.dt = dt
    sim.add(m=1.0, name="star")
    turn = math.degrees if degrees else float
    for name, m, a, e, peri, mean in S.PLANETS:
        sim.add(m=0.0 if massless else m, a=a, e=e, omega=turn(peri), M=turn(mean), name=name)
    if centre:
        sim.move_to_com()
    return sim


def cartesian(bodies, integrator="ias15", dt=None):
    sim = rebound.Simulation()
    sim.integrator = integrator
    if dt:
        sim.dt = dt
    for m, x, y, vx, vy in bodies:
        sim.add(m=m, x=x, y=y, vx=vx, vy=vy)
    return sim


def ring():
    """Planet, moon, then massless particles placed about the planet, not about the shared centre of mass."""
    sim = rebound.Simulation()
    sim.add(m=1.0, name="planet")
    sim.add(m=S.RING_MOON[0], a=S.RING_MOON[1], name="moon")
    for a, angle in S.ring_starts():
        sim.add(a=a, f=angle, primary=sim.particles["planet"])
    sim.N_active = 2
    return sim
