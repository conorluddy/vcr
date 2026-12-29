"""Compare CLI results with the constructed truth.

Usage: check.py OUT_DIR > checks.json
Stable facts go to stdout; measured numbers go to OUT_DIR/measures.json.
"""

import json
import sys
from pathlib import Path

TOLERANCE_S = 0.100
REQUIRED = 11

out = Path(sys.argv[1])


def load(name: str) -> list[dict]:
    return json.loads((out / f"{name}.json").read_text())["segments"]


def startErrors(found: list[dict], truth: list[dict], shift: float = 0.0) -> list[float]:
    return [f["start"] - (t["start"] + shift) for f, t in zip(found, truth)]


def within(errors: list[float], limit: float) -> int:
    return sum(abs(e) <= limit for e in errors)


checks, measures = {}, {}
for name in ("joined", "paused"):
    spec = json.loads((out / f"{name}.truth.json").read_text())
    truth, found = spec["words"], load(name)
    errors = startErrors(found, truth)
    starts = [f["start"] for f in found]
    checks[name] = {
        "starts_pass": within(errors, TOLERANCE_S) >= REQUIRED,
        "starts_within_100ms": within(errors, TOLERANCE_S),
        "shape_ok": [f["text"] for f in found] == [t["text"] for t in truth]
        and starts == sorted(starts)
        and all(0 <= f["start"] < f["end"] <= spec["duration"] for f in found),
    }
    measures[name] = {
        "duration_s": spec["duration"],
        "start_error_ms": [round(1000 * e) for e in errors],
        "end_error_ms": [round(1000 * (f["end"] - t["end"])) for f, t in zip(found, truth)],
        "within_50ms": within(errors, 0.050),
    }
    for shift in (0.5, -0.5):
        passes = within(startErrors(found, truth, shift), TOLERANCE_S)
        checks[name][f"shifted_{shift:+}s_rejected"] = passes < REQUIRED


# Added after the first run: not a planned check, does not change any result above.
for name in ("joined", "paused"):
    spec = json.loads((out / f"{name}.truth.json").read_text())
    errors = startErrors(load(f"{name}-segment"), spec["words"])
    checks[f"posthoc_{name}_star_segment_within_100ms"] = within(errors, TOLERANCE_S)
    measures[f"{name}_star_segment_start_error_ms"] = [round(1000 * e) for e in errors]


def maxStartDelta(a: str, b: str) -> float:
    first, second = load(a), load(b)
    assert len(first) == len(second)
    return max(abs(x["start"] - y["start"]) for x, y in zip(first, second))


measures["delta_48k_stereo_s"] = maxStartDelta("paused", "paused48")
measures["delta_rerun_s"] = maxStartDelta("joined", "rerun")
checks["48k_stereo_within_40ms"] = measures["delta_48k_stereo_s"] <= 0.040 + 1e-9
checks["rerun_within_1ms"] = measures["delta_rerun_s"] <= 0.001
(out / "measures.json").write_text(json.dumps(measures, indent=1))
print(json.dumps(checks, indent=1))
