"""Length, point and tangent at a distance, from absolute segments. Shares no code with svgpathtools or SciPy."""
import cmath
import math

import numpy as np

NODES, WEIGHTS = np.polynomial.legendre.leggauss(20)
PANELS = 400


def bezier(points):
    """Position and derivative as functions of t, from Bernstein weights."""
    n = len(points) - 1

    def blend(control, degree, t):
        return sum(math.comb(degree, k) * (1 - t) ** (degree - k) * t**k * p for k, p in enumerate(control))

    slopes = [n * (b - a) for a, b in zip(points, points[1:])]
    return (lambda t: blend(points, n, t)), (lambda t: blend(slopes, n - 1, t))


def arc(start, rx, ry, degrees, large, sweep, end):
    """Centre form of an arc, following the implementation notes of the SVG specification (appendix B.2.4)."""
    turn = cmath.exp(1j * math.radians(degrees))
    half = (start - end) / 2 / turn
    excess = (half.real / rx) ** 2 + (half.imag / ry) ** 2
    if excess > 1:
        rx, ry = rx * math.sqrt(excess), ry * math.sqrt(excess)
        excess = 1
    size = math.sqrt(1 / excess - 1) * (-1 if large == sweep else 1)
    offset = size * complex(rx * half.imag / ry, -ry * half.real / rx)
    centre = offset * turn + (start + end) / 2
    first = cmath.phase(complex((half.real - offset.real) / rx, (half.imag - offset.imag) / ry))
    last = cmath.phase(complex((-half.real - offset.real) / rx, (-half.imag - offset.imag) / ry))
    span = (last - first) % (2 * math.pi)
    if not sweep:
        span -= 2 * math.pi

    def point(t):
        angle = first + span * t
        return centre + turn * (rx * np.cos(angle) + 1j * ry * np.sin(angle))

    def slope(t):
        angle = first + span * t
        return span * turn * (-rx * np.sin(angle) + 1j * ry * np.cos(angle))

    return point, slope


class Reference:
    def __init__(self, absolute):
        self.curves, self.starts, total = [], [], 0.0
        edges = np.linspace(0, 1, PANELS + 1)
        for kind, *v in absolute:
            if kind == "A":
                point, slope = arc(complex(v[0], v[1]), v[2], v[3], v[4], v[5], v[6], complex(v[7], v[8]))
            else:
                point, slope = bezier([complex(x, y) for x, y in zip(v[::2], v[1::2])])
            panels = [self.integrate(slope, a, b) for a, b in zip(edges, edges[1:])]
            self.curves.append((point, slope, np.concatenate([[0], np.cumsum(panels)])))
            self.starts.append(total)
            total += float(sum(panels))
        self.length = total

    @staticmethod
    def integrate(slope, a, b):
        t = (b - a) / 2 * NODES + (a + b) / 2
        return float((b - a) / 2 * np.sum(WEIGHTS * np.abs(slope(t) * np.ones_like(t))))

    def at(self, distance):
        """Point, unit tangent and distance to the nearest joint or end."""
        index = max(k for k, start in enumerate(self.starts) if start <= distance)
        point, slope, table = self.curves[index]
        rest = min(distance - self.starts[index], table[-1])
        panel = min(int(np.searchsorted(table, rest, side="right")) - 1, PANELS - 1)
        low = panel / PANELS
        t = low + (rest - table[panel]) / (table[panel + 1] - table[panel]) / PANELS
        for _ in range(6):  # Newton steps inside one short panel
            t += (rest - table[panel] - self.integrate(slope, low, t)) / abs(slope(t))
        joint = min(rest, table[-1] - rest)
        return complex(point(t)), complex(slope(t) / abs(slope(t))), float(joint)
