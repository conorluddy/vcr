"""Runs DepthFlow, measures where the markers went and compares them with the ray formula in README.md."""
import json
import math
import subprocess
import sys
import time
from importlib.metadata import version
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

from make import BACK, H, PATCH_BOXES, PATCHES, PLANES, W

ROOT = Path(__file__).resolve().parent / "output"
CLIPS, INPUT = ROOT / "clips", ROOT / "input"
CIRCLE = {"height": 0.20, "steady": 0.30, "isometric": 0.60}
OTHER = {"height": 0.30, "steady": 0.0, "isometric": 0.60}


def job(name, depth="depth.png", fps=24, frames=48, state=CIRCLE, **more):
    return dict(name=name, image=str(INPUT / "still.png"), depth=str(INPUT / depth) if depth else None, fps=fps, frames=frames, state=state, **more)


def render(label, jobs):
    listing = CLIPS / f"{label}.jobs.json"
    listing.write_text(json.dumps(jobs))
    with open(CLIPS / f"{label}.log", "w") as log:
        subprocess.run([sys.executable, "render.py", listing, CLIPS], stdout=log, stderr=subprocess.STDOUT, timeout=120)
    done = {j["name"]: CLIPS / f"{j['name']}.json" for j in jobs}
    return {name: json.loads(path.read_text()) if path.exists() else {"error": "the process died"} for name, path in done.items()}


def cli(name, *args):
    command = [Path(sys.executable).with_name("depthflow"), *map(str, args), "-o", CLIPS / f"{name}.mp4"]
    done = subprocess.run(command, capture_output=True, text=True, timeout=120)
    (CLIPS / f"{name}.log").write_text(done.stdout + done.stderr)


def decode(path, matrix="bt601"):
    info = probe(path)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", f"scale=in_color_matrix={matrix}:flags=accurate_rnd+full_chroma_int", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, info["height"], info["width"], 3)


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-show_streams", "-of", "json", path], capture_output=True, check=True).stdout
    streams = json.loads(out)["streams"]
    return streams[0] | {"streams": len(streams)}


def camera(index, fps, amplitude):
    turn = math.tau * index / fps / 2.0
    return amplitude * math.cos(turn), amplitude * math.sin(turn)


def predict(x, y, d, p, s):
    """Source position to screen position, in pixels, for a plane of depth d (0-1)."""
    h, steady, iso = s["height"], s["steady"], s["isometric"]
    shift = h * (d - steady) / (1 - h * steady)
    zoom = 1 - (1 - iso) * h * d
    gx, gy = (x - W / 2) / (H / 2), (H / 2 - y) / (H / 2)
    return W / 2 + H / 2 * (gx - p[0] * shift) / zoom, H / 2 - H / 2 * (gy - p[1] * shift) / zoom


def find_markers(frame):
    """Four marker centres per plane by colour alone, over the whole frame; None when a plane does not show exactly four."""
    pixels, found = frame.astype(float), []
    for _, _, ground, marker, _ in PLANES:
        axis = np.subtract(marker, ground).astype(float)
        labels, _ = ndimage.label(np.linalg.norm(pixels - marker, axis=2) < 80)
        centres = []
        for box in ndimage.find_objects(labels):
            height, width = box[0].stop - box[0].start, box[1].stop - box[1].start
            if not (8 <= height <= 20 and 8 <= width <= 20):
                continue
            y0, x0 = max(box[0].start - 4, 0), max(box[1].start - 4, 0)
            part = pixels[y0 : box[0].stop + 4, x0 : box[1].stop + 4]
            weight = np.clip((part - ground) @ axis / (axis @ axis), 0, 1)
            weight[weight < 0.15] = 0
            ys, xs = np.mgrid[: part.shape[0], : part.shape[1]] + 0.5
            centres.append((x0 + (weight * xs).sum() / weight.sum(), y0 + (weight * ys).sum() / weight.sum()))
        if len(centres) != 4:
            return None
        rows = sorted(centres, key=lambda c: c[1])
        found.append(sorted(rows[:2]) + sorted(rows[2:]))
    return np.array(found)


