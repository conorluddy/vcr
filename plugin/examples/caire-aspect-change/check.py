import hashlib, json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
import scene
from carve import all_seams, energy, narrow, remove

OUT = Path(__file__).resolve().parent / "output"
WORK = OUT / "work"
INPUTS = OUT / "work/in"          # never the output folder: caire destroys a file it reads and writes at once
INPUTS.mkdir(parents=True)
CAIRE = OUT / "bin/caire"
checks, facts, notes = {}, {}, {}


def caire(name, src, *args, preview="-preview=false", ext="png"):
    """Runs caire; returns (exit code, output path)."""
    dst = WORK / f"{name}.{ext}"
    p = subprocess.run([CAIRE, *([preview] if preview else []), "-in", src, "-out", dst, *map(str, args)],
                       capture_output=True, timeout=60)
    notes[name] = {"exit": p.returncode, "stderr": p.stderr.decode(errors="replace")}
    return p.returncode, dst


def save(name, img, **kw):
    path = INPUTS / name
    (img if isinstance(img, Image.Image) else Image.fromarray(img)).save(path, **kw)
    return path


def rgb(path):
    return np.asarray(Image.open(path).convert("RGB"))


def find(box, src, out):
    """x, y of the box's pixels in the output, or None when they are not there unchanged."""
    x0, y0, x1, y1 = box
    want = src[y0:y1, x0:x1]
    h, w = want.shape[:2]
    for y in range(out.shape[0] - h + 1):
        for x in range(out.shape[1] - w + 1):
            if (out[y, x:x + w] == want[0]).all() and (out[y:y + h, x:x + w] == want).all():
                return x, y
    return None


def aspect(out):
    r, g, b = (out[..., i].astype(int) for i in range(3))
    ys, xs = np.nonzero((r > 170) & (g < 110) & (b < 110))
    return round((np.ptp(xs) + 1) / (np.ptp(ys) + 1), 2) if len(xs) else None


def wire(out):
    dark = out.sum(-1) < 190
    ys = np.array([y for y in range(out.shape[0]) if dark[y].any()])
    return ys, np.array([np.nonzero(dark[y])[0].mean() for y in ys])


def bend(out):
    """Largest distance in px, along x, of the dark wire from the straight line that fits it best."""
    ys, xs = wire(out)
    return round(float(np.abs(xs - np.polyval(np.polyfit(ys, xs, 1), ys)).max()), 1)


def streaks(out):
    """Columns that nearly repeat their left neighbour: the texture has been smeared."""
    return int((np.abs(np.diff(out.astype(int), axis=1)).mean((0, 2)) < 0.8).sum())


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def exists(path):
    return "missing" if not path.exists() else "empty" if path.stat().st_size == 0 else "written"


still, DISC, TITLE, mask = scene.main()
A, M = save("still.png", still), save("mask.png", mask)
a = rgb(A)
pool = ThreadPoolExecutor(2)

# 1 exact sizes
SIZES = {"narrower": (180, 0), "wider": (427, 0), "shorter": (0, 120), "taller": (0, 260), "both_smaller": (140, 140),
         "both_larger": (360, 210), "narrower_taller": (260, 220), "wider_shorter": (400, 150), "beyond_double": (660, 0)}
jobs = {k: pool.submit(caire, k, A, "-mask", M, *(["-width", w] if w else []), *(["-height", h] if h else []))
        for k, (w, h) in SIZES.items()}
got = {k: Image.open(j.result()[1]).size for k, j in jobs.items()}
facts["sizes"] = {k: "x".join(map(str, v)) for k, v in got.items()}
checks["exact_sizes"] = all(got[k] == (w or 320, h or 180) for k, (w, h) in SIZES.items())

# 2 the mask protects, and the check can fail
one = rgb(WORK / "narrower.png")
inverted = save("inverted-mask.png", Image.fromarray(255 - np.asarray(mask)))
_, inv = caire("inverted", A, "-mask", inverted, "-width", 180)
hit = lambda out: {"disc": find(DISC, a, out) is not None, "title": find(TITLE, a, out) is not None}
facts["pixel_identical"] = {k: hit(rgb(WORK / f"{k}.png")) for k in ("narrower", "wider", "shorter", "taller", "both_larger", "narrower_taller", "wider_shorter", "beyond_double", "inverted")}
checks["mask_protects_disc_and_title"] = all(facts["pixel_identical"]["narrower"].values())
checks["inverted_mask_is_caught"] = not any(facts["pixel_identical"]["inverted"].values())

