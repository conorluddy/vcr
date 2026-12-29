"""Converts the generated DNGs with rawtoaces and compares the EXRs with the formula in the README."""
import json
import os
import pathlib
import shutil
import subprocess
import warnings

warnings.filterwarnings("ignore")
import colour
import numpy as np
import OpenEXR
from PIL import Image, ImageDraw

import dng
from dng import ACES_WHITE, CELL, CM_A, CM_D65, HEADROOM

OUT = pathlib.Path("output").resolve()
TOOL, DATA = OUT / "tool/bin/rawtoaces", OUT / "tool/data"
WORK = OUT / "work"
CROP = (8, 8, 288, 192)
checks, recorded, measured, sheet = {}, {}, {}, []


class Run:
    def __init__(self, folder, *args, inputs=(), data=DATA, out=True):
        self.dir = WORK / folder
        self.dir.mkdir(parents=True, exist_ok=True)
        env = {k: v for k, v in os.environ.items() if k not in ("RAWTOACES_DATA_PATH", "AMPAS_DATA_PATH")}
        command = [TOOL, "--data-dir", data] + (["--output-dir", self.dir] if out else []) + [*args, "--", *inputs]
        done = subprocess.run([str(c) for c in command if c != "--"], capture_output=True, text=True, timeout=30,
                              env=env, cwd=self.dir)
        self.code, self.log = done.returncode, done.stderr
        self.exr = [self.dir / f"{pathlib.Path(i).stem}_aces.exr" for i in inputs]

    def read(self):
        if self.code or not self.exr[0].exists():
            raise RuntimeError(f"no EXR: exit {self.code}, {self.log.strip()[-300:]}")
        return read(self.exr[0])


def read(path):
    with OpenEXR.File(str(path), separate_channels=True) as f:
        header = dict(f.header())
        channels = f.channels()
        pixels = np.stack([channels[c].pixels for c in "RGB"], -1)
    window = [int(v) for corner in header["dataWindow"] for v in corner]
    return pixels, header, window


def shown(image):  # the part inside the display window
    pixels, header, (x0, y0, _, _) = image
    (dx0, dy0), (dx1, dy1) = header["displayWindow"]
    return pixels[dy0 - y0:dy1 - y0 + 1, dx0 - x0:dx1 - x0 + 1].astype(np.float64)


def patches(picture):
    if picture.shape != (192, 288, 3):
        raise RuntimeError(f"display window is {picture.shape}")
    cells = picture.reshape(4, CELL, 6, CELL, 3)[:, 16:32, :, 16:32]
    return cells.mean((1, 3)).reshape(24, 3)


def worst(got, want):
    """Largest error as a share of the limit (1 % or 0.002, whichever is larger); 1 or less matches."""
    want = np.asarray(want, float)
    return float((np.abs(got - want) / np.maximum(0.01 * np.abs(want), 0.002)).max())


def check(name, test):
    try:
        ok, note = test()
    except (RuntimeError, subprocess.TimeoutExpired) as error:
        ok, note = False, str(error)
    checks[name], measured[name] = bool(ok), note


def make(name, raw, neutral, matrices, **more):
    path = WORK / "in" / f"{name}.dng"
    dng.write(path, raw, neutral, matrices, **more)
    return path


def rnd(value, digits=4):
    return np.round(np.asarray(value, float), digits).tolist()


shutil.rmtree(WORK, ignore_errors=True)
(WORK / "in").mkdir(parents=True)

# ---------------------------------------------------------------- the main plate
cm = dng.scaled(CM_D65, ACES_WHITE)
neutral = cm @ ACES_WHITE
one = [(21, cm)]
xyz = dng.chart_xyz()
raw = dng.raw_of(xyz, cm)
want = dng.to_aces(xyz, ACES_WHITE)
plate = make("plate", raw, neutral, one)
default = Run("default", inputs=[plate])
base = default.read()
base_patches = patches(shown(base))
sheet += [("default (x1)", shown(base)), ("formula (x1)", dng.picture(want))]


def header():
    pixels, head, _ = base
    ap0 = [0.7347, 0.2653, 0, 1, 0.0001, -0.077, 0.32168, 0.33767]
    facts = {"chromaticities": bool(np.allclose(head["chromaticities"], ap0, atol=1e-6)),
             "container_flag": int(head["acesImageContainerFlag"]), "half": pixels.dtype == np.float16,
             "compression": str(head["compression"]).split(".")[-1], "channels": [c.name for c in head["channels"]]}
    recorded["header"] = facts
    return (facts["chromaticities"] and facts["container_flag"] == 1 and facts["half"]
            and facts["compression"] == "NO_COMPRESSION" and facts["channels"] == ["B", "G", "R"]), facts


