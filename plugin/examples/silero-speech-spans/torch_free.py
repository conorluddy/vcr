"""The packaged ONNX model with onnxruntime and numpy only: no PyTorch, no silero_vad import."""
import importlib.util
import json
import sys
import time
from pathlib import Path

import numpy as np
import onnxruntime

RATE, WINDOW, CONTEXT = 16000, 512, 64


def open_model():
    # find_spec locates the installed package without importing it, which would import torch
    package = Path(importlib.util.find_spec("silero_vad").submodule_search_locations[0])
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = options.inter_op_num_threads = 1
    return onnxruntime.InferenceSession(str(package / "data/silero_vad.onnx"), options, providers=["CPUExecutionProvider"])


def speech_probabilities(audio, model):
    """One probability per 512 samples of 16 kHz mono float32. Each window is fed with the 64 samples before it."""
    count = -(-len(audio) // WINDOW)
    padded = np.zeros(CONTEXT + count * WINDOW, np.float32)
    padded[CONTEXT:CONTEXT + len(audio)] = audio
    state, out = np.zeros((2, 1, 128), np.float32), []
    for i in range(count):
        chunk = padded[None, i * WINDOW:(i + 1) * WINDOW + CONTEXT]
        p, state = model.run(None, {"input": chunk, "state": state, "sr": np.array(RATE, np.int64)})
        out.append(float(p[0, 0]))
    return out


def spans(values, length, on=0.5, off=0.35, min_speech_ms=250, min_silence_ms=100, pad_ms=30):
    """Hysteresis over per-window values, with the package's default durations. Returns [start, end) in samples."""
    ms = RATE // 1000
    found, start, quiet = [], None, None
    for i, value in enumerate(values):
        at = i * WINDOW
        if value >= on:
            quiet = None
            start = at if start is None else start
        elif value < off and start is not None:
            quiet = at if quiet is None else quiet
            if at - quiet >= min_silence_ms * ms:
                found.append([start, quiet])
                start = quiet = None
    if start is not None:
        found.append([start, length])
    found = [s for s in found if s[1] - s[0] > min_speech_ms * ms]
    return [[max(0, a - pad_ms * ms), min(length, b + pad_ms * ms)] for a, b in found]


def main(out):
    audio, model = np.load(out / "audio.npz"), open_model()
    result = {n: spans(speech_probabilities(audio[n], model), len(audio[n]))
              for n in ("silence", "room", "pink20", "pink10", "music20", "music10")}
    minute = np.tile(audio["room"], 4)[:60 * RATE]
    began = time.perf_counter()
    speech_probabilities(minute, model)
    speed = 60 / (time.perf_counter() - began)
    (out / "torch_free.json").write_text(json.dumps(
        {"spans": result, "speed": speed, "torch_present": importlib.util.find_spec("torch") is not None}))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
