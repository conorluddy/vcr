"""Runs the README's plan: check.py <dolly binary> [--record]. Facts go to expected/, measurements to output/."""
import copy
import hashlib
import json
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

import scene as sc

HERE = Path(__file__).resolve().parent
OUT = HERE / "output"
PROJECT = OUT / "project"
DOLLY = sys.argv[1]
facts, measured, failures = {}, {}, []
started = time.time()


def check(name, ok, detail):
    facts.setdefault("checks", {})[name] = "pass" if ok else "KNOWN FAIL"
    measured[name] = detail
    if not ok:
        failures.append(name)
    print(f"{'pass' if ok else 'KNOWN FAIL'}  {name}: {detail}", flush=True)


def probe(name, fact, detail=None):
    detail = None if isinstance(detail, str) and detail.startswith("Rendered") else detail
    facts.setdefault("probes", {})[name] = fact
    measured[name] = detail
    print(f"probe {name}: {fact}" + (f"  [{detail}]" if detail is not None else ""), flush=True)


def dolly(name, spec, *args, ok=True):
    """Renders a stage file into out/<name>; returns the path, or (exit code, first message line, output exists) if ok is False."""
    path = PROJECT / f"{name.split('.')[0]}.stage.json"
    path = PROJECT / "out" / "stages" / path.name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(spec))
    target = PROJECT / "out" / name
    run = subprocess.run([DOLLY, "render", str(PROJECT), "--stage-file", str(path), "--out", str(target), *map(str, args)],
                         capture_output=True, text=True, timeout=120)
    if not ok:
        text = (run.stderr + run.stdout).strip().splitlines()
        return run.returncode, text[0] if text else "", target.exists()
    if run.returncode:
        raise SystemExit(f"dolly failed on {name}: {run.stderr}{run.stdout}")
    return target


def rgb(path):
    return np.asarray(Image.open(path).convert("RGB")).astype(float)


def sequence(folder):
    return [np.asarray(Image.open(p)) for p in sorted(folder.glob("frame_*.png"))]


def decode(path, pix, channels, size=sc.SHOT, dtype=np.uint8):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "rawvideo", "-pix_fmt", pix, "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype).reshape(-1, size[1], size[0], channels)


def linear(v):
    v = np.asarray(v, float) / 255
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


def bilinear(im, x, y):
    x, y = x - 0.5, y - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    at = lambda yy, xx: im[np.clip(yy, 0, im.shape[0] - 1), np.clip(xx, 0, im.shape[1] - 1)]
    return (at(y0, x0) * (1 - fx) + at(y0, x0 + 1) * fx) * (1 - fy) + (at(y0 + 1, x0) * (1 - fx) + at(y0 + 1, x0 + 1) * fx) * fy


def find_corners(picture):
    """Corners of the white-bordered screen on black, from the picture alone: lines through the half-light points of each edge."""
    light = linear(picture[..., 1])
    ys, xs = np.nonzero(light > 0.5)
    rough = [np.array([xs[i] + 0.5, ys[i] + 0.5]) for i in (np.argmin(xs + ys), np.argmax(xs - ys), np.argmax(xs + ys), np.argmin(xs - ys))]
    centre = np.mean(rough, 0)
    lines = []
    for a, b in zip(rough, rough[1:] + rough[:1]):
        normal = np.array([b[1] - a[1], a[0] - b[0]]) / np.linalg.norm(b - a)
        normal *= np.sign(normal @ (a - centre))
        steps = np.arange(-3, 3.01, 0.1)
        points = []
        for f in np.linspace(0.08, 0.92, 60):
            base = a + (b - a) * f
            line = base + steps[:, None] * normal
            v = bilinear(light, line[:, 0], line[:, 1])
            cross = np.nonzero((v[:-1] >= 0.5) & (v[1:] < 0.5))[0]
            if len(cross):
                i = cross[-1]
                points.append(base + (steps[i] + 0.1 * (v[i] - 0.5) / (v[i] - v[i + 1])) * normal)
        points = np.array(points)
        middle = points.mean(0)
        direction = np.linalg.svd(points - middle)[2][0]
        lines.append((middle, direction))
    corners = []
    for (p, u), (q, v) in zip(lines[-1:] + lines[:-1], lines):
        corners.append(p + u * np.linalg.solve(np.stack([u, -v], 1), q - p)[0])
    return np.array(corners)


def patch_errors(picture, camera, colours=sc.PATCHES, size=sc.SHOT):
    """Largest channel error of each patch's 5x5 mean against its source colour."""
    out = []
    for i, colour in enumerate(colours):
        x, y = sc.project([sc.patch_uv(i)], camera, size)[0].astype(int)
        out.append(float(np.abs(picture[y - 2:y + 3, x - 2:x + 3, :3].mean((0, 1)) - colour).max()))
    return out


