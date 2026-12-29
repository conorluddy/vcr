"""Run heif-dec on the inputs and judge the pictures. Writes facts.json (compared) and measured.json (not compared)."""
import io
import json
import os
import re
import shutil
import subprocess
import sys

import numpy as np
from PIL import Image, ImageCms, ImageDraw, ImageOps

from heic import p3_to_srgb, run

OUT, BIN = sys.argv[1], sys.argv[2]
IN, DEC = f"{OUT}/in", f"{OUT}/dec"
shutil.rmtree(DEC, ignore_errors=True)
os.makedirs(DEC)
T = np.load(f"{IN}/truth.npz")
RGB, MASK, PROFILE = T["rgb"], T["mask"], T["profile"].tobytes()
checks, measured, recorded = {}, {}, {}


def tool(name, *args):
    p = subprocess.run([f"{BIN}/{name}", *args], capture_output=True, text=True, errors="replace", timeout=60)
    return p.returncode, p.stdout, p.stderr


def dec(source, target, *options):
    """heif-dec IN/source.heic -> DEC/target. Returns exit code and stderr."""
    code, _, err = tool("heif-dec", *options, f"{IN}/{source}.heic", f"{DEC}/{target}")
    return code, err.strip()


def pixels(path, mode="RGB"):
    return np.asarray(Image.open(path).convert(mode)).astype(float)


def pixels16(path):
    w, h = Image.open(path).size
    raw = run(["ffmpeg", "-loglevel", "error", "-i", path, "-f", "rawvideo", "-pix_fmt", "rgb48le", "-"])
    return np.frombuffer(raw, "<u2").reshape(h, w, 3)


def turn(array, n):
    """What Pillow does to show a stored picture that carries Exif orientation n."""
    out = []
    for i in range(array.shape[2]) if array.ndim == 3 else [None]:
        image = Image.fromarray((array if i is None else array[..., i]).astype(np.float32))
        image.getexif()[0x0112] = n
        out.append(np.asarray(ImageOps.exif_transpose(image)))
    return out[0] if array.ndim == 2 else np.stack(out, -1)


def worst(path, want, mask, mode="RGB"):
    """Largest difference inside the cells, or 999 when the size is wrong or the file is missing."""
    if not os.path.exists(path):
        return 999.0
    got = pixels(path, mode)
    if got.shape != want.shape:
        return 999.0
    return round(float(np.abs(got - want)[mask].max()), 2)


def orientation_error(path, n):
    return worst(path, turn(RGB, n), turn(MASK.astype(float), n) > 0.5)


def upright(path):
    image = Image.open(path)
    return bool(np.array_equal(np.asarray(image), np.asarray(ImageOps.exif_transpose(image))))


def png_chunks(path):
    data, at, found = open(path, "rb").read(), 8, {}
    while at < len(data):
        size = int.from_bytes(data[at:at + 4], "big")
        found.setdefault(data[at + 4:at + 8].decode(), data[at + 8:at + 8 + size])
        at += 12 + size
    return found


# 1-5 orientation, JPEG colours, profile
worst_png, worst_jpg = {}, {}
twice, kept = [], []
for n in range(1, 9):
    for ext, table in (("png", worst_png), ("jpg", worst_jpg)):
        code, err = dec(f"orient-{n}", f"orient-{n}.{ext}")
        path = f"{DEC}/orient-{n}.{ext}"
        table[n] = orientation_error(path, n)
        twice.append(upright(path))
        kept.append(Image.open(path).info.get("icc_profile") == PROFILE)
measured["orientation_png_worst"], measured["orientation_jpeg_worst"] = worst_png, worst_jpg
checks["orientation_pixels"] = max(worst_png.values()) <= 1
checks["orientation_not_applied_twice"] = all(twice)
checks["jpeg_colours"] = max(worst_jpg.values()) <= 5
checks["icc_kept"] = all(kept)
image = Image.open(f"{DEC}/orient-1.png").convert("RGB")
managed = ImageCms.profileToProfile(image, ImageCms.ImageCmsProfile(io.BytesIO(PROFILE)), ImageCms.createProfile("sRGB"))
off = np.abs(np.asarray(managed).astype(float) - p3_to_srgb(RGB))[MASK].max()
ignored = np.abs(np.asarray(image).astype(float) - p3_to_srgb(RGB))[MASK].max()
checks["p3_to_srgb"] = bool(off <= 3)
measured["p3_to_srgb_worst"], measured["p3_profile_ignored_worst"] = round(float(off), 2), round(float(ignored), 2)
recorded["ignoring_the_profile_shifts_a_colour_by_over_20"] = bool(ignored > 20)

