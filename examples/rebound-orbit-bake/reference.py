"""Independent answers: a Kepler solver, and numpy gravity integrated by SciPy's DOP853. Never imports REBOUND."""
import math

import numpy as np
from scipy.integrate import solve_ivp


def state_from_elements(mu, a, e, inc, node, peri, true_anomaly):
    """Relative position and velocity from orbital elements (Murray and Dermott, chapter 2)."""
    p = a * (1 - e * e)
    r = p / (1 + e * math.cos(true_anomaly))
    q = r * np.array([math.cos(true_anomaly), math.sin(true_anomaly), 0.0])
    v = math.sqrt(mu / p) * np.array([-math.sin(true_anomaly), e + math.cos(true_anomaly), 0.0])

    def about_z(t):
        return np.array([[math.cos(t), -math.sin(t), 0], [math.sin(t), math.cos(t), 0], [0, 0, 1]])
    tilt = np.array([[1, 0, 0], [0, math.cos(inc), -math.sin(inc)], [0, math.sin(inc), math.cos(inc)]])
    turn = about_z(node) @ tilt @ about_z(peri)
    return turn @ q, turn @ v


def solve_kepler(mean, e):
    """Eccentric anomaly by bisection, which cannot diverge at high eccentricity."""
    mean = (mean + math.pi) % (2 * math.pi) - math.pi
    low, high = -math.pi, math.pi
    for _ in range(60):
        mid = (low + high) / 2
        if mid - e * math.sin(mid) < mean:
            low = mid
        else:
            high = mid
    return (low + high) / 2


def kepler(mu, a, e, inc, node, peri, start_mean, t):
    """Relative position at time t."""
    ecc = solve_kepler(start_mean + math.sqrt(mu / a ** 3) * t, e)
    true = 2 * math.atan2(math.sqrt(1 + e) * math.sin(ecc / 2), math.sqrt(1 - e) * math.cos(ecc / 2))
    return state_from_elements(mu, a, e, inc, node, peri, true)[0]


def true_from_mean(mean, e):
    ecc = solve_kepler(mean, e)
    return 2 * math.atan2(math.sqrt(1 + e) * math.sin(ecc / 2), math.sqrt(1 - e) * math.cos(ecc / 2))


def integrate(masses, pos, vel, times, G=1.0, rtol=1e-13):
    """Positions and velocities at `times`. Bodies with mass 0 feel the others and pull on nothing."""
    masses, pos, vel = np.asarray(masses, float), np.asarray(pos, float), np.asarray(vel, float)
    n, heavy = len(masses), np.flatnonzero(masses)

    def rate(_, y):
        x = y[:3 * n].reshape(n, 3)
        d = x[heavy][None, :, :] - x[:, None, :]
        r2 = (d ** 2).sum(-1)
        r2[heavy, np.arange(len(heavy))] = np.inf
        acc = G * (d * (masses[heavy] / r2 ** 1.5)[..., None]).sum(1)
        return np.concatenate([y[3 * n:], acc.ravel()])
    # solve_ivp evaluates t_eval by interpolation, so step to each time exactly instead.
    y, out, last, step = np.concatenate([pos.ravel(), vel.ravel()]), [], 0.0, None
    for t in times:
        if t > last:
            done = solve_ivp(rate, (last, t), y, method="DOP853", rtol=rtol, atol=1e-14, first_step=step)
            if not done.success:
                raise RuntimeError(done.message)
            y, last = done.y[:, -1], t
        out.append(y.copy())
    out = np.array(out)
    return out[:, :3 * n].reshape(-1, n, 3), out[:, 3 * n:].reshape(-1, n, 3)


def energy(masses, x, v, G):
    masses = np.asarray(masses)
    total = 0.5 * (masses * (v ** 2).sum(-1)).sum()
    for i in range(len(masses)):
        for j in range(i):
            total -= G * masses[i] * masses[j] / np.linalg.norm(x[i] - x[j])
    return total


def angular_momentum(masses, x, v):
    return (np.asarray(masses)[:, None] * np.cross(x, v)).sum(0)


def planets_start(planets, G):
    """Barycentric start; each planet's elements are about the centre of mass of the bodies inside it."""
    m, x, v = [1.0], [np.zeros(3)], [np.zeros(3)]
    for _, mass, a, e, peri, mean in planets:
        inner = sum(m)
        cx = sum(k * q for k, q in zip(m, x)) / inner
        cv = sum(k * q for k, q in zip(m, v)) / inner
        q, w = state_from_elements(G * (inner + mass), a, e, 0, 0, peri, true_from_mean(mean, e))
        m.append(mass), x.append(cx + q), v.append(cv + w)
    x, v, m = np.array(x), np.array(v), np.array(m)
    return m, x - (m[:, None] * x).sum(0) / m.sum(), v - (m[:, None] * v).sum(0) / m.sum()
