"""Judge the measurements against the checks in README.md and plinkfx's own check, and place three effects on cues."""
import json, os, re, subprocess, sys
from pathlib import Path
import numpy as np
import sheet
from measure import RATE, ffmpeg, measure, read, true_peak, write

os.chdir(Path(__file__).parent)
CLI = ["node", "node_modules/plinkfx/dist/cli.js"]
OUT, PROBE = Path("output"), Path("output/probe")
LOOPS = {"rain-loop", "wind-loop", "engine-idle", "force-field"}


def faults(m, loop, sha):
    """The per-file checks. Returns the names of the ones that fail."""
    bad = []
    if not ("pcm_s16le" in m["format"] and "48000 Hz, 1 channels" in m["format"]): bad.append("format")
    if m["sha"] != sha: bad.append("repeat")
    if m["full"] or m["tp"] > -0.4 or m["ff_peak"] > -0.4: bad.append("level")
    if not m["seam_ok"] if loop else (m["first"] or m["last"] or m["end_db"] > -40): bad.append("edges")
    if abs(m["dc"]) > 0.01: bad.append("dc")
    return bad


def hz(x, rate):
    """Rising zero crossings, interpolated, over the held part."""
    at = [i - 1 + x[i - 1] / (x[i - 1] - x[i]) for i in range(1, len(x)) if x[i - 1] <= 0 < x[i]]
    return (len(at) - 1) * rate / (at[-1] - at[0])


def cli(*args):
    r = subprocess.run([*CLI, *map(str, args)], capture_output=True, text=True)
    return r.returncode, (r.stdout + r.stderr).strip()


library = json.loads((OUT / "library.json").read_text())
own = {s["name"]: s for s in json.loads((OUT / "check.json").read_text())["sounds"]}
names, hashes = library["names"], library["hashes"]
takes = lambda n: [f"{n}-{i}" for i in (1, 2, 3, 4)]
files = sorted((OUT / "all").glob("*/*.wav"))
M = json.loads((OUT / "measured.json").read_text())
facts = {"plinkfx": library["version"], "sounds": len(names), "files": len(files)}
checks, notes = {}, {}

# 1 to 3, 6, 7: per file
listed = [line.split()[0] for line in cli("list")[1].splitlines()]
catalogued = [s["name"] for s in library["catalogue"]["sounds"]]
checks["catalogue"] = len(set(names)) == 274 and sorted(names) == sorted(listed) == sorted(catalogued) and sorted(M) == sorted(t for n in names for t in takes(n))
wrong = {t: f for t, m in M.items() if (f := faults(m, t[:-2] in LOOPS, hashes[t]))}
facts["files failing a per-file check"] = wrong
notes["glitch, last millisecond against its peak, dB"] = [round(M[t]["end_db"], 1) for t in takes("glitch")]
for name in ("format", "repeat", "level", "edges", "dc"):
    checks[name] = not any(name in f for f in wrong.values())
checks["repeat"] &= all(len({M[t]["sha"] for t in takes(n)}) == 4 for n in names)
one_shots = {t: m for t, m in M.items() if t[:-2] not in LOOPS}

# 5: the tool's list of hot takes against ours. Its messages number takes from 0, its files from 1.
hot = sorted(t for t, m in M.items() if m["tp"] > -1)
named = sorted(f"{s['name']}-{int(re.search(r'take (\d)', i['message'])[1]) + 1}" for s in own.values() for i in s["issues"] if i["check"] == "true-peak")
facts["takes above -1 dBTP"] = hot
facts["takes check --all names"] = named
checks["check-lists-sounds"] = {t[:-2] for t in hot} == {t[:-2] for t in named}
checks["check-lists-takes"] = hot == named
notes["hot takes, dBTP"] = {t: {"numpy": round(M[t]["tp"], 2), "ffmpeg": M[t]["ff_peak"]} for t in hot}
notes["highest ffmpeg true peak"] = max((m["ff_peak"], t) for t, m in M.items())
notes["true peak, numpy minus ffmpeg, largest"] = sorted(((round(m["tp"] - m["ff_peak"], 2), t) for t, m in one_shots.items()), key=lambda v: -abs(v[0]))[:3]
notes["check summary"] = [sum(not s["ok"] for s in own.values()), "failed", sum(bool(s["issues"]) for s in own.values()), "with warnings"]