# 3 against plain scaling and a crop
_, bare = caire("unmasked", A, "-width", 180)
scaled = np.asarray(still.resize((180, 180), Image.LANCZOS))
facts["disc_aspect"] = {"caire_mask": aspect(one), "caire_no_mask": aspect(rgb(bare)), "plain_scale": aspect(scaled),
                        "both_smaller_mask": aspect(rgb(WORK / "both_smaller.png")), "inverted_mask": aspect(rgb(inv))}
facts["subjects_span_px"] = TITLE[2] - DISC[0]
facts["wire_bend_px"] = {"input": bend(a), "caire_mask": bend(one), "caire_no_mask": bend(rgb(bare)), "plain_scale": bend(scaled)}
checks["mask_beats_scale_and_crop"] = aspect(one) == 1.0 and aspect(scaled) < 0.6 and facts["subjects_span_px"] > 180

# 4 brute force, 5 our own carver
rng, optimal, control = np.random.default_rng(3), 0, 0
for i in range(20):
    tiny = rng.integers(60, 120, (7, 8, 3), dtype=np.uint8)
    _, dst = caire(f"tiny{i}", save(f"tiny{i}-in.png", tiny), "-blur", 0, "-width", 7)
    out, e = rgb(dst), energy(tiny)
    cost = lambda s: int(e[np.arange(7), s].sum())
    seams = list(all_seams(7, 8))
    least = min(map(cost, seams))
    optimal += any(cost(s) == least and (remove(tiny, s) == out).all() for s in seams)
    control += cost(np.zeros(7, int)) == least
facts["first_seam"] = {"images": 20, "caire_optimal": optimal, "control_left_column_optimal": control}
checks["first_seam_is_optimal"] = optimal == 20 and control < 20
small = np.asarray(still.crop((60, 90, 100, 120)))
S = save("small.png", small)
own_w = narrow(small, 12)
own_h = np.rot90(narrow(np.rot90(small), 8), -1)
same = {"width_minus_12": bool(np.array_equal(own_w, rgb(caire("small-w", S, "-blur", 0, "-width", 28)[1]))),
        "height_minus_8": bool(np.array_equal(own_h, rgb(caire("small-h", S, "-blur", 0, "-height", 22)[1])))}
facts["equals_own_carver"] = same
checks["matches_own_seam_carving"] = all(same.values())

# 6 text detection
text_again = pool.submit(caire, "text-debug2", A, "-textDetect", "-debug", "-width", 180)
code, dst = caire("text", A, "-textDetect", "-width", 180)
facts["text_detect"] = {"exit": code, "output": exists(dst), "nil_pointer": "invalid memory address" in notes["text"]["stderr"]}
checks["text_detection_protects_title"] = code == 0 and find(TITLE, a, rgb(dst)) is not None
code, dst = caire("text-debug", A, "-textDetect", "-debug", "-width", 180)
facts["text_detect_with_debug"] = {"exit": code, **hit(rgb(dst))}
ink = lambda img: int((img.min(-1) > 235).sum())
facts["title_white_pixels"] = {"input": ink(a), "textDetect_debug": ink(rgb(dst)), "no_protection": ink(rgb(bare)), "plain_scale": ink(scaled)}

# 7 removal mask
def removal(margin):
    rm = Image.new("RGB", still.size)
    ImageDraw.Draw(rm).rectangle((DISC[0] - margin, DISC[1] - margin, DISC[2] + margin - 1, DISC[3] + margin - 1), fill="white")
    return save(f"rmask{margin}.png", rm)


R = removal(2)
red = lambda p: int(((rgb(p)[..., 0] > 170) & (rgb(p)[..., 1] < 110)).sum())
facts["disc_pixels_left"] = {"input": red(A), **{f"minus_{n}": red(caire(f"rmask{n}", A, "-rmask", R, "-width", 320 - n)[1]) for n in (30, 60, 70)}}
facts["disc_pixels_left"]["margin_16_minus_90"] = red(caire("rmask-wide", A, "-rmask", removal(16), "-width", 230)[1])
checks["rmask_removes_object"] = facts["disc_pixels_left"]["minus_70"] == 0

