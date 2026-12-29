"""Inputs AudioSeal might take and get wrong. Observations, not pass/fail. Usage: probes.py SPEECH_DIR OUT_DIR"""

import json
import sys
from pathlib import Path

import numpy as np
import torch

import audio
import seal

speech, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
generator, detector = seal.load()
INDICES = range(6)
originals = [audio.read(speech / f"utt{i}.wav", 16000) for i in INDICES]
marked = [seal.mark(generator, x) for x in originals]
for i in INDICES:
    audio.write(out / f"m{i}.wav", marked[i], 16000)
    audio.write(out / f"c{i}.wav", originals[i], 16000)
numbers, facts = {}, {}


def record(name: str, detections: list[dict]) -> None:
    fractions = [d["fraction"] for d in detections]
    numbers[name] = {
        "fraction_min": min(fractions),
        "fraction_max": max(fractions),
        "detected": sum(f > 0.5 for f in fractions),
        "message_exact": sum(d["message"] == seal.MESSAGE for d in detections),
        "of": len(detections),
    }


def transformed(name: str, filters: str | None = None, rate_hz: int = 16000, prefix: str = "m") -> None:
    """Filter with ffmpeg, hand the detector samples at rate_hz (16000 is correct)."""
    record(name, [seal.detect(detector, audio.read(out / f"{prefix}{i}.wav", rate_hz, filters)) for i in INDICES])


record("aac_24k", [seal.detect(detector, audio.read(audio.aac_round_trip(out / f"m{i}.wav", "24k"), 16000)) for i in INDICES])
transformed("via_8k", "aresample=8000")
transformed("via_48k_resampled_back", "aresample=48000")
for rate_hz in (8000, 44100, 48000):
    transformed(f"detector_fed_{rate_hz}_unresampled", rate_hz=rate_hz)
transformed("tempo_plus_5pct", "atempo=1.05")
transformed("tempo_minus_5pct", "atempo=0.95")
transformed("pitch_plus_3pct", "asetrate=16480,aresample=16000")
transformed("pitch_minus_3pct", "asetrate=15520,aresample=16000")
transformed("pitch_plus_1pct", "asetrate=16160,aresample=16000")
for gain_db in (-6, -12, -20, 6):
    transformed(f"volume_{gain_db}db", f"volume={gain_db}dB")

# Marking at a rate other than 16 kHz: generator and detector both take the samples as they are.
for rate_hz, label in ((24000, "24k"), (48000, "48k")):
    native = [audio.read(speech / f"utt{i}.24k.wav", rate_hz) for i in INDICES]
    stamped = [seal.mark(generator, x) for x in native]
    record(f"marked_and_read_at_{label}", [seal.detect(detector, x) for x in stamped])
    record(f"unmarked_read_at_{label}", [seal.detect(detector, x) for x in native])
    for i in INDICES:
        audio.write(out / f"{label}-{i}.wav", stamped[i], rate_hz)
    record(f"marked_at_{label}_read_at_16k", [seal.detect(detector, audio.read(out / f"{label}-{i}.wav", 16000)) for i in INDICES])

# A 24 kHz mark heard through AAC at its own rate, and after a resample to 48 kHz.
record("marked_24k_aac_read_at_24k", [seal.detect(detector, audio.read(audio.aac_round_trip(out / f"24k-{i}.wav", "64k"), 24000)) for i in INDICES])
record("marked_24k_read_at_48k", [seal.detect(detector, audio.read(out / f"24k-{i}.wav", 48000)) for i in INDICES])
# Mark computed at 16 kHz, upsampled alone and added to the 48 kHz original: keeps the full band.
for i in INDICES:
    native = audio.read(speech / f"utt{i}.24k.wav", 48000)
    audio.write(out / f"w{i}.wav", marked[i] - originals[i], 16000)
    watermark = audio.read(out / f"w{i}.wav", 48000)
    count = min(native.size, watermark.size)
    audio.write(out / f"add-{i}.wav", native[:count] + watermark[:count], 48000)
