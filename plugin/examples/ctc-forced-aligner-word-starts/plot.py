"""Draw paused.wav with true and predicted word starts. Usage: plot.py RUN_DIR"""

import json
import subprocess
import sys
from pathlib import Path

run = Path(sys.argv[1])
truth = json.loads((run / "paused.truth.json").read_text())
WIDTH = 1600


def marks(starts: list[float], colour: str, top: int, height: int) -> str:
    return "".join(
        f",drawbox=x={round(s / truth['duration'] * WIDTH)}:y={top}:w=3:h={height}:color={colour}:t=fill"
        for s in starts
    )


predicted = {
    name: [s["start"] for s in json.loads((run / f"{name}.json").read_text())["segments"]]
    for name in ("paused", "paused-segment")
}
graph = (
    f"color=black:s={WIDTH}x300:d=1[bg];[0:a]showwavespic=s={WIDTH}x300:colors=white[wave];"
    "[bg][wave]overlay=format=auto"
    + marks([w["start"] for w in truth["words"]], "green", 0, 300)
    + marks(predicted["paused"], "red", 0, 80)
    + marks(predicted["paused-segment"], "yellow", 220, 80)
)
subprocess.run(
    ["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", str(run / "paused.wav"),
     "-filter_complex", graph, "-frames:v", "1", str(run / "paused.png")],
    check=True,
)