# 8 alpha
yy, xx = np.mgrid[0:180, 0:320]
alpha = np.clip(255 - np.hypot(xx - 160, (yy - 90) * 1.6) * 1.5, 0, 255).astype(np.uint8) // 5 * 5
B = save("alpha.png", np.dstack([a, alpha]))
flat = a.copy(); flat[alpha == 0] = 0
_, o1 = caire("alpha", B, "-width", 240)
_, o2 = caire("alpha-hidden", save("alpha-black.png", np.dstack([flat, alpha])), "-width", 240)
r1, r2 = Image.open(o1), np.asarray(Image.open(o2).convert("RGBA"))
v1 = np.asarray(r1.convert("RGBA"))
checks["alpha_survives"] = r1.mode == "RGBA" and set(np.unique(v1[..., 3])) <= set(np.unique(alpha)) and len(np.unique(v1[..., 3])) > 20
premul = lambda v: v.astype(int) * (v[..., 3:] > 0)
facts["hidden_colour_under_transparency_changes_result"] = not np.array_equal(premul(v1), premul(r2))

# 9 reruns, idle and loaded
base = sha(WORK / "narrower.png")
again = [sha(caire(f"again{i}", A, "-mask", M, "-width", 180)[1]) for i in range(2)]
text = [sha(WORK / "text-debug.png"), sha(text_again.result()[1])]
burn = [subprocess.Popen([sys.executable, "-c", "while True: pass"]) for _ in range(3)]
try:
    again += [sha(caire(f"loaded{i}", A, "-mask", M, "-width", 180)[1]) for i in range(3)]
    # the preview trap depends on a window that cannot open, so it is run under load as well
    code, dst = caire("no-preview-flag", A, "-width", 180, preview=None)
finally:
    for p in burn:
        p.kill(); p.wait()
facts["preview_flag_left_out"] = {"exit": code, "output": exists(dst)}
checks["reruns_identical"] = set(again) == {base} and len(set(text)) == 1

# Recorded behaviour
size = lambda *args, src=A, name="size": "x".join(map(str, Image.open(caire(name, src, *args)[1]).size))
square = save("square.png", still.crop((0, 0, 180, 180)))
facts["perc"] = {"320x180 width 25": size("-perc", "-width", 25), "320x180 width 25 height 25": size("-perc", "-width", 25, "-height", 25),
                 "180x180 width 25": size("-perc", "-width", 25, src=square, name="perc-square"),
                 "width 120 exit": caire("perc120", A, "-perc", "-width", 120)[0]}
facts["perc"]["180x180 is a plain scale"] = aspect(rgb(WORK / "perc-square.png")) == 1.0
facts["square"] = {"160 90": size("-square", "-width", 160, "-height", 90), "320 320": size("-square", "-width", 320, "-height", 320, name="square320"),
                   "320 320 exit": notes["square320"]["exit"], "width only exit": caire("sq1", A, "-square", "-width", 90)[0]}