# 8: loudness
mean = {n: np.mean([M[t]["momentary"] for t in takes(n)]) for n in names}
gaps = {n: abs(mean[n] - own[n]["lufs"]) for n in names}
checks["loudness"] = max(gaps.values()) <= 0.3
under = {n: mean[n] - own[n]["target"] for n in names}
ranked = sorted(mean, key=mean.get)
notes["loudness"] = {"largest gap to check, LU": round(max(gaps.values()), 2), "quietest": [ranked[0], round(mean[ranked[0]], 1)], "loudest": [ranked[-1], round(mean[ranked[-1]], 1)],
                     "sounds over 2 LU under target": int(sum(v < -2 for v in under.values())), "furthest under": sorted((round(v, 1), n) for n, v in under.items())[:3],
                     "ui spread": [round(f(mean[s["name"]] for s in library["catalogue"]["sounds"] if s["cat"] == "ui"), 1) for f in (min, max)]}

# Recorded: timing and size
notes["seconds"] = [round(f(m["seconds"] for m in M.values()), 3) for f in (min, max)]
notes["largest |dc|"] = round(max(abs(m["dc"]) for m in M.values()), 4)
notes["loop files, first sample as a fraction of full scale"] = {n: round(max(M[t]["first"] for t in takes(n)), 3) for n in sorted(LOOPS)}
notes["timing over one-shots"] = {"takes": len(one_shots), "audible later than 10 ms": sum(m["audible"] > 10 for m in one_shots.values()),
    "latest audible, ms": sorted(((round(m["audible"], 1), t) for t, m in one_shots.items()), reverse=True)[0],
    "hit later than 1 frame at 24 fps": sum(m["hit"] > 1000 / 24 for m in one_shots.values()),
    "latest hit, ms": sorted(((round(m["hit"], 1), t) for t, m in one_shots.items()), reverse=True)[0]}
spread = {n: np.ptp([M[t]["hit"] for t in takes(n)]) for n in names if n not in LOOPS}
notes["hit time differs between takes"] = {"sounds over 1 frame": int(sum(v > 1000 / 24 for v in spread.values()))}
notes["hit and highest peak, ms"] = {t: [round(M[t]["hit"], 1), round(M[t]["peak_at"], 1)] for t in ("click-1", "coin-1", "whoosh-1", "loot-rare-1", "tree-fall-1", "tree-fall-2")}

# 9 and 10: a stored recipe against the meaning of its fields
tone = {}
for rate in (22050, 44100, 48000, 96000):
    x, got = read(PROBE / f"tone-{rate}.wav")
    held = x[int(0.255 * rate):int(0.45 * rate)]
    tone[rate] = {"rate": got, "start_ms": round(float(np.argmax(x != 0)) / got * 1000, 2), "seconds": round(len(x) / got, 4), "cents": round(1200 * np.log2(hz(held, got) / 1000), 3)}
notes["recipe"] = tone
checks["recipe"] = all(t["rate"] == r and abs(t["start_ms"] - 250) <= 1 and abs(t["seconds"] - 0.552) <= 0.005 and abs(t["cents"]) <= 1 for r, t in tone.items())
semis = [12 * np.log2(hz(read(PROBE / f"vary-{s}.wav")[0][240:9000], RATE) / 1000) for s in range(40)]
notes["vary 2, semitones over 40 seeds"] = [round(min(semis), 2), round(max(semis), 2), "seed 0", round(semis[0], 4)]
checks["vary"] = max(map(abs, semis)) <= 2 and len({round(s, 4) for s in semis}) == 40 and abs(semis[0]) < 0.001

