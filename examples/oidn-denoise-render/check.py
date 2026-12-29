"""Denoise the renders with the oidnDenoise command and check the results. Facts go to result.json, numbers to measured.json."""
import hashlib
import json
import os
import subprocess
import time

import flip_evaluator
import numpy as np
from PIL import Image, ImageDraw, ImageFont

BIN = os.environ["OIDN_BIN"]
TMP = "output/tmp/"


def write_pfm(path, pixels, little=True, scale=1):
    """PFM rows run bottom to top; a negative scale in the header means little-endian."""
    pixels = np.asarray(pixels, np.float32)
    kind = "PF" if pixels.ndim == 3 else "Pf"
    with open(path, "wb") as file:
        file.write(f"{kind}\n{pixels.shape[1]} {pixels.shape[0]}\n{-scale if little else scale}\n".encode())
        file.write(pixels[::-1].astype("<f4" if little else ">f4").tobytes())


def read_pfm(path):
    with open(path, "rb") as file:
        channels = {b"PF": 3, b"Pf": 1}[file.readline().strip()]
        width, height = map(int, file.readline().split())
        order = "<f4" if float(file.readline()) < 0 else ">f4"
        return np.frombuffer(file.read(), order).reshape(height, width, channels)[::-1].copy()


def oidn(*args):
    return subprocess.run([BIN, "-d", "cpu", *map(str, args)], capture_output=True, text=True, timeout=60)


def denoise(colour=None, albedo=None, normal=None, mode="--hdr", extra=()):
    args = []
    for flag, name, pixels in ((mode, "c", colour), ("--alb", "a", albedo), ("--nrm", "n", normal)):
        if pixels is not None:
            write_pfm(f"{TMP}{name}.pfm", pixels)
            args += [flag, f"{TMP}{name}.pfm"]
    done = oidn(*args, *extra, "-o", TMP + "out.pfm")
    if done.returncode:
        raise RuntimeError(done.stderr)
    return read_pfm(TMP + "out.pfm")


def encode(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.maximum(x, 0.0031308) ** (1 / 2.4) - 0.055)


def decode(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def blur(x, sigma):
    r = int(3 * sigma + 1)
    kernel = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * sigma**2))
    kernel /= kernel.sum()
    for axis in (0, 1):
        padded = np.pad(x, [(r, r) if i == axis else (0, 0) for i in range(3)], "edge")
        x = sum(k * np.take(padded, range(i, i + x.shape[axis]), axis) for i, k in enumerate(kernel))
    return x


data = dict(np.load("output/renders.npz"))
frames = data["frames"]
ref_a, ref_b = encode(data["reference_a"][..., :3]), encode(data["reference_b"][..., :3])
reference = (data["reference_a"][..., :3] + data["reference_b"][..., :3]) / 2


def error(x, region=(slice(None), slice(None))):
    """RMS error on the encoded picture; the two independent references cancel each other's noise."""
    x = encode(x)
    return float(np.sqrt(max(np.mean(((x - ref_a) * (x - ref_b))[region]), 0)))


def flip(x):
    return float(flip_evaluator.evaluate(encode(reference).astype(np.float32), encode(x).astype(np.float32), "LDR", applyMagma=False)[1])


result, measured = {}, {}
version = oidn("-v", "2", "--hdr", "output/tmp/mitsuba.pfm").stdout
result["version"] = version.split("Open Image Denoise ")[1].split()[0]
assert result["version"] == "2.5.1", version

# 1. Quality over eight seeds
steps = {name: [] for name in ("noisy", "best_blur", "plain", "guided", "prefiltered", "noisy_as_clean")}
plain, guided, prefiltered = [], [], []
for frame in frames:
    c, a, n = frame[..., :3], frame[..., 3:6], frame[..., 6:]
    plain.append(denoise(c))
    guided.append(denoise(c, a, n))
    prefiltered.append(denoise(c, denoise(albedo=a), denoise(normal=n), extra=["--clean_aux"]))
    steps["noisy"].append(error(c))
    steps["best_blur"].append(min(error(blur(c, s)) for s in (0.4, 0.5, 0.6, 0.7, 0.8, 1, 1.4)))
    steps["plain"].append(error(plain[-1]))
    steps["guided"].append(error(guided[-1]))
    steps["prefiltered"].append(error(prefiltered[-1]))
    steps["noisy_as_clean"].append(error(denoise(c, a, n, extra=["--clean_aux"])))
