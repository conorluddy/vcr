"""Run every check of the README's plan, write output/facts.json and output/measurements.json, and draw the sheet."""
import copy
import hashlib
import itertools
import json
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import jsonschema  # noqa: E402
import numpy as np  # noqa: E402

import measure as M  # noqa: E402
import place as P  # noqa: E402
import sheet  # noqa: E402

OUT = HERE / "output"
PACK = OUT / "pack"


def inventory(data, sounds):
    files = sorted(str(p.relative_to(PACK)) for p in (PACK / "sounds").rglob("*") if p.is_file())
    lines = {i: (float(a), float(b)) for i, a, b in re.findall(r"^- `([a-z0-9-]+)` ([\d.]+) s, sync ([\d.]+) s", (PACK / "catalogue.md").read_text(), re.M)}
    return {
        "records and files match": files == sorted(s["file"] for s in sounds),
        "ids are unique": len({s["id"] for s in sounds}) == len(sounds),
        "category counts": all(c["count"] == sum(s["category"] == c["id"] for s in sounds) for c in data["categories"]),
        "sha256": all(hashlib.sha256((PACK / s["file"]).read_bytes()).hexdigest() == s["sha256"] for s in sounds),
        "catalogue.md": all(s["id"] in lines and abs(lines[s["id"]][0] - s["duration"]) < 0.0051 and lines[s["id"]][1] == s["sync"]["at"] for s in sounds),
    }


def closest_pair(sounds):
    """Highest correlation between two sounds aligned on their sync points, from 0.25 s before to 0.75 s after."""
    before, n = M.RATE // 4, M.RATE
    rows = np.zeros((len(sounds), n), np.float32)
    for row, s in zip(rows, sounds):
        x = M.read(PACK / s["file"])[0].mean(axis=0)
        at = round(s["sync"]["at"] * M.RATE)
        part = x[max(0, at - before) : at - before + n]
        lead = max(0, before - at)
        row[lead : lead + len(part[: n - lead])] = part[: n - lead]
        row /= np.linalg.norm(row)
    c = np.abs(rows @ rows.T) - np.eye(len(sounds))
    i, j = np.unravel_index(np.argmax(c), c.shape)
    return float(c[i, j]), sorted([sounds[i]["id"], sounds[j]["id"]])


def louder_when_softer(data, sounds, by_id):
    """Pairs of siblings that differ only in intensity, where the softer one does not measure quieter."""
    order = {c["id"]: c["dimensions"].get("intensity", []) for c in data["categories"]}
    pairs, bad = 0, []
    for a, b in itertools.permutations(sounds, 2):
        va, vb = a["variant"], b["variant"]
        if a["category"] == b["category"] and "intensity" in va and "intensity" in vb and {**va, "intensity": 0} == {**vb, "intensity": 0}:
            if order[a["category"]].index(va["intensity"]) < order[a["category"]].index(vb["intensity"]):
                pairs += 1
                if by_id[a["id"]]["lufs150"] >= by_id[b["id"]]["lufs150"]:
                    bad.append([a["id"], b["id"]])
    return pairs, bad


def wrong_files(s):
    """Damaged copies of one stereo sound, and the per-file checks that reject each."""
    source, folder = PACK / s["file"], OUT / "wrong"
    folder.mkdir()
    x = M.read(source)[0]
    M.write(folder / "gain up 3 dB.wav", x * 10 ** (3 / 20))
    M.write(folder / "dc offset 0.01.wav", x + 0.01)
    M.write(folder / "tail cut at the loudest moment.wav", x[:, : round(s["sync"]["at"] * M.RATE)])
    M.write(folder / "right channel inverted.wav", x * np.array([[1], [-1]]))
    P.ff("-i", source, "-ar", 44100, "-c:a", "pcm_s24le", folder / "44,100 Hz.wav")
    P.ff("-i", source, "-c:a", "pcm_s16le", folder / "16-bit.wav")
    (folder / "another sound.wav").write_bytes((PACK / "sounds/whooshes/whoosh-slow-hard.wav").read_bytes())
    M.write(folder / "untouched.wav", x)
    return {p.stem: M.failures(s, M.measure((s, p))) for p in sorted(folder.iterdir())}


def schema_accepts(validator, data, change):
    broken = copy.deepcopy(data)
    change(broken["sounds"][0])
    return validator.is_valid(broken)


