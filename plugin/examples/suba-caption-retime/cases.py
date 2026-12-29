"""Films cut from the synthetic programme, caption files wrong in a known way, and a judge that reads the result with pysubs2."""
import json
import os
import random
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import pysubs2

OUT = Path("output")
WORK = OUT / "work"
RATE = 16000
LIMIT = 0.25  # s, set before the first run
BIN = Path(sys.executable).parent
PAL = 25 / 23.976
FACTS = json.loads((OUT / "lines.json").read_text())
TEXT = {name: np.load(OUT / f"{name}.npy", mmap_mode="r") for name in ("programme", "other")}


def cues(name="programme", since=0.0, until=1e9):
    return [(c["start"], c["end"], c["text"]) for c in FACTS[name] if c["start"] >= since and c["end"] <= until]


SOUND = {}


def gap_after(lines, seconds):
    """The middle of the first gap between two lines after `seconds`."""
    at = next(i for i, c in enumerate(lines) if c[1] >= seconds)
    return (lines[at][1] + lines[at + 1][0]) / 2


def moved(lines, scale=1.0, shift=0.0):
    return [(s * scale + shift, e * scale + shift, t) for s, e, t in lines]


def music(seconds, seed=5):
    """Chords, bass and plucks at 96 bpm, at about -22 dBFS."""
    t = np.arange(int(seconds * RATE)) / RATE
    bar, beat = 60 / 96 * 4, 60 / 96
    out, rng = np.zeros(len(t)), np.random.default_rng(seed)
    for k in range(int(seconds / beat) + 1):
        i, j = int(k * beat * RATE), min(int((k + 1) * beat * RATE), len(t))
        if i >= j:
            break
        local = t[i:j] - t[i]
        root = [110, 87.31, 130.81, 98][int(k * beat / bar) % 4]
        for ratio, gain in ((1, 0.5), (2, 0.25), (2.5, 0.2), (3, 0.2)):
            out[i:j] += gain * np.sin(2 * np.pi * root * ratio * t[i:j])
        pluck = root * 4 * [1, 1.25, 1.5, 2][rng.integers(4)]
        out[i:j] += 0.8 * np.sin(2 * np.pi * pluck * local) * np.exp(-6 * local)
    return out / np.sqrt(np.mean(out**2)) * 0.08


def film(name, samples, *options):
    """The samples as the sound of a small H.264 + AAC MP4. Kept until the speech changes."""
    path, wav = WORK / f"{name}.mp4", WORK / f"{name}.s16"
    if not path.exists():
        np.asarray(samples, np.int16).tofile(wav)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=gray:s=64x36:r=2:d={len(samples) / RATE}", *options,
             "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", str(wav), "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", "-b:a", "64k", str(path)],
            check=True)
        wav.unlink()
    return path


def save(name, lines):
    """SRT, VTT or ASS written by hand, not by suba or pysubs2."""
    path = WORK / name

    def stamp(s, mark):
        ms = round(s * 1000)
        return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d}{mark}{ms % 1000:03d}"

    if path.suffix == ".vtt":
        text = "WEBVTT\n\n" + "".join(f"{stamp(s, '.')} --> {stamp(e, '.')}\n{t}\n\n" for s, e, t in lines)
    else:
        text = "".join(f"{i}\n{stamp(s, ',')} --> {stamp(e, ',')}\n{t}\n\n" for i, (s, e, t) in enumerate(lines, 1))
    path.write_text(text, encoding="utf-8")
    return path


def environment():
    dead = {k: "http://127.0.0.1:9" for name in ("http_proxy", "https_proxy", "all_proxy") for k in (name, name.upper())}
    kept = {k: v for k, v in os.environ.items() if k.lower() not in ("no_proxy",)}
    return {**kept, **dead, "XDG_CACHE_HOME": str((OUT / "cache").resolve()), "TMPDIR": str((OUT / "tmp").resolve()),
            "PYTHONPATH": str(Path("audit").resolve()), "AUDIT_LOG": str((OUT / "audit.log").resolve())}


def suba(captions, target, output, *flags):
    """(exit code, everything printed, output path or None)."""
    output = WORK / output
    output.unlink(missing_ok=True)
    run = subprocess.run([str(BIN / "suba"), str(captions), str(target), "-o", str(output), "--jobs", "2", *flags],
                         capture_output=True, text=True, env=environment(), timeout=120)
    return run.returncode, run.stdout + run.stderr, output if output.exists() else None


