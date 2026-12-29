"""Compare .beats files with the constructed truth, inside the sounding span."""

import json
import sys
from pathlib import Path

import numpy as np

from patterns import TRACKS, truth

WINDOW_S = 0.070


def matches(found: np.ndarray, expected: np.ndarray) -> bool:
    return len(found) == len(expected) and bool(np.all(np.abs(found - expected) <= WINDOW_S))


def score(path: Path, bpm: float, beats_per_bar: int, bars: int) -> tuple[dict, dict]:
    rows = [line.split("\t") for line in path.read_text().splitlines()]
    times = np.array([float(row[0]) for row in rows])
    numbers = np.array([int(row[1]) for row in rows])
    beats, downbeats = truth(bpm, beats_per_bar, bars)
    inside = (times >= beats[0] - WINDOW_S) & (times <= beats[-1] + WINDOW_S)
    outside = {"before": int(np.sum(times < beats[0] - WINDOW_S)), "after": int(np.sum(times > beats[-1] + WINDOW_S))}
    times, numbers = times[inside], numbers[inside]
    ones = np.flatnonzero(numbers == 1)
    bar_lengths = np.diff(ones)
    checks = {
        "beats_match": matches(times, beats),
        "downbeats_match": matches(times[ones], downbeats),
        "metre_match": len(bar_lengths) > 0 and bool(np.all(bar_lengths == beats_per_bar)),
    }
    errors_ms = [float(np.min(np.abs(beats - time))) * 1000 for time in times]
    print(f"{path.name}: {len(times)}/{len(beats)} beats, {len(ones)}/{bars} downbeats, worst beat error "
          f"{max(errors_ms):.1f} ms, outside span {outside}", file=sys.stderr)
    return checks, outside


if __name__ == "__main__":
    first, second, outside_path = map(Path, sys.argv[1:4])
    checks, outside, wrong_tempo = {}, {}, []
    for name, (bpm, beats_per_bar, bars, *_) in TRACKS.items():
        path = first / f"pattern-{name}.beats"
        checks[name], outside[name] = score(path, bpm, beats_per_bar, bars)
        wrong_tempo.append(score(path, bpm * 1.1, beats_per_bar, bars)[0])
    checks["rerun_identical"] = all(
        (first / f"pattern-{name}.beats").read_bytes() == (second / f"pattern-{name}.beats").read_bytes()
        for name in TRACKS
    )
    checks["wrong_tempo_rejected"] = all(not w["beats_match"] and not w["downbeats_match"] for w in wrong_tempo)
    wrong_metre = [score(first / "pattern-a.beats", 100, 3, 21)[0], score(first / "pattern-b.beats", 140, 4, 15)[0]]
    checks["wrong_metre_rejected"] = all(not w["downbeats_match"] and not w["metre_match"] for w in wrong_metre)
    perfect = second / "perfect.beats"
    beats, _ = truth(100, 4, 16)
    perfect.write_text("".join(f"{time + 0.05}\t{i % 4 + 1}\n" for i, time in enumerate(beats)))
    checks["positive_control_accepted"] = all(score(perfect, 100, 4, 16)[0].values())
    outside_path.write_text(json.dumps(outside, indent=2) + "\n")
    print(json.dumps(checks, indent=2))
