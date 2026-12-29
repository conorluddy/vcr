"""Make the clips, ask the tool, compare with the plan and the meter; write output/facts.json and output/measured.json."""
import csv
import hashlib
import itertools
import json
import os
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import jsonschema
import numpy as np
from PIL import Image, ImageDraw

import clips
import meter

OUT = Path(__file__).resolve().parent / "output"
CLIPS, REPORTS = OUT / "clips", OUT / "reports"
TOOL = OUT / "tool" / "seizurecheck"
SETS = OUT / "pse" / "video_creation"
LETTER = {"wcag-2-3-1": "W", "trace-2024": "T", "iso-9241-391": "S", "itu-r-bt1702-3": "I", "ofcom-annex-1": "O", "nhk-jba-2020": "N"}
SCHEMA = jsonschema.Draft202012Validator(json.loads((OUT / "dl/schema.json").read_text()))
# cases IRIS 1.1.2 passed wrongly (examples/pse-test-media-verdicts --all), then passing partners
MISSED = ["trace24_30fps_01/f001f034", "trace24_30fps_sync01/05m90f033_05n10f033", "trace24_30fps_red01/f001f014s",
          "trace24_30fps_01/f004f001", "wcagc_30fps_area01/f002f038", "broadcast_30fps_01/f001f005"]
PARTNERS = ["trace24_30fps_01/f004c027", "trace24_30fps_01/f004y022", "wcagc_30fps_area01/a002f038", "trace24_30fps_red01/f006d006s"]
OWN = {"trace24": "T", "wcagc": "W", "broadcast": "SIO"}
schema_errors, disagree = [], []
counter = itertools.count(1)
# Without --memory-mb, 0.4.0 counts file cache in a container as used memory and gives exit 2 when it runs "short".
WCAG = ["--standard", "wcag-2-3-1"]
MEMORY = ["--memory-mb", "4000"]


def tool(path, *args, memory=MEMORY):
    """Exit code, report and cost of one run. Every report is checked against the schema."""
    report = REPORTS / f"{next(counter):03}.json"
    env = {"HOME": str(OUT), "TMPDIR": str(REPORTS), "PATH": "/usr/bin:/bin"}
    begin = time.time()
    p = subprocess.Popen([str(TOOL), str(path), "--no-html", "--json", str(report), *memory, *args], cwd=REPORTS, env=env,
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    out, err = p.stdout.read(), p.stderr.read()
    _, status, use = os.wait4(p.pid, 0)
    p.returncode = code = os.waitstatus_to_exitcode(status)
    data = json.loads(report.read_text()) if report.exists() else None
    if data:
        schema_errors.extend(e.message[:120] for e in SCHEMA.iter_errors(data))
        if code != int(any(r["verdict"] == "fail" for r in data["rule_sets"])):
            disagree.append(str(path))
    elif code != 2:
        disagree.append(str(path))
    return {"exit": code, "report": data, "stdout": out, "stderr": err, "seconds": round(time.time() - begin, 2), "cpu_seconds": round(use.ru_utime + use.ru_stime, 1), "mb": round(use.ru_maxrss / 1024)}  # mb is at least this process's own size


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower())


def verdict(run, only="WTSIO"):
    if not run["report"]:
        return "none"
    return "".join(LETTER[r["id"]] for r in run["report"]["rule_sets"] if r["verdict"] == "fail" and LETTER[r["id"]] in only)


def wcag_failures(run):
    rules = next(r for r in run["report"]["rule_sets"] if r["id"] == "wcag-2-3-1")
    return [{"kind": f["kind"], "start": round(f["start"]["seconds"], 4), "pixels": f["area"]["pixels"], "share": round(f["area"]["share"], 4),
             "count": next((m["measured"] for m in f["measurements"]), None)} for f in rules["failures"]]


