"""Make the case variants, measure every clip, and write output/facts.json and output/measured.json."""
import contextlib
import csv
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

import measure

HERE = Path(__file__).resolve().parent
OUT = HERE / "output"
SRC = OUT / "src"
SETS = SRC / "video_creation"
ALL = "--all" in sys.argv
LISTED = json.loads((HERE / "cases.json").read_text())
CASES = LISTED["run"] + (LISTED["only_with_all"] if ALL else [])
LOSSY_CASES = LISTED["codecs"] if ALL else LISTED["codecs"][:1]
IRIS_CASES = CASES if ALL else LISTED["iris"]
JSON_KEY = {"trace24": "trace24", "wcagc": "wcag2_2"}
KIND = {"f": None, "a": "area", "c": "count", "l": "luminance", "y": "luminance1", "s": "saturation", "d": "chromaticity"}


def rows(path):
    with open(path, newline="") as fh:
        return list(csv.DictReader(fh))


def tool(script, *args, cwd=SRC):
    return subprocess.run(["python", str(SRC / script) if cwd != SRC else script, *map(str, args)],
                          cwd=cwd, capture_output=True, text=True, timeout=300)


def named(case):
    """(hazard, reason) from the case name alone."""
    name = case.split("/")[1]
    if "_" in name:  # two areas: an ff pattern on one side only is out of step
        return ("ff" not in name, "synchrony" if "ff" in name else None)
    area, pattern = re.fullmatch(r"([af])\d+([fclysd])r?\d+[sm]?", name).groups()
    reason = "area" if area == "a" else KIND[pattern]
    return reason is None, reason


def csv_label(case):
    d, name = case.split("/")
    row = next(r for r in rows(SETS / d / f"{d}.csv") if r["filename"] == name)
    return row["pass"] == "FALSE"


def json_label(case):
    d, name = case.split("/")
    key = JSON_KEY.get(d.split("_")[0])
    return key and json.loads((SETS / d / f"{name}.json").read_text())["expected_result"][key]


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-count_packets", "-select_streams", "v", "-show_entries",
                        "stream=codec_name,width,height,r_frame_rate,nb_read_packets", "-of", "json", str(path)],
                       capture_output=True, text=True)
    streams = json.loads(r.stdout or "{}").get("streams") or [None]
    return streams[0]


def decode_ffmpeg(path):
    """Unique frames and their order, from the FFmpeg command line."""
    info = probe(path)
    w, h = info["width"], info["height"]
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(path), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                         stdout=subprocess.PIPE)
    return unique(iter(lambda: p.stdout.read(w * h * 3), b""), h, w)


def decode_cv2(path):
    cap = cv2.VideoCapture(str(path))
    def frames():
        while True:
            ok, bgr = cap.read()
            if not ok:
                return
            yield bgr[..., ::-1].tobytes()
    return unique(frames(), int(cap.get(4)), int(cap.get(3)))


def unique(stream, h, w):
    seen, frames, order = {}, [], []
    for raw in stream:
        k = hashlib.blake2b(raw).digest()
        if k not in seen:
            seen[k] = len(frames)
            frames.append(np.frombuffer(raw, np.uint8).reshape(h, w, 3))
        order.append(seen[k])
    return frames, order, [list(seen)[i] for i in order]


def intended(case_json):
    """The frames the case asks for, rebuilt from its PNG and CSV files without the tool's code."""
    data = json.loads(case_json.read_text())
    bg = [int(v) for v in data["bgcolor"].strip("()").split(",")][:3]
    parts = []
    for p in data["pattern"]:
        alpha = np.array(Image.open(case_json.parent / p["spatial"]).convert("RGBA"))[..., 3] > 0
        parts.append((alpha, rows(case_json.parent / p["temporal_color"])))
    def frames():
        made = {}
        for n in [0] * 10 + list(range(max(len(c) for _, c in parts))):
            state = tuple(tuple(int(c[n][k]) for k in "rgb") if n < len(c) else None for _, c in parts)
            if state in made:
                yield made[state]
                continue
            f = np.empty((*parts[0][0].shape, 3), np.uint8)
            f[:] = bg
            for alpha, colours in parts:
                if n < len(colours):
                    f[alpha] = [int(colours[n][k]) for k in "rgb"]
            made[state] = f.tobytes()
            yield made[state]
    return unique(frames(), *parts[0][0].shape)


