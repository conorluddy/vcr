"""Starting values and picture scales. Plain numbers: nothing here imports REBOUND or SciPy."""
import math

FPS = 24
SECONDS = 10

# Two-body cases: (e, companion mass, inc, node, pericentre, start anomaly). Angles in radians. G = 1, star = 1, a = 1.
KEPLER = [(0.0, 0.0, 0.0, 0.0, 0.0, 0.0), (0.3, 1e-3, 0.4, 1.1, 2.0, 0.7), (0.6, 0.5, 1.0, 4.0, 0.3, 3.0),
          (0.9, 0.1, 2.2, 2.5, 5.0, 1.5), (0.97, 0.01, 0.8, 0.2, 1.0, 3.1)]
KEPLER_PX = 400

# Star and four heavy planets: (name, mass, a, e, pericentre, start anomaly), AU, years, solar masses.
PLANETS = [("p1", 2e-3, 1.0, 0.05, 0.3, 0.0), ("p2", 3e-3, 1.7, 0.08, 2.0, 2.0),
           ("p3", 5e-3, 2.8, 0.05, 4.0, 4.4), ("p4", 1e-3, 4.2, 0.10, 5.5, 1.0)]
PLANETS_PX = 110
YEARS_PER_SECOND = 1.2

# G in AU^3 / (solar mass * Julian year^2) from the IAU nominal GM of the Sun and the exact AU.
G_YEARS = 1.32712440018e20 * (365.25 * 86400) ** 2 / 149597870700 ** 3

# Figure-eight, values published by Chenciner and Montgomery (2000), found by Simo. G = 1, masses 1.
EIGHT_X = (0.97000436, -0.24308753)
EIGHT_V = (-0.93240737, -0.86473146)
EIGHT_T = 6.32591398
EIGHT_PX = 400
EIGHT = [(1.0, EIGHT_X[0], EIGHT_X[1], -EIGHT_V[0] / 2, -EIGHT_V[1] / 2),
         (1.0, -EIGHT_X[0], -EIGHT_X[1], -EIGHT_V[0] / 2, -EIGHT_V[1] / 2),
         (1.0, 0.0, 0.0, EIGHT_V[0], EIGHT_V[1])]

# Pythagorean problem (Burrau 1913; Szebehely and Peters 1967): masses 3, 4, 5 at rest on a 3-4-5 triangle.
PYTHAGORAS = [(3.0, 1.0, 3.0, 0.0, 0.0), (4.0, -2.0, -1.0, 0.0, 0.0), (5.0, 1.0, -1.0, 0.0, 0.0)]
PYTHAGORAS_T = 70.0
PYTHAGORAS_PX = 60

# Planet of mass 1, moon, and massless ring particles on circular starts. G = 1.
RING_N = 300
RING_MOON = (3e-3, 1.35)
RING_T = 40.0
RING_PX = 300
GOLDEN = math.pi * (3 - math.sqrt(5))


def ring_starts():
    """Radius and angle of each particle: a fixed spiral, so there is no random number to seed."""
    return [(0.75 + 0.35 * i / (RING_N - 1), (i * GOLDEN) % (2 * math.pi)) for i in range(RING_N)]


def frame_times(fps, per_second=YEARS_PER_SECOND, seconds=SECONDS):
    return [i * per_second / fps for i in range(int(fps * seconds) + 1)]
