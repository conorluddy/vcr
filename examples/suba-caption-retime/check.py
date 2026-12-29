"""Run the checks written in README.md, then the probes that have no pass mark."""
import importlib.util
import json
import re
import shutil
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import cases
from cases import OUT, PAL, WORK, cues, ffsubsync, judge, moved, plain, reference, save, suba

import pysubs2

films, facts = cases.build()
cases.fresh_audit()
pool = ThreadPoolExecutor(2)
checks, measured = {}, {"facts": facts}
CLIP = films["clip"][1]


def retime(group, name, wrong, target, truth, *flags, ext="srt"):
    """One case: write the wrong captions, run suba, judge against the known times."""
    began = time.time()
    code, log, out = suba(save(f"{group}-{name}.in.{ext}", wrong), target, f"{group}-{name}.{ext}", *flags)
    result = {"exit": code, **judge(out, truth), "seconds": round(time.time() - began, 1), "log": [x.strip() for x in log.splitlines() if x.strip()][-12:]}
    result["pass"] = result["pass"] and code == 0
    measured.setdefault(group, {})[name] = result
    return result["pass"]


def clip_case(group, name, film="clip", scale=1.0, shift=0.0, against=None):  # runs in the pool; read with .result()
    path, truth = films[film]
    wrong = moved(CLIP if film in ("removed", "added") else truth, scale, shift)
    return pool.submit(retime, group, name, wrong, against or path, truth)


right = {name: reference(f"right-{name}.srt", films[name][1]) for name in ("clip", "removed", "added")}
speeds = (("23.976-on-25", PAL), ("25-on-23.976", 1 / PAL))
running = {
    "offset": [clip_case("offset", "late", shift=7.3), clip_case("offset", "early", shift=-3.5)],
    "frame_rate": [clip_case("frame_rate", f"{film}-{name}", film, scale, 5.0) for film in ("clip", "long") for name, scale in speeds],
    "drift_clip": [clip_case("drift", "clip-0.2%", scale=1.002)],
    "drift_long": [clip_case("drift", "long-0.1%", "long", scale=24 / 23.976)],
    "scene_removed": [clip_case("scene_removed", "audio", "removed")],
    "scene_added": [clip_case("scene_added", "audio", "added")],
    "music": [clip_case("music", "late", "music", shift=7.3), clip_case("music", "early", "music", shift=-3.5)],
    "reference": [clip_case("reference", "late", shift=7.3, against=right["clip"]), clip_case("reference", "early", shift=-3.5, against=right["clip"]),
                  *(clip_case("reference", name, scale=scale, shift=5, against=right["clip"]) for name, scale in speeds),
                  *(clip_case("reference", f"scene_{name}", name, against=right[name]) for name in ("removed", "added"))],
}
for name, runs in running.items():
    checks[name] = all([r.result() for r in runs])