def judge(frames, fps, amplitude, state):
    """Largest error against the formula, and per plane the px moved per unit of camera offset in x and y."""
    seen = [find_markers(f) for f in frames]
    lost = sum(s is None for s in seen)
    if lost:
        return {"lost_frames": lost, "error": math.inf, "gain": None, "positions": None}
    seen = np.array(seen)
    path = np.array([camera(i, fps, amplitude) for i in range(len(frames))])
    want = np.array([[[predict(x, y, plane[0] / 255, p, state) for x, y in plane[4]] for plane in PLANES] for p in path])
    gain = [[float(np.polyfit(path[:, a], seen[:, k, :, a].mean(axis=1), 1)[0]) for a in (0, 1)] for k in range(4)]
    return {"lost_frames": 0, "error": float(np.linalg.norm(seen - want, axis=3).max()), "gain": gain, "positions": seen}


def accepts(verdict):
    return bool(verdict["error"] <= 0.5)


def ordered(verdict):
    if not verdict["gain"]:
        return False
    x, y = zip(*verdict["gain"])
    # Pixel rows run down: camera right moves near things left (x gain < 0), camera up moves them down (y gain > 0).
    return bool(all(a > b for a, b in zip(x, x[1:])) and all(a < b for a, b in zip(y, y[1:])) and x[3] < 0 < y[3])


def edge_width(row, near, back, start, stop, step):
    """Pixels between 90% and 10% of the near colour along a row, walking away from the near plane."""
    axis = np.subtract(near, back).astype(float)
    walk = ((row.astype(float) - back) @ axis / (axis @ axis))[start:stop:step]
    cross = lambda level: next(i - 1 + (walk[i - 1] - level) / (walk[i - 1] - walk[i]) for i in range(1, len(walk)) if walk[i] < level)
    return cross(0.1) - cross(0.9)


started = time.monotonic()
runs = render("main", [job("loop")])
runs |= render("again", [job("again")])
trap = dict(fps=3, frames=6)
runs |= render("others", [
    job("seam", frames=49), job("other", fps=6, frames=12, state=OTHER, amplitude=0.3), job("flat", state=CIRCLE | {"height": 0.0}, **trap),
    job("inverted", "inverted.png", amplitude=0.3, **trap), job("sixteen", "depth16.png", **trap), job("sixteen-float", "depth16.png", as_float=True, **trap),
    job("half", "half.png", **trap), job("square", "square.png", **trap), job("no-file", "missing.png", **trap), job("no-depth", None, **trap),
])
load = lambda name: np.load(CLIPS / f"{name}.npy")
loop, again, seam = load("loop"), load("again"), load("seam")
main = judge(decode(CLIPS / "loop.mp4"), 24, 0.5, CIRCLE)
other = judge(decode(CLIPS / "other.mp4"), 6, 0.3, OTHER)
inverted = judge(decode(CLIPS / "inverted.mp4"), 3, 0.3, CIRCLE)

# Depth edges at frame 24: the camera is furthest left, so the near plane has moved right and uncovers the strip on its left.
p, near = camera(24, 24, 0.5), PLANES[3]
x0, _, x1, _ = near[1]
row = loop[24][200]  # clear of the near plane's markers
left, right = (round(predict(x, 200, 1, p, CIRCLE)[0]) for x in (x0, x1))
smear = {"uncovered side": edge_width(row, near[2], BACK, left + 5, left - 45, -1), "covered side": edge_width(row, near[2], BACK, right - 5, right + 45, 1)}
# In the one-texel ramp depth and colour fall together: share a of the near colour sits at depth a, 1 - a px outside the first near texel.
at = lambda a: predict(x0 - 0.5 + a, 200, a, p, CIRCLE)[0]
smear_want = at(0.9) - at(0.1)
holes = int(((loop.max(axis=3) < 12) | ((loop[..., 1] > 235) & (loop[..., 0] < 20) & (loop[..., 2] < 20))).sum())

