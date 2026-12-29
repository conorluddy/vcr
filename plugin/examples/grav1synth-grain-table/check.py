"""Apply, inspect and remove signalled grain with grav1synth, and judge the result with other decoders.

usage: check.py WORK_DIR GRAV1SYNTH
"""
import json
import math
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from make_clip import FPS, FRAMES, H, STEP_H, STEP_W, STEPS, W

WORK, TOOL = Path(sys.argv[1]), sys.argv[2]
TABLES = Path(__file__).parent / "tables"
FF = ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y"]
TAGS = ["-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"]
checks: dict[str, bool] = {}
facts: dict[str, object] = {}
measured: dict[str, object] = {}


def run(cmd: list, cwd: Path = WORK) -> subprocess.CompletedProcess:
    return subprocess.run([str(c) for c in cmd], cwd=cwd, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=120)


def ff(*args) -> None:
    r = run([*FF, *args])
    if r.returncode:
        raise SystemExit(f"ffmpeg failed: {args}\n{r.stderr}")


def tool(*args) -> subprocess.CompletedProcess:
    r = run([TOOL, *args])
    if r.returncode:
        raise SystemExit(f"grav1synth failed: {args}\n{r.stderr}")
    return r


def check(name: str, ok: bool, **values) -> None:
    checks[name] = bool(ok)
    measured[name] = values


