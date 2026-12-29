"""Score the spans against the known positions, and an energy gate beside them."""
import json
import sys
import time
from pathlib import Path

import numpy as np

from torch_free import WINDOW, spans as gate_spans

RATE = 16000
START_MS, END_MS = (-100, 83), (-83, 200)  # limits from README, set before the first run
MAIN = ["silence", "room", "pink20", "pink10", "music20", "music10"]


def score(found, truth, rate=RATE):
    """Errors in ms for true spans found once; positive is late."""
    if isinstance(found, str):
        return {"ok": False, "error": found}
    hits = [[i for i, f in enumerate(found) if f[0] < t[1] and f[1] > t[0]] for t in truth]
    uses = [sum(i in h for h in hits) for i in range(len(found))]
    once = [h[0] if len(h) == 1 and uses[h[0]] == 1 else None for h in hits]
    starts = [(found[i][0] - t[0]) * 1000 / rate for i, t in zip(once, truth) if i is not None]
    ends = [(found[i][1] - t[1]) * 1000 / rate for i, t in zip(once, truth) if i is not None]
    late = [s for s in starts if not START_MS[0] <= s <= START_MS[1]] + [e for e in ends if not END_MS[0] <= e <= END_MS[1]]
    summary = {"true": len(truth), "found_once": len(starts), "missed": sum(not h for h in hits),
               "split": sum(len(h) > 1 for h in hits), "merged": sum(u > 1 for u in uses), "extra": uses.count(0),
               "outside_limits": len(late)}
    if starts:
        summary |= {"start_ms": [round(f(starts), 1) for f in (min, np.median, max)],
                    "end_ms": [round(f(ends), 1) for f in (min, np.median, max)]}
    summary["ok"] = summary["found_once"] == len(truth) and not summary["extra"] and not late
    return summary