code, dst = caire("mask-size", A, "-mask", save("mask-small.png", mask.resize((160, 90))), "-width", 180)
facts["mask_wrong_size"] = {"exit": code, "output": exists(dst)}
m = np.asarray(mask)
level = lambda n, arr: sha(caire(n, A, "-mask", save(f"{n}-mask.png", arr), "-width", 180)[1])
facts["mask_grey_1_equals_white"] = level("grey1", m // 255) == base
facts["mask_black_16_protects_disc"] = (level("lifted", np.maximum(m, 16)), hit(rgb(WORK / "lifted.png"))["disc"])[1]
facts["mask_wider_than_target"] = {"target": 150, **hit(rgb(caire("too-narrow", A, "-mask", M, "-width", 150)[1]))}
facts["space_after_bool_flag_drops_mask"] = sha(caire("space", A, "-width", 180, "-debug", "true", "-mask", M)[1]) != base and sha(WORK / "space.png") == sha(bare)
ignored = ["-cannyLow", 1, "-cannyHigh", 2, "-gaussian", 9, "-textDetInterval", 9, "-angle", 0.5, "-color", "nonsense", "-shape", "nonsense", "-debug", "-conc", 1]
facts["flags_that_change_nothing"] = sha(caire("ignored", A, "-width", 180, *ignored)[1]) == sha(bare)
facts["blur_and_sobel_change_result"] = [sha(caire(f"opt{k}", A, "-width", 180, k, v)[1]) != sha(bare) for k, v in (("-blur", 0), ("-sobel", 40))]
deep = save("deep.png", Image.fromarray((np.tile(np.arange(320), (180, 1)) * 200).astype(np.uint16)))
d = Image.open(caire("deep", deep, "-width", 300)[1])
facts["16_bit_input"] = {"input_mode": Image.open(deep).mode, "output_mode": d.mode}
p = subprocess.run([CAIRE, "-preview=false", "-in", B, "-width", "300"], capture_output=True, timeout=60)
facts["stdout_of_rgba_png"] = {"format": Image.open(BytesIO(p.stdout)).format, "mode": Image.open(BytesIO(p.stdout)).mode}
exif = Image.Exif(); exif[274] = 6
J = save("turned.jpg", still, quality=80, exif=exif, icc_profile=b"x" * 200)
j = Image.open(caire("jpeg", J, "-width", 300, ext="jpg")[1])
facts["jpeg"] = {"input": "320x180 with orientation 6, quality 80, ICC", "output": "x".join(map(str, j.size)), "orientation": j.getexif().get(274),
                 "icc": "icc_profile" in j.info, "quantisation_all_ones": all(set(t) == {1} for t in j.quantization.values())}
bad = {}
for ext in ("gif", "webp", "PNG"):
    code, dst = caire("ext", A, "-width", 300, ext=ext)
    bad[ext] = {"exit": code, "output": exists(dst)}
facts["output_extension"] = bad
own = save("inplace.png", still)
p = subprocess.run([CAIRE, "-preview=false", "-in", own, "-out", own, "-width", "300"], capture_output=True, timeout=60)
facts["in_and_out_the_same_file"] = {"exit": p.returncode, "file": exists(own)}
facts["streaked_columns"] = {"input": streaks(a), "wider_1.3x": streaks(rgb(WORK / "wider.png")), "beyond_double_2.06x": streaks(rgb(WORK / "beyond_double.png"))}
T = save("trouble.png", scene.trouble())
_, t1 = caire("trouble", T, "-width", 200)
_, t2 = caire("trouble-face", T, "-width", 200, "-faceDetect")
facts["drawn_face_faceDetect_same_as_without"] = sha(t1) == sha(t2)

# A disc moves 8 px a frame past a wire that never moves; every frame is masked and carved on its own.
def frame(i):
    img, _, _, mk = scene.main(disc_x=20 + 8 * i)
    src = save(f"f{i}.png", img)
    out = rgb(caire(f"f{i}-out", src, "-mask", save(f"f{i}-mask.png", mk), "-width", 200)[1])
    red_x = int(np.nonzero((out[..., 0] > 170) & (out[..., 1] < 110))[1].min())
    return [red_x] + [dict(zip(*map(np.ndarray.tolist, wire(np.asarray(v))))) for v in (img, img.resize((200, 180), Image.LANCZOS), out)]


def jump(track):
    """Largest sideways step of the wire between two neighbouring frames, rows seen in both."""
    return round(max(abs(p[y] - q[y]) for p, q in zip(track, track[1:]) for y in p.keys() & q.keys()), 1)


disc_x, *tracks = zip(*pool.map(frame, range(8)))
facts["still_wire_jumps_px_per_frame"] = dict(zip(("input", "plain_scale", "caire_per_frame"), map(jump, tracks)))
facts["moving_disc_left_edge"] = {"input": [20 + 8 * i for i in range(8)], "caire_per_frame": disc_x}
facts["still_wire_x_at_row_90"] = {"input": [t[90] for t in tracks[0]], "caire_per_frame": [t[90] for t in tracks[2]]}

# Sheet
rows = [["in/still.png", "in/mask.png", "narrower.png", "inverted.png", "unmasked.png"], [scaled, "text-debug.png", "rmask70.png", "both_smaller.png", "too-narrow.png", "rmask30.png"],
        ["in/trouble.png", "trouble-face.png", "wider.png"], ["beyond_double.png", "taller.png"], [f"f{i}-out.png" for i in (0, 2, 4, 5, 6)]]
sheet, y = Image.new("RGB", (1460, 1080), "white"), 10
for row in rows:
    x, tall = 10, 0
    for item in row:
        im = Image.open(WORK / item).convert("RGB") if isinstance(item, str) else Image.fromarray(item)
        sheet.paste(im, (x, y)); x += im.width + 10; tall = max(tall, im.height)
    y += tall + 10
sheet.save(OUT / "sheet.png")

report = {"caire": "1.6.1", "checks": {k: "pass" if v else "KNOWN FAIL" for k, v in checks.items()}, "facts": facts}
(OUT / "facts.json").write_text(json.dumps(report, indent=1, default=lambda v: v.item()) + "\n")
(OUT / "runs.json").write_text(json.dumps(notes, indent=1, ensure_ascii=False))
print(sum(checks.values()), "of", len(checks), "checks pass")