# 6 Display P3 stated by nclx only
for ext in ("png", "jpg"):
    dec("nclx-p3", f"nclx-p3.{ext}")
    path = f"{DEC}/nclx-p3.{ext}"
    tag = png_chunks(path).get("cICP", b"").hex() if ext == "png" else ""
    carried = tag == "0c0d0001" or bool(Image.open(path).info.get("icc_profile"))
    converted = worst(path, p3_to_srgb(RGB), MASK) <= 5
    checks[f"nclx_p3_{'png' if ext == 'png' else 'jpeg'}"] = carried and worst(path, RGB, MASK) <= 5 or converted
    recorded[f"nclx_p3_{ext}"] = {"tag": tag or "none", "pixels": "P3 values" if worst(path, RGB, MASK) <= 5 else "changed"}

# 7-8 ten bits
dec("ten-bit", "ten-bit.png")
got = pixels16(f"{DEC}/ten-bit.png")
want = (T["ramp"].astype(np.uint32) << 6 | T["ramp"] >> 4).astype(np.uint16)
checks["ten_bit_png"] = bool((got == want[..., None]).all())
recorded["ten_bit_png_levels"] = int(len(np.unique(got)))
recorded["ten_bit_png_white_of_65535"] = int(got.max())
dec("hdr-pq", "hdr-pq.png")
recorded["hdr_png_cicp"] = png_chunks(f"{DEC}/hdr-pq.png").get("cICP", b"").hex() or "none"
checks["hdr_png_tagged"] = recorded["hdr_png_cicp"] == "09100001"
for name in ("ten-bit", "hdr-pq"):
    code, err = dec(name, f"{name}.jpg")
    path = f"{DEC}/{name}.jpg"
    recorded[f"{name}_jpeg"] = {"exit": code, "message": err or "none", "grey_levels_at_most_256": len(np.unique(pixels(path))) <= 256,
                                "profile": bool(Image.open(path).info.get("icc_profile"))}

# 9 limited range
dec("limited", "limited.png")
measured["limited_worst"] = worst(f"{DEC}/limited.png", T["limited"], MASK)
checks["limited_range"] = measured["limited_worst"] <= 2

# 10 alpha
dec("alpha", "alpha.png")
rgba = np.dstack([RGB, T["alpha"]])


def alpha_error(path):
    image = Image.open(path)
    if image.mode != "RGBA":
        return 999.0
    return float(np.abs(np.asarray(image)[..., 3].astype(float) - T["alpha"]).max())


checks["alpha_png"] = alpha_error(f"{DEC}/alpha.png") == 0 and worst(f"{DEC}/alpha.png", RGB, MASK) <= 1
a = T["alpha"][..., None] / 255
code, err = dec("alpha", "alpha-white.jpg", "--transparency-composition-mode", "white")
# Alpha changes across each cell, so compare cell means: JPEG halves the colour detail.
blend = RGB * a + 255 * (1 - a)
cells = lambda v: v.reshape(8, 16, 12, 16, 3).mean((1, 3))
measured["alpha_white_worst_cell"] = round(float(np.abs(cells(pixels(f"{DEC}/alpha-white.jpg")) - cells(blend)).max()), 2)
checks["alpha_jpeg_white"] = measured["alpha_white_worst_cell"] <= 5
code, err = dec("alpha", "alpha-default.jpg")
clear = pixels(f"{DEC}/alpha-default.jpg")[:, :8].mean(2)          # alpha is at most 9 here
measured["alpha_default_clear_range"] = [round(float(clear.min()), 1), round(float(clear.max()), 1)]
recorded["transparent_jpeg_default"] = {"exit": code, "message": err or "none", "checkerboard_drawn": bool(np.ptp(clear) > 40)}