s = {k: np.array(v) for k, v in steps.items()}
flips = np.array([[flip(x) for x in row] for row in zip(frames[..., :3], plain, guided)])
wall = (slice(28, 74), slice(40, 150))
raw32 = error(data["raw32"][..., :3])
result["quality"] = {
    "denoised_beats_noisy_of_8": int((s["plain"] < s["noisy"]).sum()),
    "guided_beats_denoised_of_8": int((s["guided"] < s["plain"]).sum()),
    "denoised_beats_best_blur_of_8": int((s["plain"] < s["best_blur"]).sum()),
    "flip_same_order_of_8": int(((flips[:, 0] > flips[:, 1]) & (flips[:, 1] > flips[:, 2])).sum()),
    "guided_4spp_beats_raw_32spp": bool(s["guided"].max() < raw32),
    "prefiltered_no_worse_than_guided": bool(s["prefiltered"].mean() <= s["guided"].mean()),
}
measured["error_mean_min_max"] = {k: [round(float(f(v)), 4) for f in (np.mean, np.min, np.max)] for k, v in s.items()}
measured["error_raw32"] = raw32
measured["reference_noise_each_half"] = float(np.sqrt(np.mean((ref_a - ref_b) ** 2) / 2))
measured["flip_noisy_plain_guided"] = flips.mean(0).round(4).tolist()
measured["error_on_lettering"] = {k: error(x, wall) for k, x in (("noisy", frames[0][..., :3]), ("plain", plain[0]), ("guided", guided[0]), ("prefiltered", prefiltered[0]))}

# 2. Wrong inputs that run without an error
c, a, n = frames[0][..., :3], frames[0][..., 3:6], frames[0][..., 6:]
gc, ga, gn = (data["gaussian"][..., i : i + 3] for i in (0, 3, 6))
linear_ldr = denoise(c, a, n, mode="--ldr")
wrong = {
    "guides_upside_down": denoise(c, a[::-1], n[::-1]),
    "guides_swapped": denoise(c, n, a),
    "srgb_as_hdr": decode(denoise(encode(c), a, n)),
}
result["worse_than_no_guides"] = {k: error(x) > error(plain[0]) for k, x in wrong.items()}
measured["wrong_input_error"] = {k: error(x) for k, x in wrong.items()}
measured["normals_mapped_to_0_1"] = error(denoise(c, a, n * 0.5 + 0.5))
gaussian = denoise(gc, ga, gn)
# Noise is the difference between two seeds, so the slightly softer picture of the other filter does not count.
pair = lambda x, y: float(np.std(encode(x) - encode(y)))
gc2, ga2, gn2 = (data["gaussian2"][..., i : i + 3] for i in (0, 3, 6))
kept = {"gaussian": pair(gaussian, denoise(gc2, ga2, gn2)) / pair(gc, gc2), "box": pair(guided[0], guided[1]) / pair(frames[0][..., :3], frames[1][..., :3])}
result["gaussian_pixel_filter_keeps_most_noise"] = bool(kept["gaussian"] > 0.5 and kept["box"] < 0.5)
measured["noise_kept"] = kept
patch = (slice(66, 80), slice(80, 130))  # plain wall between the balls
measured["wall_brightness_vs_reference"] = {k: float(x[patch].mean() / reference[patch].mean()) for k, x in (("noisy", c), ("hdr", guided[0]), ("ldr", linear_ldr))}
result["ldr_clips_highlights_to_1"] = [bool(c.max() > 5), float(linear_ldr.max()) == 1.0]
measured["albedo_max_from_mitsuba"] = float(a.max())
result["albedo_above_1_same_as_clipped"] = bool(np.array_equal(guided[0], denoise(c, np.clip(a, 0, 1), n)))

# 3. Flat fields: the true mean is known, noise is skewed as in path tracing (gamma, k = samples)
rng = np.random.default_rng(1)
flat = {}
for mode, level in (("--hdr", 0.05), ("--hdr", 0.5), ("--hdr", 50), ("--ldr", 0.3)):
    for k in (16, 4, 1):
        noise = rng.gamma(k, 1 / k, (128, 192, 1)) * np.ones(3)
        out = denoise(level * noise, mode=mode)[16:-16, 16:-16] / level
        true = noise[16:-16, 16:-16]
        flat[f"{mode} {level} k={k}"] = [round(float(x), 4) for x in (true.mean(), out.mean(), true.std() / out.std())]