alien = save("alien.srt", cues("other", until=facts["clip_s"]))
good = save("good.srt", moved(CLIP, shift=3))
half = save("half.srt", moved(CLIP[: len(CLIP) // 2], shift=3))
refusals = {}


def refuse(job):
    name, captions, target = job
    code, log, out = suba(captions, target, f"refused {name}.srt")
    refusals[name] = {"exit": code, "written": out is not None, "log": log.strip().splitlines()[-3:]}


list(pool.map(refuse, (("other film", alien, films["clip"][0]), ("other film, reference", alien, right["clip"]),
                               ("music only", good, films["music-only"][0]), ("silence", good, films["silence"][0]), ("stops halfway", half, films["clip"][0]))))
measured["refuses"] = refusals
checks["refuses"] = all(r["exit"] != 0 and not r["written"] for r in refusals.values())

# Text, tags and styles: the clip 7.3 s late, with ten cues made awkward and one title cue across two others.
rich = {3: "<i>{}</i>", 5: "{}\nand then went home.", 7: "Zoë, naïve: {} — “¿Qué?” 漢字 ♪", 9: "{{\\an8}}{}", 11: "<b>{}</b>"}
styled = [(s, e, rich[i].format(t) if i in rich else t) for i, (s, e, t) in enumerate(CLIP)]
styled.insert(14, (CLIP[13][0] + 0.1, CLIP[14][1] + 0.1, "LISBON, 1974"))
late = moved(styled, shift=7.3)


def ass(lines):
    def stamp(s):
        c = round(s * 100)
        return f"{c // 360000}:{c // 6000 % 60:02d}:{c // 100 % 60:02d}.{c % 100:02d}"

    head = """[Script Info]
; made by the fixture
Title: Clip
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Inter,58,&H00FFFFFF,&H000000FF,&H00101010,&H80000000,0,0,0,0,100,100,0,0,1,3,0,2,80,80,60,1
Style: Sign,Inter,72,&H0000D7FF,&H000000FF,&H00101010,&H80000000,-1,0,0,0,100,100,2,0,1,0,0,8,80,80,60,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    body = ""
    for i, (s, e, t) in enumerate(lines):
        sign = t.isupper()
        text = t.replace("\n", "\\N").replace("<i>", "{\\i1}").replace("</i>", "{\\i0}").replace("<b>", "{\\b1}").replace("</b>", "{\\b0}")
        text = "{\\pos(960,200)\\fad(200,200)}" + text if sign else text
        body += f"Dialogue: {int(sign)},{stamp(s)},{stamp(e)},{'Sign' if sign else 'Default'},{'' if sign else f'Speaker {i % 2}'},0,0,{40 * sign},,{text}\n"
    return head + body


def vtt(lines):
    def stamp(s):
        ms = round(s * 1000)
        return f"{ms // 60000:02d}:{ms // 1000 % 60:02d}.{ms % 1000:03d}"

    text = "WEBVTT\n\nSTYLE\n::cue(.sign) { color: gold }\n\nNOTE made by the fixture\n\n"
    for i, (s, e, t) in enumerate(lines, 1):
        settings = " line:10% align:center" if t.isupper() else ""
        body = f"<v Ann>{t}" if i == 2 else f"<c.sign>{t}</c>" if t.isupper() else t
        text += f"cue-{i}\n{stamp(s)} --> {stamp(e)}{settings}\n{body}\n\n"
    return text


(WORK / "rich.vtt").write_text(vtt(late), encoding="utf-8")
(WORK / "rich.ass").write_text(ass(late), encoding="utf-8")
inputs = {"srt": save("rich.srt", late), "vtt": WORK / "rich.vtt", "ass": WORK / "rich.ass"}
outputs, texts = {}, {}
for ext, path in inputs.items():
    _, _, outputs[ext] = suba(path, films["clip"][0], f"rich.fixed.{ext}")
    before, after = [plain(t) for _, _, t in late], [plain(e.text) for e in pysubs2.load(str(outputs[ext]))]
    texts[ext] = {"same_text_and_order": before == after, "cues": len(after), **{k: v for k, v in judge(outputs[ext], styled).items() if k in ("worst_s", "pass")}}
measured["text"] = texts
checks["text"] = all(t["same_text_and_order"] and t["pass"] for t in texts.values())
kept = {ext: path.read_text(encoding="utf-8") for ext, path in outputs.items()}
lost = {}
for ext, tokens in {"srt": ["<i>", "</i>", "<b>", "{\\an8}"], "vtt": ["STYLE", "NOTE", "cue-7", "line:10% align:center", "<v Ann>", "<c.sign>"],
                    "ass": ["Style: Sign", "PlayResX: 1920", "Speaker 1", "{\\pos(960,200)\\fad(200,200)}", "{\\i1}", "{\\an8}", ",Sign,"]}.items():
    lost[ext] = [t for t in tokens if t not in kept[ext]]
untimed = lambda text: re.sub(r"(?m)^(Dialogue: \d+),[^,]*,[^,]*,", r"\1,,,", text).splitlines()
source = inputs["ass"].read_text(encoding="utf-8")
measured["lost"] = lost
checks["srt_tags"] = not lost["srt"]
checks["vtt_settings"] = not lost["vtt"]
checks["ass_styles"] = untimed(source) == untimed(kept["ass"])

first = (WORK / "offset-late.srt").read_bytes()
again = [suba(WORK / "offset-late.in.srt", films["clip"][0], f"again{k}.srt", *flags)[2].read_bytes() for k, flags in enumerate(((), ("--no-cache",)))]
checks["repeat"] = all(a == first for a in again)
fixed = [(e.start / 1000, e.end / 1000, e.text) for e in pysubs2.load(str(WORK / "offset-late.srt"))]
control = {"uncorrected": judge(WORK / "offset-late.in.srt", CLIP), "moved 0.3 s": judge(save("moved.srt", moved(fixed, shift=0.3)), CLIP),
           "one cue missing": judge(save("missing.srt", fixed[:50] + fixed[51:]), CLIP), "suba's output": judge(save("same.srt", fixed), CLIP)}
measured["controls"] = control
checks["controls_fail"] = [c["pass"] for c in control.values()] == [False, False, False, True]

# ---- probes, no pass mark ----
probe = measured["probes"] = {}


def look(name, captions, target, truth, *flags):
    code, log, out = suba(captions, target, f"probe {name}.srt", *flags)
    seen = judge(out, truth) if out else {"written": False}
    if out:
        events, length = list(pysubs2.load(str(out))), facts["clip_s"]
        seen["zero_length"] = sum(e.end <= e.start for e in events)
        seen["after_end"] = sum(e.start / 1000 >= length for e in events)
    probe[name] = {"exit": code, **seen, "log": [x for x in log.strip().splitlines() if x][-4:]}


clip = films["clip"][0]
pool.submit(look, "half, --min-coverage 0", half, clip, CLIP[: len(CLIP) // 2], "--min-coverage", "0")
pool.submit(look, "other film, --min-coverage 0", alien, clip, CLIP, "--min-coverage", "0")
intro, credits = [(k * 4 + 1, k * 4 + 3, f"Intro line {k}") for k in range(5)], [(facts["clip_s"] + 20 + k * 4, facts["clip_s"] + 22 + k * 4, f"Credit {k}") for k in range(5)]
pool.submit(look, "20 s intro and credits the video lacks", save("ends.srt", intro + moved(CLIP, shift=20) + moved(credits, shift=20)), clip, CLIP)
shuffled = [(s, e, CLIP[(i * 37) % len(CLIP)][2]) for i, (s, e, _) in enumerate(CLIP)]
pool.submit(look, "right times, words shuffled", save("shuffled.srt", moved(shuffled, shift=3)), clip, shuffled)
pool.submit(look, "captions held up to 0.8 s", save("held.srt", moved([(s, min(e + 0.8, (CLIP[i + 1][0] if i + 1 < len(CLIP) else 1e9) - 0.08), t) for i, (s, e, t) in enumerate(CLIP)], shift=3)), clip, CLIP)
pool.submit(look, "audio starts 2 s late in the file", good, films["late-audio"][0], films["late-audio"][1])
pool.submit(look, "< and > as words", save("angle.srt", moved([(s, e, "If 3 < 5 and 7 > 2 then go" if i == 20 else t) for i, (s, e, t) in enumerate(CLIP)], shift=3)), clip, CLIP)

raw = good.read_text(encoding="utf-8")
for name, data in {"BOM and CRLF": ("\ufeff" + raw.replace("\n", "\r\n")).encode(), "Latin-1": raw.replace("letter", "lettér").encode("latin-1"), "UTF-16": raw.encode("utf-16")}.items():
    (WORK / f"{name}.srt").write_bytes(data)
    pool.submit(look, name, WORK / f"{name}.srt", clip, CLIP)
pool.shutdown()  # every probe so far has finished
probe["< and > as words"]["came_back_as"] = pysubs2.load(str(WORK / "probe < and > as words.srt"))[20].text
back = (WORK / "probe BOM and CRLF.srt").read_bytes()
probe["BOM and CRLF"]["kept"] = {"bom": back.startswith(b"\xef\xbb\xbf"), "crlf": b"\r\n" in back}

env = cases.environment()
run = lambda *args: cases.subprocess.run([str(cases.BIN / "suba"), *map(str, args)], capture_output=True, text=True, env=env)
shutil.copy(good, WORK / "inplace.srt")
done = run(WORK / "inplace.srt", clip, "-o", WORK / "inplace.srt")
probe["output over input"] = {"exit": done.returncode, "input_replaced": (WORK / "inplace.srt").read_bytes() != good.read_bytes(), "backup": [p.name for p in WORK.glob("inplace*") if p.name != "inplace.srt"],
                              "warned": "overwrit" in (done.stdout + done.stderr).lower()}
done = run(alien, clip, "-o", WORK / "inplace.srt")
probe["refused beside an older output"] = {"exit": done.returncode, "old_file_still_there": (WORK / "inplace.srt").exists()}
probe["no -o"] = {"exit": run(good, clip).returncode}
probe["missing video"] = {"exit": run(good, WORK / "nothing.mp4", "-o", WORK / "none.srt").returncode}

# An ASS file with its styles kept: take suba's offset, move the times with pysubs2.
offset = float(re.search(r"SYNC OFFSET: ([+-][\d.]+)", suba(inputs["ass"], clip, "ass-offset.srt")[1]).group(1))
subs = pysubs2.load(str(inputs["ass"]))
subs.shift(s=-offset)
subs.save(str(WORK / "shifted.ass"))
same = [(e.style, e.text, e.layer, e.name) for e in pysubs2.load(str(inputs["ass"]))] == [(e.style, e.text, e.layer, e.name) for e in pysubs2.load(str(WORK / "shifted.ass"))]
probe["ASS moved by pysubs2 with suba's offset"] = {"pass": judge(WORK / "shifted.ass", styled)["pass"], "styles_kept": same and "Style: Sign" in (WORK / "shifted.ass").read_text()}

# A removed scene done from the edit: suba's two offsets, but the known cut instead of the one it placed.
log = suba(WORK / "scene_removed-audio.in.srt", films["removed"][0], "cut.srt")[1]
found = re.search(r"cut found at ([\d:.]+): ([+-][\d.]+) s before it, ([+-][\d.]+) s after it", log)
before, after = float(found[2]), float(found[3])
a, b = facts["scene_removed_at"]
kept_lines = [(s - before, e - before, t) for s, e, t in CLIP if s < a] + [(s - after, e - after, t) for s, e, t in CLIP if s > b]
probe["scene removed: suba's offsets, the edit's own cut"] = {"pass": judge(save("cut-by-edit.srt", kept_lines), films["removed"][1])["pass"], "suba_cut_at": found[1], "true_cut_at": round(a, 1), "offsets": [before, after]}

compare = measured["ffsubsync"] = {}
def rival(job):
    name, captions, target, truth = job
    code, _, out = ffsubsync(captions, target, f"ffsubsync {name}.srt")
    compare[name] = {"exit": code, **{k: v for k, v in judge(out, truth).items() if k in ("written", "pass", "cues", "worst_s", "outside_limit")}}


with ThreadPoolExecutor(2) as pool:
    list(pool.map(rival, (
    ("late", WORK / "offset-late.in.srt", clip, CLIP), ("23.976-on-25", WORK / "frame_rate-clip-23.976-on-25.in.srt", clip, CLIP), ("0.2% drift", WORK / "drift-clip-0.2%.in.srt", clip, CLIP),
    ("0.1% drift, long", WORK / "drift-long-0.1%.in.srt", *films["long"]), ("scene_removed", WORK / "scene_removed-audio.in.srt", *films["removed"]), ("scene_added", WORK / "scene_added-audio.in.srt", *films["added"]), ("other film", alien, clip, CLIP))))

events = (OUT / "audit.log").read_text().splitlines()
control_log = OUT / "audit-control.log"
control_log.unlink(missing_ok=True)
cases.subprocess.run([sys.executable, "-c", "import urllib.request as u\ntry: u.urlopen('http://example.invalid', timeout=3)\nexcept OSError: pass"], env={**env, "AUDIT_LOG": str(control_log.resolve())})
measured["audit"] = {"suba": events, "control": control_log.read_text().splitlines()}
checks["offline"] = not events and bool(measured["audit"]["control"]) and importlib.util.find_spec("whisper") is None
(OUT / "measured.json").write_text(json.dumps(measured, indent=1, ensure_ascii=False))
order = "offset frame_rate drift_clip drift_long scene_removed scene_added music reference refuses text srt_tags vtt_settings ass_styles offline repeat controls_fail".split()
(OUT / "checks.json").write_text(json.dumps({"facts": facts, "checks": {k: checks[k] for k in order}, "lost": lost,
     "probes": {"zero-length cues from a missing intro": probe["20 s intro and credits the video lacks"]["zero_length"], "cues after the end": probe["20 s intro and credits the video lacks"]["after_end"],
                "shuffled words accepted": probe["right times, words shuffled"]["exit"] == 0, "late audio track: right": probe["audio starts 2 s late in the file"]["pass"],
                "Latin-1 exit": probe["Latin-1"]["exit"], "output over input": probe["output over input"], "older output left by a refusal": probe["refused beside an older output"]["old_file_still_there"],
                "ASS by offset and pysubs2": probe["ASS moved by pysubs2 with suba's offset"], "scene cut from the edit": probe["scene removed: suba's offsets, the edit's own cut"]["pass"]},
     "ffsubsync": {k: v["pass"] for k, v in sorted(compare.items()) if k != "0.2% drift"}}, indent=1) + "\n")