def recording_number(picture, camera, size=sc.SHOT):
    points = sc.project([sc.cell_uv(i) for i in range(sc.CELLS)], camera, size).astype(int)
    return sum(int(picture[y, x, 1] > 127) << i for i, (x, y) in enumerate(points))


def snapshot():
    return {str(p.relative_to(PROJECT)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in PROJECT.rglob("*") if p.is_file() and p.relative_to(PROJECT).parts[0] != "out"}


# ------------------------------------------------------------------ inputs
sc.write_inputs(PROJECT / "frames")
main = sc.stage([(0.0, "frames/screen.png"), (sc.RECORDING_START, "frames/rec.mp4")], sc.KEYS)
(PROJECT / "stage.json").write_text(json.dumps(main, indent=1))
before = snapshot()
version = subprocess.run([DOLLY, "--version"], capture_output=True, text=True, check=True).stdout.strip()
facts["version"] = version

# ------------------------------------------------------------------ 1-4, 7: the shot without effects
clean = [f.astype(float) for f in sequence(dolly("clean", main, "--codec", "png-seq", "--taps", 1))]
cameras = [sc.pose(sc.KEYS, n / sc.FPS) for n in range(60)]
found = [find_corners(f) for f in clean]
error = lambda cams: [float(np.linalg.norm(c - sc.project(sc.CORNERS, cam, sc.SHOT), axis=1).max()) for c, cam in zip(found, cams)]
errors = error(cameras)
facts["clean_frames"] = len(clean)
facts["frame_size"] = list(clean[0].shape[1::-1])
check("corners", len(clean) == 60 and max(errors) <= 0.5, f"worst corner {max(errors):.3f} px at frame {int(np.argmax(errors))}, mean {np.mean(errors):.3f}")
other = error([sc.pose(sc.KEYS, n / sc.FPS, "departing") for n in range(60)])
flipped = error([(e, t, -r) for e, t, r in cameras])
facts["easing_belongs_to_arriving_key"] = max(other) > 5
facts["positive_roll_turns_picture_clockwise"] = max(flipped) > 5
measured["wrong_readings"] = f"easing of the departing key: {max(other):.1f} px; roll the other way: {max(flipped):.1f} px"
print("     ", measured["wrong_readings"])

off = {}
for part in ("position", "target"):
    moved = copy.deepcopy(main)
    moved["keyframes"][2]["camera"][part][0] += 0.02
    still = find_corners(rgb(dolly("moved.png", moved, "--frame", 24, "--taps", 1)))
    off[part] = float(np.linalg.norm(still - sc.project(sc.CORNERS, cameras[24], sc.SHOT), axis=1).max())
check("corners_can_fail", off["target"] > 0.5, f"at the third key, 20 mm in its target: {off['target']:.2f} px; 20 mm in its position: {off['position']:.2f} px")

worst = max(max(patch_errors(clean[n], cameras[n])) for n in range(30))
check("colours", worst <= 1, f"worst patch {worst:.2f} of 255 over frames 0 to 29")
numbers = [recording_number(clean[n], cameras[n]) for n in range(30, 60)]
want = [min(k, sc.RECORDING_FRAMES - 1) for k in range(30)]
check("recording", numbers == want, f"frames 30 to 59 show {numbers[0]}..{numbers[-1]}, {sum(a != b for a, b in zip(numbers, want))} wrong")
worst = max(max(patch_errors(clean[n], cameras[n])) for n in range(30, 60))
check("recording_colours", worst <= 4, f"worst patch {worst:.2f} of 255 over frames 30 to 59")

# ------------------------------------------------------------------ 10: MP4
film = dolly("clean.mp4", main, "--taps", 1)
info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-show_streams", "-of", "json", str(film)], capture_output=True, check=True).stdout)["streams"]
video = info[0]
fields = {k: video.get(k) for k in ("codec_name", "pix_fmt", "width", "height", "r_frame_rate", "nb_read_frames", "color_space", "color_primaries", "color_transfer", "color_range")}
facts["mp4"] = fields | {"streams": len(info)}
frames = decode(film, "rgb24", 3)
worst = max(max(patch_errors(frames[n].astype(float), cameras[n])) for n in range(30))
check("mp4", fields == {"codec_name": "h264", "pix_fmt": "yuv420p", "width": 640, "height": 360, "r_frame_rate": "30/1", "nb_read_frames": "60",
                        "color_space": "bt709", "color_primaries": "bt709", "color_transfer": "bt709", "color_range": "tv"},
      f"{fields['nb_read_frames']} frames at {fields['r_frame_rate']}")
check("mp4_colours", worst <= 3, f"worst patch {worst:.2f} of 255")

# ------------------------------------------------------------------ 5, 6: a recording at another rate
small = (320, 180)
SMALL = ("--size", "320x180", "--taps")
rate = sc.stage([(0.0, "frames/rec24.mp4")], [sc.flat_key(4.0)], duration=1.0)
shown = sequence(dolly("rate", rate, "--codec", "png-seq", *SMALL, 1))
flat = sc.pose([sc.flat_key(4.0)], 0)
numbers = [recording_number(f, flat, small) for f in shown]
want = [min(int(n * 24 / 30 + 1e-9), 23) for n in range(30)]
wrong = sum(a != b for a, b in zip(numbers, want))
check("recording_24", numbers == want, f"{wrong} of 30 film frames show another recording frame; first ten {numbers[:10]}, wanted {want[:10]}")
alone = {n: recording_number(rgb(dolly(f"rate{n}.png", rate, "--frame", n, *SMALL, 1)), flat, small) for n in (1, 2, 3, 4, 6, 8)}
check("recording_24_still", all(numbers[n] == v for n, v in alone.items()),
      "film frame: sequence/alone " + ", ".join(f"{n}: {numbers[n]}/{v}" for n, v in alone.items()))

subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(PROJECT / "frames/rec24.mp4"), "-vf", "fps=30:round=up,tpad=stop_mode=clone:stop_duration=1",
                "-c:v", "libx264", "-crf", "6", str(PROJECT / "out/rec30.mp4")], check=True)
