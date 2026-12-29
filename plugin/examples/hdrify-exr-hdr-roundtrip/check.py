"""Judge hdrify's output with codecs and formulas that share no code with it."""
import io
import json
import re
import imagecodecs
import numpy as np
import OpenEXR
from PIL import Image
import rgbe
from make_inputs import CODECS, H, W, comp

IN, OUT = "output/in", "output/out"
run = json.load(open(f"{OUT}/run.json"))
checks, facts, measured = {}, {}, {}


def dump(name, h=H, w=W):
    return np.fromfile(f"{OUT}/{name}.f32", np.float32).reshape(h, w, 4)


def exr(path):
    with OpenEXR.File(path) as f:
        head = dict(f.header())
        return np.array(f.channels()["RGBA"].pixels), {
            "compression": int(head["compression"]), "window": [int(v) for a in head["dataWindow"] for v in a]}


def data(path):
    return open(path, "rb").read()


def same(a, b):
    return a.shape == b.shape and np.array_equal(a.astype(np.float32), b.astype(np.float32), equal_nan=True)


def rel(a, b):
    """Error of each pixel's channels relative to the pixel's brightest channel in b."""
    return np.abs(a - b).max(-1) / np.maximum(b.max(-1), 1e-9)


def rms(x):
    """Relative RMS distance from the source scene, over all four channels."""
    return float(np.sqrt(np.mean(((x - scene) / (1 + scene)) ** 2)))


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - 0.055)


