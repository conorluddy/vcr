import json
import re
import subprocess
import sys
from importlib.metadata import version
from pathlib import Path

import flip_evaluator as flip
import numpy as np
from PIL import Image, ImageDraw

import scene

HERE = Path(__file__).parent
OUT = HERE / "output"
GATE = 0.15
checks, traps, measured = {}, {}, {}


def unit(img):
    return img.astype(np.float32) / 255


def score(ref, test, mode="LDR", **parameters):
    """Greyscale error map, API mean and the parameters FLIP used."""
    if mode == "LDR" and ref.dtype == np.uint8:
        ref, test = unit(ref), unit(test)
    error, mean, used = flip.evaluate(ref, test, mode, applyMagma=False, parameters=parameters)
    return error[..., 0], mean, used


def mean(error):
    return float(error.mean(dtype=np.float64))


def pixels(a, b):
    """The exact view: share of changed pixels, largest and mean channel difference."""
    d = np.abs(a.astype(int) - b.astype(int))
    return {"changed": float((d.max(2) > 0).mean()), "max": int(d.max()), "mean": float(d.mean())}


def on_defect(error, box):
    x0, y0, x1, y1 = box
    y, x = np.unravel_index(error.argmax(), error.shape)
    near = x0 - 2 <= x < x1 + 2 and y0 - 2 <= y < y1 + 2
    m = 10
    share = error[max(y0 - m, 0):y1 + m, max(x0 - m, 0):x1 + m].sum(dtype=np.float64) / error.sum(dtype=np.float64)
    return bool(near and share >= 0.95), {"hottest": [int(x), int(y)], "share_near_box": float(share)}


def gate(harmless, defects):
    """True when harmless changes pass the limit, defects fail it, and they are 2x apart."""
    h, d = max(e.max() for e in harmless), min(e.max() for e in defects)
    return bool(h <= GATE < d and d >= 2 * h)


ref = scene.REFERENCE
error, m, used = score(ref, ref.copy())
checks["01_identical_is_zero"] = bool(error.max() == 0 and m == 0)
measured["default_ppd"] = used["ppd"]

# 2 to 4: harmless changes against defects
harmless = {"dither": scene.dither(ref), "noise": scene.noise(ref)}
maps, small, rows = {}, {}, {}
for name, img in harmless.items():
    maps[name] = score(ref, img)[0]
    rows[name] = img
for name, (strengths, make, box) in scene.DEFECTS.items():
    series = []
    for s in strengths:
        error = score(ref, make(s))[0]
        series.append({"strength": s, "mean": mean(error), "p99": float(np.percentile(error, 99)), "max": float(error.max())})
        if s == scene.SMALL[name]:
            maps[name], rows[name], small[name] = error, make(s), make(s)
    measured[f"{name}_by_strength"] = series
    means = [r["mean"] for r in series]
    checks[f"03_{name}_mean_rises"] = bool(means[0] > 0 and all(a < b for a, b in zip(means, means[1:])))
    ok, detail = on_defect(maps[name], box(scene.SMALL[name]))
    checks[f"04_{name}_map_on_defect"] = ok
    measured[f"{name}_place"] = detail
for name in maps:
    e = maps[name]
    measured[name] = {**pixels(ref, rows[name]), "flip_mean": mean(e), "flip_p99": float(np.percentile(e, 99)), "flip_max": float(e.max())}
checks["02_gate_separates"] = gate([maps[n] for n in harmless], [maps[n] for n in small])
checks["02_pixel_count_ranks_wrong_way"] = bool(
    min(measured[n]["changed"] for n in harmless) > 0.9 and max(measured[n]["changed"] for n in small) < 0.05
)

# 5: same pixels, same size of change
raised, checker = scene.frame(panel=(12, 12, 12)), scene.checkerboard(ref, 12)
for name, img in (("raised", raised), ("checker", checker)):
    maps[name], rows[name] = score(ref, img)[0], img
    measured[name] = {**pixels(ref, img), "flip_mean": mean(maps[name]), "flip_max": float(maps[name].max())}
