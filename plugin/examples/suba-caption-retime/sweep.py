"""By hand (./run.sh --sweep, a few minutes): how short a clip works, and how well cut scenes are placed. Writes output/sweep.json."""
import json
import wave
from concurrent.futures import ThreadPoolExecutor

import numpy as np

import cases
from cases import OUT, PAL, RATE, TEXT, WORK, cues, gap_after, judge, moved, reference, save, suba

ALL, OTHER = cues(), cues("other")
cases.WORK.mkdir(parents=True, exist_ok=True)


def sound(name, samples):
    path = WORK / f"{name}.wav"
    with wave.open(str(path), "wb") as out:
        out.setnchannels(1), out.setsampwidth(2), out.setframerate(RATE)
        out.writeframes(np.asarray(samples, np.int16).tobytes())
    return path


def cut(since, until):
    """Programme samples and cues between two gaps, starting at 0."""
    return TEXT["programme"][int(since * RATE) : int(until * RATE)], moved([c for c in ALL if c[0] > since and c[1] < until], shift=-int(since * RATE) / RATE)


def verdict(result):
    if not result["written"]:
        return "refused"
    if result["pass"]:
        return "right"
    return f"wrong: {len(result['missing'])} lost, {len(result['extra'])} kept that should go, {result['outside_limit']} mistimed"


def scene(job):
    """A scene of about `length` s removed from, or added to, an 8-minute clip that starts at `since`."""
    since, at, length, kind, route = job
    name = f"s-{since}-{at}-{length}-{kind}-{route}"
    start = gap_after(ALL, since)
    a = gap_after(ALL, start + at)
    samples, clip = cut(start, gap_after(ALL, start + 476))
    a = int(a * RATE) / RATE - int(start * RATE) / RATE
    if kind == "removed":
        b = gap_after(ALL, start + a + length) - int(start * RATE) / RATE
        audio = np.concatenate([samples[: int(a * RATE)], samples[int(b * RATE) :]])
        truth = [c for c in clip if c[1] < a] + moved([c for c in clip if c[0] > b], shift=(int(a * RATE) - int(b * RATE)) / RATE)
    else:
        c = gap_after(OTHER, 100)
        extra = TEXT["other"][int(c * RATE) : int(gap_after(OTHER, c + length) * RATE)]
        audio = np.concatenate([samples[: int(a * RATE)], extra, samples[int(a * RATE) :]])
        truth = [c for c in clip if c[1] < a] + moved([c for c in clip if c[0] > a], shift=len(extra) / RATE)
    target = reference(f"{name}.right.srt", truth) if route == "reference" else sound(name, audio)
    code, _, out = suba(save(f"{name}.in.srt", clip), target, f"{name}.srt", "--no-cache")
    if route == "audio":
        target.unlink()
    result = judge(out, truth)
    return kind, route, length, verdict(result), result.get("missing", []), len(clip) - len(truth)


def short(job):
    since, length, kind = job
    name = f"l-{since}-{length}-{kind}"
    start = gap_after(ALL, since)
    samples, clip = cut(start, gap_after(ALL, start + length))
    path = sound(name, samples)
    code, _, out = suba(save(f"{name}.in.srt", moved(clip, *{"offset": (1, 7.3), "frame rate": (PAL, 5)}[kind])), path, f"{name}.srt", "--no-cache")
    path.unlink()
    return kind, length, verdict(judge(out, clip)), len(clip)


def wrong_file(job):
    """The captions of one stretch on the sound of another stretch of the same length: all should be refused."""
    length, since, other = job
    a, b = gap_after(ALL, since), gap_after(ALL, other)
    path = sound(f"w-{length}-{since}-{other}", cut(a, gap_after(ALL, a + length))[0])
    code, _, out = suba(save(f"{path.stem}.in.srt", cut(b, gap_after(ALL, b + length))[1]), path, f"{path.stem}.srt", "--no-cache")
    path.unlink()
    return length, "refused" if out is None and code else "written"


with ThreadPoolExecutor(2) as pool:
    strangers = list(pool.map(wrong_file, [(length, since, (since + step) % 2100) for length in (30, 45, 60, 90, 120, 240, 480) for since in (0, 400, 800, 1200, 1600) for step in (500, 900, 1300)]))
    lengths = list(pool.map(short, [(since, length, kind) for kind in ("offset", "frame rate") for length in (20, 30, 45, 60, 90, 120, 180, 240) for since in (0, 500, 1000, 1500, 2000)]))
    scenes = list(pool.map(scene, [(since, at, length, kind, route) for route in ("reference", "audio") for kind in ("removed", "added")
                                   for length in (5, 10, 20, 40, 80) for since, at in ((0, 150), (500, 220), (1000, 300), (1500, 180), (2000, 260))]))
table = {}
for length, said in strangers:
    table.setdefault(f"another file, {length} s", []).append(said)
for kind, length, said, count in lengths:
    table.setdefault(f"{kind}, {length} s", []).append(f"{said} ({count} cues)")
for kind, route, length, said, _, _ in scenes:
    table.setdefault(f"scene {kind}, {length} s, {route}", []).append(said)
(OUT / "sweep.json").write_text(json.dumps(table, indent=1))
for name, said in table.items():
    print(f"{name:34}", sum(s.startswith("right") for s in said), "right", sum(s.startswith("refused") for s in said), "refused", sum(s == "written" for s in said), "written", [s for s in said if s.startswith("wrong")])