rate["states"][0]["source"] = "out/rec30.mp4"
numbers = [recording_number(f, flat, small) for f in sequence(dolly("converted", rate, "--codec", "png-seq", *SMALL, 1))]
alone = {n: recording_number(rgb(dolly(f"converted{n}.png", rate, "--frame", n, *SMALL, 1)), flat, small) for n in (2, 3, 29)}
check("recording_24_converted", numbers == want and all(want[n] == v for n, v in alone.items()),
      f"after ffmpeg fps=30:round=up,tpad: {sum(a != b for a, b in zip(numbers, want))} of 30 wrong, alone {alone}")

# ------------------------------------------------------------------ 8, 9: every effect on
look = {"surface": {"virtual_resolution": [320, 200], "subpixel_layout": "rgb_stripe"}, "film": {}, "lens": {"focal_length_mm": 50, "aperture_fstop": 1.4, "focus_point_uv": [0.35, 0.35], "max_coc_px": 20}}
near = [(0.0, "linear", None, (-0.36, 0.16, 0.38), (-0.28, 0.12, 0.0), -3.0), (1.9, "ease_in_out", None, (0.45, -0.25, 1.9), (0.05, 0.0, 0.0), 2.0)]
full = sc.stage([(0.0, "frames/screen.png"), (sc.RECORDING_START, "frames/rec.mp4")], near, look=look, background="cyclorama")
full["stage"] |= {"corner_radius_px": 12, "bezel_mm": 6}
with ThreadPoolExecutor(2) as pool:
    one, two = pool.map(lambda name: sequence(dolly(name, full, "--codec", "png-seq", *SMALL, 32)), ("film", "film-again"))
same = sum(np.array_equal(a, b) for a, b in zip(one, two))
check("repeat", len(one) == len(two) == 60 and same == 60, f"{same} of 60 frames identical")
differ = {n: int(np.abs(np.asarray(Image.open(dolly(f"film{n}.png", full, "--frame", n, *SMALL, 32))).astype(int) - one[n]).max()) for n in (7, 19, 41, 55)}
check("single_frames", not any(differ.values()), f"largest difference by frame {differ}")
held = recording_number(rgb(dolly("held.png", main, "--frame", 56, "--taps", 1)), cameras[56])
probe("after_the_recording_ends", {"sequence_shows": recording_number(clean[56], cameras[56]), "single_frame_shows": held})