def gate_levels(audio):
    count = -(-len(audio) // WINDOW)
    padded = np.zeros(count * WINDOW)
    padded[:len(audio)] = audio
    return 10 * np.log10(np.mean(padded.reshape(count, WINDOW) ** 2, axis=1) + 1e-20)


def gate(audio, threshold_db):
    return gate_spans(gate_levels(audio), len(audio), on=threshold_db, off=threshold_db - 3)


def best_gate(audio, truth):
    """The best result any fixed threshold gives, chosen by looking at the answer."""
    def rank(threshold):
        s = score(gate(audio, threshold), truth)
        return (s["ok"], s["found_once"] - s["extra"], -s["outside_limits"])
    threshold = max(np.arange(-90, -10, 1.0), key=rank)
    return float(threshold), score(gate(audio, threshold), truth)


def main(out):
    got = json.loads((out / "spans.json").read_text())
    truth = json.loads((out / "truth.json").read_text())
    free = json.loads((out / "torch_free.json").read_text())
    second = json.loads((out / "second.json").read_text())
    audio = np.load(out / "audio.npz")
    truth8 = {n: [[a / 2, b / 2] for a, b in truth[n]] for n in MAIN}
    jit = got["jit"]

    scored = {n: score(jit[n], truth[n]) for n in jit if n in truth}
    scored8 = {n: score(got["jit_8k"][n], truth8[n], 8000) for n in MAIN}
    pauses = {ms: sum(scored[f"pause{ms}_{p}"]["found_once"] == 2 and not scored[f"pause{ms}_{p}"]["extra"] for p in range(4))
              for ms in (100, 150, 200, 250, 300, 400, 500)}
    exact = np.array(jit["room"]) / RATE
    shifted = {f"{d:+d} ms": score(jit["room"], [[a + d * 16, b + d * 16] for a, b in truth["room"]]) for d in (-200, 200)}
    clip = json.loads((out / "clips.json").read_text())["phrase0"]
    wrong_rate = score(got["awkward"]["24 kHz declared 16 kHz"], [[clip["start"], clip["end"]]])

    checks = {
        "clean": all(scored[n]["ok"] for n in ("silence", "room")),
        "noise": all(scored[n]["ok"] for n in ("pink20", "pink10")),
        "music": all(scored[n]["ok"] for n in ("music20", "music10")),
        "rejects": not any(jit[n] for n in ("only_silence", "only_white", "only_pink", "only_music")),
        "pauses": all(pauses[ms] == 4 for ms in (300, 400, 500)),
        "short_words": scored["word"]["found_once"] == 14,
        "models_agree": all(jit[n] == got["onnx"][n] == got["sequence"][n] for n in MAIN),
        "rate_8k": all(s["ok"] for s in scored8.values()),
        "repeat": got["repeat"]["spans_again"] == jit["room"] == second["spans"]
        and len({*got["repeat"]["digests"], second["digest"]}) == 1,
        "seconds": bool(np.abs(np.array(got["seconds"]["ms"]) - exact).max() <= 0.001),
        "torch_free": free["spans"] == {n: jit[n] for n in MAIN} and not free["torch_present"],
        "controls_fail": not any(s["ok"] for s in shifted.values()) and not wrong_rate["ok"],
    }
    fixed = {n: score(gate(audio[n], -40), truth[n]) for n in MAIN + ["pink0", "music0"]}
    best = {n: best_gate(audio[n], truth[n]) for n in MAIN + ["pink0", "music0"]}
    minute = np.tile(audio["room"], 4)[:60 * RATE]
    began = time.perf_counter()
    gate(minute, -40)
    measured = {
        "versions": got["versions"], "cuda": got["cuda"], "scores": scored, "scores_8k": scored8, "pauses_split_of_4": pauses,
        "spans_where_no_speech": {n: jit[n] for n in jit if n.startswith("only_")},
        "models": {"largest_probability_gap": got["prob_gap"],
                   "largest_span_gap_samples": {k: max((int(np.abs(np.array(jit[n]) - np.array(got[k][n])).max())
                                                        if len(jit[n]) == len(got[k][n]) else -1) for n in MAIN)
                                                for k in ("onnx", "sequence")}},
        "rounding_default_ms": float(np.abs(np.array(got["seconds"]["default"]) - exact).max() * 1000),
        "settings": {k: score(v, truth[k.split()[0]]) if k.split()[0] in truth else {"spans": len(v)}
                     for k, v in got["settings"].items()},
        "against_louder_edges": {f"{n}, edges {d} dB": score(jit[n], truth[f"edges_{d}"]) for n in MAIN for d in (20, 30, 50)},
        "end_held_100_ms": {f"{n}{tag}": score([[a, b + 0.1 * rate] for a, b in s], t, rate) for tag, rate, table, true in
                            (("", RATE, jit, truth), (" 8k", 8000, got["jit_8k"], truth8))
                            for n, s, t in ((n, table[n], true[n]) for n in table if n in true and n.startswith(("silence", "room", "pink", "music")))},
        "silence_300_end_held_100_ms": {n: score([[a, b + 1600] for a, b in s], truth[n]) for n, s in got["silence_300"].items()},
        "awkward": {k: v if isinstance(v, str) else {"spans": len(v), "seconds": [[round(a / RATE, 2), round(b / RATE, 2)] for a, b in v[:9]]}
                    for k, v in got["awkward"].items()},
        "stale_state": got["stale_state"], "jfk": {k: [[round(a / RATE, 2), round(b / RATE, 2)] for a, b in v] for k, v in got.get("jfk", {}).items()},
        "controls": {"moved truth": shifted, "24 kHz as 16 kHz": wrong_rate},
        "gate_fixed_-40": fixed, "gate_best": best,
        "speed_x_realtime": got["speed"] | {"torch-free ONNX": free["speed"], "energy gate": 60 / (time.perf_counter() - began)},
        "import_s": got["import_s"],
    }
    (out / "measured.json").write_text(json.dumps(measured, indent=1))
    (out / "checks.json").write_text(json.dumps(checks, indent=1) + "\n")
    print(json.dumps(checks, indent=1))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
