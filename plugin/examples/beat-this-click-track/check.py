"""Compare .beats files from the CLI with the constructed truth."""

import json
import sys
from pathlib import Path

import numpy as np

from tracks import TRACKS, truth

WINDOW_S = 0.070


def read_beats(path: Path) -> tuple[np.ndarray, np.ndarray]:
    rows = [line.split("\t") for line in path.read_text().splitlines()]
    times = np.array([float(row[0]) for row in rows])
    numbers = np.array([int(row[1]) for row in rows])
    return times, numbers


def matches(found: np.ndarray, expected: np.ndarray) -> bool:
    return len(found) == len(expected) and bool(np.all(np.abs(found - expected) <= WINDOW_S))


def score(path: Path, bpm: float, beats_per_bar: int, bars: int) -> dict:
    times, numbers = read_beats(path)
    beats, downbeats = truth(bpm, beats_per_bar, bars)
    ones = np.flatnonzero(numbers == 1)
    bar_lengths = np.diff(ones)
    result = {
        "beats_match": matches(times, beats),
        "downbeats_match": matches(times[ones], downbeats),
        "metre_match": len(bar_lengths) > 0 and bool(np.all(bar_lengths == beats_per_bar)),
    }
    nearest = [float(np.min(np.abs(beats - time))) for time in times]
    print(f"{path.name}: {len(times)}/{len(beats)} beats, {len(ones)}/{bars} downbeats, "
          f"worst beat error {max(nearest) * 1000:.1f} ms, bar lengths {sorted(set(bar_lengths.tolist()))}",
          file=sys.stderr)
    return result


if __name__ == "__main__":
    first, second = Path(sys.argv[1]), Path(sys.argv[2])
    checks = {name: score(first / f"click-{name}.beats", *spec) for name, spec in TRACKS.items()}
    checks["rerun_identical"] = all(
        (first / f"click-{name}.beats").read_bytes() == (second / f"click-{name}.beats").read_bytes()
        for name in TRACKS
    )
    wrong_tempo = score(first / "click-a.beats", 100, 4, 12)
    wrong_metre = score(first / "click-b.beats", 90, 4, 9)
    checks["wrong_tempo_rejected"] = not wrong_tempo["beats_match"] and not wrong_tempo["downbeats_match"]
    checks["wrong_metre_rejected"] = not wrong_metre["downbeats_match"] and not wrong_metre["metre_match"]
    # Added after the first run: every real output failed, so show the checker can also pass.
    beats, _ = truth(120, 4, 12)
    perfect = second / "perfect.beats"
    perfect.write_text("".join(f"{time + 0.05}\t{i % 4 + 1}\n" for i, time in enumerate(beats)))
    checks["checker_accepts_truth_plus_50ms"] = all(score(perfect, 120, 4, 12).values())
    print(json.dumps(checks, indent=2))