result["flat_hdr_mean_within_2pc"] = all(abs(v[1] / v[0] - 1) < 0.02 for k, v in flat.items() if "hdr" in k)
result["flat_hdr_noise_down_10x"] = all(v[2] > 10 for k, v in flat.items() if "hdr" in k)
result["flat_ldr_brightened_over_10pc"] = [k for k, v in flat.items() if "ldr" in k and v[1] / v[0] > 1.1]
tiny = {size: float(denoise(np.full((size, size, 3), 0.5)).mean() / 0.5) for size in (1, 2, 4, 16)}
result["flat_square_darkened_over_10pc"] = [size for size, mean in tiny.items() if mean < 0.9]
measured["flat_square_mean"] = tiny
measured["flat_in_out_reduction"] = flat

# 4. PFM byte and row order against Mitsuba's own reader and writer, in a process of its own
write_pfm(TMP + "c.pfm", c)
oidn("--hdr", "output/tmp/mitsuba.pfm", "-o", TMP + "from_mitsuba.pfm")
code = "import sys, mitsuba as mi, numpy as np; mi.set_variant('scalar_rgb'); np.save(sys.argv[2], np.array(mi.Bitmap(sys.argv[1])))"
subprocess.run([os.sys.executable, "-c", code, TMP + "from_mitsuba.pfm", TMP + "read.npy"], check=True, capture_output=True, timeout=60)
result["pfm"] = {
    "mitsuba_file_reads_the_same": bool(np.array_equal(read_pfm("output/tmp/mitsuba.pfm"), c)),
    "mitsuba_file_denoises_the_same": bool(np.array_equal(read_pfm(TMP + "from_mitsuba.pfm"), plain[0])),
    "mitsuba_reads_output_the_same": bool(np.array_equal(np.load(TMP + "read.npy"), plain[0])),
    "everything_upside_down_is_fine": error(denoise(c[::-1], a[::-1], n[::-1])[::-1]) < error(plain[0]),
}

# 5. Same bytes
write_pfm(TMP + "a.pfm", a)
write_pfm(TMP + "n.pfm", n)
hashes = set()
for extra in ([], [], ["--threads", 1], ["--threads", 2], ["--threads", 4], ["--inplace"]):
    oidn("--hdr", TMP + "c.pfm", "--alb", TMP + "a.pfm", "--nrm", TMP + "n.pfm", *extra, "-o", TMP + "h.pfm").check_returncode()
    with open(TMP + "h.pfm", "rb") as file:
        hashes.add(hashlib.sha256(file.read()).hexdigest())
    os.remove(TMP + "h.pfm")
result["distinct_outputs_of_6_runs"] = len(hashes)
measured["sha256"] = sorted(hashes)

