"""Flash meter for decoded RGB frames, written from the WCAG definitions. Knows nothing about the tool."""
import numpy as np

_c = np.arange(256) / 255.0
LIN = np.where(_c <= 0.04045, _c / 12.92, ((_c + 0.055) / 1.055) ** 2.4)
XYZ = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])


def luminance(rgb):
    return LIN[np.asarray(rgb)] @ XYZ[1]


def red_share(rgb):
    lin = LIN[np.asarray(rgb)]
    total = lin.sum(-1)
    return np.divide(lin[..., 0], total, out=np.zeros_like(total), where=total > 0)


def uv(rgb):
    x, y, z = np.moveaxis(LIN[np.asarray(rgb)] @ XYZ.T, -1, 0)
    d = x + 15 * y + 3 * z
    d = np.where(d > 0, d, 1)
    return np.stack([4 * x / d, 9 * y / d], -1)


def distance(a, b):
    return float(np.hypot(*(uv(a) - uv(b))))


def luminance_transitions(colours):
    v = luminance(colours)
    out, last, lo, hi = [], 0, v[0], v[0]
    for n, x in enumerate(v):
        if last != 1 and x - lo >= 0.1 and lo < 0.8:
            out.append(n); last, lo, hi = 1, x, x
        elif last != -1 and hi - x >= 0.1 and x < 0.8:
            out.append(n); last, lo, hi = -1, x, x
        lo, hi = min(lo, x), max(hi, x)
    return out


def red_transitions(colours):
    red, chroma = red_share(colours) >= 0.8, uv(colours)
    out, last, start = [], 0, 0
    for n in range(1, len(colours)):
        if np.array_equal(colours[n], colours[n - 1]):
            continue
        far = np.hypot(*(chroma[start:n] - chroma[n]).T) > 0.2
        way = 1 if red[n] else -1
        if way != last and (far & (red[start:n] != red[n])).any():
            out.append(n); last, start = way, n
    return out


def over_limit(events, times, limit=6):
    """For each frame: does this history hold more than `limit` transitions in the last (half-open) second?"""
    t = np.array([times[e] for e in events])
    return np.array([((t > now - 1 + 1e-9) & (t <= now + 1e-9)).sum() > limit for now in times])


def largest(mask, window):
    """Most set pixels in any position of the window."""
    w, h = window
    s = np.zeros((mask.shape[0] + 1, mask.shape[1] + 1), np.int64)
    s[1:, 1:] = mask.cumsum(0, dtype=np.int64).cumsum(1)
    return int((s[h:, w:] - s[:-h, w:] - s[h:, :-w] + s[:-h, :-w]).max())


def analyse(frames, order, times):
    """frames: unique HxWx3 frames; order: which one shows at each time. WCAG 2.3.1 at 1920x1080 full screen."""
    H, W = frames[0].shape[:2]
    window = round(341 * W / 1920), round(256 * W / 1920)
    limit = 0.25 * (341 * W / 1920) * (256 * W / 1920)
    changed = np.zeros((H, W), bool)
    for f in frames[1:]:
        changed |= (f != frames[0]).any(-1)
    if not changed.any():
        return []
    ys, xs = np.flatnonzero(changed.any(1)), np.flatnonzero(changed.any(0))  # only windows that touch a change matter
    crop = np.s_[max(0, ys[0] - window[1]):ys[-1] + window[1], max(0, xs[0] - window[0]):xs[-1] + window[0]]
    frames = [f[crop] for f in frames]
    H, W = frames[0].shape[:2]
    key = np.zeros((H, W), np.uint64)
    rng = np.random.default_rng(1)
    for f in frames:
        key += (f.astype(np.uint64) @ np.array([65536, 256, 1], np.uint64) + np.uint64(1)) * rng.integers(1, 2**63, dtype=np.uint64)
    _, first, label = np.unique(key, return_index=True, return_inverse=True)
    label = label.reshape(H, W)
    history = np.stack([f.reshape(-1, 3)[first] for f in frames], 1)[:, order]
    failures = []
    for kind, find in (("luminance", luminance_transitions), ("red", red_transitions)):
        over = np.array([over_limit(e, times) if len(e := find(h)) > 6 else np.zeros(len(times), bool) for h in history])
        areas = {}
        for n in range(len(times)):
            ids = tuple(np.flatnonzero(over[:, n]))
            if not ids:
                continue
            if ids not in areas:
                areas[ids] = largest(np.isin(label, ids), window)
            if areas[ids] > limit:
                failures.append({"kind": kind, "start": round(float(times[n]), 4), "pixels": areas[ids], "share": round(areas[ids] / window[0] / window[1], 4)})
                break
    return failures
