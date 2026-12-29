"""Independent seam carving for tiny images: energy as caire's README and source describe it, with -blur 0."""
from itertools import product
import numpy as np


def energy(rgb, threshold=2):
    r, g, b = (rgb[..., i].astype(np.int64) for i in range(3))
    grey = np.pad((299 * r + 587 * g + 114 * b) // 1000, 1, mode="edge")
    nw, n, ne = grey[:-2, :-2], grey[:-2, 1:-1], grey[:-2, 2:]
    w, e = grey[1:-1, :-2], grey[1:-1, 2:]
    sw, s, se = grey[2:, :-2], grey[2:, 1:-1], grey[2:, 2:]
    gx = ne + 2 * e + se - nw - 2 * w - sw
    gy = sw + 2 * s + se - nw - 2 * n - ne
    mag = np.minimum(np.sqrt(gx * gx + gy * gy), 255)
    return np.where(mag <= threshold, 0, np.floor(mag)).astype(np.int64)


def remove(rgb, seam):
    keep = np.ones(rgb.shape[:2], bool)
    keep[np.arange(len(seam)), seam] = False
    return rgb[keep].reshape(rgb.shape[0], rgb.shape[1] - 1, 3)


def narrow(rgb, count):
    for _ in range(count):
        cost = energy(rgb).astype(float) / 255
        h, w = cost.shape
        for y in range(1, h):
            up = np.pad(cost[y - 1], 1, constant_values=np.inf)
            cost[y] += np.minimum(np.minimum(up[:-2], up[1:-1]), up[2:])
        x = int(np.argmin(cost[-1]))
        seam = [x]
        for y in range(h - 2, -1, -1):
            near = {i: cost[y, i] for i in (x - 1, x, x + 1) if 0 <= i < w}
            best = min(near.values())
            inner = 0 < x < w - 1
            order = (x - 1, x + 1, x) if inner else (x, x - 1, x + 1)   # tie order read from the source
            x = next(i for i in order if near.get(i) == best)
            seam.append(x)
        rgb = remove(rgb, seam[::-1])
    return rgb


def all_seams(h, w):
    for start in range(w):
        for steps in product((-1, 0, 1), repeat=h - 1):
            xs = np.cumsum((start, *steps))
            if xs.min() >= 0 and xs.max() < w:
                yield xs
