"""Draw four short clips with exact masks. Deterministic; numpy and Pillow only."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

W, H, FRAMES, SS = 384, 288, 24, 4
ys, xs = (np.mgrid[0:H * SS, 0:W * SS] + 0.5) / SS


def noise(seed, cell):
    """Smooth value noise in [0, 1] over the supersampled grid."""
    grid = np.random.default_rng(seed).random((H // cell + 2, W // cell + 2)).astype(np.float32)
    big = Image.fromarray(grid, mode="F").resize((grid.shape[1] * cell * SS, grid.shape[0] * cell * SS), Image.BICUBIC)
    return np.clip(np.asarray(big)[: H * SS, : W * SS], 0, 1)


def paint(low, high, mix):
    return np.asarray(low) + (np.asarray(high) - np.asarray(low)) * mix[..., None]


BACKGROUND = paint((38, 70, 62), (168, 160, 116), 0.6 * noise(1, 24) + 0.4 * noise(2, 5))
BAR = paint((60, 60, 74), (140, 140, 160), noise(3, 6))


def blob(cx, cy, angle, pulse):
    """Three-lobed deforming shape with stripes fixed to the shape: (inside, colour)."""
    dx, dy = xs - cx, ys - cy
    theta = np.arctan2(dy, dx) - angle
    inside = np.hypot(dx, dy) <= 42 * (1 + pulse * np.cos(3 * theta))
    u = dx * np.cos(angle) + dy * np.sin(angle)
    v = -dx * np.sin(angle) + dy * np.cos(angle)
    stripes = 0.5 + 0.5 * np.sin(u / 4.0) * np.cos(v / 6.0)
    return inside, paint((150, 46, 38), (240, 176, 62), stripes)


def pose_a(t):
    s = t / (FRAMES - 1)
    return 70 + 240 * s, 130 + 45 * s + 10 * np.sin(2 * np.pi * s), 1.6 * s, 0.14 * np.cos(4 * np.pi * s)


def pose_b(t):
    s = t / (FRAMES - 1)
    return 310 - 240 * s, 70 + 80 * s, -1.2 * s + 1.0, 0.14 * np.sin(4 * np.pi * s)


def pose_leave(t):
    """Right and out of frame (frames 9 to 14), then back in."""
    cx = np.interp(t, [0, 9, 14, 23], [200, 450, 450, 230])
    return float(cx), 140.0, 0.07 * t, 0.1


def downsample(a):
    return a.reshape(H, SS, W, SS, *a.shape[2:]).mean(axis=(1, 3))


def render(case, t):
    """Return (rgb, visible mask of A, visible mask of B or None, full mask area of A)."""
    image = BACKGROUND.copy()
    inside_a, colour_a = blob(*(pose_leave(t) if case == "leave" else pose_a(t)))
    image[inside_a] = colour_a[inside_a]
    hidden = np.zeros_like(inside_a)
    inside_b = None
    if case == "occlusion":
        hidden = np.abs(xs - 192) <= 22
        image[hidden] = BAR[hidden]
    if case == "distractor":
        inside_b, colour_b = blob(*pose_b(t))
        image[inside_b] = colour_b[inside_b]
        hidden = inside_b
    rgb = np.rint(downsample(image)).astype(np.uint8)
    mask_a = downsample((inside_a & ~hidden).astype(np.float32)) >= 0.5
    mask_b = None if inside_b is None else downsample(inside_b.astype(np.float32)) >= 0.5
    return rgb, mask_a, mask_b, int((downsample(inside_a.astype(np.float32)) >= 0.5).sum())


def main(out):
    facts = {}
    for case in ("clean", "occlusion", "distractor", "leave"):
        frames = out / case / "frames"
        frames.mkdir(parents=True, exist_ok=True)
        a, b, visible = [], [], []
        for t in range(FRAMES):
            rgb, mask_a, mask_b, full = render(case, t)
            Image.fromarray(rgb).save(frames / f"{t:05d}.jpg", quality=95)
            a.append(mask_a)
            visible.append(round(int(mask_a.sum()) / full, 3) if full else 0.0)
            if mask_b is not None:
                b.append(mask_b)
        truth = {"a": np.stack(a)} | ({"b": np.stack(b)} if b else {})
        np.savez_compressed(out / case / "truth.npz", **truth)
        rows, cols = np.nonzero(a[0])
        facts[case] = {"click": [round(float(cols.mean())), round(float(rows.mean()))],
                       "area0": int(a[0].sum()), "min_visible": min(visible),
                       "empty_frames": [i for i, m in enumerate(a) if not m.any()]}
    (out / "scene.json").write_text(json.dumps(facts, indent=1) + "\n")
    print(json.dumps(facts))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
