"""Flash measurement from decoded pixels. Knows nothing about case files or labels.

Formulas and limits are WCAG 2.x / CIE 1976 definitions typed from memory; see README.
"""
import numpy as np

WINDOWS = {"trace24": (416, 416), "wcagc": (341, 256), "broadcast": None}
STRICT = {"lum": 0.1, "uv": 0.2, "sat": 0.8}
LOOSE = {"lum": 0.05, "uv": 0.15, "sat": 0.7}
_c = np.arange(256) / 255.0
LIN = np.where(_c <= 0.04045, _c / 12.92, ((_c + 0.055) / 1.055) ** 2.4)


def luminance(rgb):
    return LIN[np.asarray(rgb)] @ np.array([0.2126, 0.7152, 0.0722])


def red_ratio(rgb):
    lin = LIN[np.asarray(rgb)]
    total = lin.sum(-1)
    return np.divide(lin[..., 0], total, out=np.zeros_like(total), where=total > 0)


def uv(rgb):
    lin = LIN[np.asarray(rgb)]
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    x, y, z = np.moveaxis(lin @ m.T, -1, 0)
    d = x + 15 * y + 3 * z
    d = np.where(d > 0, d, 1)
    return np.stack([4 * x / d, 9 * y / d], -1)


def lum_transitions(seq, lim):
    """[(frame, direction)] for one pixel's colours over time."""
    values = luminance(seq)
    out, last, lo, hi = [], 0, values[0], values[0]
    for n, v in enumerate(values):
        if last != 1 and v - lo >= lim["lum"] and lo < 0.8:
            out.append((n, 1)); last = 1; lo = hi = v
        elif last != -1 and hi - v >= lim["lum"] and v < 0.8:
            out.append((n, -1)); last = -1; lo = hi = v
        lo, hi = min(lo, v), max(hi, v)
    return out


def red_transitions(seq, lim):
    sat, chroma = red_ratio(seq) >= lim["sat"], uv(seq)
    out, last, start = [], 0, 0
    for n in range(1, len(seq)):
        if np.array_equal(seq[n], seq[n - 1]):
            continue
        far = np.hypot(*(chroma[start:n] - chroma[n]).T) >= lim["uv"]
        before = sat[start:n]
        if last != 1 and sat[n] and (far & ~before).any():
            out.append((n, 1)); last, start = 1, n
        elif last != -1 and not sat[n] and (far & before).any():
            out.append((n, -1)); last, start = -1, n
    return out


def busiest_second(transitions, fps):
    return max((sum(n <= m < n + fps for m, _ in transitions) for n, _ in transitions), default=0)


def box(mask, window):
    """Fraction of set pixels in every position of the window (or in the whole mask)."""
    if window is None:
        return np.array([[mask.mean()]])
    w, h = window
    s = np.zeros((mask.shape[0] + 1, mask.shape[1] + 1), np.int32)
    s[1:, 1:] = mask.cumsum(0, dtype=np.int32).cumsum(1)
    return (s[h:, w:] - s[:-h, w:] - s[h:, :-w] + s[:-h, :-w]) / (w * h)


def analyse(frames, order, fps, window):
    """frames: unique HxWx3 uint8 frames; order: index of the unique frame shown at each time."""
    changed = np.zeros(frames[0].shape[:2], bool)
    for f in frames[1:]:
        changed |= (f != frames[0]).any(-1)
    if not changed.any():
        return {"area": 0.0, "lum": 0, "red": 0, "lum_loose": 0, "red_loose": 0, "red_uv_only": 0, "red_sat_only": 0,
                "pixel": 0, "hazard": False}
    if window:  # only windows that touch a changing pixel matter
        ys, xs = np.where(changed.any(1))[0], np.where(changed.any(0))[0]
        H, W = changed.shape
        y0, x0 = max(0, ys[0] - window[1]), max(0, xs[0] - window[0])
        crop = np.s_[y0:min(H, ys[-1] + window[1]), x0:min(W, xs[-1] + window[0])]
        frames, changed = [f[crop] for f in frames], changed[crop]
    # label pixels that share one colour history, so each history is analysed once
    rng = np.random.default_rng(1)
    key = np.zeros(changed.sum(), np.uint64)
    for f in frames:
        c = f[changed].astype(np.uint64) @ np.array([65536, 256, 1], np.uint64)
        key += (c + np.uint64(1)) * rng.integers(1, 2**63, dtype=np.uint64)
    _, first, label = np.unique(key, return_index=True, return_inverse=True)
    history = np.stack([f[changed][first] for f in frames], 1)[:, order]

    def count(find, lim):
        """Alternating transitions in one second that 25% of a window makes at the same frames."""
        events = {}
        for i, seq in enumerate(history):
            for e in find(seq, lim):
                events.setdefault(e, []).append(i)
        last, hits = None, []
        for (n, direction), ids in sorted(events.items()):
            mask = np.zeros(changed.shape, bool)
            mask[changed] = np.isin(label, ids)
            big = box(mask, window) >= 0.25
            last = np.zeros(big.shape, np.int8) if last is None else last
            take = big & (last != direction)
            last[take] = direction
            hits.append((n, take))
        best = 0
        for n, _ in hits:  # half-open second starting at each transition
            best = max(best, int(sum(t.astype(np.int16) for m, t in hits if n <= m < n + fps).max()))
        return best

    r = {"area": round(float(box(changed, window).max()), 4),
         "lum": count(lum_transitions, STRICT), "red": count(red_transitions, STRICT),
         "lum_loose": count(lum_transitions, LOOSE), "red_loose": count(red_transitions, LOOSE)}
    r["hazard"] = max(r["lum"], r["red"]) >= 7
    r["red_uv_only"] = count(red_transitions, {**LOOSE, "uv": STRICT["uv"]})
    r["red_sat_only"] = count(red_transitions, {**LOOSE, "sat": STRICT["sat"]})
    # the busiest single pixel, whatever its neighbours do: separates "too few" from "out of step"
    r["pixel"] = max(busiest_second(find(seq, STRICT), fps) for seq in history for find in (lum_transitions, red_transitions))
    return r