def matches(image, target=want):
    got = patches(shown(image))
    error = worst(got, target)
    return error <= 1, {"worst_share_of_limit": rnd(error, 3), "worst_absolute": rnd(np.abs(got - target).max(), 5)}


def surround_stays_out():
    difference = np.abs(shown(base) - dng.picture(want)).max(-1)[:, :, None] > 0.1  # the surround is far brighter
    # From each edge inwards, along the middle of the patches so that their own borders do not count.
    sides = [difference[:, 24::48], difference[::-1, 24::48], difference[24::48].swapaxes(0, 1),
             difference[24::48].swapaxes(0, 1)[::-1]]
    depth = max(int(np.argmin(side.any((1, 2)))) for side in sides)
    recorded["surround_reaches_in_pixels"] = depth
    return depth == 0, {"pixels": depth, "brightest": rnd(shown(base)[0].max(), 3)}


def linearity():
    codes = np.round(raw[18:] * (dng.WHITE - dng.BLACK)) / (dng.WHITE - dng.BLACK)  # what the DNG really holds
    truth = dng.to_aces(codes @ np.linalg.inv(cm).T * HEADROOM, ACES_WHITE).mean(1)
    greys = base_patches[18:].mean(1)
    ratio = (greys / greys[0]) / (truth / truth[0])
    plain = greys / greys[0] / np.array([1, 0.5, 0.25, 0.18, 0.09, 0.03])
    return np.abs(ratio - 1).max() <= 0.005, {"ratios": rnd(ratio), "before_rounding_to_codes": rnd(plain)}


def headroom_is_gain():
    a = patches(shown(Run("headroom1", "--headroom", 1, inputs=[plate]).read())) / base_patches
    b = patches(shown(Run("scale2", "--scale", 2, inputs=[plate]).read())) / base_patches
    recorded["headroom_1_gives_white"] = round(float(base_patches[18].mean() * a[18].mean()), 3)
    return np.abs(a * 6 - 1).max() < 0.005 and np.abs(b / 2 - 1).max() < 0.005, {
        "headroom1": rnd([a.min(), a.max()]), "scale2": rnd([b.min(), b.max()])}


check("header", header)
check("patches", lambda: matches(base))
check("surround_stays_out", surround_stays_out)
check("linearity", linearity)
check("headroom_is_gain", headroom_is_gain)

# ---------------------------------------------------------------- two matrices, 4000 K blackbody
white = colour.xy_to_XYZ(colour.temperature.CCT_to_xy(4000, "Kang 2002"))
share = (1 / 2856 - 1 / 4000) / (1 / 2856 - 1 / 6500)  # linear in 1/T, as the DNG specification says
top = ((CM_A * (1 - share) + CM_D65 * share) @ white).max()
cma, cmd = dng.rounded(CM_A / top), dng.rounded(CM_D65 / top)
cm4 = cma * (1 - share) + cmd * share
xyz4 = np.asarray(xyz) * (white / ACES_WHITE)  # any colours do; these keep the greys grey under 4000 K
two = make("two", dng.raw_of(xyz4, cm4), cm4 @ white, [(17, cma), (21, cmd)])
check("two_matrices", lambda: matches(Run("two", inputs=[two]).read(), dng.to_aces(xyz4, white)))

# ---------------------------------------------------------------- exposure and highlights
bright_raw = raw.copy()
bright_raw[5] = neutral * 0.85
bright = make("bright", bright_raw, neutral, one)
others = np.arange(24) != 5


def steady(folder, *args):
    a = patches(shown(Run(folder + "-plate", *args, inputs=[plate]).read()))[others]
    b = patches(shown(Run(folder, *args, inputs=[bright]).read()))[others]
    greys = float((b[-6:-1] / a[-6:-1]).mean())
    recorded[f"{folder}_other_patches_times"] = round(greys, 2)
    return worst(b, a) <= 1, {"greys_change_by": rnd(greys)}


check("steady_exposure_default", lambda: steady("bright_default"))
check("steady_exposure_threshold0", lambda: steady("bright_threshold0", "--adjust-maximum-threshold", 0))

