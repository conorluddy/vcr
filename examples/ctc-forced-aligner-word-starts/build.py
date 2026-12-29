"""Build narrations with known word starts from a synthetic system voice.

Usage: build.py OUT_DIR
Writes NAME.wav (16 kHz mono), NAME.words (transcript) and NAME.truth.json.
"""

import array
import json
import subprocess
import sys
import wave
from pathlib import Path

RATE_HZ = 16000
THRESHOLD = 328  # 0.01 of 16-bit full scale
EDGE_S = 0.5
WORDS = "bright copper kettles sing before the morning train leaves every quiet station".split()
GAPS_S = {"joined": [0.05], "paused": [0.3, 0.5, 0.8]}


def readSamples(path: Path) -> array.array:
    with wave.open(str(path), "rb") as wav:
        assert (wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) == (RATE_HZ, 1, 2)
        return array.array("h", wav.readframes(wav.getnframes()))


def synthesiseTrimmed(word: str, path: Path) -> array.array:
    subprocess.run(
        ["say", "-v", "Samantha", "-o", str(path), "--file-format=WAVE",
         "--data-format=LEI16@16000", word],
        check=True,
    )
    samples = readSamples(path)
    loud = [i for i, s in enumerate(samples) if abs(s) > THRESHOLD]
    assert loud, f"say produced no audio for {word!r}"
    return samples[loud[0] : loud[-1] + 1]


def writeWav(path: Path, samples: array.array) -> None:
    with wave.open(str(path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(RATE_HZ)
        wav.writeframes(samples.tobytes())


def silence(seconds: float) -> array.array:
    return array.array("h", bytes(2 * round(seconds * RATE_HZ)))


def main(outDir: Path) -> None:
    outDir.mkdir(parents=True, exist_ok=True)
    clips = [synthesiseTrimmed(w, outDir / f"clip-{i:02d}.wav") for i, w in enumerate(WORDS)]
    for name, gaps in GAPS_S.items():
        audio, truth = silence(EDGE_S), []
        for i, (word, clip) in enumerate(zip(WORDS, clips)):
            if i:
                audio += silence(gaps[(i - 1) % len(gaps)])
            start = len(audio)
            audio += clip
            truth.append({"text": word, "start": start / RATE_HZ, "end": len(audio) / RATE_HZ})
        audio += silence(EDGE_S)
        writeWav(outDir / f"{name}.wav", audio)
        (outDir / f"{name}.words").write_text(" ".join(WORDS) + "\n")
        (outDir / f"{name}.truth.json").write_text(
            json.dumps({"duration": len(audio) / RATE_HZ, "words": truth}, indent=1)
        )


main(Path(sys.argv[1]))