# ------------------------------------------------------------------ 11, 12: alpha
turn = [(0.0, "linear", None, (0.9, 0.5, 4.2), (0.0, 0.0, 0.0), 5.0), (0.2, "linear", None, (0.6, 0.5, 4.2), (0.0, 0.0, 0.0), 5.0)]
cut = sc.stage([(0.0, "frames/screen.png")], turn, duration=0.2, background="transparent")
png = np.stack(sequence(dolly("alpha", cut, "--codec", "png-seq", "--taps", 1, "--transparent")))
alpha, partial = png[..., 3], (png[..., 3] > 20) & (png[..., 3] < 235)
middle = sc.project([(0.5, 0.5)], sc.pose(turn, 0), sc.SHOT)[0].astype(int)
rim = int(png[..., :3][partial].min())
check("alpha_png", alpha[0, middle[1], middle[0]] == 255 and not alpha[:, 0].any() and rim >= 250, f"screen 255, outside 0, darkest colour in {int(partial.sum())} partial pixels {rim}")
mov = dolly("alpha.mov", cut, "--codec", "prores4444", "--taps", 1, "--transparent")
prores = decode(mov, "rgba", 4)
gap = int(np.abs(prores[..., 3].astype(int) - alpha).max())
check("alpha_prores", len(prores) == 6 and gap <= 2, f"{len(prores)} frames, alpha differs by at most {gap} of 255")

# ------------------------------------------------------------------ probes
still = lambda name, src=None, look=sc.CLEAN, key=sc.flat_key(4.0), **kw: sc.stage([(0.0, f"frames/{src or 'screen.png'}")], [key], look=look, **kw)
base = rgb(dolly("base.png", still("base"), "--still", 0, "--taps", 1))


def refused(name, spec, *args, out=None):
    code, text, exists = dolly(out or f"{name}.png", spec, *(args or ("--still", 0, "--taps", 1)), ok=False)
    word = re.search(r"error: (\w+)|error\.(\w+)", text)
    probe(name, {"exit": code, "output_written": exists}, text[:160])
    return word


bad = still("a")
bad["lense"] = bad.pop("lens")
refused("misspelt_top_key", bad)
bad = still("a")
bad["keyframes"][0]["camera"]["rol_deg"] = 5
refused("misspelt_nested_key", bad)
bad = still("a")
bad["keyframes"][0]["easing"] = "ease_out"
refused("unknown_easing", bad)
refused("missing_image", still("a", "nowhere.png"))
refused("jpeg_source", still("a", "screen.jpg"))
two_shapes = sc.stage([(0.0, "frames/screen.png"), (0.5, "frames/wide.png")], [sc.flat_key(4.0)], duration=1.0)
refused("second_image_other_shape", two_shapes)
bad = still("a")
bad["lens"]["focal_length_mm"] = 2
refused("focal_length_2mm", bad)
bad = still("a")
bad["surface"]["virtual_resolution"] = [1280, 720]
code, text, _ = dolly("virtual.png", bad, "--still", 0, "--taps", 1, ok=False)
probe("virtual_resolution_other_shape", {"exit": code, "picture_unchanged": bool(np.array_equal(base, rgb(PROJECT / "out/virtual.png")))}, text[:120])

late = sc.stage([(0.0, "frames/screen.png")], [sc.flat_key(4.0), sc.flat_key(3.0, 9.0)], duration=0.1)
code, text, _ = dolly("late", late, "--codec", "png-seq", *SMALL, 1, ok=False)
probe("key_after_end", {"exit": code, "warned": "warn" in text.lower() or "past" in text.lower()}, text[:120])

shift = lambda a, b: float(np.abs(a - b).max())
centre = lambda im: im[60:300, 170:470]
clear = rgb(dolly("clear.png", still("a", "clear.png"), "--still", 0, "--taps", 1))
probe("transparent_screenshot_pixels", {"drawn_opaque": shift(centre(base), centre(clear)) <= 1}, shift(centre(base), centre(clear)))
gama = {g: max(patch_errors(rgb(dolly("gama.png", still("a", f"gama-{g}.png"), "--still", 0, "--taps", 1)), flat)) for g in (45455, 100000)}
probe("gama_chunk_changes_colours", {g: v > 1 for g, v in gama.items()}, f"worst patch by gAMA value " + ", ".join(f"{g}: {v:.1f}" for g, v in gama.items()))
wide = max(patch_errors(rgb(dolly("wide.png", still("a", "wide-gamut.png"), "--still", 0, "--taps", 1)), flat))
probe("wide_gamut_profile_ignored", wide <= 1, f"worst patch {wide:.1f} from the raw numbers")
plain = sc.stage([(0.0, "frames/untagged.mp4")], [sc.flat_key(4.0)])
untagged = max(patch_errors(rgb(dolly("untagged.png", plain, "--still", 0, "--taps", 1)), flat))
probe("untagged_bt709_recording_shifts", untagged > 4, f"worst patch {untagged:.1f}")

defaults = still("a", look={"lens": sc.CLEAN["lens"]})
errs = patch_errors(rgb(dolly("defaults.png", defaults, "--still", 0, "--taps", 1)), flat)
probe("default_look_moves_colours", max(errs) > 4, "patch errors " + ", ".join(f"{e:.0f}" for e in errs))

