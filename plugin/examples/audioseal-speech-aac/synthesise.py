"""Write six synthetic utterances as 24 kHz and 16 kHz WAV. Usage: synthesise.py MODEL_DIR OUT_DIR"""

import sys
from pathlib import Path

from kokoro_onnx import Kokoro

import audio

UTTERANCES = [
    ("af_heart", "en-us", "The morning train leaves the station at a quarter past eight."),
    ("am_michael", "en-us", "Please fold the paper twice and place it under the blue lamp."),
    ("bf_emma", "en-gb", "A small grey heron stood quite still beside the shallow pond."),
    ("bm_george", "en-gb", "We measured the shelf again and found it was slightly too wide."),
    ("af_bella", "en-us", "Seven green bottles were packed in straw and sent up the hill."),
    ("am_adam", "en-us", "If the weather holds, the second coat of paint will dry by noon."),
]

models, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
kokoro = Kokoro(str(models / "kokoro-v1.0.onnx"), str(models / "voices-v1.0.bin"))
for index, (voice, language, text) in enumerate(UTTERANCES):
    samples, rate_hz = kokoro.create(text, voice=voice, speed=1.0, lang=language)
    native = out / f"utt{index}.24k.wav"
    audio.write(native, samples, rate_hz)
    audio.write(out / f"utt{index}.wav", audio.read(native, 16000), 16000)
