"""Mark, AAC round-trip and detect the six utterances. Usage: measure.py SPEECH_DIR OUT_DIR [--substitute]

--substitute is the negative control: the unmarked file is put where the marked one is expected.
"""

import json
import sys
from pathlib import Path

import numpy as np

import audio
import seal

speech, out = Path(sys.argv[1]), Path(sys.argv[2])
substitute = "--substitute" in sys.argv
out.mkdir(parents=True, exist_ok=True)
generator, detector = seal.load()
results = []
for index in range(6):
    original = audio.read(speech / f"utt{index}.wav", 16000)
    files = {"clean": out / f"utt{index}.clean.wav", "marked": out / f"utt{index}.marked.wav"}
    audio.write(files["clean"], original, 16000)
    audio.write(files["marked"], original if substitute else seal.mark(generator, original), 16000)
    entry = {}
    for kind, path in files.items():
        decoded = audio.aac_round_trip(path, "64k")
        before, after = audio.read(path, 16000), audio.read(decoded, 16000)
        overlap = min(before.size, after.size)
        entry[kind] = {
            "file": path.name,
            "before": seal.detect(detector, before),
            "after": seal.detect(detector, after),
            "codec": audio.codec_name(path.with_suffix(".64k.m4a")),
            "samples_differ": bool(not np.array_equal(before[:overlap], after[:overlap])),
            "length_change_samples": int(after.size - before.size),
        }
    results.append(entry)
(out / "measure.json").write_text(json.dumps(results, indent=1) + "\n")
