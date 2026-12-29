"""Generate with pocket-tts, check each WAV, and probe silent failures. ASR is whisper-cli."""

import array
import hashlib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import wave
from pathlib import Path

EXPECTED_WORDS = 15
MAX_ERRORS = 1
ONES = (
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen "
    "fifteen sixteen seventeen eighteen nineteen"
).split()
TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split()


def words(text: str) -> list[str]:
    def spell(match: re.Match[str]) -> str:
        number = int(match.group())
        if number < 20:
            return ONES[number]
        if number < 100:
            tail = f" {ONES[number % 10]}" if number % 10 else ""
            return TENS[number // 10 - 2] + tail
        return match.group()

    return re.findall(r"[a-z0-9]+", re.sub(r"\d+", spell, text.lower()))


def word_errors(reference: list[str], heard: list[str]) -> int:
    row = list(range(len(heard) + 1))
    for i, expected in enumerate(reference, 1):
        previous, row[0] = row[0], i
        for j, actual in enumerate(heard, 1):
            previous, row[j] = row[j], min(
                row[j] + 1, row[j - 1] + 1, previous + (expected != actual)
            )
    return row[-1]


def decibels(samples) -> float:
    if not samples:
        return -999.0
    rms = math.sqrt(sum(s * s for s in samples) / len(samples)) / 32768
    return 20 * math.log10(max(rms, 1e-9))


def signal(path: str) -> dict:
    probe = json.loads(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries",
             "stream=codec_name,sample_rate,channels", "-of", "json", path]
        )
    )["streams"][0]
    with wave.open(path) as handle:
        rate = handle.getframerate()
        pcm = array.array("h", handle.readframes(handle.getnframes()))
    peak = max((abs(s) for s in pcm), default=0)
    return {
        "format": [probe["codec_name"], int(probe["sample_rate"]), probe["channels"]],
        "duration_s": round(len(pcm) / rate, 3),
        "rms_dbfs": round(decibels(pcm), 1),
        "peak_dbfs": round(20 * math.log10(max(peak, 1) / 32768), 1),
        "full_scale_samples": sum(abs(s) >= 32767 for s in pcm),
        "tail_dbfs": round(decibels(pcm[-rate // 10 :]), 1),
    }


def transcribe(path: str, model: str) -> str:
    resampled = path + ".16k.wav"
    subprocess.check_call(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", path, "-ar", "16000", "-ac", "1", resampled]
    )
    out = subprocess.check_output(
        ["whisper-cli", "-m", model, "-f", resampled, "-l", "en", "-t", "4", "-nt", "-np"],
        stderr=subprocess.DEVNULL,
    )
    return " ".join(out.decode().split())


def transcript_passes(sentence: str, heard: str) -> bool:
    reference, actual = words(sentence), words(heard)
    joined = f" {' '.join(actual)} "
    return (
        word_errors(reference, actual) <= MAX_ERRORS
        and " lisbon " in joined
        and " twenty seven " in joined
        and actual[-1:] == ["midnight"]
    )


def measure(path: str, sentence: str, model: str) -> dict:
    facts = signal(path)
    heard = transcribe(path, model)
    assert len(words(sentence)) == EXPECTED_WORDS, "sentence changed: redo the plan"
    facts.update(
        transcript=heard,
        word_errors=word_errors(words(sentence), words(heard)),
        gates={
            "G1_format": facts["format"] == ["pcm_s16le", 24000, 1],
            "G2_duration": 3.75 <= facts["duration_s"] <= 8.5,
            "G3_level": -35 <= facts["rms_dbfs"] <= -10
            and facts["peak_dbfs"] >= -20
            and facts["full_scale_samples"] == 0,
            "G4_tail": facts["tail_dbfs"] <= facts["rms_dbfs"] - 20,
            "G5_transcript": transcript_passes(sentence, heard),
        },
    )
    return facts


def sha256(path: str) -> str:
    with open(path, "rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


SENTENCE = "In Lisbon, the baker counted 27 yellow lanterns along the garden wall before midnight."
OTHER = "A red kite circled above the frozen lake while seven children waved from the bridge."
SHORT = "The baker counted yellow lanterns along the garden wall."
MODEL = "output/models/ggml-base.en.bin"
CACHE = "output/hf/hub/models--kyutai--pocket-tts-without-voice-cloning/snapshots"
WEIGHTS = "a7056f505a4a8ca72d8b5fb1440071d6f1a35739/languages/english"
HASHES = {
    MODEL: "a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002",
    f"{CACHE}/{WEIGHTS}/model.safetensors": "4c56cbd171c63e8a26ea61f5d48b8a0cd8f3c51f4652c0ab9a19bfcced8c931d",
    f"{CACHE}/{WEIGHTS}/embeddings/marius.safetensors": "05621a1fa88bfe110063dd6fd206d0262891e374a36a04edc309317e961f14c9",
    f"{CACHE}/00eac05ed3d16bdc3f6b5d598874019c34a89214/languages/english/tokenizer.json": "f498428e1eafee50492f7be13dc9bfafcfc12e508cd0eb1b01c92ecd5d8c6687",
}
DEAD = "http://127.0.0.1:9"
PROXIES = {name: DEAD for name in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY")} | {"NO_PROXY": ""}
OFFLINE = PROXIES | {"HF_HUB_OFFLINE": "1", "TRANSFORMERS_OFFLINE": "1"}


def generate(name: str, *options: str, env: dict | None = None, text: str = SHORT):
    path = Path(f"output/runs/{name}.wav")
    done = subprocess.run(
        ["output/venv/bin/pocket-tts", "generate", "--voice", "marius", "--text", text,
         "--output-path", str(path), *options],
        env=os.environ | (env or {}), capture_output=True, text=True,
    )
    log = done.stdout + done.stderr
    path.with_suffix(".log").write_text(log)
    return done.returncode, path, log


def seconds(path: Path) -> float:
    with wave.open(str(path)) as handle:
        return handle.getnframes() / handle.getframerate()


def probe(name: str, *options: str, timed: bool = True, **keywords) -> dict:
    code, path, log = generate(name, *options, **keywords)
    facts = {"exit": code, "file_left": path.exists()}
    if code == 0:
        if timed:  # what the model says for untrained input varies, and so does its length
            facts["under_2_s"] = seconds(path) < 2
        facts["max_length_warning"] = "Maximum generation length reached" in log
    return facts


SEEDED = """
import torch
from pocket_tts import TTSModel
model = TTSModel.load_model()
voice = model.get_state_for_audio_prompt("marius")
torch.manual_seed(7)
audio = model.generate_audio(voice, "The baker counted yellow lanterns along the garden wall.")
import hashlib
print(hashlib.sha256(audio.numpy().tobytes()).hexdigest())
"""


def seeded_hash() -> str:
    out = subprocess.check_output(["output/venv/bin/python", "-I", "-c", SEEDED], stderr=subprocess.DEVNULL)
    return out.decode().split()[-1]


def main() -> None:
    shutil.rmtree("output/runs", ignore_errors=True)
    shutil.rmtree("output/empty-hf", ignore_errors=True)
    Path("output/runs").mkdir(parents=True)
    checks: dict = {"runs": {}}
    info: dict = {}
    for name, env in (("run1", None), ("run2", None), ("offline", OFFLINE)):
        code, path, log = generate(name, env=env, text=SENTENCE)
        assert code == 0, f"{name} failed:\n{log[-2000:]}"
        info[name] = measure(str(path), SENTENCE, MODEL)
        checks["runs"][name] = info[name]["gates"]
    checks["G0_hashes"] = all(sha256(path) == digest for path, digest in HASHES.items())
    checks["G6_other_sentence_passes"] = transcript_passes(OTHER, info["run1"]["transcript"])
    code, path, log = generate("fresh", env=PROXIES | {"HF_HOME": "output/empty-hf"})
    checks["G7_fresh_download_with_dead_proxies"] = {
        "fails": code != 0 and not path.exists(),
        "connection_error": bool(re.search("proxy|connect", log, re.I)),
    }
    checks["probes"] = {
        "empty_text": probe("empty", text=""),
        "punctuation_only_text": probe("punct", text="...", timed=False),
        "japanese_text": probe("japanese", text="パン屋は黄色い提灯を数えました。", timed=False),
        "misspelt_voice": probe("voice", "--voice", "mariuss"),
        "misspelt_language": probe("language", "--language", "englsh"),
        "temperature_minus_1": probe("temperature", "--temperature", "-1"),
        "eos_threshold_minus_50": probe("eos_low", "--eos-threshold", "-50"),
        "eos_threshold_50": probe("eos_high", "--eos-threshold", "50"),
        "eos_threshold_50_quiet": probe("eos_high_q", "--eos-threshold", "50", "-q"),
    }
    # Not gated: the same seed usually, but not always, gives the same samples in a new process.
    info["seed_7_sample_hashes"] = [seeded_hash()[:8], seeded_hash()[:8]]
    info["run1_run2_bytes_identical"] = (
        Path("output/runs/run1.wav").read_bytes() == Path("output/runs/run2.wav").read_bytes()
    )
    for name in ("punct", "japanese", "eos_low"):
        info[name] = transcribe(f"output/runs/{name}.wav", MODEL)
    Path("output/info.json").write_text(json.dumps(info, indent=1) + "\n")
    Path("output/checks.json").write_text(json.dumps(checks, indent=1) + "\n")
    print(json.dumps(info, indent=1))
    gates = [ok for run in checks["runs"].values() for ok in run.values()]
    assert all(gates) and checks["G0_hashes"], "a planned gate failed"
    assert not checks["G6_other_sentence_passes"], "negative control passed"
    assert all(checks["G7_fresh_download_with_dead_proxies"].values()), "dead proxies not proven"


if __name__ == "__main__":
    main()