def main():
    data = json.loads((PACK / "sounds.json").read_text())
    sounds = data["sounds"]
    with ProcessPoolExecutor(3) as pool:
        rows = list(pool.map(M.measure, [(s, PACK / s["file"]) for s in sounds], chunksize=8))
    by_id = {m["id"]: m for m in rows}
    failing = {}
    for s, m in zip(sounds, rows):
        for name in M.failures(s, m):
            group = {"impact": "sync-impact", "whoosh": "sync-whoosh"}.get(m["kind"], "sync-other") if name == "sync" else name
            failing.setdefault(group, []).append(s["id"])
    schema = json.loads((PACK / "sounds.schema.json").read_text())
    jsonschema.Draft202012Validator.check_schema(schema)
    validator = jsonschema.Draft202012Validator(schema)
    stock = inventory(data, sounds)
    closest, pair = closest_pair(sounds)
    pairs, reversed_pairs = louder_when_softer(data, sounds, by_id)

    chosen = [P.choose(sounds, **query) for _, _, query, _, _ in P.CUES]
    picks = [c[0] for c in chosen]
    beats = [frame / P.FPS for _, frame, _, _, _ in P.CUES]
    rates = [rate for *_, rate, _ in P.CUES]
    good = [(s, beat - s["sync"]["at"] / rate, rate) for s, beat, rate in zip(picks, beats, rates)]
    naive = [(s, beat, rate) for s, beat, rate in zip(picks, beats, rates)]
    result = {}
    for name, items in (("sync points on the beats", good), ("file starts on the beats", naive)):
        wav = OUT / f"{name.split()[0]}.wav"
        P.mix(items, PACK, wav)
        result[name] = {"numpy": P.errors(P.energy(wav), M.RATE, items, beats), "ffmpeg": P.errors(P.energy_ffmpeg(wav), 1000, items, beats)}
    flashes = P.movie(OUT / "sync.wav", beats, OUT / "sync.mp4")
    result["movie"] = {"mp4, against its flashes": P.errors(P.energy(OUT / "sync.mp4"), M.RATE, good, flashes)}
    landed = {f"{a}, {b}": P.on_beat(e, good) for a, group in result.items() for b, e in group.items()}

    level = M.ffmpeg_levels(OUT / "sync.wav")[1]
    P.mix(good, PACK, OUT / "default-amix.wav", options="duration=longest")
    ours, default = P.energy(OUT / "sync.wav"), P.energy(OUT / "default-amix.wav")
    span = M.RATE // 100  # the 10 ms after each beat
    default_amix = [float(10 * np.log10(default[i : i + span].sum() / ours[i : i + span].sum())) for i in (round(b * M.RATE) for b in beats)]
    peaks = [max((s for s in sounds if s["category"] == c), key=lambda s: by_id[s["id"]]["tp"]) for c in ("impacts", "cinematic-hits", "booms-and-bass")]
    P.mix([(s, 1 - s["sync"]["at"], 1) for s in peaks], PACK, OUT / "stack.wav", seconds=6)
    stack = M.ffmpeg_levels(OUT / "stack.wav")[1]

    wrong = wrong_files(next(s for s in sounds if s["id"] == "whoosh-slow-medium"))
    main_kinds = [m for m in rows if m["kind"] in ("impact", "whoosh")]
    moved = sum("sync" in M.failures(s, m, "sync error, moved") for s, m in zip(sounds, rows) if m in main_kinds)
    accepts = {
        "a missing sync": schema_accepts(validator, data, lambda s: s.pop("sync")),
        "an unknown meets": schema_accepts(validator, data, lambda s: s["sync"].update(meets="impact")),
        "a misspelt fits_second": schema_accepts(validator, data, lambda s: s.update(fits_second=s.pop("fits_seconds"))),
        "a sync point after the end of the file": schema_accepts(validator, data, lambda s: s["sync"].update(at=99)),
        "a true peak of +6": schema_accepts(validator, data, lambda s: s["level"].update(true_peak_dbtp=6)),
    }
    naive_ok = landed["file starts on the beats, numpy"]
    early = [s["id"] for s, m in zip(sounds, rows) if s["sync"]["meets"] == "instant" and m["half level"] - 1000 * s["sync"]["at"] < -M.FRAME / 2]
    per_file = ("format", "length", "loudness", "true-peak", "sync-impact", "sync-whoosh", "sync-other", "dc", "edges", "mono-fold", "mono-centred")
    checks = {
        "inventory": all(stock.values()),
        "schema": validator.is_valid(data),
        **{name: name not in failing for name in per_file},
        "meter-agrees": max(abs(m["m400"] - m["m400 ffmpeg"]) for m in rows) <= 0.2,
        "duplicates": len({s["sha256"] for s in sounds}) == len(sounds) and closest <= 0.99,
        "intensity": not reversed_pairs,
        "choose": all(len(c) == 1 and c[0]["id"] in cue[-1] for c, cue in zip(chosen, P.CUES)),
        "placement": all(landed["sync points on the beats, numpy"] + landed["sync points on the beats, ffmpeg"]),
        "movie": len(flashes) == len(beats) and all(landed["movie, mp4, against its flashes"]),
        "mix-level": level <= -1,
        "wrong-input": moved == len(main_kinds) and sum(naive_ok) < sum(landed["sync points on the beats, numpy"])
        and not any(naive_ok[i] for i, s in enumerate(picks) if s["sync"]["meets"] in ("arrival", "move-peak"))
        and wrong.pop("untouched") == [] and all(wrong.values()) and not (accepts["a missing sync"] or accepts["an unknown meets"]),
    }
    facts = {
        "pack": data["version"],
        "sounds": len(sounds),
        "sounds of each kind": {k: sum(m["kind"] == k for m in rows) for k in M.LIMIT},
        "failing a per-file check": failing,
        "intensity pairs compared": pairs,
        "miss by over half a frame when placed by file start": sum(m["file start error"] is None or abs(m["file start error"]) > M.FRAME / 2 for m in rows),
        "instant sounds at half level over half a frame before their sync point": early,
        "beat sheet": [{"moment": cue[0], "frame": cue[1], "chosen": [s["id"] for s in c]} for cue, c in zip(P.CUES, chosen)],
        "on the beat": landed,
        "schema accepts": accepts,
        "wrong file rejected by": wrong,
        "main sync points moved by 100 ms and rejected": f"{moved} of {len(main_kinds)}",
        "checks": checks,
    }
    (OUT / "facts.json").write_text(json.dumps(facts, indent=1, default=bool) + "\n")
    worst = lambda f: max(rows, key=f)["id"]  # noqa: E731
    spread = {k: [min(m[k] for m in rows), max(m[k] for m in rows)] for k in ("seconds", "lufs150", "tp", "dc", "first", "last", "tail", "fold", "balance")}
    spread["loudness error"] = max(abs(m["lufs150"] - s["level"]["lufs"]) for s, m in zip(sounds, rows))
    spread["true peak error"] = max(abs(m["tp"] - s["level"]["true_peak_dbtp"]) for s, m in zip(sounds, rows))
    more = {
        "errors ms": result, "flashes": flashes, "mix true peak": level, "default amix change dB at each beat": default_amix, "stack": [[s["id"] for s in peaks], stack],
        "closest pair": [closest, pair], "spread": spread, "highest true peak": worst(lambda m: m["tp"]), "inventory": stock, "meter difference": max(abs(m["m400"] - m["m400 ffmpeg"]) for m in rows),
        "intensity reversed": reversed_pairs, "sounds": rows,
    }
    (OUT / "measurements.json").write_text(json.dumps(more, indent=1) + "\n")
    names = ["impact-medium-hard", "cinematic-slam-massive", "impact-deep-soft", "whoosh-slow-hard", "riser-4s-strong", "writing-pen-tick", "notification-message-in-soft", "sting-warm-short"]
    lookup = {s["id"]: s for s in sounds}
    sheet.draw(OUT / "contact.png", [(lookup[n], by_id[n], M.read(PACK / lookup[n]["file"])[0]) for n in names],
               [(t, P.energy(OUT / f), [(s["id"], b) for s, b in zip(picks, beats)]) for t, f in (("file starts on the beats", "file.wav"), ("sync points on the beats", "sync.wav"))])
    for name, ok in checks.items():
        print(f"{'ok' if ok else 'KNOWN FAIL'}: {name}")


if __name__ == "__main__":
    main()