def srgb_inv(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


scene = np.fromfile(f"{IN}/scene.f32", np.float32).reshape(H, W, 4)
rgb = scene[..., :3].astype(np.float64)
half = scene.astype(np.float16)
ties = 0
with np.errstate(over="ignore"):
    # 1. Read what OpenEXR wrote.
    for c in CODECS:
        for t in ("half", "float"):
            ref, _ = exr(f"{IN}/{c}-{t}.exr")
            got = dump(f"read-{c}-{t}")
            worst = float((np.abs(got - ref) / (1 + np.abs(ref))).max())
            measured[f"read_{c}_{t}_max_error"] = worst
            checks[f"exr_read_{c}_{t}"] = worst <= 0.001 if c.startswith("dwa") else same(got, ref)
            if c.startswith("dwa"):
                mine, theirs = rms(got), rms(ref)
                measured[f"read_{c}_{t}_values_over_0.1_percent"] = int((np.abs(got - ref) / (1 + np.abs(ref)) > 0.001).sum())
                checks[f"exr_read_{c}_{t}_as_close_to_source_as_openexr"] = mine <= 1.01 * theirs
    # 2. OpenEXR reads what hdrify wrote.
    for c in CODECS:
        got, head = exr(f"{OUT}/write-{c}.exr")
        right = head == {"compression": int(comp(c)), "window": [0, 0, W - 1, H - 1]}
        if c in ("b44", "b44a", "dwaa", "dwab"):
            own, _ = exr(f"{IN}/{c}-half.exr")
            mine, theirs = rms(got), rms(own)
            measured[f"write_{c}_rms_hdrify_vs_openexr"] = [mine, theirs]
            checks[f"exr_write_{c}"] = right and mine <= 1.25 * theirs
        else:
            want = scene if c == "none" else half
            checks[f"exr_write_{c}"] = right and np.array_equal(np.abs(got.astype(np.float64) - scene), np.abs(want.astype(np.float64) - scene))
            ties = max(ties, int((got != want).sum()))
checks["exr_half_ties_round_to_even"] = ties == 0
facts["exr_half_ties_rounded_differently"] = f"{ties} of {scene.size}"
facts["exr_write_pixel_type"] = {c: str(exr(f"{OUT}/write-{c}.exr")[0].dtype) for c in CODECS}

# 3. Special values.
sp = np.fromfile(f"{IN}/special.f32", np.float32).reshape(9, 16, 4)
want = {"float": sp, "half": sp.astype(np.float16).astype(np.float32)}
for t, ref in want.items():
    checks[f"special_{t}_read_unsanitized"] = same(dump(f"special-{t}-raw", 9, 16), ref)
checks["special_float_write_unsanitized"] = same(exr(f"{OUT}/special-none.exr")[0], sp)
checks["special_half_write_unsanitized"] = same(exr(f"{OUT}/special-zip.exr")[0], want["half"])
facts["default_read_of_-1.5_-0.001_inf_-inf_nan"] = [float(v) for v in dump("special-float-default", 9, 16)[0, :5, 0]]
facts["write_exr_zeroes_negatives_in_the_callers_array"] = run["writeExrZeroedCallerData"]

# 4. Overflow.
hot = exr(f"{OUT}/hot.exr")[0][0, 0, 0]
checks["exr_100000_stays_finite"] = bool(np.isfinite(hot))
facts["exr_100000_stored_as"], facts["exr_100000_read_back_by_hdrify"] = str(hot), run["hotReread"]
facts["float32_100000_through_compression_none"] = run["hotUncompressed"]

# 5. Data window. OpenEXR's own read is the source, so any difference is the reader's.
ref, _ = exr(f"{IN}/window.exr")
win = dump("window")
checks["exr_offset_data_window"] = same(win, ref)
rows_right = [y for y in range(H) if np.array_equal(win[y], ref[y])]
facts["offset_window"] = {"rows_right": len(rows_right), "rows_all_zero": int((win == 0).all((1, 2)).sum()),
                          "row_0_holds_source_row_0_at": next((y for y in range(H) if np.array_equal(win[y], ref[0])), None)}
facts["offset_window_metadata"] = run["windowInMetadata"]
over = run["log"]["overscan"]
checks["exr_overscan_refused_or_right"] = "error" in over or same(dump("overscan"), ref)
facts["exr_overscan"] = over.get("error", "read")

# 6. Primaries.
log = run["log"]
facts["primaries_label"] = {k: log[k]["space"] for k in ("rec2020", "p3", "acescg")}
checks["exr_rec2020_and_p3_labelled"] = log["rec2020"]["space"] == "linear-rec2020" and log["p3"]["space"] == "linear-p3"
checks["exr_acescg_not_called_rec709"] = log["acescg"].get("space") != "linear-rec709"


def to_xyz(prim, white):
    p = np.array([[x / y, 1, (1 - x - y) / y] for x, y in prim]).T
    w = np.array([white[0] / white[1], 1, (1 - white[0] - white[1]) / white[1]])
    return p * np.linalg.solve(p, w)


D65 = (.3127, .3290)
m = np.linalg.solve(to_xyz([(.64, .33), (.30, .60), (.15, .06)], D65), to_xyz([(.708, .292), (.170, .797), (.131, .046)], D65))
small = scene[:64, 200:300].astype(np.float64)
checks["rec2020_to_rec709_matrix"] = float(rel(dump("rec2020-as-709", 64, 100)[..., :3], small[..., :3] @ m.T).max()) < 1e-3

# 7. Layouts.
for k in ("tiled", "multipart", "layer"):
    checks[f"exr_{k}_refused"] = "error" in log[k]
lc = dump("lumachroma", 64, 100)
checks["exr_luminance_chroma_keeps_colour"] = not np.array_equal(lc[..., 0], lc[..., 2])
facts["depth.Z_beside_rgb"] = "dropped without an error" if "error" not in log["depth"] else log["depth"]["error"]

# 8. Radiance read.
for k in ("flat", "rle"):
    blob = data(f"{IN}/{k}.hdr")
    ref, got = rgbe.decode(blob), dump(f"hdr-{k}")[..., :3].astype(np.float64)
    checks[f"hdr_read_{k}_within_one_step"] = float(rel(got, ref).max()) <= 1 / 128
    ratio = float(np.mean(got[ref > 0] / ref[ref > 0]))
    measured[f"hdr_read_{k}_mean_ratio"] = ratio
    checks[f"hdr_read_{k}_unbiased"] = abs(ratio - 1) < 0.001
plain = imagecodecs.rgbe_decode(data(f"{IN}/rle.hdr"))
ref = rgbe.decode(data(f"{IN}/rle.hdr"))
checks["judge_rgbe_agrees_with_imagecodecs"] = float(rel(plain, ref).max()) <= 1 / 128
facts["hdr_read_ratio_to_radiance"] = round(measured["hdr_read_flat_mean_ratio"], 4)
exposure = [round(float(dump(k, 2, 1)[0, 0, 0]), 3) for k in ("hdr-exposure", "hdr-exposure-physical")]
facts["hdr_EXPOSURE=2_default_vs_physicalRadiance"] = exposure
facts["hdr_refused"] = {k: log[k].get("error") for k in ("hdr-bottom-up", "hdr-rgbe-magic")}

# 9. Radiance write.
got, bright = rgbe.decode(data(f"{OUT}/scene.hdr")), rgb.max(-1) >= 0.5
dark = ~bright & (rgb.max(-1) > 0)
err = rel(got, rgb)
measured["hdr_write_error_bright_max"], measured["hdr_write_error_dark_median"] = float(err[bright].max()), float(np.median(err[dark]))
measured["hdr_write_error_dark_max"] = float(err[dark].max())
deep = dark & (rgb.max(-1) < 0.03)
facts["hdr_ground_median_error_percent_hdrify_vs_reference"] = [
    round(100 * float(np.median(rel(rgbe.decode(b), rgb)[deep])), 1) for b in (data(f"{OUT}/scene.hdr"), rgbe.encode_flat(rgb))]
checks["hdr_write_bright_within_one_step"] = float(err[bright].max()) <= 1 / 128
checks["hdr_write_dark_within_one_step"] = float(err[dark].max()) <= 1 / 128
ours = rel(rgbe.decode(rgbe.encode_flat(rgb)), rgb)
checks["judge_own_writer_dark_within_one_step"] = float(ours[dark].max()) <= 1 / 128
ground = slice(230, 261), slice(0, W)
facts["hdr_ground_distinct_colours_hdrify_vs_reference"] = [
    int(len(np.unique(x[ground].reshape(-1, 3), axis=0))) for x in (got, rgbe.decode(rgbe.encode_flat(rgb)))]
facts["hdr_smallest_shared_exponent_written"] = int(np.frombuffer(data(f"{OUT}/scene.hdr"), np.uint8)[-4 * W * H:][3::4][rgb.max(-1).ravel() > 0].min())
try:
    rgbe.decode(data(f"{OUT}/grey.hdr"))
    checks["hdr_dark_grey_first_pixel_readable"] = True
except ValueError as e:
    checks["hdr_dark_grey_first_pixel_readable"] = False
    facts["hdr_dark_grey_first_pixel"] = {"reference_reader": str(e), "hdrify": log["grey-reread"].get("error")}

# 10. Gain map.
blob = data(f"{OUT}/ultrahdr.jpg")
jpg = Image.open(io.BytesIO(blob))
mpf = jpg._getmp()  # Pillow opens Ultra HDR as a plain JPEG on purpose, so the image index is read directly
base_at = blob.index(b"MPF\0") + 4  # MPF offsets count from here
entries = [(e["DataOffset"] and e["DataOffset"] + base_at, e["Size"]) for e in mpf[0xB002]]
facts["gain_jpeg"] = {"format": jpg.format, "images": mpf[0xB001], "size": list(jpg.size),
                      "iso_21496_metadata": b"urn:iso:std:iso:ts:21496" in blob, "base_has_icc": "icc_profile" in jpg.info}
start, size = entries[1]
checks["gain_mpf_two_images"] = mpf[0xB001] == 2 and blob[start:start + 2] == b"\xff\xd8" and start + size == len(blob)
base = np.asarray(jpg.convert("RGB")).astype(np.float64)
gain = np.asarray(Image.open(io.BytesIO(blob[start:start + size])).convert("RGB")).astype(np.float64)
xmp = {k.decode(): float(v) for k, v in re.findall(rb'hdrgm:(\w+)="([-\d.eE]+)"', blob[blob.rindex(b"hdrgm:Version"):])}
wanted = srgb(rgb / (1 + rgb)) * 255
psnr = 10 * np.log10(255 ** 2 / np.mean((base - wanted) ** 2))
measured["gain_base_psnr"] = float(psnr)
checks["gain_base_35_db"] = bool(psnr >= 35)
meta = run["metadata"]
measured["gain_xmp"], measured["gain_meta"] = xmp, meta
checks["gain_xmp_matches_metadata"] = abs(xmp.get("GainMapMax", -9) - meta["gainMapMax"][0]) < 1e-4 and \
    abs(xmp.get("HDRCapacityMax", -9) - meta["hdrCapacityMax"]) < 1e-4
facts["gain_map_max_stops"] = round(meta["gainMapMax"][0], 2)


def published(sdr8, gain8):
    lo, hi, g = (np.array(meta[k]) for k in ("gainMapMin", "gainMapMax", "gamma"))
    boost = lo + (hi - lo) * (gain8 / 255) ** (1 / g)
    return (srgb_inv(sdr8 / 255) + meta["offsetSdr"]) * 2 ** boost - meta["offsetHdr"]


mem = [np.fromfile(f"{OUT}/{n}.u8", np.uint8).reshape(H, W, 4)[..., :3].astype(np.float64) for n in ("gain-sdr", "gain-map")]
formula = np.maximum(published(*mem), 0)
measured["gain_formula_median_error"] = float(np.median(rel(formula, rgb)[rgb.max(-1) > 0]))
checks["gain_formula_returns_source"] = measured["gain_formula_median_error"] <= 0.03
checks["gain_hdrify_decode_equals_formula"] = float((np.abs(dump("gain-memory")[..., :3] - formula) / (1 + formula)).max()) < 1e-4
lit, sun = rgb.max(-1) > 0.01, rgb.max(-1) > 4000
NITS_CAP = 10000 / 203  # libultrahdr clips its linear output here, so it is compared with a clipped source
libuhdr = imagecodecs.ultrahdr_decode(blob, dtype=np.float16, boost=2.0 ** meta["hdrCapacityMax"])[..., :3].astype(np.float64)
for k, got in {"hdrify": dump("gain-ultrahdr")[..., :3], "libultrahdr": libuhdr, "hdrify_adobe": dump("gain-adobe-gainmap")[..., :3]}.items():
    ref = np.minimum(rgb, NITS_CAP) if k == "libultrahdr" else rgb
    e, peak = float(np.median(rel(got, ref)[lit])), float(np.median(got[sun][:, 0] / ref[sun][:, 0]))
    measured[f"gain_jpeg_{k}"] = {"median_error": e, "sun_ratio": peak}
    checks[f"gain_jpeg_read_by_{k}"] = e <= 0.05 and abs(peak - 1) <= 0.05
# 11.
checks["gain_reads_libultrahdr_file"] = "error" not in log["gain-from-libultrahdr"]
facts["gain_from_libultrahdr"] = log["gain-from-libultrahdr"].get("error", "read")

# 12. Tone mapping from published constants.
def reinhard(c):
    return c / (1 + c)


def aces(c):  # Stephen Hill's fit of the ACES RRT and ODT
    a = np.array([[.59719, .35458, .04823], [.07600, .90834, .01566], [.02840, .13383, .83777]])
    b = np.array([[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]])
    v = c @ a.T
    return (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081) @ b.T


def neutral(c):  # Khronos PBR Neutral
    x = c.min(-1, keepdims=True)
    c = c - np.where(x < .08, x - 6.25 * x * x, .04)
    p = np.maximum(c.max(-1, keepdims=True), 1e-12)
    d = 1 - .76
    n = 1 - d * d / (p + d - .76)
    g = 1 - 1 / (.15 * (p - n) + 1)
    return np.where(p < .76, c, c * n / p * (1 - g) + n * g)


def agx(c):  # Filament/Blender approximation in Rec.2020
    m2020 = np.linalg.inv(m)
    a = np.array([[.856627153315983, .0951212405381588, .0482516061458583], [.137318972929847, .761241990602591, .101439036467562],
                  [.11189821299995, .0767994186031903, .811302368396859]])
    b = np.array([[1.1271005818144368, -.11060664309660323, -.016493938717834573],
                  [-.1413297634984383, 1.157823702216272, -.016493938717834257],
                  [-.14132976349843826, -.11060664309660294, 1.2519364065950405]])
    v = np.clip((np.log2(np.maximum(c @ m2020.T @ a.T, 1e-10)) + 12.47393) / (4.026069 + 12.47393), 0, 1)
    v = 15.5 * v**6 - 40.14 * v**5 + 31.96 * v**4 - 6.868 * v**3 + .4298 * v**2 + .1191 * v - .00232
    return np.maximum(v @ b.T, 0) ** 2.2 @ m.T


def tone(name):
    return np.fromfile(f"{OUT}/{name}.u8", np.uint8).reshape(H, W, 3).astype(int)


CURVES = {"reinhard": reinhard, "aces": aces, "neutral": neutral, "agx": agx}
for k, f in CURVES.items():
    worst = max(int(np.abs(tone(f"tone-{k}-{e}") - np.floor(srgb(f(rgb * e)) * 255 + .5)).max()) for e in (.5, 1, 2))
    measured[f"tone_{k}_max_code_error"] = worst
    checks[f"tone_{k}"] = worst <= 1

# 13. JPEG XL through libjxl.
as_float = dict(transfer="LINEAR")
checks["jxl_write_float32_lossless"] = same(imagecodecs.jpegxl_decode(data(f"{OUT}/float32.jxl")), scene)
default = imagecodecs.jpegxl_decode(data(f"{OUT}/default.jxl"))
checks["jxl_write_default_is_nearest_half"] = np.array_equal(np.abs(default.astype(np.float64) - scene), np.abs(half.astype(np.float64) - scene))
lossy = imagecodecs.jpegxl_decode(data(f"{OUT}/lossy.jxl"), **as_float)
measured["jxl_write_lossy_median_error"] = float(np.median(rel(lossy[..., :3], rgb)[lit]))
checks["jxl_write_lossy_opens_in_libjxl"] = lossy.shape == (H, W, 4)
checks["jxl_read_lossless"] = same(dump("jxl-lossless"), scene)
ref = imagecodecs.jpegxl_decode(data(f"{IN}/lossy.jxl"), **as_float)
measured["jxl_read_lossy_max_difference"] = float(np.abs(dump("jxl-lossy") - ref).max())
checks["jxl_read_lossy"] = measured["jxl_read_lossy_max_difference"] < 0.01

# 14. CLI.
facts["cli"] = run["cli"]
png = Image.open(f"{OUT}/cli.png")
facts["cli_png_mode"] = png.mode
checks["cli_png_equals_library_reinhard"] = np.array_equal(np.asarray(png), tone("tone-reinhard-1"))
checks["cli_hdr_equals_library"] = data(f"{OUT}/cli.hdr") == data(f"{OUT}/scene.hdr")
dim = imagecodecs.ultrahdr_decode(data(f"{OUT}/cli-half.jpg"), dtype=np.float16, boost=1e5)[..., :3]
facts["cli_exposure_0.5_scales_the_hdr_too"] = round(float(np.median(dim[lit].max(-1) / rgb[lit].max(-1))), 1)

# Controls: a wrong input must fail each comparison.
ref, _ = exr(f"{IN}/zip-half.exr")
hdr_ref = rgbe.decode(data(f"{IN}/flat.hdr"))
controls = {
    "flipped_rows_fail_exr": not same(dump("read-zip-half")[::-1], ref),
    "swapped_channels_fail_hdr": float(rel(dump("hdr-flat")[..., 2::-1], hdr_ref).max()) > 1 / 128,
    "wrong_exposure_fails_tone": int(np.abs(tone("tone-reinhard-2") - np.floor(srgb(reinhard(rgb)) * 255 + .5)).max()) > 1,
}

fails = [k for k, ok in checks.items() if not ok]
summary = {
    "versions": {**run["versions"], "OpenEXR": OpenEXR.__version__, "imagecodecs": imagecodecs.__version__},
    "checks": {k: "pass" if ok else "KNOWN FAIL" for k, ok in checks.items()},
    "passed": len(checks) - len(fails), "total": len(checks), "controls": controls, "facts": facts,
}
json.dump(summary, open("output/summary.json", "w"), indent=1)
json.dump(measured, open("output/measured.json", "w"), indent=1)
for k in fails:
    print("KNOWN FAIL:", k)
assert all(controls.values()), controls

# Contact sheet: every tile is hdrify's output except the one marked reference.
def show(x):
    return np.floor(srgb(reinhard(np.maximum(x, 0))) * 255 + .5).astype(np.uint8)


dark_boost = 40
tiles = [show(rgb), np.asarray(png), base.astype(np.uint8), gain.astype(np.uint8), *(tone(f"tone-{k}-1") for k in ("aces", "neutral", "agx")),
         show(win[..., :3]), show(dark_boost * rgbe.decode(rgbe.encode_flat(rgb))), show(dark_boost * rgbe.decode(data(f"{OUT}/scene.hdr")))]
sheet = np.full((2 * (H + 8), 5 * (W + 8), 3), 90, np.uint8)
for i, t in enumerate(tiles):
    y, x = divmod(i, 5)
    sheet[y * (H + 8) + 4:y * (H + 8) + 4 + H, x * (W + 8) + 4:x * (W + 8) + 4 + W] = t
Image.fromarray(sheet).save("output/contact.png")