record("mark_upsampled_onto_48k_aac_read_at_16k", [seal.detect(detector, audio.read(audio.aac_round_trip(out / f"add-{i}.wav", "64k"), 16000)) for i in INDICES])

# Degenerate and out-of-domain inputs.
record("silence_unmarked", [seal.detect(detector, np.zeros(48000, "f4"))])
record("silence_marked", [seal.detect(detector, seal.mark(generator, np.zeros(48000, "f4")))])
time_s = np.arange(48000) / 16000
chord = sum(np.sin(2 * np.pi * f * time_s) for f in (220.0, 277.18, 329.63)).astype("f4") * 0.1
record("chord_unmarked", [seal.detect(detector, chord)])
record("chord_marked", [seal.detect(detector, seal.mark(generator, chord))])
for length_s in (0.5, 0.1):
    count = int(16000 * length_s)
    clips = [x[8000 : 8000 + count] for x in originals]
    record(f"clip_{int(length_s * 1000)}ms_marked_alone", [seal.detect(detector, seal.mark(generator, x)) for x in clips])

# Localisation: marked utterance 0 followed by unmarked utterance 1.
joined = np.concatenate([marked[0], originals[1]])
with torch.no_grad():
    scores = detector(torch.from_numpy(joined)[None, None])[0][0, 1].numpy()
inside, outside = scores[: marked[0].size], scores[marked[0].size :]
whole = seal.detect(detector, joined)
numbers["splice"] = {
    "whole_fraction": whole["fraction"],
    "marked_share_of_length": round(marked[0].size / joined.size, 4),
    "flagged_inside_marked": round(float((inside > 0.5).mean()), 4),
    "flagged_inside_unmarked": round(float((outside > 0.5).mean()), 4),
}
quarter = np.concatenate([marked[0], *originals[1:4]])
numbers["one_marked_of_four"] = seal.detect(detector, quarter)


def shape_error(wave: torch.Tensor) -> str:
    try:
        with torch.no_grad():
            result = generator.get_watermark(wave)
        return f"accepted, output {list(result.shape)}"
    except Exception as error:  # the observation is whether and how it refuses
        return f"raised {type(error).__name__}"


numbers["stereo_input"] = shape_error(torch.from_numpy(np.stack([originals[0]] * 2))[None])
numbers["two_dim_input"] = shape_error(torch.from_numpy(originals[0])[None])
# Unmarked speech at the wrong sample scale (int16 range instead of -1..1, or merely too hot).
for factor in (4, 10, 32768):
    record(f"unmarked_scaled_x{factor}", [seal.detect(detector, x * factor) for x in originals])

# No message given: the generator draws one at random and keeps it for its lifetime.
first = seal.detect(detector, seal.mark(generator, originals[0], None))["message"]
second = seal.detect(detector, seal.mark(generator, originals[1], None))["message"]
drawn = "".join(str(int(b)) for b in generator.message[0])
numbers["default_message"] = {"drawn": drawn, "read_first": first, "read_second": second}

for name, value in numbers.items():
    if isinstance(value, dict) and "detected" in value:
        facts[f"{name}: all detected"] = value["detected"] == value["of"]
        if any(key in name for key in ("unresampled", "pitch", "read_at_16k", "unmarked", "scaled")):
            facts[f"{name}: none detected"] = value["detected"] == 0
facts["splice: flags over 90% of marked part and under 10% of unmarked"] = bool(
    numbers["splice"]["flagged_inside_marked"] > 0.9 and numbers["splice"]["flagged_inside_unmarked"] < 0.1
)
facts["one marked of four: whole file over 0.5"] = numbers["one_marked_of_four"]["fraction"] > 0.5
facts["stereo input"] = numbers["stereo_input"]
facts["two dimensional input"] = numbers["two_dim_input"]
facts["default message: repeats within one process"] = first == second == drawn
(out / "numbers.json").write_text(json.dumps(numbers, indent=1) + "\n")
(out / "probes.json").write_text(json.dumps(facts, indent=2) + "\n")
for name, value in numbers.items():
    print(name, json.dumps(value))