def reason_of(m, red):
    """Which single dimension keeps a clip from being a hazard."""
    if m["hazard"]:
        return None
    if m["area"] < 0.25:
        return "area"
    if m["pixel"] >= 7:
        return "synchrony"
    if m["red_loose" if red else "lum_loose"] < 7:
        return "count"
    if red:
        return "saturation" if m["red_uv_only"] >= 7 else "chromaticity" if m["red_sat_only"] >= 7 else "both"
    return "luminance1" if m["lum"] > 0 else "luminance"


def measure_clip(path, family):
    frames, order, digests = decode_ffmpeg(path)
    fps = eval_rate(probe(path)["r_frame_rate"])
    return measure.analyse(frames, order, fps, measure.WINDOWS[family]), digests, frames


def eval_rate(text):
    a, b = text.split("/")
    return round(int(a) / int(b))


def variant(case, name, edit, frames_from=None):
    """Write a changed copy of a case beside it and return its path."""
    path = (SETS / case).with_suffix(".json")
    data = json.loads(path.read_text())
    edit(data, path.parent)
    new = path.with_name(name + ".json")
    new.write_text(json.dumps(data))
    if frames_from:
        shutil.copytree(path.with_name(path.stem + "_src"), path.with_name(name + "_src"), dirs_exist_ok=True)
    return new


def clip_of(json_path, ext="avi"):
    return json_path.parent / "videos" / f"{json_path.stem}.{ext}"


def one_case(case):
    family, name = case.split("_")[0], case.split("/")[1]
    path = (SETS / case).with_suffix(".json")
    run = tool("make_single_video.py", path.relative_to(SRC), "--silent")
    clip = clip_of(path)
    info = probe(clip)
    m, digests, frames = measure_clip(clip, family)
    want = intended(path)[2]
    hazard, reason = named(case)
    red = "red" in case
    jl = json_label(case)
    fact = {
        "exit": run.returncode, "size": f"{info['width']}x{info['height']}", "codec": info["codec_name"],
        "rate": info["r_frame_rate"], "frames": int(info["nb_read_packets"]),
        "file_ok": [info["width"], info["height"], info["codec_name"], info["r_frame_rate"]] == [1920, 1080, "ffv1", "30/1"]
                   and int(info["nb_read_packets"]) == len(want) == len(digests),
        "decoders_agree": digests == decode_cv2(clip)[2],
        "pixels_as_intended": digests == want,
        "named": "fail" if hazard else f"pass ({reason})",
        "measured": "fail" if m["hazard"] else f"pass ({reason_of(m, red)})",
        "transitions": m["red"] if red else m["lum"], "loose_transitions": m["red_loose"] if red else m["lum_loose"],
        "area": m["area"],
        "csv_label": "fail" if csv_label(case) else "pass", "json_label": jl,
    }
    return case, fact, frames