high_raw = raw.copy()
high_raw[0] = (0.70, 0.30, 0.15)  # red gain is 1 / 0.47, so 0.70 becomes 1.48; no channel is at the sensor limit
high_raw[1] = (1, 1, 1)           # at the limit, which also keeps LibRaw's automatic maximum still
high = make("highlight", high_raw, neutral, one)
high_want = want.copy()
high_want[0] = dng.to_aces(np.linalg.inv(cm) @ high_raw[0] * HEADROOM, ACES_WHITE)
rest = np.r_[0, 2:24]


def highlight(folder, *args):
    image = Run(folder, *args, inputs=[high]).read()
    got = patches(shown(image))
    if folder == "highlight_default":
        sheet.append(("highlight, default (x1/6)", shown(image) / 6))
    greys = float((got[18:23] / high_want[18:23]).mean())
    recorded[f"{folder}_greys_times"] = round(greys, 2)
    return worst(got[rest], high_want[rest]) <= 1, {
        "red_patch": rnd(got[0], 3), "formula": rnd(high_want[0], 3), "greys_times": rnd(greys),
        "clipped_patch": rnd(got[1], 3)}


check("highlight_default", lambda: highlight("highlight_default"))
check("highlight_mode1", lambda: highlight("highlight_mode1", "--highlight-mode", 1))
lift = HEADROOM * float((1 / neutral).max() / (1 / neutral).min())
check("highlight_recipe", lambda: highlight("highlight_recipe", "--highlight-mode", 1, "--headroom", f"{lift:.6f}"))
recorded["recipe_leaves_clipped_white_neutral"] = bool(np.ptp(measured["highlight_recipe"]["clipped_patch"]) < 0.06)
check("clipped_white", lambda: (lambda got: (worst(got, [6, 6, 6]) <= 1, rnd(got)))(
    patches(shown(Run("clipped", inputs=[high]).read()))[1]))

plus = make("plus_one", raw, neutral, one, baseline=1.0)


def baseline_exposure():
    got = patches(shown(Run("plus_one", inputs=[plus]).read()))
    recorded["baseline_exposure_plus_1_times"] = round(float((got[18:23] / base_patches[18:23]).mean()), 2)
    return worst(got, want * 2) <= 1, {"greys_times": recorded["baseline_exposure_plus_1_times"]}


check("baseline_exposure", baseline_exposure)

# ---------------------------------------------------------------- orientation and crop
turned = {o: make(f"orientation{o}", raw, neutral, one, orientation=o) for o in range(1, 9)}


def upright(o):
    image = Run(f"orientation{o}", inputs=[turned[o]]).read()
    if o in (2, 6):
        sheet.append((f"DNG orientation {o} (x1)", shown(image)))
    return shown(image).shape == (192, 288, 3) and matches(image)[0], image[1].get("Orientation")


def orientation():
    result = {o: upright(o) for o in (1, 3, 6, 8)}
    return all(ok and tag in (None, 1) for ok, tag in result.values()), {str(o): list(v) for o, v in result.items()}


check("orientation", orientation)
recorded["mirrored_orientation_right"] = {str(o): upright(o)[0] for o in (2, 4, 5, 7)}


def windows(image):
    (a, b), (c, d) = image[1]["displayWindow"]
    return {"data": image[2], "display": [int(a), int(b), int(c), int(d)]}


def crop_soft():
    recorded["soft_crop"] = windows(base)
    return recorded["soft_crop"] == {"data": [0, 0, 303, 207], "display": [8, 8, 295, 199]}, recorded["soft_crop"]


def crop_hard():
    image = Run("hard", "--crop-mode", "hard", inputs=[plate]).read()
    recorded["hard_crop"] = windows(image)
    return (recorded["hard_crop"] == {"data": [0, 0, 287, 191], "display": [0, 0, 287, 191]}
            and matches(image)[0]), recorded["hard_crop"]


def crop_orientation():  # stored as the landscape chart, so upright is a portrait picture
    path = make("portrait", raw, neutral, one, tag=6)
    got = shown(Run("portrait", "--crop-mode", "hard", inputs=[path]).read())
    if got.shape != (288, 192, 3):
        return False, {"shape": list(got.shape)}
    return worst(patches(np.rot90(got, 1)), want) <= 1, {"shape": list(got.shape)}


check("crop_soft", crop_soft)
check("crop_hard", crop_hard)
check("crop_orientation", crop_orientation)