def decode(path):
    """Unique RGB frames, their order and their times, from the system's FFmpeg."""
    info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=width,height:frame=pts_time",
                                      "-of", "json", str(path)], capture_output=True, text=True, check=True).stdout)
    w, h = info["streams"][0]["width"], info["streams"][0]["height"]
    times = np.array([float(f["pts_time"]) for f in info["frames"]])
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-nostdin", "-i", str(path), "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    seen, frames, order = {}, [], []
    while raw := p.stdout.read(w * h * 3):
        k = hashlib.blake2b(raw).digest()
        if k not in seen:
            seen[k] = len(frames)
            frames.append(np.frombuffer(raw, np.uint8).reshape(h, w, 3))
        order.append(seen[k])
    p.wait()
    assert len(order) == len(times), path
    return frames, order, times - times[0]


def benchmark(case):
    """A pse-test-media case rebuilt from its PNG and CSV files: 10 still frames, then one per row."""
    path = (SETS / case).with_suffix(".json")
    data = json.loads(path.read_text())
    back = [int(v) for v in data["bgcolor"].strip("()").split(",")][:3]
    parts = []
    for p in data["pattern"]:
        with open(path.parent / p["temporal_color"], newline="") as fh:
            rows = [tuple(int(r[k]) for k in "rgb") for r in csv.DictReader(fh)]
        parts.append((np.array(Image.open(path.parent / p["spatial"]).convert("RGBA"))[..., 3] > 0, rows))
    frames, order, made = [], [], {}
    for n in [0] * 10 + list(range(max(len(r) for _, r in parts))):
        state = tuple(r[n] if n < len(r) else None for _, r in parts)
        if state not in made:
            f = np.empty((*parts[0][0].shape, 3), np.uint8)
            f[:] = back
            for (alpha, _), c in zip(parts, state):
                if c:
                    f[alpha] = c
            made[state] = len(frames)
            frames.append(f)
        order.append(made[state])
    return frames, order, int(data["framerate"])