# The library default is 44,100 Hz: noise is a different sound there, and wav() must be told the rate.
def resampled(name):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", PROBE / f"{name}-44100.wav", "-ar", "48000", PROBE / f"{name}-to48.wav"], check=True)
    a, b = read(PROBE / f"{name}-to48.wav")[0], read(OUT / "all" / where[name] / f"{name}.wav")[0]
    n = min(len(a), len(b))
    return a, float(np.dot(a[:n], b[:n]) / np.sqrt(np.dot(a[:n], a[:n]) * np.dot(b[:n], b[:n])))
where = {f.stem: f.parent.name for f in files}
notes["44.1 kHz render resampled to 48 kHz, correlation with the 48 kHz render"] = {n: round(resampled(f"{n}-1")[1], 3) for n in ("confirm", "coin", "whoosh", "step-grass")}
notes["hot sounds rendered at 44.1 kHz, highest take, dBTP"] = {n: [round(max(true_peak(read(PROBE / f"{t}-44100.wav")[0]) for t in takes(n)), 2), "resampled to 48 kHz", round(max(true_peak(resampled(t)[0]) for t in takes(n)), 2)] for n in ("gunshot", "enemy-hit", "card-deal", "card-flip")}
x, got = read(PROBE / "wrong-header.wav")
notes["48 kHz render, wav() without the rate"] = {"header": got, "Hz heard": round(hz(x[int(0.28 * got):int(0.48 * got)], got), 1), "seconds": round(len(x) / got, 3)}

# 11: placement on picture. Cues in seconds are whole frames at 24 fps.
cues = [("coin-1", 24 / 24), ("tree-fall-1", 96 / 24), ("loot-rare-1", 168 / 24)]
def soundtrack(path, starts):
    cmd, graph = ["ffmpeg", "-nostdin", "-v", "error", "-y"], ""
    for i, (name, start) in enumerate(starts):
        cmd += ["-i", str(OUT / "all" / where[name] / f"{name}.wav")]
        graph += f"[{i}:a]adelay={round(start * RATE)}S[a{i}];"
    graph += "".join(f"[a{i}]" for i in range(len(starts))) + f"amix=inputs={len(starts)}:normalize=0:duration=longest"
    subprocess.run([*cmd, "-filter_complex", graph, "-c:a", "pcm_s16le", str(path)], check=True)
    x = read(path)[0]
    level = np.sqrt(np.convolve(x * x, np.ones(96) / 96, "same"))  # 2 ms RMS, centred: a different detector from the one that gave the hit
    late = []
    for _, cue in cues:
        first = max(0, round((cue - 1.1) * RATE))
        part = level[first:round((cue + 1.4) * RATE)]
        late.append(round((first + int(np.argmax(part >= part.max() / 2))) / RATE * 1000 - cue * 1000, 2))
    return late
naive = soundtrack(OUT / "sync-naive.wav", cues)
placed = soundtrack(OUT / "sync.wav", [(n, c - M[n]["hit"] / 1000) for n, c in cues])
notes["sync, hit minus cue in ms"] = {n: {"file start on cue": a, "hit on cue": b} for (n, _), a, b in zip(cues, naive, placed)}
checks["sync"] = all(abs(b) <= 5 for b in placed) and max(naive) > 1000 / 24

