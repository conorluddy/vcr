"""Contact sheet: predicted outline (cyan) and truth outline (white) on first, middle, worst-hidden and last frames."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image


def edge(mask):
    inner = mask & np.roll(mask, 1, 0) & np.roll(mask, -1, 0) & np.roll(mask, 1, 1) & np.roll(mask, -1, 1)
    return mask & ~inner


def main(clips, predictions, out):
    rows = []
    for case in ("clean", "occlusion", "distractor", "leave"):
        truth = np.load(clips / case / "truth.npz")["a"]
        masks = np.load(predictions / f"{case}.npz")["masks"]
        hidden = {"clean": 9, "occlusion": 11, "distractor": 11, "leave": 11}[case]
        row = []
        for t in (0, hidden, 16, len(truth) - 1):
            image = np.array(Image.open(clips / case / "frames" / f"{t:05d}.jpg").convert("RGB"))
            image[edge(truth[t])] = (255, 255, 255)
            image[edge(masks[t])] = (0, 255, 255)
            row.append(image)
        rows.append(np.concatenate(row, axis=1))
    Image.fromarray(np.concatenate(rows, axis=0)).save(out)


if __name__ == "__main__":
    main(*(Path(p) for p in sys.argv[1:4]))
