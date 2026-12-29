"""Score predicted masks against the generator's masks with plain numpy."""
import json, sys
from pathlib import Path
import numpy as np

FLOORS = {"clean": (0.90, 0.93), "occlusion": (0.80, 0.90), "distractor": (0.80, 0.90)}  # (every frame, mean)
MAX_ON_DISTRACTOR = 0.10


def iou(prediction, truth):
    union = (prediction | truth).sum(axis=(1, 2))
    return np.where(union, (prediction & truth).sum(axis=(1, 2)) / np.maximum(union, 1), 1.0)


def passes(scores, case):
    every, mean = FLOORS[case]
    return bool(scores.min() >= every and scores.mean() >= mean)


def main(clips, first, second, out):
    checks, observed = {}, {}
    for case in FLOORS:
        truth = np.load(clips / case / "truth.npz")
        masks = np.load(first / f"{case}.npz")["masks"]
        scores = iou(masks, truth["a"])
        checks[f"{case}_iou"] = passes(scores, case) and len(scores) == len(truth["a"])
        observed[case] = {"min": round(float(scores.min()), 4), "min_frame": int(scores.argmin()),
                          "mean": round(float(scores.mean()), 4), "per_frame": [round(float(s), 3) for s in scores]}
        if case == "distractor":
            on_b = (masks & truth["b"] & ~truth["a"]).sum(axis=(1, 2)) / np.maximum(masks.sum(axis=(1, 2)), 1)
            checks["distractor_not_taken"] = bool(on_b.max() <= MAX_ON_DISTRACTOR)
            observed[case]["max_on_distractor"] = round(float(on_b.max()), 4)
            wrong = iou(masks, truth["b"])
            checks["negative_control_other_object_fails"] = not passes(wrong, case)
            observed["control_other_object_mean"] = round(float(wrong.mean()), 4)
        if case == "clean":
            shifted = iou(masks, np.roll(truth["a"], 10, axis=2))
            checks["negative_control_shifted_truth_fails"] = not passes(shifted, case)
            observed["control_shifted_mean"] = round(float(shifted.mean()), 4)
            again = np.load(second / f"{case}.npz")["masks"]
            checks["clean_rerun_masks_identical"] = bool(np.array_equal(masks, again))
    (out / "checks.json").write_text(json.dumps(checks, indent=1, sort_keys=True) + "\n")
    (out / "observed.json").write_text(json.dumps(observed) + "\n")
    for name, ok in checks.items():
        print(("pass " if ok else "KNOWN FAIL ") + name)
    print(json.dumps({k: {x: y for x, y in v.items() if x != "per_frame"} if isinstance(v, dict) else v for k, v in observed.items()}))


if __name__ == "__main__":
    main(*(Path(p) for p in sys.argv[1:5]))