def lossy(case):
    """The same frames through other codecs: do pixels and the verdict survive?"""
    family, stem = case.split("_")[0], case.split("/")[1]
    red = "red" in case
    path = (SETS / case).with_suffix(".json")
    tool("generate_frames.py", path.relative_to(SRC))
    want = intended(path)
    out = {}
    for codec, ext in [("HFYU", "avi"), ("I420", "avi")] + ([("MJPG", "avi"), ("mp4v", "mp4")] if ALL else []):
        v = variant(case, f"{stem}-{codec}", lambda d, _: d.update(codec=codec, video_extension=ext), True)
        tool("generate_video.py", v.relative_to(SRC))
        out[codec] = clip_of(v, ext)
    ff = clip_of(path)
    for name, args in [("x264rgb-qp0", ["-c:v", "libx264rgb", "-qp", "0"]),
                       ("x264-crf18-420", ["-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p"])]:
        out[name] = ff.with_name(f"{stem}-{name}.mp4")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(ff), "-preset", "veryfast", *args, str(out[name])], check=True)
    result = {}
    for name, clip in out.items():
        frames, order, digests = decode_ffmpeg(clip)
        diff = [np.abs(frames[i].astype(np.int16) - want[0][j]) for i, j in dict.fromkeys(zip(order, want[1]))]
        exact = digests == want[2]
        m = measure.analyse(frames, order, 30, measure.WINDOWS[family])
        result[name] = {"exact": exact, "frames": len(order), "verdict": "fail" if m["hazard"] else f"pass ({reason_of(m, red)})",
                        "max_diff": int(max(d.max() for d in diff)),
                        "changed_pixels": round(float(max((d > 0).any(-1).mean() for d in diff)), 4), "measure": m}
    return case, result


def wrong_inputs():
    def drop_flash(data, folder):
        source = folder / data["pattern"][0]["temporal_color"]
        table = rows(source)
        for r in table[20:24]:  # rows 21-24: the third of four flashes
            r.update({k: table[0][k] for k in "rgb"})
        with open(folder / "edited.csv", "w", newline="") as fh:
            w = csv.DictWriter(fh, table[0].keys()); w.writeheader(); w.writerows(table)
        data["pattern"][0]["temporal_color"] = "edited.csv"

    def small_area(data, _):
        p = data["pattern"][0]
        p["spatial"] = p["spatial"].replace("/f002", "/a002")

    out = {}
    for case, name, edit in [("trace24_30fps_01/f001f034", "wrong-flash", drop_flash),
                             ("wcagc_30fps_area01/f002f038", "wrong-area", small_area)]:
        v = variant(case, name, edit)
        tool("make_single_video.py", v.relative_to(SRC), "--silent")
        m, _, _ = measure_clip(clip_of(v), case.split("_")[0])
        out[name] = "fail" if m["hazard"] else f"pass ({reason_of(m, False)})"
    return out


def silent_failures():
    """What the scripts say when they make nothing, or the wrong thing. On a tiny 64x36 case, for speed."""
    folder = SETS / "probe"
    folder.mkdir()
    rel = "video_creation/probe"
    for name, size, box in [("left", (64, 36), (0, 0, 20, 36)), ("right", (64, 36), (40, 0, 64, 36)), ("small", (32, 18), (0, 0, 9, 9))]:
        im = Image.new("RGBA", size, (0, 0, 0, 0))
        im.paste((0, 0, 0, 255), box)
        im.save(folder / f"{name}.png")
    for name, count in [("long", 12), ("short", 6)]:
        (folder / f"{name}.csv").write_text("sRGBA,r,g,b,a\n" + "".join(f"{n + 1},200,200,200,255\n" for n in range(count)))
    long = {"spatial": "left.png", "temporal_color": "long.csv"}

    def make(name, *args, second=None, cwd=SRC, write=True, **extra):
        path = folder / f"{name}.json"
        if write:
            pattern = [long] + ([second] if second else [])
            path.write_text(json.dumps({"framerate": 30, "colormodel": "sRGBA", "bgcolor": "(100,100,100,255)", "pattern": pattern, **extra}))
        run = tool("make_single_video.py", f"{rel}/{name}.json" if cwd == SRC else path, "--silent", *args, cwd=cwd)
        clip = clip_of(path, extra.get("video_extension", "avi"))
        info = probe(clip) if clip.exists() else None
        fact = {"exit": run.returncode, "says": run.stdout.replace(str(OUT), "<output>").strip()[:90],
                "file": "none" if not clip.exists() else "empty" if clip.stat().st_size == 0 else "written",
                "frames": int((info or {}).get("nb_read_packets") or 0)}
        return fact, clip

    facts = {
        "control": make("ok")[0],
        "unknown codec ZZZZ": make("codec", codec="ZZZZ")[0],
        "HFYU in .mp4": make("container", codec="HFYU", video_extension="mp4")[0],
        "area PNGs of different sizes": make("sizes", second={**long, "spatial": "small.png"})[0],
        "missing case file": make("missing", write=False)[0],
        "run from another directory": make("elsewhere", cwd=OUT)[0],
    }
    fact, clip = make("shorter", second={"spatial": "right.png", "temporal_color": "short.csv"})
    frames, order, _ = decode_ffmpeg(clip)
    fact["second area, rows 6 and 7"] = [frames[order[10 + n]][5, 50].tolist() for n in (5, 6)]
    facts["second CSV too short"] = fact
    # the config asks for HFYU, the case for FFV1; --precedence=config should let the config win
    config = SRC / "video_config.json"
    saved = config.read_text()
    config.write_text(json.dumps({**json.loads(saved), "codec": "HFYU"}))
    fact, clip = make("precedence", "--precedence=config", codec="FFV1")
    config.write_text(saved)
    facts["--precedence=config"] = {**fact, "codec": probe(clip)["codec_name"]}
    run = tool("make_videos.py", "video_creation/trace24_30fps_01", "--silent")
    facts["make_videos without trailing slash"] = {"exit": run.returncode, "says": run.stdout.strip()}
    return facts


