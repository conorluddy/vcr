"""Three-body motion in a plane by Taylor series in high-precision decimals. Imports neither REBOUND nor SciPy."""
import decimal
import sys

D = decimal.Decimal
ORDER = 30


def advance(masses, state, step_limit, tolerance):
    """One Taylor step. `state` is [x, y, vx, vy] per body. Returns the new state and the step taken."""
    n = len(masses)
    x = [[b[0], b[2]] for b in state]
    y = [[b[1], b[3]] for b in state]
    pairs = [(i, j) for i in range(n) for j in range(i)]
    r2 = {p: [] for p in pairs}
    w = {p: [] for p in pairs}  # w = r^-3
    dx = {p: [] for p in pairs}
    dy = {p: [] for p in pairs}
    for k in range(ORDER - 1):
        ax, ay = [D(0)] * n, [D(0)] * n
        for p in pairs:
            i, j = p
            a, b, s, q = dx[p], dy[p], r2[p], w[p]
            a.append(x[j][k] - x[i][k])
            b.append(y[j][k] - y[i][k])
            s.append(sum(map(D.__mul__, a, reversed(a))) + sum(map(D.__mul__, b, reversed(b))))
            if k == 0:
                q.append(1 / (s[0] * s[0].sqrt()))
            else:  # series of s^(-3/2)
                q.append(sum((D(-3) / 2 * m - (k - m)) * s[m] * q[k - m] for m in range(1, k + 1)) / (k * s[0]))
            fx = sum(map(D.__mul__, a, reversed(q)))
            fy = sum(map(D.__mul__, b, reversed(q)))
            ax[i] += masses[j] * fx
            ay[i] += masses[j] * fy
            ax[j] -= masses[i] * fx
            ay[j] -= masses[i] * fy
        for i in range(n):
            x[i].append(ax[i] / ((k + 1) * (k + 2)))
            y[i].append(ay[i] / ((k + 1) * (k + 2)))
    biggest = max(abs(c[-1]) for c in x + y)
    step = min(step_limit, D((tolerance / float(biggest)) ** (1 / ORDER)) if biggest else step_limit)

    def value(c):
        total = D(0)
        for term in reversed(c):
            total = total * step + term
        return total

    def slope(c):
        total = D(0)
        for k in range(len(c) - 1, 0, -1):
            total = total * step + k * c[k]
        return total
    return [[value(x[i]), value(y[i]), slope(x[i]), slope(y[i])] for i in range(n)], step


def solve(bodies, times, tolerance=1e-28, digits=40):
    """Positions at each time as floats."""
    decimal.getcontext().prec = digits
    masses = [D(b[0]) for b in bodies]
    state, now, out, steps = [[D(c) for c in b[1:]] for b in bodies], D(0), [], 0
    for t in times:
        t = D(t)
        while now < t:
            state, step = advance(masses, state, t - now, tolerance)
            now = t if step == t - now else now + step
            steps += 1
        out.append([[float(b[0]), float(b[1]), 0.0] for b in state])
    print(f"taylor: {steps} steps", file=sys.stderr)
    return out


if __name__ == "__main__":
    import numpy as np

    from scenes import PYTHAGORAS, PYTHAGORAS_T
    np.save(sys.argv[1], np.array(solve(PYTHAGORAS, [k * PYTHAGORAS_T / 240 for k in range(241)], 1e-24, 34)))
