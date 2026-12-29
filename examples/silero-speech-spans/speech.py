"""Synthesise the speech clips (Kokoro) and measure where each one starts and ends, by energy alone."""
import json
import sys
from pathlib import Path

import numpy as np
import onnxruntime
from kokoro_onnx import Kokoro

from build import resample

RATE = 16000
PHRASES = [  # varied first and last sounds: fricatives, stops, vowels, nasals
    ("af_heart", "She found the river before sunrise"),
    ("am_michael", "Take the second road on the left"),
    ("bf_emma", "Everything we make begins with a sketch"),
    ("bm_george", "Four people carried it across the field"),
    ("am_michael", "How long does the paint need to dry"),
    ("af_heart", "Put the kettle on and open the windows"),
    ("am_michael", "The morning train was already running late"),
    ("bf_emma", "Nobody knew what the machine was for"),
]
WORDS = ["No", "Yes", "Go", "Stop", "Six", "Cut", "Why"]
WORD_VOICES = ["af_heart", "am_michael"]


def energy_edges(samples, drop_db=40, rate=RATE):
    """(first, last, longest inner pause in s): samples where a 10 ms RMS is within drop_db of the clip's loudest."""
    width, hop = rate // 100, rate // 1000
    power = np.concatenate([[0.0], np.cumsum(np.float64(samples) ** 2)])
    starts = np.arange(0, len(samples) - width, hop)
    level = 10 * np.log10((power[starts + width] - power[starts]) / width + 1e-20)
    loud = np.flatnonzero(level > level.max() - drop_db)
    return int(starts[loud[0]] + width // 2), int(starts[loud[-1]] + width // 2), float(np.diff(loud).max() / 1000)


def main(models, out, seed=1):
    onnxruntime.set_seed(seed)  # Kokoro's graph draws random noise: without this each process reads differently
    out.mkdir(parents=True, exist_ok=True)
    kokoro = Kokoro(str(models / "kokoro-v1.0.onnx"), str(models / "voices-v1.0.bin"))
    jobs = [(f"phrase{i}", voice, text + ".", 1.0) for i, (voice, text) in enumerate(PHRASES)]
    for kind, speed in (("word", 1.0), ("fast", 2.0)):
        jobs += [(f"{kind}{i}", voice, word + ".", speed)
                 for i, (voice, word) in enumerate((v, w) for v in WORD_VOICES for w in WORDS)]
    clips, facts = {}, {}
    for name, voice, text, speed in jobs:
        native, rate = kokoro.create(text, voice=voice, speed=speed, lang="en-gb" if voice[0] == "b" else "en-us", trim=False)
        clip = resample(native, rate, RATE)
        start, end, pause = energy_edges(clip)
        if name.startswith("phrase") and pause >= 0.1:
            sys.exit(f"{name}: inner pause of {pause:.3f} s, not usable as one phrase")
        clips[name] = clip
        facts[name] = {"voice": voice, "text": text, "start": start, "end": end, "inner_pause_s": pause,
                       "edges_at_db": {d: energy_edges(clip, d)[:2] for d in (20, 30, 50)}}
        if name == "phrase0":
            clips["phrase0_24k"] = np.float32(native)
    np.savez(out / "clips.npz", **clips)
    (out / "clips.json").write_text(json.dumps(facts, indent=1))


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), *map(int, sys.argv[3:]))
