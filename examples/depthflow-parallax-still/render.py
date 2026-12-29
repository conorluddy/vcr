"""Renders jobs with DepthFlow: render.py <jobs.json> <output folder>. Each job: name, image, depth, fps, frames and settings."""
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
from attrs import define, field
from depthflow.scene import DepthScene

PERIOD = 2.0  # seconds for one turn


@define
class Loop(DepthScene):
    amplitude: float = 0.5
    frames: list = field(factory=list)

    def update(self):
        turn = math.tau * self.time / PERIOD
        self.state.offset = (self.amplitude * math.cos(turn), self.amplitude * math.sin(turn))

    def next(self, dt=0.0):
        super().next(dt)
        self.frames.append(self.screenshot().copy())  # what goes to FFmpeg, before encoding


for job in json.loads(Path(sys.argv[1]).read_text()):
    out = Path(sys.argv[2]) / job["name"]
    report = {"error": None}
    try:
        scene = Loop(backend="headless", amplitude=job.get("amplitude", 0.5))
        for key, value in job["state"].items():
            setattr(scene.state, key, value)
        depth = job["depth"]
        if job.get("as_float"):  # the way round for 16-bit maps
            from PIL import Image
            depth = np.asarray(Image.open(depth)).astype(np.float32) / 65535
        scene.input(image=job["image"], depth=depth)
        started = time.monotonic()
        scene.main(output=f"{out}.mp4", width=640, height=360, fps=job["fps"], time=job["frames"] / job["fps"])
        report["ms_per_frame"] = 1000 * (time.monotonic() - started) / job["frames"]
        np.save(f"{out}.npy", np.stack(scene.frames))
    except Exception as error:
        report["error"] = f"{type(error).__name__}: {error}"
    Path(f"{out}.json").write_text(json.dumps(report))
