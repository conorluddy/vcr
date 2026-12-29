"""Read a generated programme with espeak-ng and note the first and last audible sample of every line."""
import ctypes
import json
import random
import sys
from pathlib import Path

import espeakng_loader
import numpy as np

RATE = 16000
VOICES = ["en-us", "en-gb-x-rp", "en-gb-scotland"]
SUBJECTS = "The baker|My sister|An old captain|The night nurse|Our neighbour|The young clerk|A patient teacher|The harbour pilot|Nobody|Everyone here".split("|")
VERBS = "found|carried|forgot|painted|repaired|borrowed|followed|counted|described|hid".split("|")
OBJECTS = "the letter|a broken clock|seven lanterns|the wrong map|her brother's coat|two silver keys|the last ticket|a box of pears|the engine|an empty notebook".split("|")
TAILS = ["", "", " before dawn", " on the bridge", " without asking", " in the rain", " after the storm had passed", " and said nothing about it for a week"]


class Voice:
    """The espeak-ng library called directly: text in, 16-bit samples out."""

    def __init__(self):
        self.lib = ctypes.CDLL(espeakng_loader.get_library_path())
        self.rate = self.lib.espeak_Initialize(1, 0, str(espeakng_loader.get_data_path()).encode(), 0)
        self.chunks = []
        self.callback = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.POINTER(ctypes.c_short), ctypes.c_int, ctypes.c_void_p)(self.take)
        self.lib.espeak_SetSynthCallback(self.callback)
        self.lib.espeak_Info.restype = ctypes.c_char_p
        self.version = self.lib.espeak_Info(None).decode()

    def take(self, wav, count, _events):
        if wav and count:
            self.chunks.append(np.ctypeslib.as_array(wav, (count,)).copy())
        return 0

    def say(self, text, voice):
        if self.lib.espeak_SetVoiceByName(voice.encode()):
            sys.exit(f"espeak-ng has no voice {voice}")
        self.chunks, data = [], text.encode() + b"\0"
        self.lib.espeak_Synth(data, len(data), 0, 1, 0, 1, None, None)
        self.lib.espeak_Synchronize()
        native = np.concatenate(self.chunks) / 32768
        count = int(len(native) * RATE / self.rate)
        clip = np.interp(np.arange(count) * self.rate / RATE, np.arange(len(native)), native)
        return clip / np.sqrt(np.mean(clip**2)) * 0.08


def audible(clip, drop_db=40):
    """First and last sample where a 10 ms RMS is within drop_db of the loudest."""
    width = RATE // 100
    power = np.convolve(clip**2, np.ones(width) / width, "same")
    loud = np.flatnonzero(power > power.max() * 10 ** (-drop_db / 10))
    return int(loud[0]), int(loud[-1])


def programme(voice, seed, seconds):
    rng, said = random.Random(seed), set()
    audio, lines, at = np.zeros(int((seconds + 15) * RATE), np.float32), [], 4.0
    while at < seconds:
        text = f"{rng.choice(SUBJECTS)} {rng.choice(VERBS)} {rng.choice(OBJECTS)}{rng.choice(TAILS)}."
        if text in said:
            continue
        said.add(text)
        clip = voice.say(text, rng.choice(VOICES))
        first, last = audible(clip)
        begin = round(at * RATE) - first
        audio[begin : begin + len(clip)] += clip
        end = (begin + last) / RATE
        lines.append({"start": round(at, 4), "end": round(end, 4), "text": text})
        at = round(end + (rng.uniform(3, 8) if rng.random() < 1 / 12 else rng.uniform(0.25, 1.5)), 3)
    audio = audio[: int((lines[-1]["end"] + 4) * RATE)]
    audio += np.random.default_rng(seed).normal(0, 0.001, len(audio))  # -60 dBFS
    return np.float32(audio), lines


if __name__ == "__main__":
    out, voice = Path(sys.argv[1]), Voice()
    facts = {"espeak_ng": voice.version}
    for name, seed, minutes in (("programme", 1, 45), ("other", 2, 9)):
        audio, facts[name] = programme(voice, seed, minutes * 60)
        np.save(out / f"{name}.npy", np.int16(np.clip(audio, -1, 1) * 32767))
        print(name, len(facts[name]), "lines", round(len(audio) / RATE, 1), "s")
    (out / "lines.json").write_text(json.dumps(facts))