checks["05_pixel_figures_equal"] = pixels(ref, raised) == pixels(ref, checker)
checks["05_flip_separates_equal_pixels"] = bool(maps["raised"].max() >= 2 * maps["checker"].max())

# 6: the mean hides a small defect
checks["06_mean_hides_small_defect"] = bool(mean(maps["disc"]) < mean(maps["noise"]) and maps["disc"].max() > maps["noise"].max())

# 7, 12: order and repeat
swapped = score(small["shift"], ref)[0]
measured["swap_largest_difference"] = float(np.abs(swapped - maps["shift"]).max())
checks["07_order_does_not_matter_ldr"] = measured["swap_largest_difference"] <= 1e-6
checks["12_repeat_identical"] = bool(np.array_equal(score(ref, small["shift"])[0], maps["shift"]))

# 8: viewing setting
by_ppd = {}
for ppd in (33.5, 67.0, 134.0):
    error, _, used = score(ref, checker, ppd=ppd)
    by_ppd[ppd] = {"used": used["ppd"], "checker_max": float(error.max()), "disc_max": float(score(ref, small["disc"], ppd=ppd)[0].max())}
measured["by_ppd"] = by_ppd
peaks = [r["checker_max"] for r in by_ppd.values()]
checks["08_ppd_returned_and_matters"] = bool(all(k == r["used"] for k, r in by_ppd.items()) and peaks[0] > peaks[1] > peaks[2])

# 9: NVIDIA's own pair
nv = OUT / "nvidia"
a, b = flip.load(str(nv / "reference.png")), flip.load(str(nv / "test.png"))
error, m, _ = score(a, b)
colour = flip.evaluate(a, b, "LDR")[0]
differ = (np.round(colour * 255) != np.round(flip.load(str(nv / "correct_ldrflip_cpp.png")) * 255)).any(2)
measured["nvidia_pair"] = {"api_mean": m, "mean_of_map": mean(error), "map_pixels_differing": int(differ.sum()), "pixels": int(differ.size)}
checks["09_published_mean"] = f"{m:.6f}" == "0.159691"
checks["09_published_map"] = bool(differ.mean() <= 1e-4)

# 10: command line
cli_dir = OUT / "cli"
cli_dir.mkdir(exist_ok=True)
Image.fromarray(ref).save(cli_dir / "reference.png")
Image.fromarray(small["shift"]).save(cli_dir / "test.png")
cli = [str(Path(sys.executable).with_name("flip")), "-r", "reference.png", "-t", "test.png"]
run = subprocess.run([*cli, "--no-magma"], cwd=cli_dir, capture_output=True, text=True)
(OUT / "cli.txt").write_text(run.stdout + run.stderr)
grey_path = cli_dir / "flip.reference.test.67ppd.ldr.png"
printed = re.search(r"Mean: ([\d.]+)", run.stdout)
checks["10_cli_file_name"] = grey_path.exists()
checks["10_cli_mean_equals_api"] = bool(printed and printed[1] == f"{score(ref, small['shift'])[1]:.6f}")
grey = np.asarray(Image.open(grey_path).convert("L")).astype(float)
measured["cli_map_largest_level_difference"] = float(np.abs(grey - maps["shift"] * 255).max())
checks["10_cli_map_equals_api"] = measured["cli_map_largest_level_difference"] <= 1
checks["10_cli_exit_0_on_difference"] = run.returncode == 0

# 11: HDR side check, linear values above 1
hdr = unit(ref) ** 2.2 * 8
hdr_test = unit(small["disc"]) ** 2.2 * 12
checks["11_hdr_identical_is_zero"] = bool(score(hdr, hdr.copy(), "HDR")[0].max() == 0)
auto, auto_mean, used = score(hdr, hdr_test, "HDR")
pins = {k: used[k] for k in ("startExposure", "stopExposure", "numExposures")}
pinned = score(hdr, hdr_test, "HDR", **pins)[0]
_, swap_mean, swap_used = score(hdr_test, hdr, "HDR")
checks["11_hdr_pinned_equals_auto"] = bool(np.array_equal(auto, pinned))
checks["11_hdr_swap_changes_exposures"] = any(swap_used[k] != pins[k] for k in pins)
measured["hdr"] = {"auto": pins, "mean": auto_mean, "swapped": {k: swap_used[k] for k in pins}, "swapped_mean": swap_mean}