def sheet(stills):
    """Two still states of each clip, apart, small, with a wide neutral gap and the verdict in words."""
    cols, cw, ch, gap = 4, 150, 90, 34
    img = Image.new("RGB", (cols * (2 * cw + 2 * gap) + gap, -(-len(stills) // cols) * (ch + 70) + 60), (235, 235, 235))
    d = ImageDraw.Draw(img)
    d.text((gap, 18), "STILLS ONLY. The clips flash: do not play them. Two separate states of each clip. Letters: rule sets the tool fails.", fill=(150, 0, 0), font_size=17)
    for i, (name, frames, fails) in enumerate(stills):
        x, y = gap + (i % cols) * (2 * cw + 2 * gap), 60 + i // cols * (ch + 70)
        for k, f in enumerate(frames[:2]):
            im = Image.fromarray(f)
            im.thumbnail((cw, ch))
            img.paste(im, (x + k * (cw + gap // 2), y))
        d.text((x, y + ch + 6), name, fill=(20, 20, 20), font_size=14)
        d.text((x, y + ch + 26), f"fails: {fails or 'none'}", fill=(20, 20, 20), font_size=14)
    img.save(OUT / "sheet.png")


def main():
    measured, stills, costs, flat, values = {}, [], {}, {}, {}
    shown = ("rate 4 a second, 24 fps", "6 transitions", "7 transitions", "darker state 0.807", "red share 0.8003", "red share 0.7985", "area 25.1% of 341x256",
             "area 25.1% in two pieces", "area 25.1% of the frame", "stripes, whole frame", "stripes, 7 pairs", "stripes, 39% of the frame")
    pool = ThreadPoolExecutor(3)

    def formula(item):
        name, spec = item
        frames = clips.states(spec)
        path = clips.write(CLIPS / f"{slug(name)}.mkv", frames, spec[4], spec[1])
        got = tool(path)
        return name, spec, frames, path, got, [] if spec[2] == "stripes" else meter.analyse(*decode(path))

    for name, spec, frames, path, got, mine in pool.map(formula, clips.FLAT.items()):
        theirs = wcag_failures(got)
        flat[name] = {"planned": spec[5], "tool": verdict(got), "meter_wcag_fails": bool(mine), "exit": got["exit"], "nhk_jba_fails": verdict(got, "N") == "N", "path": path}
        if mine or theirs:
            values[name] = {"meter": mine, "tool": theirs}
        if name in shown:
            stills.append((name, frames, verdict(got)))
    paths = {k: v.pop("path") for k, v in flat.items()}

    # exit codes and the gate
    whole = paths["area 25.1% of 341x256"].read_bytes()
    (CLIPS / "cut.mkv").write_bytes(whole[:len(whole) // 2])
    (CLIPS / "text.mp4").write_text("not a video\n")
    clips.write(CLIPS / "single.mkv", [clips.paint(clips.SMALL, clips.A, None)], [0], 30)
    none = {n: tool(CLIPS / f) for n, f in (("single frame", "single.mkv"), ("cut file", "cut.mkv"), ("text file", "text.mp4"), ("missing file", "missing.mp4"))}
    none["too little memory allowed"] = tool(paths["6 transitions"], memory=["--memory-mb", "100"])
    exits = {n: r["exit"] for n, r in none.items()}
    gate = 'set -e\nfor f in "$@"; do if "$TOOL" --no-html --memory-mb 4000 --standard wcag-2-3-1 "$f" >/dev/null 2>&1; then echo ship; else echo "stop $?"; fi; done'
    order = [paths["6 transitions"], paths["7 transitions"], CLIPS / "cut.mkv"]
    env = {"TOOL": str(TOOL), "PATH": "/usr/bin:/bin", "HOME": str(OUT)}
    shell = subprocess.run(["bash", "-c", gate, "gate", *map(str, order)], cwd=REPORTS, env=env, capture_output=True, text=True).stdout.split("\n")[:3]
    pipe = subprocess.run(["bash", "-c", '"$TOOL" --no-html --memory-mb 4000 "$1" | tail -1 >/dev/null; echo $?', "gate", str(order[1])], cwd=REPORTS, env=env, capture_output=True, text=True).stdout.strip()

    bench = {}

    def rebuilt(case):
        frames, seq, fps = benchmark(case)
        path = clips.write(CLIPS / f"pse-{case.replace('/', '-')}.mkv", frames, seq, fps)
        family = OWN[case.split("_")[0]]
        return case, family, tool(path, "--standard", ",".join(k for k, v in LETTER.items() if v in family + "W")), meter.analyse(*decode(path))

    for case, family, got, mine in pool.map(rebuilt, MISSED + PARTNERS):
        bench[case] = {"planned_own": family if case in MISSED else "", "tool_own": verdict(got, family), "meter_wcag_fails": bool(mine), "tool_wcag_fails": "W" in verdict(got)}
        values[case] = {"meter": mine, "tool": wcag_failures(got)}

    size = {}
    for name, at in (("area 25.1% of 341x256", "960x540px"), ("area 24.9% of 341x256", "2560x1440px")):
        size[f"{name} --shown-at {at}"] = verdict(tool(paths[name], "--shown-at", at, *WCAG))
    size["area 25.1% of 341x256 --screen 14in --distance 50cm"] = verdict(tool(paths["area 25.1% of 341x256"], "--screen", "14in", "--distance", "50cm", *WCAG))

    colour = {}
    for name, (code, rng, tags, planned) in clips.SDR.items():
        path = clips.luma_clip(CLIPS / f"{slug(name)}.mkv", (16, code), clips.F7, 30, "yuv420p", tags + (["-color_range", rng] if rng else []))
        colour[name] = {"planned": planned, "tool": verdict(tool(path))}
    for name, (low, high, planned) in clips.HDR.items():
        path = clips.luma_clip(CLIPS / f"{slug(name)}.mkv", (clips.pq_code(low), clips.pq_code(high)), clips.F7, 30, "yuv420p10le", clips.PQ + ["-color_range", "tv"])
        got = tool(path)
        colour[name] = {"planned": planned, "tool": verdict(got, "WSIO")}
    stripped = clips.luma_clip(CLIPS / "pq-no-tags.mkv", (clips.pq_code(0), clips.pq_code(21)), clips.F7, 30, "yuv420p10le", [])

    delivered = {}
    for name, pair in (("grey 0 and 90, step 0.1022", (0, 90)), ("grey 177 and 194, step 0.0998", (177, 194))):
        frames = [clips.paint(clips.SMALL, clips.grey(v), None) for v in pair]
        rgb = clips.write(CLIPS / f"pair-{pair[1]}.mkv", frames, clips.F7, 30)
        row = {"meter_on_frames": "fail" if meter.analyse(*decode(rgb)) else "pass", "rgb": "fail" if "W" in verdict(tool(rgb)) else "pass"}
        for label, trc in (("h264 bt709", "bt709"), ("h264 tagged srgb", "iec61966-2-1")):
            out = ["-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-crf", "18", "-preset", "veryfast", "-pix_fmt", "yuv420p",
                   "-color_primaries", "bt709", "-color_trc", trc, "-colorspace", "bt709", "-color_range", "tv"]
            mp4 = clips.write(CLIPS / f"pair-{pair[1]}-{trc}.mp4", frames, clips.F7, 30, out=out)
            row[label] = "fail" if "W" in verdict(tool(mp4)) else "pass"
        delivered[name] = row

    vfr = {}
    for name, holds, planned in (("seven changes in 0.95 s", [0.3, 0.15, 0.15, 0.15, 0.15, 0.15, 0.2, 0.3], clips.ALL), ("seven changes in 1.05 s", [0.3, 0.15, 0.15, 0.15, 0.15, 0.15, 0.3, 0.3], "")):
        path = clips.timed(CLIPS / f"{name.replace(' ', '-')}.mkv", CLIPS, holds)
        frames, seq, times = decode(path)
        vfr[name] = {"planned": planned, "tool": verdict(tool(path)), "frames": len(seq), "span": round(float(times[7] - times[1]), 2), "meter_wcag_fails": bool(meter.analyse(frames, seq, times))}

    gif = CLIPS / "short.gif"
    clips.ffmpeg(["-i", paths["short, 5 frames"], "-vf", "scale=240:-1", "-loop", "0", gif])
    loop = {"gif": verdict(tool(gif), "WTSIO"), "video": flat["short, 5 frames"]["tool"]}

    threads = [tool(paths["area 25.1% of the frame"], "--threads", n)["report"] for n in ("1", "4")]

    # the harness must notice a clip that is not what its label says
    wrong = tool(paths["6 transitions"])
    noticed = verdict(wrong) != flat["7 transitions"]["planned"]

    recorded = {}
    for name, spec in clips.RECORDED.items():
        path = clips.write(CLIPS / f"{slug(name)}.mkv", clips.states(spec), spec[4], spec[1])
        recorded[name] = {"tool": verdict(tool(path)), "meter_wcag_fails": bool(meter.analyse(*decode(path)))}
    for name, frames, seq in (("moving patch", f := clips.moving_patch(), range(len(f))), ("scrolling credits", f := clips.credits_frames(2, 60), range(len(f))),
                              ("blinking caption", clips.caption_frames(), clips.square(3, 60))):
        path = clips.write(CLIPS / f"{name.replace(' ', '-')}.mkv", frames, seq, 30)
        got = tool(path)
        recorded[name] = {"tool": verdict(got), "meter_wcag_fails": bool(meter.analyse(*decode(path))),
                          "notes_motion": "motion-counts-as-flashing" in json.dumps(got["report"])}
    recorded["pq 0-21 cd/m2 without its tags"] = {"tool": verdict(tool(stripped), "WSIO")}
    for name, level in (("white", 255), ("black", 0)):
        rgba = [np.dstack([clips.paint(clips.SMALL, clips.grey(level), None), np.full((270, 480), a, np.uint8)]) for a in (0, 255)]
        got = tool(clips.write(CLIPS / f"alpha-{name}.mkv", rgba, clips.F7, 30, pix="rgba", out=("-c:v", "ffv1", "-pix_fmt", "bgra")))
        recorded[f"{name}, alpha switching"] = {"exit": got["exit"], "tool": verdict(got), "report_mentions_backdrop": "backdrop" in json.dumps(got["report"])}
    recorded["exit of a failing run piped into tail"] = pipe

    # depends on the machine's cache, so never a recorded fact
    measured["exit_without_memory_option"] = [(r := tool(paths["6 transitions"], memory=[]))["exit"], r["stderr"][:300]]
    if "--time" in sys.argv:
        big = CLIPS / "load.mp4"
        clips.ffmpeg(["-f", "lavfi", "-i", "testsrc2=s=1920x1080:r=30:d=4", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", big])
        for label, args in (("all six", []), ("wcag only", WCAG)):
            r = tool(big, *args)
            costs[label] = {k: r[k] for k in ("seconds", "cpu_seconds", "mb", "exit")}

    sheet(stills)
    judged = [n for n, s in clips.FLAT.items() if s[2] != "stripes"]
    near = lambda n, size="pixels": any(m["kind"] in t["kind"] and abs(m["start"] - t["start"]) < 0.002 and m[size] == t[size] and t["count"] == 7
                         for m in values[n]["meter"] for t in values[n]["tool"])
    checks = {
        "1 meter gives the planned WCAG verdict": all(flat[n]["meter_wcag_fails"] == ("W" in flat[n]["planned"]) for n in judged),
        "2 WCAG verdicts as planned": all(("W" in f["tool"]) == ("W" in f["planned"]) for f in flat.values()),
        "3 other guidelines as planned": all(f["tool"].replace("W", "") == f["planned"].replace("W", "") for f in flat.values()),
        "4 time, area and count of each WCAG failure": all(near(n) for n in judged if "W" in flat[n]["planned"]),
        "5 exit codes and gate": all(e == 2 for e in exits.values()) and all(f["exit"] == int(bool(f["tool"]) or f["nhk_jba_fails"]) for f in flat.values()) and shell == ["ship", "stop 1", "stop 2"],
        "6 JSON follows its schema and the exit code": not schema_errors and not disagree,
        "7 benchmark cases IRIS missed, and partners": all(b["tool_own"] == b["planned_own"] and b["tool_wcag_fails"] == b["meter_wcag_fails"] for b in bench.values()),
        "8 --shown-at moves the area limit": list(size.values())[:2] == ["", "W"],
        "9 colour description": all(c["tool"] == c["planned"] for c in colour.values()),
        "10 H.264 delivery keeps the frames' WCAG verdict": all(r["h264 bt709"] == r["meter_on_frames"] for r in delivered.values()),
        "11 variable frame rate judged by time": all(v["tool"] == v["planned"] and v["meter_wcag_fails"] == ("W" in v["planned"]) for v in vfr.values()),
        "12 short clips and loops": loop == {"gif": clips.ALL, "video": ""} and flat["short, 9 frames"]["tool"] == clips.ALL,
        "13 stripes": all(flat[n]["tool"] == flat[n]["planned"] for n in flat if n.startswith("stripes")),
        "14 same report on 1 and 4 threads": threads[0] == threads[1],
        "15 wrong input is noticed": noticed and flat["7 transitions"]["tool"] == clips.ALL,
        "16 (added) time, share of the window and count": all(near(n, "share") for n in judged if "W" in flat[n]["planned"]),
    }
    facts = {"version": subprocess.run([str(TOOL), "--version"], capture_output=True, text=True).stdout.strip(), "checks": checks, "formula_clips": flat, "values": values,
             "no_verdict": {"exit": exits, "gate": shell}, "benchmark": bench, "screen_size": size, "colour": colour, "delivered": delivered, "variable_rate": vfr, "loop": loop, "recorded": recorded}
    (OUT / "facts.json").write_text(json.dumps(facts, indent=1) + "\n")
    measured.update(cost_of_4_s_of_1080p30=costs, runs=next(counter) - 1, schema_errors=schema_errors, disagree=disagree, no_verdict_messages={n: r["stderr"][:300] for n, r in none.items()})
    (OUT / "measured.json").write_text(json.dumps(measured, indent=1) + "\n")
    for name, ok in checks.items():
        print("ok        " if ok else "KNOWN FAIL", name)


main()