# 6. Flicker on a still shot: every frame has its own seed
def flicker(sequence, block=1):
    x = np.stack([encode(f) for f in sequence])
    if block > 1:
        x = x.reshape(len(x), 128 // block, block, 192 // block, block, 3).mean((2, 4))
    return float(np.sqrt(np.mean(np.diff(x, axis=0) ** 2)))


measured["flicker"] = {f"{block}px": {k: flicker(v, block) for k, v in (("noisy", frames[..., :3]), ("plain", plain), ("guided", guided), ("prefiltered", prefiltered))} for block in (1, 8, 32)}
result["flicker_falls_3x_per_pixel"] = measured["flicker"]["1px"]["noisy"] > 3 * measured["flicker"]["1px"]["guided"]
result["still_shot_holds_still"] = measured["flicker"]["1px"]["guided"] * 255 <= 0.5  # half a level
result["flicker_of_32px_blocks_hardly_falls"] = measured["flicker"]["32px"]["guided"] > 0.75 * measured["flicker"]["32px"]["noisy"]

# 7. Bad files: exit code, message, and what came out
def bad(name, *args, out=TMP + "bad.pfm"):
    if os.path.exists(TMP + "bad.pfm"):
        os.remove(TMP + "bad.pfm")
    done = oidn(*args, *(["-o", out] if out else []))
    files[name] = {"exit": done.returncode, "message": done.stderr.strip().replace(TMP, "")}
    return read_pfm(TMP + "bad.pfm") if os.path.exists(TMP + "bad.pfm") else None


files, C, A, N, B = {}, TMP + "c.pfm", TMP + "a.pfm", TMP + "n.pfm", TMP + "b.pfm"
bad("missing guide", "--hdr", C, "--alb", TMP + "none.pfm")
write_pfm(B, a[:64])
bad("guide of another size", "--hdr", C, "--alb", B)
write_pfm(B, c, little=False)
bad("big-endian", "--hdr", B)
rgba = np.dstack([c, np.ones(c.shape[:2])]).astype("<f4")[::-1].tobytes()
with open(B, "wb") as file:
    file.write(b"PF4\n192 128\n-1\n" + rgba)
bad("RGBA with a PF4 header", "--hdr", B)
bad("EXR input", "--hdr", "none.exr")
bad("PNG output", "--hdr", C, out=TMP + "out.png")
bad("--hdr with --srgb", "--hdr", C, "--srgb")
bad("help", "-h", out=None)
with open(B, "wb") as file:
    file.write(b"PF\n192 128\n-1\n" + rgba)
files_rgba = bad("RGBA bytes with a PF header", "--hdr", B)
files["RGBA bytes with a PF header"]["picture"] = "ok" if error(files_rgba) < error(c) else "wrong"
bad("no -o", "--hdr", C, out=None)
only = bad("--alb without a colour image", "--alb", A)
files["--alb without a colour image"]["picture"] = "ok" if error(only) < error(c) else "wrong"
for name, value in (("one NaN pixel", np.nan), ("one infinite pixel", np.inf), ("one pixel of 1e6", 1e6)):
    x = c.copy()
    x[90, 100] = value
    write_pfm(B, x)
    x = bad(name, "--hdr", B)
    changed = np.abs(encode(x) - encode(plain[0])).max(-1) > 2 / 255
    files[name]["picture"] = "ok" if np.isfinite(x).all() and changed.mean() < 0.01 else "wrong"
    measured[name] = {"share_of_pixels_changed": float(changed.mean()), "max": float(x.max())}
    repaired = encode(denoise(np.clip(np.nan_to_num(read_pfm(B), nan=0, posinf=20), 0, 20)))
    still = (np.abs(repaired - encode(plain[0])).max(-1) > 2 / 255).mean()
    files[name]["after_clipping_to_20"] = "ok" if still < 0.01 else "wrong"
    measured[name]["share_changed_after_clipping"] = float(still)
result["bad_files"] = files

# 8. One timing at 1920 x 1080, no limit on it
big = np.tile(frames[0], (9, 10, 1))[:1080, :1920]
for i, name in enumerate(("bc", "ba", "bn")):
    write_pfm(f"{TMP}{name}.pfm", big[..., 3 * i : 3 * i + 3])
start = time.time()
done = oidn("--hdr", TMP + "bc.pfm", "--alb", TMP + "ba.pfm", "--nrm", TMP + "bn.pfm", "-o", TMP + "bo.pfm")
measured["1080p_seconds_whole_command"] = time.time() - start
measured["1080p_filter_ms"] = done.stdout.split("Denoising 100%")[-1].split("msec=")[1].split()[0]

with open("output/result.json", "w") as file:
    json.dump(result, file, indent=2, default=bool)
    file.write("\n")
with open("output/measured.json", "w") as file:
    json.dump(measured, file, indent=2)

# Contact sheet: whole frames at 2x, then the lettering at 4x
write_pfm(B, np.where(np.arange(192 * 128).reshape(128, 192, 1) == 90 * 192 + 100, np.inf, c))
infinite = denoise(read_pfm(B))
change = lambda q: np.clip(np.abs(encode(q[1]) - encode(q[0])) * 5, 0, 1)
rows = [
    [("4 spp", encode(frames[0][..., :3])), ("denoised", encode(plain[0])), ("+ albedo, normal", encode(guided[0])), ("reference, 192 spp", encode(reference))],
    [("guides upside down", encode(wrong["guides_upside_down"])), ("guides swapped", encode(wrong["guides_swapped"])), ("gaussian filter, in", encode(gc)), ("gaussian filter, out", encode(gaussian))],
    [("change x5: raw", change(frames[..., :3])), ("change x5: guided", change(guided)), ("one infinite pixel", encode(infinite)), ("--ldr, linear input", encode(linear_ldr))],
]
rows.append([(label + ", detail", np.kron(x[34:66, 48:96], np.ones((4, 4, 1)))) for label, x in rows[0]])
sheet = Image.new("RGB", (4 * 392, 4 * 280), "#202020")
draw, font = ImageDraw.Draw(sheet), ImageFont.load_default(size=16)
for y, row in enumerate(rows):
    for x, (label, pixels) in enumerate(row):
        tile = Image.fromarray((pixels * 255 + 0.5).astype(np.uint8)).resize((384, 256), Image.Resampling.NEAREST)
        sheet.paste(tile, (x * 392 + 4, y * 280 + 22))
        draw.text((x * 392 + 6, y * 280 + 2), label, fill="white", font=font)
sheet.save("output/sheet.png")