# Traps
wrong = {n: score(ref.astype(np.float32), img.astype(np.float32))[0] for n, img in {**harmless, **small}.items()}
traps["A_0_to_255_scores_zero_silently"] = bool(all(e.max() == 0 for e in wrong.values()))
alpha = lambda img: np.concatenate([unit(img), np.ones((*img.shape[:2], 1), np.float32)], 2)
rgba = score(alpha(ref), alpha(small["disc"]))[0]
measured["rgba_disc_max"] = float(rgba.max())
measured["rgba_disc_hottest"] = on_defect(rgba, scene.DEFECTS["disc"][2](1.0))[1]["hottest"]
traps["B_rgba_array_accepted_and_wrong"] = bool(not np.allclose(rgba, maps["disc"], atol=1e-3))
right = score(ref, small["disc"], vc=[0.7, 3840, 0.7])[2]["ppd"]
cli_order = score(ref, small["disc"], vc=[0.7, 0.7, 3840])[2]["ppd"]
measured["vc_ppd"] = {"python_order": right, "command_line_order": cli_order}
traps["C_vc_wrong_order_accepted"] = bool(abs(right - 67.02) < 0.01 and cli_order < 0.001)
traps["D_misspelt_key_ignored"] = score(ref, small["disc"], PPD=30.0)[2]["ppd"] == measured["default_ppd"]
big = np.full((2160, 3840, 3), 0.4, np.float32)
error, m, _ = score(big, big + np.float32(8 / 255))
measured["mean_at_4k"] = {"api_mean": m, "mean_of_map": mean(error), "off_by": m / mean(error) - 1}
traps["E_api_mean_over_1_percent_off_at_4k"] = abs(measured["mean_at_4k"]["off_by"]) > 0.01

# Controls: the main checks must be able to fail
x0, y0, x1, y1 = scene.DEFECTS["disc"][2](1.0)
controls = {
    "gate_fails_on_0_to_255_input": not gate([wrong[n] for n in harmless], [wrong[n] for n in small]),
    "place_fails_on_mirrored_box": not on_defect(maps["disc"], (scene.W - x1, y0, scene.W - x0, y1))[0],
}

# Contact sheet: frame, pixels that changed, FLIP map (magma, not rescaled)
magma = lambda e: np.uint8(flip.evaluate(unit(ref), unit(e), "LDR")[0] * 255 + 0.5)
order = ["dither", "noise", "shift", "disc", "colour", "raised", "checker"]
tw, th = 480, 270
sheet = Image.new("RGB", (tw * 3, (th + 18) * len(order)), "#222")
draw = ImageDraw.Draw(sheet)
for row, name in enumerate(order):
    changed = np.uint8((ref != rows[name]).any(2) * 255)
    y = row * (th + 18)
    draw.text((6, y + 3), f"{name}: frame | changed pixels {measured[name]['changed']:.2%} | FLIP max {measured[name]['flip_max']:.3f} mean {measured[name]['flip_mean']:.5f}", fill="white")
    for col, img in enumerate((rows[name], changed, magma(rows[name]))):
        sheet.paste(Image.fromarray(img).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS), (col * tw, y + 18))
sheet.save(OUT / "contact.png")

result = {"flip_evaluator": version("flip-evaluator"), "checks": dict(sorted(checks.items())), "traps": traps, "controls": controls}
(OUT / "result.json").write_text(json.dumps(result, indent=2) + "\n")
(OUT / "measured.json").write_text(json.dumps(measured, indent=2) + "\n")
for group in (checks, traps, controls):
    for name, ok in sorted(group.items()):
        print("pass" if ok else "FAIL", name)