# 12: the per-file checks must reject wrong files
good = read(OUT / "all/pickup/coin-1.wav")[0]
bad = {"louder by 6 dB, clipped": good * 2, "cut after 100 ms": good[:4800], "dc offset 0.02": good + 0.02}
probes = [write(PROBE / f"bad-{i}.wav", x) for i, x in enumerate(bad.values())] + [PROBE / "coin-1-44100.wav", OUT / "all/pickup/coin-2.wav"]
# Any change breaks the hash, so each file must also fail the check it was made for.
rejected = [faults(measure(p, r), False, hashes["coin-1"]) for p, r in zip(probes, ffmpeg(probes))]
facts["wrong input rejected by"] = dict(zip([*bad, "44,100 Hz file", "take 2 for take 1"], rejected))
expected = ["level", "edges", "dc", "format", "repeat"]
checks["wrong-input"] = all(e in r for e, r in zip(expected, rejected)) and faults(M["coin-1"], False, hashes["coin-1"]) == []

# Recorded: what the command does with bad input
hot_recipe = '{"layers":[{"freq":440,"h":0.3,"gain":3}]}'
facts["library, quiet"] = library["quiet"]
def probe(*args):
    code, text = cli(*args)
    return [code, text.replace(str(PROBE) + "/", "").splitlines()[0]]
notes["command"] = {
    "unknown name": probe("render", "nosuch", "-o", PROBE / "x.wav"),
    "near miss": probe("render", "coins", "-o", PROBE / "x.wav"),
    "unknown option": probe("render", "coin", "--seed", "3", "-o", PROBE / "x.wav"),
    "unknown wave": probe("render", '{"layers":[{"wave":"sawtooth"}]}', "-o", PROBE / "x.wav"),
    "misspelt field": probe("render", '{"layers":[{"freqency":880}]}', "-o", PROBE / "typo.wav"),
    "variant 9": probe("render", "coin", "--variant", "9", "-o", PROBE / "v9.wav"),
    "clipping recipe": probe("render", hot_recipe, "-o", PROBE / "clipped.wav"),
    "check of it": probe("check", hot_recipe),
    "name.mp3": probe("render", "coin", "-o", PROBE / "coin.mp3"),
}
facts["command exit codes"] = {k: v[0] for k, v in notes["command"].items()}
facts["name.mp3 holds"] = (PROBE / "coin.mp3").read_bytes()[:4].decode("latin1")
wavs = json.loads(cli("check", "--json", *[OUT / "all/card" / f"{t}.wav" for t in takes("card-deal")])[1])["sounds"]
facts["check on the card-deal WAV files names"] = [Path(w["name"]).stem for w in wavs if any(i["check"] == "true-peak" for i in w["issues"])]
facts["variant 1 equals exported -2"] = cli("render", "coin", "--variant", "1", "-o", PROBE / "v1.wav")[0] == 0 and (PROBE / "v1.wav").read_bytes() == (OUT / "all/pickup/coin-2.wav").read_bytes()
notes["clipping recipe, full-scale samples"] = measure(PROBE / "clipped.wav", {})["full"]
(PROBE / "clipped.json").write_text(hot_recipe)
notes["level, then render"] = [cli("level", PROBE / "clipped.json", "--target", "-16")[1].split(": ", 1)[1], cli("render", PROBE / "clipped.json", "-o", PROBE / "levelled.wav")[1].split("  ")[1]]
notes["level, then render, numpy dBTP"] = round(true_peak(read(PROBE / "levelled.wav")[0]), 2)

sheet.draw(OUT / "contact.png", [(n, OUT / "all" / where[n] / f"{n}.wav", M[n]) for n in
    ("click-1", "coin-1", "coin-2", "whoosh-1", "gunshot-3", "step-carpet-1", "loot-rare-1", "tree-fall-1", "wind-loop-1")], cues, read)
KNOWN = {"check-lists-takes", "edges"}
facts["checks"] = {k: bool(v) for k, v in checks.items()}
(OUT / "facts.json").write_text(json.dumps(facts, indent=1) + "\n")
(OUT / "notes.json").write_text(json.dumps(notes, indent=1, default=float) + "\n")
for name, ok in checks.items():
    print("pass" if ok else "KNOWN FAIL:" if name in KNOWN else "FAIL:", name)
sys.exit(any(not ok and name not in KNOWN for name, ok in checks.items()))
