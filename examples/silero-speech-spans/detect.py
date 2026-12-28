"""Run silero-vad itself (needs PyTorch) over the audio and write every span it returns. No judging here."""
import hashlib
import json
import sys
import time
import warnings
from importlib.metadata import version
from pathlib import Path

import numpy as np

began = time.perf_counter()
import torch  # noqa: E402
from silero_vad import get_speech_timestamps, load_silero_vad  # noqa: E402
from silero_vad.utils_vad import get_speech_timestamps_from_probs  # noqa: E402
from silero_vad.sequence_vad import get_speech_timestamps_sequence  # noqa: E402

IMPORT_S = time.perf_counter() - began
MAIN = ["silence", "room", "pink20", "pink10", "music20", "music10"]
warnings.simplefilter("ignore")


def spans(audio, model, **options):
    return [[s["start"], s["end"]] for s in get_speech_timestamps(torch.from_numpy(audio), model, **options)]


def probabilities(audio, model, rate=16000, reset=True):
    size = 512 if rate == 16000 else 256
    if reset:
        model.reset_states()
    with torch.no_grad():
        return np.array([model(torch.from_numpy(audio[i:i + size].copy()), rate).item()
                         for i in range(0, len(audio) - size + 1, size)])


def attempt(call):
    """What an awkward input does: its spans, or its error."""
    try:
        return call()
    except Exception as error:
        return f"{type(error).__name__}: {str(error).strip().splitlines()[-1][:110]}"


def digest(model, audio):
    return hashlib.sha256(probabilities(audio["room"], model).tobytes()).hexdigest()


def main(out):
    audio, audio8 = np.load(out / "audio.npz"), np.load(out / "audio8k.npz")
    jit = load_silero_vad()
    if len(sys.argv) > 2:  # second process, for the repeat check
        print(json.dumps({"spans": spans(audio["room"], jit), "digest": digest(jit, audio)}))
        return
    onnx, sequence = load_silero_vad(onnx=True), load_silero_vad(sequence=True)
    room = audio["room"]
    result = {"versions": {n: version(n) for n in ("silero-vad", "torch", "onnxruntime", "numpy")},
              "cuda": torch.cuda.is_available(), "import_s": IMPORT_S}

    result["jit"] = {n: spans(audio[n], jit) for n in audio.files if n != "phrase0_24k"}
    result["onnx"] = {n: spans(audio[n], onnx) for n in MAIN}
    result["sequence"] = {n: [[s["start"], s["end"]] for s in get_speech_timestamps_sequence(audio[n], sequence)] for n in MAIN}
    result["jit_8k"] = {n: spans(audio8[n], jit, sampling_rate=8000) for n in audio8.files}
    result["prob_gap"] = {"onnx": max(float(np.abs(probabilities(audio[n], jit) - probabilities(audio[n], onnx)).max()) for n in MAIN)}


    first = digest(jit, audio)
    spans(audio["music0"], jit)
    result["repeat"] = {"spans_again": spans(room, jit), "digests": [first, digest(jit, audio)]}

    get = lambda **o: get_speech_timestamps(torch.from_numpy(room), jit, **o)
    result["seconds"] = {"default": [[s["start"], s["end"]] for s in get(return_seconds=True)],
                         "ms": [[s["start"], s["end"]] for s in get(return_seconds=True, time_resolution=3)]}

    result["settings"] = {}
    swept = ["room", "pink10", "music10", "word", "fast", "cropped", "only_white", "only_pink", "only_music", "only_lead", "only_breaths"]
    for name in swept:
        # probabilities do not depend on these settings, so the package's own second half is enough
        padded = np.pad(audio[name], (0, -len(audio[name]) % 512))
        values_per_window = probabilities(padded, jit).tolist()
        for option, values in (("threshold", (0.1, 0.3, 0.5, 0.7, 0.9)), ("min_silence_duration_ms", (0, 100, 300, 500, 1000)),
                               ("speech_pad_ms", (0, 30, 100, 200)), ("min_speech_duration_ms", (100, 250, 600))):
            for value in values:
                result["settings"][f"{name} {option}={value}"] = [
                    [s["start"], s["end"]] for s in get_speech_timestamps_from_probs(
                        values_per_window, audio_length_samples=len(audio[name]), **{option: value})]

    result["silence_300"] = {n: spans(audio[n], jit, min_silence_duration_ms=300) for n in audio.files
                             if n.startswith(("silence", "room", "pink", "music"))}

    # Awkward inputs
    f24, f48 = audio["phrase0_24k"], np.repeat(room, 3)
    int16 = np.int16(room * 32767)
    stereo = np.stack([room, room])
    direct_fresh = probabilities(room, jit)
    probabilities(audio["only_white"], jit)
    direct_stale = probabilities(room, jit, reset=False)
    result["awkward"] = {
        "24 kHz declared 16 kHz": spans(f24, jit),
        "48 kHz declared 48 kHz": attempt(lambda: spans(f48, jit, sampling_rate=48000)),
        "48 kHz declared 16 kHz": spans(f48, jit),
        "44.1 kHz declared": attempt(lambda: spans(room, jit, sampling_rate=44100)),
        "16 kHz declared 8 kHz": spans(room, jit, sampling_rate=8000),
        "8 kHz declared 16 kHz": spans(audio8["room"], jit),
        "int16 tensor, TorchScript": attempt(lambda: spans(int16, jit)),
        "int16 tensor, ONNX": attempt(lambda: spans(int16, onnx)),
        "int16 values as float32": spans(np.float32(int16), jit),
        "float64": attempt(lambda: spans(np.float64(room), jit)),
        "stereo, channels first": attempt(lambda: spans(stereo, jit)),
        "stereo, channels last": attempt(lambda: spans(stereo.T.copy(), jit)),
        "stereo interleaved as mono": spans(stereo.T.reshape(-1).copy(), jit),
        "empty": attempt(lambda: spans(np.zeros(0, np.float32), jit)),
        "NaN": attempt(lambda: spans(np.where(np.arange(len(room)) == 40000, np.nan, room).astype(np.float32), jit)),
    }
    result["awkward_spans"] = {"int16": result["awkward"]["int16 tensor, TorchScript"]}
    result["stale_state"] = {"largest_difference": float(np.abs(direct_fresh - direct_stale).max()),
                             "windows_changed_over_0.01": int((np.abs(direct_fresh - direct_stale) > 0.01).sum())}
    if (out / "jfk.f32").exists():
        jfk = np.fromfile(out / "jfk.f32", np.float32)
        result["jfk"] = {"jit": spans(jfk, jit), "onnx": spans(jfk, onnx)}

    minute = np.tile(room, 4)[:60 * 16000]
    result["speed"] = {}
    for name, call in (("TorchScript", lambda: spans(minute, jit)), ("ONNX", lambda: spans(minute, onnx)),
                       ("sequence ONNX", lambda: get_speech_timestamps_sequence(minute, sequence))):
        began = time.perf_counter()
        call()
        result["speed"][name] = 60 / (time.perf_counter() - began)
    (out / "spans.json").write_text(json.dumps(result))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