# 11-12 phone-like file
code, out, err = tool("heif-dec", f"{IN}/phone.heic", f"{DEC}/phone.png")
crop, crop_mask = turn(RGB[:120, :180], 6), turn(MASK[:120, :180].astype(float), 6) > 0.5
measured["phone_worst"] = worst(f"{DEC}/phone.png", crop, crop_mask)
files = sorted(f for f in os.listdir(DEC) if f.startswith("phone"))
checks["phone_like"] = measured["phone_worst"] <= 1 and upright(f"{DEC}/phone.png") and files == ["phone.png"]
recorded["phone_size"] = list(Image.open(f"{DEC}/phone.png").size)
recorded["depth_mentioned_without_with_aux"] = "depth" in (out + err).lower()
dec("phone", "aux.png", "--with-aux")
recorded["with_aux_files"] = sorted(f for f in os.listdir(DEC) if f.startswith("aux"))
depth = turn(T["depth"].astype(float), 6)
path = f"{DEC}/aux-depth.png"
got = pixels(path, "L") if os.path.exists(path) else np.zeros((1, 1))
measured["depth_worst"] = float(np.abs(got - depth).max()) if got.shape == depth.shape else 999.0
checks["depth_with_aux"] = measured["depth_worst"] <= 1

# 13 several pictures
code, err = dec("multi", "multi.png")
recorded["multi_files"] = sorted(f for f in os.listdir(DEC) if f.startswith("multi"))
recorded["multi_message_on_stderr"] = err or "none"
measured["multi_worst"] = [worst(f"{DEC}/multi-{i}.png", T[f"multi{i}"], MASK) for i in (1, 2, 3)]
checks["multi_all_written"] = max(measured["multi_worst"]) <= 1

# 14 the tool's own encoder
code, _, err = tool("heif-enc", "-L", "--cut-tiles", "64", "-t", "64", "-o", f"{DEC}/enc.heic", f"{IN}/enc-source.png")
tool("heif-dec", f"{DEC}/enc.heic", f"{DEC}/enc.png")
image = Image.open(f"{DEC}/enc.png")
same = image.mode == "RGBA" and np.array_equal(np.asarray(image), T["rgba"])
checks["heif_enc_roundtrip"] = code == 0 and same and image.info.get("icc_profile") == PROFILE

# 15-17 failures
data = open(f"{IN}/phone.heic", "rb").read()
cuts = {}
for percent in (1, 5, 10, 25, 50, 75, 90, 95, 99, 100):
    size = len(data) * percent // 100 - (percent == 100)            # the last one lacks a single byte
    open(f"{IN}/cut.heic", "wb").write(data[:size])
    target = f"{DEC}/cut-{percent}.png"
    code, err = dec("cut", f"cut-{percent}.png")
    strict, _ = dec("cut", f"strict-{percent}.png", "-s")
    whole = os.path.exists(target)
    cuts[percent] = {"exit": code, "warns": bool(err), "exit_with_s": strict, "picture": whole,
                     "picture_correct": worst(target, crop, crop_mask) <= 1, "exif_kept": whole and Image.open(target).getexif().get(0x0112) == 1}
recorded["truncated"] = cuts
checks["truncated_fails"] = all(c["exit"] != 0 and not c["picture"] for c in cuts.values())
recorded["damaged_exit_with_s"] = dec("phone-damaged", "damaged-strict.png", "-s")[0]
code, err = dec("phone-damaged", "damaged.png")
measured["damaged_message"] = err
measured["damaged_worst"] = worst(f"{DEC}/damaged.png", crop, crop_mask)
recorded["damaged"] = {"exit": code, "says_something": bool(err), "picture": os.path.exists(f"{DEC}/damaged.png"),
                       "picture_is_wrong": 5 < measured["damaged_worst"] < 999}