flat = load("flat")
centres = [((a + c) // 2, (b + d) // 2) for a, b, c, d in PATCH_BOXES]
patch = lambda f, x, y: f[y - 5 : y + 5, x - 5 : x + 5].reshape(-1, 3).astype(float)
patch_error = max(float(np.abs(patch(f, x, y) - colour).max()) for f in flat for (x, y), colour in zip(centres, PATCHES))
as_matrix = {m: max(float(np.abs(patch(decode(CLIPS / "flat.mp4", m)[3], x, y).mean(axis=0) - c).max()) for (x, y), c in zip(centres, PATCHES)) for m in ("bt601", "bt709")}

steps = np.full(48, math.inf)
if main["positions"] is not None:
    steps = np.linalg.norm(np.diff(main["positions"], axis=0, append=main["positions"][:1]), axis=3).max(axis=(1, 2))
seam_level = int(np.abs(seam[48].astype(int) - seam[0]).max())
info = probe(CLIPS / "loop.mp4")

# The way round for the missing tags: name what the encoder did, without encoding again.
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", CLIPS / "loop.mp4", "-c", "copy", "-bsf:v", "h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=6", CLIPS / "tagged.mp4"], check=True)
tagged = probe(CLIPS / "tagged.mp4")

# The plain command line: no Python scene, then a 4:3 still with no size named.
cli("cli", "state", "--steady", 0.3, "--isometric", 0.6, "--offset", 0.5, 0, "input", "-i", INPUT / "still.png", "-d", INPUT / "depth.png", "main", "-w", 640, "-h", 360, "-f", 3, "-t", 2)
still = decode(CLIPS / "cli.mp4")
cli("wide", "state", "--height", 0, "input", "-i", INPUT / "still43.png", "-d", INPUT / "depth43.png", "main", "-f", 2, "-t", 0.5)
wide = probe(CLIPS / "wide.mp4")
wide_frame = decode(CLIPS / "wide.mp4")[0].astype(int)
sides = [int(np.ptp(wide_frame[:, a:b], axis=1).max()) for a, b in ((0, 232), (1688, 1920), (240, 472))]
sides, inside = sides[:2], sides[2]


def moved(frames):
    """Largest change of any pixel from the first frame, in levels: 0 is a still."""
    return int(np.abs(frames.astype(int) - frames[0]).max())


verdicts = {"inverted": inverted} | {n: judge(load(n), 3, 0.5, CIRCLE) for n in ("sixteen", "sixteen-float", "half", "square")}


def silent(name):
    if runs[name]["error"]:
        return {"error": runs[name]["error"].split(":")[0]}
    if not verdicts[name]["gain"]:
        return {"error": None, "markers where the formula puts them": False, "markers torn or hidden": True}
    gains = [g[0] for g in verdicts[name]["gain"]]
    return {"error": None, "markers where the formula puts them": accepts(verdicts[name]), "planes move apart": max(gains) - min(gains) > 1}


checks = {
    "every marker in every MP4 frame is within 0.5 px of the ray formula": accepts(main),
    "the same with height 0.30, steady 0 and offset 0.3": accepts(other),
    "motion against the camera grows with depth, in the right direction": ordered(main) and ordered(other),
    "the judge refuses an inverted depth map on position and on order": not accepts(inverted) and not ordered(inverted),
    "depth edges have no holes and the smear is as wide as the formula says within 1.5 px": holes == 0 and abs(smear["uncovered side"] - smear_want) <= 1.5,
    "with height 0 the rendered colour patches equal the source within 1 level": patch_error <= 1,
    "the loop closes: frame 48 equals frame 0 within 1 level and the seam step is no jump": bool(seam_level <= 1 and steps[-1] <= steps[:-1].max() + 0.5),
    "ffprobe: H.264, 48 frames, 24/1, 640x360, 2 s, yuv420p, video only": [info[k] for k in ("codec_name", "nb_read_frames", "r_frame_rate", "width", "height", "duration", "pix_fmt", "streams")] == ["h264", "48", "24/1", 640, 360, "2.000000", "yuv420p", 1],
    "the MP4 declares its colour matrix, primaries and transfer": all(info.get(k, "unknown") != "unknown" for k in ("color_space", "color_primaries", "color_transfer")),
    "two processes give the same frames and the same MP4 bytes": np.array_equal(loop, again) and (CLIPS / "loop.mp4").read_bytes() == (CLIPS / "again.mp4").read_bytes(),
}
facts = {
    "torch installed": any((ROOT / "venv").glob("lib/python*/site-packages/torch")),
    "inverted map": silent("inverted"),
    "16-bit PNG map": silent("sixteen"),
    "16-bit map passed as float32 0-1": silent("sixteen-float"),
    "half-size map of the same shape": silent("half"),
    "square map for a 16:9 still": silent("square"),
    "map file that does not exist": silent("no-file"),
    "no map": silent("no-depth"),
    "plain command line, no Python scene: moves": moved(still) > 8,
    "after h264_metadata: matrix, primaries, transfer, frames": [tagged.get(k) for k in ("color_space", "color_primaries", "color_transfer", "nb_read_frames")],
    "4:3 still, no size named": {"output": [wide["width"], wide["height"]], "outer 240 px each side are one stretched pixel column": max(sides) <= 8},
}
checks = {name: bool(passed) for name, passed in checks.items()}
result = {"versions": {n: version(n) for n in ("depthflow", "shaderflow", "moderngl")}, "checks": checks, "facts": facts}
(ROOT / "result.json").write_text(json.dumps(result, indent=2) + "\n")
measured = {
    "largest marker error px": {"main": main["error"], "other": other["error"], "inverted": inverted["error"], "inverted lost frames": inverted["lost_frames"]},
    "px per unit of offset (x, y), far to near": {"main": main["gain"], "other": other["gain"], "inverted": inverted["gain"]},
    "smear px, 90% to 10%": smear | {"formula, uncovered side": smear_want}, "holes": holes,
    "patch error, rendered": patch_error, "patch error, MP4 read as": as_matrix,
    "seam": {"frame 48 against 0, levels": seam_level, "last step px": float(steps[-1]), "largest inner step px": float(steps[:-1].max())},
    "trap marker errors px": {n: v["error"] for n, v in verdicts.items()},
    "movement, levels": {n: moved(load(n)) for n in ("loop", "sixteen")} | {"cli": moved(still)},
    "errors": {n: r["error"] for n, r in runs.items() if r["error"]},
    "4:3 output, largest change along a row in levels": {"left strip": sides[0], "right strip": sides[1], "inside the picture": inside},
    "ms per frame, llvmpipe, 640x360": runs["loop"].get("ms_per_frame"), "seconds": time.monotonic() - started,
}
(ROOT / "measured.json").write_text(json.dumps(measured, indent=2) + "\n")

# Contact sheet: still and map; frames 0, 12, 24, 36; depth edge at frames 0 and 24, enlarged; inverted and 16-bit; square map and the 4:3 still.
crop = lambda f: np.asarray(Image.fromarray(f[100:235, 400:640]).resize((640, 360), 0))
cells = [np.asarray(Image.open(INPUT / n).convert("RGB")) for n in ("still.png", "depth.png")]
cells += [loop[i] for i in (0, 12, 24, 36)] + [crop(loop[0]), crop(loop[24]), load("inverted")[0], load("sixteen")[0], load("square")[0]]
cells.append(np.asarray(Image.fromarray(wide_frame.astype(np.uint8)).resize((640, 360))))
sheet = np.concatenate([np.concatenate(cells[i : i + 2], axis=1) for i in range(0, 12, 2)])
Image.fromarray(sheet).save(ROOT / "contact.png")
for name, passed in checks.items():
    print(("pass  " if passed else "FAIL  ") + name)