# ---------------------------------------------------------------- white balance
off = make("wrong_neutral", raw, [1, 1, 1], one)
gains = [f"{v:.6f}" for v in (1 / neutral)]
check("wb_custom", lambda: matches(Run("wb_custom", "--wb-method", "custom", "--custom-wb", *gains, gains[1],
                                       inputs=[off]).read()))


def wb_box():  # grey patch 18 is the first cell of the last row
    run = Run("wb_box", "--wb-method", "box", "--wb-box", 24, 168, 16, 16, inputs=[off])
    recorded["wb_box_exit"] = run.code
    greys = patches(shown(run.read()))[18:]
    spread = np.abs(greys / greys.mean(1, keepdims=True) - 1).max()
    recorded["wb_box_is_finite"] = bool(np.isfinite(greys).all())
    return spread <= 0.01, {"greys": rnd(greys[:2]), "spread": rnd(spread)}


check("wb_box", wb_box)

# ---------------------------------------------------------------- spectral route: a listed camera, D55, ColorChecker
shape = colour.SpectralShape(380, 780, 5)
MAKE, MODEL = "Canon", "EOS 5D Mark II"
table = json.loads((DATA / "camera/Canon_EOS_5D_Mark_II_380_780_5.json").read_text())["spectral_data"]["data"]["main"]
sensitivity = np.array([table[str(w)] for w in range(380, 781, 5)])
xy55 = colour.temperature.CCT_to_xy_CIE_D(5500 * 1.4388 / 1.4380)  # D55 is 5503 K on today's temperature scale
light = colour.sd_CIE_illuminant_D_series(xy55).copy().align(shape).values
observer = colour.MSDS_CMFS["CIE 1931 2 Degree Standard Observer"].copy().align(shape).values
chart = colour.SDS_COLOURCHECKERS["BabelColor Average"]
reflect = np.array([sd.copy().align(shape, extrapolator_kwargs={"method": "Constant"}).values for sd in chart.values()])
to_xyz = light[:, None] * observer / (light @ observer[:, 1])
to_raw = light[:, None] * sensitivity
white55, white_raw = to_xyz.sum(0), to_raw.sum(0)
s_xyz, s_raw = reflect @ to_xyz, reflect @ to_raw / white_raw.max() / HEADROOM
s_want = dng.to_aces(s_xyz, white55)
listed = make("listed", s_raw, white_raw / white_raw.max(), one, make=MAKE, model=MODEL)


def delta_e(got, target):
    lab = [colour.XYZ_to_Lab(np.asarray(v) @ np.linalg.inv(dng.TO_AP0).T, dng.AP0.whitepoint) for v in (got, target)]
    return colour.delta_E(lab[0], lab[1], method="CIE 2000")


def spectral(folder, *args):
    run = Run(folder, *args, "-v", "--keep-diagnostic-attributes", inputs=[listed])
    image = run.read()
    got = patches(shown(image))
    if folder == "spectral":
        sheet.extend([("spectral, D55 (x1)", shown(image)), ("spectral formula (x1)", dng.picture(s_want))])
    error = delta_e(got, s_want)
    greys = got[18:]
    spread = np.abs(greys / greys.mean(1, keepdims=True) - 1)
    # The greys of a ColorChecker are not perfectly neutral, so they are compared with the formula's own spread.
    s_greys = s_want[18:] / s_want[18:].mean(1, keepdims=True)
    drift = np.abs(greys / greys.mean(1, keepdims=True) - s_greys).max()
    note = {"delta_e_mean": rnd(error.mean(), 3), "delta_e_worst": rnd(error.max(), 3), "grey_drift": rnd(drift),
            "grey_spread": rnd(spread.max()), "green_times": rnd((got[18:22, 1] / s_want[18:22, 1]).mean()),
            "illuminant": str(image[1].get("rta:FoundIlluminant"))}
    return error.mean() <= 2 and error.max() <= 5 and drift <= 0.01, note


D55 = ("--wb-method", "illuminant", "--illuminant", "D55")
check("spectral", lambda: spectral("spectral", *D55))
check("spectral_auto", lambda: spectral("spectral_auto"))
recorded["spectral_auto_illuminant"] = measured["spectral_auto"].get("illuminant") if isinstance(
    measured["spectral_auto"], dict) else None