checks["damage_reported"] = code != 0 or bool(err)
code, err = dec("orient-1", "missing-folder/x.png")
recorded["unwritable_png"] = {"exit": code, "says": re.sub(r"open .*: ", "open <path>: ", err)}
code_jpg, _ = dec("orient-1", "missing-folder/x.jpg")
recorded["unwritable_jpeg_exit"] = code_jpg
checks["failed_write_fails"] = code != 0 and code_jpg != 0
for ext in ("png", "jpg"):                                      # added after the first run, which met this by accident
    code, err = dec("odd-profile", f"odd-profile.{ext}")
    path = f"{DEC}/odd-profile.{ext}"
    recorded[f"odd_profile_{ext}"] = {"exit": code, "empty_file": os.path.exists(path) and os.path.getsize(path) == 0, "says": err or "none"}
code, _, _ = tool("heif-dec", "--no-such-option", f"{IN}/orient-1.heic", f"{DEC}/option.png")
recorded["unknown_option"] = {"exit": code, "picture": os.path.exists(f"{DEC}/option.png")}

# Exif orientation with no irot
dec("exif-only-6", "exif-only.png")
exif = Image.open(f"{DEC}/exif-only.png").getexif().get(0x0112)
recorded["exif_6_without_irot"] = {"pixels_turned": orientation_error(f"{DEC}/exif-only.png", 1) > 1, "orientation_in_png": exif}

dec("orient-6", "sidecar.png", "--with-exif")
exif = Image.Exif()
exif.load(open(f"{DEC}/sidecar.exif", "rb").read()[4:])
recorded["with_exif_sidecar_orientation"] = exif.get(0x0112)

info = {name: tool("heif-info", f"{IN}/{name}.heic")[1] for name in ("phone", "multi", "nclx-p3")}
recorded["heif_info_shows"] = {
    "depth": "depth channel: yes" in info["phone"], "rotation": "angle (ccw): 270" in info["phone"],
    "primary_is_second": [", primary" in line for line in info["multi"].splitlines() if line.startswith("image:")] == [False, True, False],
    "nclx_p3": "colour primaries: 12" in info["nclx-p3"]}

# 18 wrong inputs
dec("wrong-irot", "wrong-irot.png")
dec("no-profile", "no-profile.png")
dec("alpha-unlinked", "alpha-unlinked.png")
measured["wrong_irot_error"] = orientation_error(f"{DEC}/wrong-irot.png", 6)
caught = {"wrong_irot": measured["wrong_irot_error"] > 1,
          "no_profile": Image.open(f"{DEC}/no-profile.png").info.get("icc_profile") != PROFILE,
          "alpha_unlinked": alpha_error(f"{DEC}/alpha-unlinked.png") > 0}
recorded["wrong_inputs"] = caught
checks["wrong_inputs_caught"] = all(caught.values())

# Contact sheet on mid grey
names = [f"orient-{n}.png" for n in range(1, 9)] + ["exif-only.png", "wrong-irot.png", "phone.png", "aux-depth.png", "nclx-p3.png", "alpha.png",
         "alpha-white.jpg", "alpha-default.jpg", "multi-1.png", "multi-2.png", "multi-3.png", "damaged.png", "cut-50.png", "ten-bit.png", "hdr-pq.jpg"]
sheet = Image.new("RGB", (6 * 210, 4 * 215), (110, 110, 110))
draw = ImageDraw.Draw(sheet)
for i, name in enumerate(names):
    x, y = i % 6 * 210 + 5, i // 6 * 215 + 5
    draw.text((x, y), name, fill="white")
    if os.path.exists(f"{DEC}/{name}"):
        tile = Image.open(f"{DEC}/{name}").convert("RGBA")
        tile.thumbnail((200, 195))
        sheet.paste(tile, (x, y + 14), tile)
sheet.save(f"{OUT}/contact.png")

checks = {k: bool(v) for k, v in checks.items()}
version = tool("heif-dec", "--version")[1].split()[0]
facts = {"libheif": version, "checks": checks, "recorded": recorded,
         "irot_imir_by_orientation": T["boxes"].tolist()}
for name, value in (("facts", facts), ("measured", measured)):
    with open(f"{OUT}/{name}.json", "w") as f:
        json.dump(value, f, indent=1, sort_keys=True)
        f.write("\n")
for name, ok in checks.items():
    print(f"{'pass' if ok else 'KNOWN FAIL'}  {name}")
print(f"{sum(checks.values())} of {len(checks)} checks pass")