ripple, contrast = {}, []
for distance in (0.08, 0.12, 0.16, 0.2, 0.25, 0.3, 0.6, 2.0):
    panel = copy.deepcopy(sc.CLEAN)
    panel["surface"] |= {"subpixel_layout": "rgb_stripe", "subpixel_strength": 0.9}
    im = linear(rgb(dolly("grey.png", still("a", "grey.png", look=panel, key=sc.flat_key(distance)), "--still", 0, "--taps", 1)))
    kernel = np.exp(-(np.arange(-40, 41) / 14) ** 2 / 2)
    smooth = lambda v, axis: np.apply_along_axis(np.convolve, axis, v, kernel / kernel.sum(), "valid")
    blocks = smooth(smooth(im[80:280, 220:420], 0), 1)
    contrast.append(float(np.ptp(im[150:210, 290:350], axis=(0, 1)).max()))
    code = lambda v: 255 * (1.055 * v ** (1 / 2.4) - 0.055)
    footprint = distance * sc.GATE_MM / sc.FOCAL_MM / 360 / (sc.PLANE_W / 1280)
    ripple[f"{footprint:.2f}"] = (float(np.ptp(code(blocks), axis=(0, 1)).max()), float(np.abs(code(blocks.mean((0, 1))) - 128).max()))
probe("subpixel_ripple", {"distances_with_visible_stripes": sum(c > 0.05 for c in contrast), "largest_over_8_levels": max(v[0] for v in ripple.values()) > 8, "mean_kept_within_3": max(v[1] for v in ripple.values()) <= 3},
      f"stripes visible at {sum(c > 0.05 for c in contrast)} of {len(contrast)} distances; virtual pixels per output pixel: ripple after a 14 px blur/mean error, " + ", ".join(f"{k}: {a:.1f}/{b:.1f}" for k, (a, b) in ripple.items()))

zoom = sc.stage([(0.0, "frames/screen.png")], [sc.flat_key(4.0), sc.flat_key(4.0, 1.0)])
for key, fov in zip(zoom["keyframes"], (60, 20)):
    key["camera"]["fov_deg"] = fov
got = find_corners(rgb(dolly("zoom.png", zoom, "--still", 0.5, "--taps", 1)))
width = got[1][0] - got[0][0]
mm = lambda deg: sc.GATE_MM / 2 / np.tan(np.radians(deg) / 2)
as_degrees, as_length = (sc.PLANE_W / 4 * f / sc.GATE_MM * 360 for f in (mm(40), (mm(60) + mm(20)) / 2))
probe("fov_between_keys_follows_focal_length", bool(abs(width - as_length) < 0.5), f"screen {width:.1f} px wide; even in degrees {as_degrees:.1f}, even in focal length {as_length:.1f}")

code, text, exists = dolly("alpha.mp4", cut, "--transparent", "--taps", 1, ok=False)
probe("transparent_h264", {"exit": code, "output_written": exists}, text[:160])
code, text, exists = dolly("unknown.png", still("a"), "--stil", 0, ok=False)
probe("unknown_flag", {"exit": code, "output_written": exists}, text[:120])

after = snapshot()
check("inputs_untouched", before == after, f"{len(before)} files")

# ------------------------------------------------------------------ contact sheet and record
tiles = [Image.fromarray(clean[n].astype(np.uint8)).resize(small) for n in (0, 12, 24, 33, 47, 59)] + [Image.fromarray(one[n]).convert("RGB") for n in (0, 12, 24, 33, 47, 59)]
sheet = Image.new("RGB", (3 * 320 + 4 * 8, 4 * 180 + 5 * 8), (90, 90, 90))
for i, tile in enumerate(tiles):
    sheet.paste(tile, (8 + i % 3 * 328, 8 + i // 3 * 188))
sheet.save(OUT / "sheet.png")
measured["seconds"] = round(time.time() - started, 1)
(OUT / "measured.json").write_text(json.dumps(measured, indent=1))
text = json.dumps(facts, indent=1) + "\n"
(OUT / "facts.json").write_text(text)
expected = HERE / "expected" / "facts.json"
print(f"{len(facts['checks']) - len(failures)} of {len(facts['checks'])} checks pass, {measured['seconds']} s")
if "--record" in sys.argv:
    expected.write_text(text)
    print("recorded expected/facts.json")
elif expected.read_text() != text:
    sys.exit("dolly-screen-shot: FAIL, output/facts.json differs from expected/facts.json")
else:
    print("dolly-screen-shot: OK")