measured["illuminant_3200K_on_D55"] = spectral("spectral_3200", "--wb-method", "illuminant", "--illuminant", "3200K")[1]
recorded["illuminant_with_dng_matrix_exit"] = Run("crash", *D55, "--mat-method", "metadata", inputs=[listed]).code
recorded["wrong_illuminant_accepted"] = measured["illuminant_3200K_on_D55"]["delta_e_mean"] > 10
metadata = patches(shown(Run("listed_metadata", "--mat-method", "metadata", inputs=[listed]).read()))
measured["listed_camera_own_matrix_delta_e"] = rnd(delta_e(metadata, s_want).mean(), 2)
by_default = patches(shown(read(WORK / "spectral_auto/listed_aces.exr")))
recorded["listed_camera_default_ignores_dng_matrix"] = bool(
    worst(by_default, patches(shown(read(WORK / "spectral/listed_aces.exr")))) <= 1 and worst(by_default, metadata) > 1)

nodata = WORK / "nodata"
nodata.mkdir()


def fallback_is_said():
    unlisted = default.log
    missing = Run("listed_nodata", inputs=[listed], data=nodata)
    same = worst(patches(shown(missing.read())), metadata) <= 0.01
    measured["fallback_stderr"] = [unlisted.strip(), missing.log.strip()]
    recorded["fallback_exit"] = [default.code, missing.code]
    return "Falling back to metadata" in unlisted and "Falling back to metadata" in missing.log and same, {
        "same_as_metadata_matrix": bool(same)}


def spectral_refuses():
    a = Run("refuse_unlisted", "--mat-method", "spectral", inputs=[plate])
    b = Run("refuse_nodata", "--mat-method", "spectral", inputs=[listed], data=nodata)
    return all(r.code != 0 and not r.exr[0].exists() for r in (a, b)), {"stderr": [a.log.strip(), b.log.strip()]}


check("fallback_is_said", fallback_is_said)
check("spectral_refuses", spectral_refuses)

# ---------------------------------------------------------------- broken inputs and outputs
whole = plate.read_bytes()