def pattern_colours():
    """Every luminance and red pattern file as one pixel's history: as written, and with its colours
    passed through each codec as flat blocks of one still frame."""
    files = sorted((SRC / "lum_flash_patterns/rel_lum").glob("*.csv")) + sorted((SRC / "red_flash_patterns/30fps").glob("*.csv"))
    history = {f: np.array([[int(r[k]) for k in "rgb"] for r in rows(f)], np.uint8) for f in files}
    colours = sorted({tuple(c) for h in history.values() for c in h.tolist()})
    block, across = 32, 32
    still = np.zeros((-(-len(colours) // across) * block, across * block, 3), np.uint8)
    where = {c: (i // across * block, i % across * block) for i, c in enumerate(colours)}
    for c, (y, x) in where.items():
        still[y:y + block, x:x + block] = c
    h, w = still.shape[:2]
    clips = {}
    for codec, ext in [("FFV1", "avi"), ("I420", "avi"), ("MJPG", "avi"), ("mp4v", "mp4")]:
        clips[codec] = OUT / f"colours-{codec}.{ext}"
        writer = cv2.VideoWriter(str(clips[codec]), cv2.VideoWriter_fourcc(*codec), 30, (w, h))
        writer.write(still[..., ::-1].copy())
        writer.release()
    clips["x264-crf18-420"] = OUT / "colours-x264.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(clips["FFV1"]), "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p",
                    str(clips["x264-crf18-420"])], check=True)

    def fails(f, h, find=None):
        find = find or (measure.red_transitions if "red_flash" in str(f) else measure.lum_transitions)
        return measure.busiest_second(find(h, measure.STRICT), 30) >= 7

    def by_step(h, lim):
        """Luminance judged one frame-to-frame step at a time, so a ramp is never added up."""
        out, last = [], 0
        lum = measure.luminance(h)
        for n in range(1, len(lum)):
            d = lum[n] - lum[n - 1]
            sign = int(np.sign(d))
            if abs(d) >= lim["lum"] and min(lum[n], lum[n - 1]) < 0.8 and sign != last:
                out.append((n, sign)); last = sign
        return out

    named_fail = {f: f.name.startswith("f") for f in files}
    measured = {f: fails(f, history[f]) for f in files}
    flips = {}
    for codec, clip in clips.items():
        got = decode_ffmpeg(clip)[0][0]
        moved = {c: got[y + block // 2, x + block // 2] for c, (y, x) in where.items()}
        after = {f: fails(f, np.array([moved[tuple(c)] for c in history[f].tolist()])) for f in files}
        flips[codec] = {"fail_to_pass": sum(measured[f] and not after[f] for f in files), "pass_to_fail": sum(after[f] and not measured[f] for f in files)}
    used = {Path(p["temporal_color"]).name for j in SETS.glob("*/*.json") for p in json.loads(j.read_text())["pattern"]}
    odd = [f for f in files if measured[f] != named_fail[f]]
    return {"files": len(files), "named_fail": sum(named_fail.values()), "not_as_named": [f.name for f in odd],
            "not_as_named_and_used_by_a_case": [f.name for f in odd if f.name in used],
            "luminance_not_as_named_step_by_step": [f.name for f in files if "red_flash" not in str(f) and fails(f, history[f], by_step) != named_fail[f]],
            "codec_changes_a_verdict": {k: sum(v.values()) > 0 for k, v in flips.items()}}, flips


def scan_labels():
    """All cases: does the CSV label agree with the JSON label, and with the name where the name decides?"""
    total, csv_json, csv_name, unlisted = 0, [], [], []
    for path in sorted(SETS.glob("*/*.json")):
        case = f"{path.parent.name}/{path.stem}"
        table = path.parent / f"{path.parent.name}.csv"
        row = next((r for r in rows(table) if r["filename"] == path.stem), None) if table.exists() else None
        if row is None:
            unlisted.append(case)
            continue
        total += 1
        key = JSON_KEY.get(path.parent.name.split("_")[0])
        if "pass" not in row or not key:
            continue
        says = json.loads(path.read_text())["expected_result"][key]
        label = "pass" if row["pass"] == "TRUE" else "fail"
        if says != label:
            csv_json.append(f"{case}: csv {label}, json {says}")
        if "_inf" in case or "_area_combo" in case:
            continue
        if named(case)[0] != (label == "fail"):
            csv_name.append(f"{case}: csv {label}")
    with_steps = sorted(f"{p.parent.name}/{p.stem}" for p in SETS.glob("*/*.json") if re.search(r"/rel_lum/[ly]03[1-9]_", p.read_text()))
    return {"cases_using_l03x_or_y03x": with_steps, "listed_cases": total, "unlisted_cases": unlisted, "csv_and_json_disagree": csv_json, "csv_and_name_disagree": csv_name}


def iris(case):
    """IRIS in its own process, so that its working-directory output and printing stay apart."""
    code = ("import sys, json, contextlib\nfrom iris_pse_detection import Configuration, VideoAnalyser\n"
            "with contextlib.redirect_stdout(sys.stderr):\n    r = VideoAnalyser(Configuration()).analyse_video(sys.argv[1])\n"
            "print(json.dumps([r.overall_result.name, r.total_luminance_incidents.flash_fail_frames, r.total_red_incidents.total_failed_frames]))")
    r = subprocess.run(["python", "-c", code, str(clip_of((SETS / case).with_suffix(".json")))], cwd=OUT, capture_output=True, text=True, timeout=300)
    return case, json.loads(r.stdout.splitlines()[-1])


def sheet(facts, stills):
    """Separated stills: two states of each case side by side, cropped to the flashing area."""
    cell_w, cell_h, gap = 230, 170, 24
    cols = 4
    n_rows = -(-len(stills) // cols)
    img = Image.new("RGB", (cols * (2 * cell_w + gap * 2) + gap, n_rows * (cell_h + 64) + 50), (245, 245, 245))
    d = ImageDraw.Draw(img)
    d.text((gap, 14), "STILLS ONLY. The clips flash: do not play them. Two states of each case, cropped to the changing area.", fill=(160, 0, 0), font_size=18)
    for i, (case, frames) in enumerate(stills.items()):
        x, y = gap + (i % cols) * (2 * cell_w + gap * 2), 50 + (i // cols) * (cell_h + 64)
        changed = (frames[0] != frames[1]).any(-1) if len(frames) > 1 else np.ones(frames[0].shape[:2], bool)
        ys, xs = np.where(changed)
        pad = 40
        crop = np.s_[max(0, ys.min() - pad):ys.max() + pad, max(0, xs.min() - pad):xs.max() + pad]
        for k, f in enumerate(frames[:2]):
            im = Image.fromarray(f[crop])
            im.thumbnail((cell_w - 6, cell_h))
            img.paste(im, (x + k * cell_w, y))
        f = facts[case]
        d.text((x, y + cell_h + 4), case, fill=(20, 20, 20), font_size=14)
        d.text((x, y + cell_h + 22), f"named {f['named']}; measured {f['measured']}; {f['transitions']} tr, area {f['area']:.3f}", fill=(20, 20, 20), font_size=13)
    img.save(OUT / "sheet.png")


def main():
    table = re.findall(r"\| (\d+) \| (\d+) \| (\d+) \| #\w+ \| \**([\d.]+)\** *\| ([\d.]+)", (SRC / "red_flash_patterns/README.md").read_text())
    rgb = np.array([[int(v) for v in t[:3]] for t in table])
    err = max(np.abs(measure.red_ratio(rgb) - [float(t[3]) for t in table]).max(),
              np.abs(measure.luminance(rgb) - [float(t[4]) for t in table]).max())
    labels = scan_labels()  # before any variant is written
    with ThreadPoolExecutor(4) as pool:
        patterns = pool.submit(pattern_colours)
        done = list(pool.map(one_case, CASES))
        facts = {c: f for c, f, _ in done}
        screening = pool.map(iris, IRIS_CASES)
        coding = pool.map(lossy, LOSSY_CASES)
        wrong = wrong_inputs()
        codecs, screen, (patterns, flips) = dict(coding), dict(screening), patterns.result()
    silent = silent_failures()  # alone: it edits the tool's config file
    sheet(facts, {c: s for c, _, s in done})
    all_facts = facts.values()
    verdict = lambda text: text.split()[0]
    checks = {
        "1 formulas match the swatch table": len(table) > 40 and bool(err <= 0.0002),
        "2 file and decoders": all(f["exit"] == 0 and f["file_ok"] and f["decoders_agree"] for f in all_facts),
        "3 pixels as intended": all(f["pixels_as_intended"] for f in all_facts),
        "4 measured verdict is the named one": all(verdict(f["measured"]) == verdict(f["named"]) for f in all_facts),
        "5 passes for the named reason": all(f["measured"] == f["named"] for f in all_facts),
        "6 CSV label": all(f["csv_label"] == verdict(f["measured"]) for f in all_facts),
        "7 JSON label": all(f["json_label"] in (None, verdict(f["measured"])) for f in all_facts),
        "8 lossless routes": all(r[k]["exact"] for r in codecs.values() for k in ("HFYU", "x264rgb-qp0")),
        "9 wrong input is caught": all(verdict(w) == "pass" for w in wrong.values()),
        "10 every pattern file measures as named": not patterns["not_as_named"],
    }
    agree = {c: ("Fail" in s[0]) == (verdict(facts[c]["named"]) == "fail") for c, s in screen.items()}
    record = {
        "checks": checks, "cases": facts, "labels": labels, "wrong_input": wrong, "silent_failures": silent, "patterns": patterns,
        "codec_exact": {c: {k: v["exact"] for k, v in r.items()} for c, r in codecs.items()},
        "iris": {"agrees": sorted(c for c in agree if agree[c]), "differs": {c: screen[c][0] for c in agree if not agree[c]}},
    }
    suffix = "-all" if ALL else ""
    (OUT / f"facts{suffix}.json").write_text(json.dumps(record, indent=1) + "\n")
    (OUT / f"measured{suffix}.json").write_text(json.dumps({"swatches": len(table), "swatch_error": float(err), "pattern_flips": flips, "codecs": codecs, "iris": screen,
        "versions": {"opencv": cv2.__version__, "numpy": np.__version__, "python": sys.version.split()[0]}}, indent=1) + "\n")
    for name, ok in checks.items():
        print("ok        " if ok else "KNOWN FAIL", name)
    print("patterns flipped by codec:", {k: sum(v.values()) for k, v in flips.items()}, "of", patterns["files"])
    print("IRIS differs from the name on", len(record["iris"]["differs"]), "of", len(agree))


main()