def ffsubsync(captions, target, output):
    output = WORK / output
    output.unlink(missing_ok=True)
    run = subprocess.run([str(BIN / "ffsubsync"), str(target), "-i", str(captions), "-o", str(output)],
                         capture_output=True, text=True, env=environment(), timeout=120)
    return run.returncode, run.stdout + run.stderr, output if output.exists() else None


def plain(text):
    return re.sub(r"<[^>]*>|\{[^}]*\}", "", text.replace("\\N", "\n")).strip()


def judge(output, truth):
    """Every cue against its known time, matched by its text. No tool's own report is used."""
    if output is None:
        return {"pass": False, "written": False}
    events = [(e.start / 1000, e.end / 1000, plain(e.text)) for e in pysubs2.load(str(output))]
    known = {plain(t): (s, e) for s, e, t in truth}
    got = {t: (s, e) for s, e, t in events}
    errors = [max(abs(got[t][0] - s), abs(got[t][1] - e)) for t, (s, e) in known.items() if t in got]
    onsets = [abs(got[t][0] - s) for t, (s, _) in known.items() if t in got]
    result = {
        "written": True, "cues": len(events), "expected": len(truth),
        "missing": sorted(set(known) - set(got)), "extra": sorted(set(got) - set(known)),
        "worst_s": round(max(errors), 3), "median_s": round(float(np.median(errors)), 3),
        "outside_limit": sum(e > LIMIT for e in errors), "onsets_within_3_frames_at_24": sum(o <= 0.125 for o in onsets),
    }
    result["pass"] = not (result["missing"] or result["extra"] or result["outside_limit"]) and len(events) == len(truth)
    return result


def reference(name, lines, seed=11):
    """A right caption file in other words, its edges up to 0.15 s off, as another translation would be."""
    rng = random.Random(seed)
    words = "der Regen fiel leise auf das Dach und niemand sprach ein Wort über den alten Hafen".split()
    return save(name, [(max(0, s + rng.uniform(-0.15, 0.15)), e + rng.uniform(-0.15, 0.15), " ".join(rng.choices(words, k=6))) for s, e, _ in lines])


def build():
    """Films, and what is true of each: {name: (path, cues in it)}."""
    WORK.mkdir(parents=True, exist_ok=True)
    (OUT / "tmp").mkdir(exist_ok=True)
    whole, other = TEXT["programme"], TEXT["other"]
    end = gap_after(cues(), 476)
    clip, clip_cues = whole[: int(end * RATE)], cues(until=end)
    a = gap_after(clip_cues, 220)
    b = gap_after(clip_cues, a + 40)
    c = gap_after(cues("other"), 100)
    d = gap_after(cues("other"), c + 40)
    i, j, k, m = (int(x * RATE) for x in (a, b, c, d))
    bed = music(len(clip) / RATE)
    films = {
        "clip": (film("clip", clip), clip_cues),
        "removed": (film("removed", np.concatenate([clip[:i], clip[j:]])),
                    [q for q in clip_cues if q[1] < a] + moved([q for q in clip_cues if q[0] > b], shift=(i - j) / RATE)),
        "added": (film("added", np.concatenate([clip[:i], other[k:m], clip[i:]])),
                  [q for q in clip_cues if q[1] < a] + moved([q for q in clip_cues if q[0] > a], shift=(m - k) / RATE)),
        "music": (film("music", np.clip(clip + bed * 10 ** (-10 / 20) * 32767, -32768, 32767)), clip_cues),
        "music-only": (film("music-only", bed * 32767), []),
        "silence": (film("silence", np.zeros(len(clip))), []),
        "late-audio": (film("late-audio", clip, "-itsoffset", "2"), moved(clip_cues, shift=2)),
    }
    long = WORK / "long.flac"
    if not long.exists():
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-compression_level", "0", str(long)],
                       input=whole.tobytes(), check=True)
    films["long"] = (long, cues())
    SOUND.update(clip=clip, removed=np.concatenate([clip[:i], clip[j:]]), added=np.concatenate([clip[:i], other[k:m], clip[i:]]))
    return films, {"clip_s": round(end, 1), "clip_cues": len(clip_cues), "long_s": round(len(whole) / RATE, 1), "long_cues": len(cues()),
                   "scene_removed_at": [a, b], "scene_removed_s": round(b - a, 1), "scene_removed_cues": len(clip_cues) - len(films["removed"][1]),
                   "scene_added_s": round(d - c, 1)}


def fresh_audit():
    (OUT / "audit.log").write_text("")