def truncated_fails():
    note, ok = {}, True
    for cut in (25, 50, 75, 95):
        path = WORK / "in" / f"cut{cut}.dng"
        path.write_bytes(whole[: len(whole) * cut // 100])
        run = Run("cut", inputs=[path])
        written = run.exr[0].exists()
        note[str(cut)] = {"exit": run.code, "exr": written, "stderr": run.log.strip().splitlines()[-1:]}
        if written and cut == 50:
            sheet.append(("cut at 50 % (x1)", shown(read(run.exr[0]))))
        ok &= run.code != 0 and not written
    recorded["truncated"] = {k: {"exit": v["exit"], "exr": v["exr"]} for k, v in note.items()}
    return ok, note


def not_raw_fails():
    (WORK / "in/text.dng").write_text("not a camera file\n" * 200)
    (WORK / "in/text.txt").write_text("not a camera file\n")
    codes = {n: Run("notraw", inputs=[WORK / "in" / n]).code for n in ("text.dng", "text.txt")}
    recorded["not_raw_exit"] = codes
    return all(codes.values()), codes


def missing_fails():
    alone = Run("missing", inputs=[WORK / "in/absent.dng"])
    beside = Run("missing", inputs=[WORK / "in/absent.dng", plate])
    recorded["missing_exit"] = {"alone": alone.code, "beside_a_good_file": beside.code}
    return alone.code != 0 and beside.code != 0, {"stderr": beside.log.strip().splitlines()[:1]}


def failed_write_fails():  # the output name already exists as a link to a device that is always full
    folder = WORK / "full"
    folder.mkdir()
    (folder / "plate_aces.exr").symlink_to("/dev/full")
    run = Run("full", "--overwrite", inputs=[plate])
    recorded["failed_write_exit"] = run.code
    return run.code != 0, {"exit": run.code, "stderr": run.log.strip()[-200:]}


def overwrite():
    path = default.exr[0]
    before = path.read_bytes()
    again = Run("default", inputs=[bright])  # another name: must not touch plate_aces.exr
    refused = Run("default", "--scale", 2, inputs=[plate])
    kept = path.read_bytes() == before
    replaced = Run("default", "--scale", 2, "--overwrite", inputs=[plate])
    changed = path.read_bytes() != before
    return again.code == 0 and refused.code != 0 and kept and replaced.code == 0 and changed, {
        "refused": refused.log.strip().splitlines()[-2:]}


for test in (truncated_fails, not_raw_fails, missing_fails, failed_write_fails, overwrite):
    check(test.__name__, test)
check("repeatable", lambda: (bool(np.array_equal(Run("again", inputs=[plate]).read()[0], base[0])), ""))

# ---------------------------------------------------------------- wrong inputs must fail the patch check
tilted = cm.copy()
tilted[0, 1] += 0.1
wrong = {"matrix": make("wrong_matrix", raw, neutral, [(21, tilted)]),
         "neutral": off,
         "exposure": make("wrong_exposure", raw * 1.05, neutral, one)}
check("wrong_inputs_caught", lambda: (lambda r: (not any(ok for ok, _ in r.values()),
      {k: v[1]["worst_share_of_limit"] for k, v in r.items()}))(
      {k: matches(Run("wrong", inputs=[p]).read()) for k, p in wrong.items()}))

# ---------------------------------------------------------------- recorded only
side = WORK / "side"
side.mkdir()
shutil.copy(plate, side / "plate.dng")
(WORK / "here").mkdir()
Run("here", "--output-dir", "sub", "--create-dirs", inputs=[side / "plate.dng"], out=False)
recorded["relative_output_dir_is_beside"] = "input" if (side / "sub/plate_aces.exr").exists() else (
    "current folder" if (WORK / "here/sub/plate_aces.exr").exists() else "neither")
batch = Run("batch", inputs=[plate, WORK / "in/text.dng", bright])
recorded["batch_good_bad_good"] = {"exit": batch.code, "written": [p.exists() for p in batch.exr]}
shutil.copy(bright, side / "twin.dng")
shutil.copy(plate, side / "twin.DNG")
twins = Run("twins", inputs=[side / "twin.dng", side / "twin.DNG"])
over = Run("twins", "--overwrite", inputs=[side / "twin.dng", side / "twin.DNG"])
recorded["same_base_name"] = {"exit": twins.code, "exit_with_overwrite": over.code, "files": len(list(twins.dir.iterdir()))}
huge = Run("huge", "--headroom", 100000, inputs=[plate])
recorded["past_half_limit"] = {"exit": huge.code, "infinite_pixels": bool(np.isinf(huge.read()[0]).any()),
                               "said": bool(huge.log.replace(default.log, "").strip())}

camera = {}
for name in ("BatteryPark.NEF", "blackmagic_cinema_camera_cinemadng.dng"):
    run = Run("camera", inputs=[OUT / "tool" / name])
    image = run.read()
    pixels = image[0].astype(float)
    camera[name] = {"exit": run.code, "size": list(shown(image).shape[:2]), "fallback": "Falling back" in run.log}
    measured[name] = {"median": rnd(np.median(pixels.reshape(-1, 3), 0)), "max": rnd(pixels.max(), 2)}
    if name.endswith("NEF"):
        sheet.append(("camera file, not judged", pixels[::8, ::8] / np.percentile(pixels, 97)))
recorded["camera_files_not_judged"] = camera

# ---------------------------------------------------------------- reports
def srgb(picture):
    linear = np.clip(picture @ np.asarray(colour.matrix_RGB_to_RGB(dng.AP0, colour.RGB_COLOURSPACES["sRGB"])).T, 0, 1)
    return Image.fromarray(np.round(255 * np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)).astype("u1"))


rows = (len(sheet) + 3) // 4
page = Image.new("RGB", (4 * 304 + 16, rows * 232 + 16), (24, 24, 24))
pen = ImageDraw.Draw(page)
for i, (label, picture) in enumerate(sheet):
    x, y = 16 + i % 4 * 304, 16 + i // 4 * 232
    pen.text((x, y), label, fill=(230, 230, 230))
    image = srgb(picture)
    image.thumbnail((288, 192))
    page.paste(image, (x, y + 16))
page.save(OUT / "contact.png")
version = subprocess.run([str(TOOL), "--version"], capture_output=True, text=True).stdout.strip()
facts = {"rawtoaces": version, "passed": f"{sum(checks.values())} of {len(checks)}", "checks": checks, "recorded": recorded}
(OUT / "facts.json").write_text(json.dumps(facts, indent=1, sort_keys=True) + "\n")
(OUT / "measured.json").write_text(json.dumps(measured, indent=1, default=str) + "\n")
for name in (n for n, ok in checks.items() if not ok):
    print(f"KNOWN FAIL {name}: {json.dumps(measured[name], default=str)[:300]}")
print(f"{facts['passed']} checks pass")