def decode(name: str, grain: bool = True, decoder: str = "libdav1d", bits: int = 8) -> list[np.ndarray]:
    """All frames as [Y, U, V] arrays of shape (frames, h, w)."""
    opts = ["-c:v", decoder] + (["-filmgrain", "1" if grain else "0"] if decoder == "libdav1d" else [])
    fmt = "yuv420p" if bits == 8 else "yuv420p10le"
    r = subprocess.run([*FF, *opts, "-i", name, "-map", "0:v", "-fps_mode", "passthrough", "-pix_fmt", fmt, "-f", "rawvideo", "-"],
                       cwd=WORK, stdin=subprocess.DEVNULL, capture_output=True, timeout=120)
    if r.returncode:
        raise SystemExit(f"decode of {name} failed: {r.stderr.decode()}")
    data = np.frombuffer(r.stdout, np.uint8 if bits == 8 else np.dtype("<u2")).reshape(-1, W * H * 3 // 2)
    q = W * H // 4
    return [data[:, :W * H].reshape(-1, H, W), data[:, W * H:W * H + q].reshape(-1, H // 2, W // 2),
            data[:, W * H + q:].reshape(-1, H // 2, W // 2)]


def same(a: list[np.ndarray], b: list[np.ndarray]) -> bool:
    return all(x.shape == y.shape and np.array_equal(x, y) for x, y in zip(a, b))


def noise(name: str, bits: int = 8) -> list[np.ndarray]:
    on, off = decode(name, True, bits=bits), decode(name, False, bits=bits)
    return [a.astype(np.int16) - b.astype(np.int16) for a, b in zip(on, off)]


def read_table(path: Path) -> list[dict]:
    """A second, separate reading of the filmgrn1 text format."""
    out = []
    for block in re.split(r"^E ", path.read_text(), flags=re.M)[1:]:
        lines = block.splitlines()
        e = {"time": [int(v) for v in lines[0].split()][:2]}
        for line in lines[1:]:
            key, *vals = line.split()
            e[key] = [int(v) for v in vals]
        out.append(e)
    return out


def points(flat: list[int]) -> tuple[list[int], list[int]]:
    return flat[1::2], flat[2::2]


G12 = np.rint(np.arange(-2048, 2048, 4)).astype(np.int64)
P = np.exp(-0.5 * (G12 / 512) ** 2)
P /= P.sum()


def expected_sd(levels: np.ndarray, flat: list[int], bits: int = 8, shift: int = 8, scale_shift: int = 0) -> float:
    """AV1 spec 7.18.3 with no AR filter: Round2(scale_lut(Y) * grain, ScalingShift), grain from a normal law of sd 512."""
    x, s = points(flat)
    gs = 12 - bits + scale_shift
    grain = (G12 + (1 << gs >> 1)) >> gs
    var = 0.0
    values, counts = np.unique(levels, return_counts=True)
    for level, n in zip(values, counts):
        scale = round(float(np.interp(level / (1 << (bits - 8)), x, s)))
        k = (scale * grain + (1 << (shift - 1))) >> shift
        mean = (P * k).sum()
        var += n * ((P * (k - mean) ** 2).sum() + (mean ** 2))
    return math.sqrt(var / counts.sum())


def step(a: np.ndarray, i: int) -> np.ndarray:
    return a[:, 8:STEP_H - 8, i * STEP_W + 8:(i + 1) * STEP_W - 8]


def steps_against(n: np.ndarray, clean: np.ndarray, flat: list[int], bits: int = 8, shift: int = 8) -> tuple[list[float], list[float], float]:
    got = [float(np.sqrt((step(n, i).astype(float) ** 2).mean())) for i in range(len(STEPS))]
    want = [expected_sd(step(clean, i), flat, bits, shift) for i in range(len(STEPS))]
    worst = max(abs(g / w - 1) if w else (1.0 if g else 0.0) for g, w in zip(got, want))
    return [round(v, 3) for v in got], [round(v, 3) for v in want], round(worst, 4)


def packets(name: str, stream: str) -> list[str]:
    r = run(["ffmpeg", "-nostdin", "-v", "error", "-i", name, "-map", f"0:{stream}", "-c", "copy", "-f", "framemd5", "-"])
    return [line.split(",")[-1].strip() for line in r.stdout.splitlines() if line and not line.startswith("#")]


def probe(name: str) -> dict:
    r = run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-show_entries", "packet=stream_index,pts_time,size", "-of", "json", name])
    return json.loads(r.stdout)


def video(p: dict) -> dict:
    return next(s for s in p["streams"] if s["codec_type"] == "video")


def times(p: dict) -> list[float]:
    i = video(p)["index"]
    return sorted(float(k["pts_time"]) for k in p["packets"] if k["stream_index"] == i)


# ---- the finished clean encodes ----
def encode(raw: str, out: str, fmt: str = "yuv420p", tags: list[str] = TAGS) -> None:
    ff("-f", "rawvideo", "-pix_fmt", fmt, "-s", f"{W}x{H}", "-r", FPS, "-i", raw, "-c:v", "libsvtav1", "-preset", 8, "-crf", 35, *tags, out)


encode("clip8.yuv", "clean.ivf")
encode("clip10.yuv", "clean10.mkv", "yuv420p10le")
encode("full8.yuv", "full.mkv", tags=["-color_range", "pc", *TAGS[2:]])
ff("-f", "lavfi", "-i", "sine=440:sample_rate=48000:duration=2", "-c:a", "aac", "tone.m4a")
for ext in ("mkv", "mp4"):
    ff("-i", "clean.ivf", "-i", "tone.m4a", "-map", "0:v", "-map", "1:a", "-c", "copy", "-metadata", "title=Film",
       "-metadata:s:a:0", "language=fra", f"clean.{ext}")
clean = decode("clean.ivf")
(WORK / "clean.raw").write_bytes(b"".join(p[i].tobytes() for i in range(FRAMES) for p in clean))
hand = read_table(TABLES / "hand.tbl")[0]

# ---- add, and judge with other decoders ----
off_ok, files = {}, ("mkv", "mp4", "ivf")
for ext in files:
    tool("apply", f"clean.{ext}", "-o", f"hand.{ext}", "-g", TABLES / "hand.tbl")
    tool("generate", f"clean.{ext}", "-o", f"iso800.{ext}", "--iso", 800)
    for kind in ("hand", "iso800"):
        off_ok[f"{kind}.{ext}"] = same(decode(f"{kind}.{ext}", False), clean)
        off_ok[f"{kind}.{ext} has grain"] = not same(decode(f"{kind}.{ext}", True), clean)
check("01 grain off equals the clean encode (MKV, MP4, IVF)", all(off_ok.values()) and clean[0].shape[0] == FRAMES, **off_ok)

grain = noise("hand.mkv")
got, want, worst = steps_against(grain[0], clean[0], hand["sY"])
check("02 table strength within 10% on eight steps", worst < 0.10, measured_sd=got, expected_sd=want, worst=worst)
doubled = [hand["sY"][0]] + [v if i % 2 == 0 else v * 2 for i, v in enumerate(hand["sY"][1:])]
wrong = steps_against(grain[0], clean[0], doubled)[2]
none = steps_against(noise("clean.mkv")[0], clean[0], hand["sY"])[2]
check("02b wrong inputs fail check 02 (doubled table, clean file)", wrong > 0.10 and none > 0.10, doubled=wrong, clean=none)

tool("generate", "clean.mkv", "-o", "iso3200.mkv", "--iso", 3200)
iso = {}
for k in (800, 3200):
    tool("inspect", f"iso{k}.mkv", "-o", f"iso{k}.tbl")
    pts = read_table(WORK / f"iso{k}.tbl")[0]["sY"]
    iso[k] = (*steps_against(noise(f"iso{k}.mkv")[0], clean[0], pts), pts)
check("03 ISO strength within 10% of the points read back", max(iso[800][2], iso[3200][2]) < 0.10,
      iso800=iso[800], iso3200=iso[3200])
check("03b ISO 3200 stronger than ISO 800 on every step", all(b > a for a, b in zip(iso[800][0], iso[3200][0])))

on = decode("hand.mkv")
check("04 libaom and dav1d agree on every grain-on pixel", same(on, decode("hand.mkv", decoder="libaom-av1")))
flat = step(grain[0], 4).reshape(FRAMES, -1).astype(float)
corr = [float(np.corrcoef(flat[i], flat[i + 1])[0, 1]) for i in range(FRAMES - 1)]
check("05 grain changes every frame and repeats exactly between decodes", max(map(abs, corr)) < 0.1 and same(on, decode("hand.mkv")),
      largest_correlation=round(max(map(abs, corr)), 4))
size = {n: sum(int(k["size"]) for k in probe(n)["packets"]) for n in ("clean.ivf", "hand.ivf", "iso800.ivf")}
check("06 grows by less than 64 bytes a frame", all(0 < (size[n] - size["clean.ivf"]) / FRAMES < 64 for n in ("hand.ivf", "iso800.ivf")), bytes=size)

tool("inspect", "hand.mkv", "-o", "hand.back.tbl")
back = read_table(WORK / "hand.back.tbl")[0]
check("07 inspect returns the written points, coefficients and flags", all(back[k] == hand[k] for k in ("p", "sY", "sCb", "sCr", "cY", "cCb", "cCr")))
r_none = run([TOOL, "inspect", "clean.mkv", "-o", "none.tbl"])
facts["inspect on a file without grain"] = {"exit": r_none.returncode, "table written": (WORK / "none.tbl").exists()}

removed = {}
for ext in files:
    tool("remove", f"hand.{ext}", "-o", f"removed.{ext}")
    removed[f"{ext} pixels"] = same(decode(f"removed.{ext}"), clean)
    removed[f"{ext} packets"] = packets(f"removed.{ext}", "v") == packets(f"clean.{ext}", "v")
check("08 removed file equals the clean encode in pixels and video packets", all(removed.values()), **removed)
facts["whole file byte-identical after remove"] = {ext: (WORK / f"removed.{ext}").read_bytes() == (WORK / f"clean.{ext}").read_bytes() for ext in files}

tool("apply", "iso3200.mkv", "-o", "twice.mkv", "-g", TABLES / "hand.tbl")
check("09 a second application replaces the first", same(decode("twice.mkv"), on))

# ---- container ----
for ext in ("mkv", "mp4"):
    a, b = probe(f"clean.{ext}"), probe(f"hand.{ext}")
    va, vb = video(a), video(b)
    drift = max(abs(x - y) for x, y in zip(times(a), times(b)))
    span = [float(v.get("duration") or p["format"]["duration"]) for v, p in ((va, a), (vb, b))]
    ok = len(a["streams"]) == len(b["streams"]) == 2 and packets(f"clean.{ext}", "a") == packets(f"hand.{ext}", "a")
    ok = ok and len(times(a)) == len(times(b)) and drift <= 0.001 and abs(span[0] - span[1]) <= 1 / FPS
    ok = ok and all(va.get(k) == vb.get(k) for k in ("color_range", "color_space", "color_transfer", "color_primaries"))
    check(f"10 {ext}: streams, audio, timestamps, duration and colour tags kept", ok, drift_s=round(drift, 5), duration_s=span)
    tags = [next(s for s in p["streams"] if s["codec_type"] == "audio").get("tags", {}).get("language") for p in (a, b)]
    titles = [p["format"].get("tags", {}).get("title") for p in (a, b)]
    check(f"11 {ext}: audio language and film title kept", tags[0] == tags[1] == "fra" and titles[0] == titles[1] == "Film", language=tags, title=titles)
    facts[f"{ext} audio language after apply"] = tags[1]
    facts[f"{ext} film title after apply"] = titles[1]

# ---- chroma, 10-bit ----
tool("apply", "clean.mkv", "-o", "chroma.mkv", "-g", TABLES / "chroma.tbl")
cn, ct = noise("chroma.mkv"), read_table(TABLES / "chroma.tbl")[0]
cr = {}
for plane, key in ((1, "sCb"), (2, "sCr")):
    cr[key] = [round(float(np.sqrt((cn[plane].astype(float) ** 2).mean())), 3), round(expected_sd(clean[plane], ct[key]), 3)]
check("12 chroma strength within 10%, and none from a luma-only table",
      all(abs(g / w - 1) < 0.10 for g, w in cr.values()) and not grain[1].any() and not grain[2].any(), **cr)
tool("generate", "clean.mkv", "-o", "isochroma.mkv", "--iso", 3200, "--chroma")
facts["generate touches chroma"] = {"default": bool(noise("iso3200.mkv")[1].any()), "--chroma": bool(noise("isochroma.mkv")[1].any())}

tool("apply", "clean10.mkv", "-o", "hand10.mkv", "-g", TABLES / "hand.tbl")
clean10 = decode("clean10.mkv", bits=10)
got, want, worst = steps_against(noise("hand10.mkv", 10)[0], clean10[0], hand["sY"], 10)
check("13 10-bit: grain off exact, strength within 10%", same(decode("hand10.mkv", False, bits=10), clean10) and worst < 0.10,
      measured_sd=got, expected_sd=want, worst=worst)

# ---- timed tables ----
timed = read_table(TABLES / "timed.tbl")
middle = float(np.sqrt(timed[0]["sY"][2] * timed[1]["sY"][2])) / 8


def timeline(name: str) -> dict:
    sd = [float(np.sqrt((f.astype(float) ** 2).mean())) for f in noise(name)[0][:, :STEP_H]]
    loud = [i for i, v in enumerate(sd) if v > middle]
    late = [i for i, v in enumerate(sd) if loud and i > loud[0] and 0 < v <= middle]
    return {"changes at frame": loud[0] if loud else None, "later frames at the old strength": late,
            "frames without grain": sum(v == 0 for v in sd)}


for ext in files:
    tool("apply", f"clean.{ext}", "-o", f"timed.{ext}", "-g", TABLES / "timed.tbl")
    t = timeline(f"timed.{ext}")
    change = t["changes at frame"]
    check(f"14 {ext}: a table that changes at 1 s changes at frame 24", change is not None and abs(change - 24) <= 1
          and not t["later frames at the old strength"] and not t["frames without grain"], **t)
    facts[f"timed table in {ext}"] = t
tool("inspect", "timed.mkv", "-o", "timed.back.tbl")
back = read_table(WORK / "timed.back.tbl")
facts["timed table read back"] = [e["time"] for e in back]
check("15 inspect gives the change at 1 s", len(back) == 2 and abs(back[1]["time"][0] - 10_000_000) <= 10_000_000 / FPS
      and abs(back[0]["time"][1] - 10_000_000) <= 10_000_000 / FPS)
short = tool("apply", "clean.mkv", "-o", "short.mkv", "-g", TABLES / "short.tbl")
bare = int(sum(not f.any() for f in noise("short.mkv")[0]))
facts["table that ends at 0.5 s"] = {"exit": short.returncode, "frames without grain": bare, "warning": "WARN" in short.stderr}

# ---- full range ----
tool("apply", "full.mkv", "-o", "fullgrain.mkv", "-g", TABLES / "hand.tbl")
fa, fb = decode("full.mkv")[0], decode("fullgrain.mkv")[0]
ends = {str(v): [float(a.mean().round(2)) for a in (step(fa, i), step(fb, i))] for v, i in ((0, 0), (255, 7))}
check("16 full range: black and white unchanged where the table asks for none", all(a == b for a, b in ends.values()), clean_then_grain=ends)
facts["full-range black and white after apply"] = {k: v[1] for k, v in ends.items()}

# ---- failures ----
ff("-f", "rawvideo", "-pix_fmt", "yuv420p", "-s", f"{W}x{H}", "-r", FPS, "-i", "clip8.yuv", "-frames:v", 5, "-c:v", "libx264", "h264.mkv")
previous = (WORK / "hand.mkv").read_bytes()
cases = {
    "H.264 input": ["apply", "h264.mkv", "-o", "bad.mkv", "-g", TABLES / "hand.tbl", "-y"],
    "missing input": ["apply", "absent.mkv", "-o", "bad.mkv", "-g", TABLES / "hand.tbl", "-y"],
    "broken second table entry": ["apply", "clean.mkv", "-o", "bad.mkv", "-g", TABLES / "broken-second.tbl", "-y"],
    "broken table header": ["apply", "clean.mkv", "-o", "bad.mkv", "-g", Path(__file__), "-y"],
    "existing output, no -y": ["apply", "clean.mkv", "-o", "bad.mkv", "-g", TABLES / "hand.tbl"],
    "input is output": ["apply", "bad.mkv", "-o", "bad.mkv", "-g", TABLES / "hand.tbl"],
}
exits, kept = {}, {}
for name, args in cases.items():
    (WORK / "bad.mkv").write_bytes(previous)
    exits[name] = run([TOOL, *args]).returncode
    kept[name] = (WORK / "bad.mkv").read_bytes() == previous
for name in cases:
    if name != "broken table header":
        check(f"17 non-zero exit: {name}", exits[name] != 0, exit=exits[name])
failed = [n for n in ("H.264 input", "missing input", "broken table header") if exits[n] != 0]
check("18 a failed run with -y leaves the previous output intact", len(failed) == 3 and all(kept[n] for n in failed), kept=kept)
facts["failures"] = {n: {"exit": exits[n], "previous output kept": kept[n]} for n in cases}

flags = {n: int(video(probe(n)).get("film_grain", -1)) for n in ("hand.mp4", "hand.mkv", "hand.ivf")}
check("19 mp4: the av1C header says the stream has film grain", flags["hand.mp4"] == 1, **flags)
facts["film_grain flag shown by ffprobe"] = flags

# ---- estimate ----
ff("-i", "hand.mkv", "-map", "0:v", "-c:v", "ffv1", "baked.mkv")
tool("diff", "baked.mkv", "clean.mkv", "-o", "estimate.tbl")
tool("apply", "clean.mkv", "-o", "estimate.mkv", "-g", "estimate.tbl")
est = [float(np.sqrt((step(noise("estimate.mkv")[0], i).astype(float) ** 2).mean())) for i in range(len(STEPS))]
real = [float(np.sqrt((step(grain[0], i).astype(float) ** 2).mean())) for i in range(len(STEPS))]
worst = max(abs(a / b - 1) for a, b in zip(est, real))
check("20 diff estimate reproduces the strength within 25%", worst < 0.25, estimated=[round(v, 2) for v in est], real=[round(v, 2) for v in real], worst=round(worst, 3))
ff("-i", "hand.mkv", "-map", "0:v", "-frames:v", 8, "-c:v", "libx264", "-qp", 0, "transcode.mkv")
facts["re-encoding with FFmpeg bakes the grain in"] = bool((decode("transcode.mkv", decoder="h264")[0] == on[0][:8]).all())

# ---- added after the first run: a route round failures 11, 14 and 19, and four more behaviours ----
ff("-i", "timed.mkv", "-map", "0:v", "-c", "copy", "route.ivf")
ff("-i", "route.ivf", "-i", "clean.mp4", "-map", "0:v", "-map", "1:a", "-map_metadata", 1, "-c", "copy", "route.mp4")
m = probe("route.mp4")
facts["MKV, then IVF, then MP4 with the original audio"] = {
    "film_grain flag": int(video(m).get("film_grain", -1)),
    "audio language": next(s for s in m["streams"] if s["codec_type"] == "audio")["tags"].get("language"),
    "film title": m["format"]["tags"].get("title"),
    "timestamps within 1 ms": max(abs(a - b) for a, b in zip(times(probe("clean.mp4")), times(m))) <= 0.001,
    "same frames as the timed MKV": same(decode("route.mp4"), decode("timed.mkv")),
}
r = subprocess.run([*FF, "-export_side_data", "film_grain", "-i", "hand.mkv", "-map", "0:v", "-fps_mode", "passthrough", "-pix_fmt", "yuv420p", "-f", "rawvideo", "-"],
                   cwd=WORK, stdin=subprocess.DEVNULL, capture_output=True, timeout=120)
facts["ffmpeg -export_side_data film_grain shows"] = "no grain" if r.stdout == (WORK / "clean.raw").read_bytes() else "other"
ff("-f", "rawvideo", "-pix_fmt", "yuv420p", "-s", f"{W}x{H}", "-r", FPS, "-i", "clip8.yuv", "-c:v", "libsvtav1", "-preset", 8, "-crf", 35, "-g", 24, *TAGS, "keyed.mkv")
tool("apply", "keyed.mkv", "-o", "keyed.timed.mkv", "-g", TABLES / "timed-exact.tbl")
facts["timed table, keyframe on the change, first entry ending one tick early"] = timeline("keyed.timed.mkv")
for name, size_ in (("sd", f"{W}x{H}"), ("hd", "1920x1080")):
    ff("-f", "lavfi", "-i", f"color=gray:s={size_}:r={FPS}", "-frames:v", 2, "-c:v", "libsvtav1", "-preset", 10, *TAGS, f"{name}.mkv")
    for k in (800, 3200):
        tool("generate", f"{name}.mkv", "-o", f"{name}{k}.mkv", "--iso", k)
        tool("inspect", f"{name}{k}.mkv", "-o", f"{name}{k}.tbl")
        facts[f"ISO {k} at {size_}: scale at mid grey"] = dict(zip(*points(read_table(WORK / f"{name}{k}.tbl")[0]["sY"])))[116]
ff("-f", "rawvideo", "-pix_fmt", "yuv420p", "-s", f"{W}x{H}", "-r", FPS, "-i", "clip8.yuv", "-frames:v", 4, "-c:v", "libaom-av1", "-cpu-used", 8,
   "-tiles", "2x2", "-aom-params", "num-tile-groups=4", "groups.mkv")
facts["exit on an encode with several tile groups"] = run([TOOL, "apply", "groups.mkv", "-o", "groups.out.mkv", "-g", TABLES / "hand.tbl"]).returncode
for a, seed in (("tall-a.mkv", 1), ("tall-b.mkv", 2)):
    ff("-f", "lavfi", "-i", f"color=gray:s=1080x1920:r={FPS},noise=alls=4:all_seed={seed}", "-frames:v", 2, "-pix_fmt", "yuv420p", "-c:v", "ffv1", a)
tall = run([TOOL, "diff", "tall-a.mkv", "tall-b.mkv", "-o", "tall.tbl"])
facts["diff on 1080x1920"] = {"exit": tall.returncode, "data length mismatch": "data length mismatch" in tall.stderr}


def sheet() -> None:
    font, n = ImageFont.load_default(15), 30
    rows = [("clean encode, frame 30", clean[0][n]), ("hand table, grain on", on[0][n]),
            ("grain only, x6 around grey", np.clip(128 + 6 * grain[0][n], 0, 255)),
            ("ISO 3200, grain only, x6", np.clip(128 + 6 * noise("iso3200.mkv")[0][n], 0, 255)),
            ("removed", decode("removed.mkv")[0][n]), ("full range + grain, frame 30", fb[n])]
    im = Image.new("L", (2 * W + 30, 3 * (H + 34)), 255)
    d = ImageDraw.Draw(im)
    for i, (label, a) in enumerate(rows):
        x, y = 10 + (i % 2) * (W + 10), (i // 2) * (H + 34)
        d.text((x, y + 8), label, font=font, fill=0)
        im.paste(Image.fromarray(a.astype(np.uint8)), (x, y + 30))
    im.save(WORK / "contact.png")


sheet()
report = {"checks": {k: "pass" if v else "KNOWN FAIL" for k, v in checks.items()}, "recorded": facts}
(WORK / "facts.json").write_text(json.dumps(report, indent=2) + "\n")
(WORK / "measured.json").write_text(json.dumps(measured, indent=1, default=str) + "\n")
for k, v in checks.items():
    print("pass      " if v else "KNOWN FAIL", k)
print(f"{sum(checks.values())} of {len(checks)} checks pass")
