"""Silent-failure probes. Usage: probes.py RUN_DIR MODEL_DIR

Library calls with the CLI's settings, in one process, on RUN_DIR/paused.wav.
Stdout: stable facts. RUN_DIR/probe-measures.json: the numbers behind them.
"""

import json
import shutil
import subprocess
import sys
from pathlib import Path

from ctc_forced_aligner import (
    generate_emissions,
    get_alignments,
    get_spans,
    load_alignment_model,
    load_audio,
    postprocess_results,
    preprocess_text,
)

run, modelDir = Path(sys.argv[1]), sys.argv[2]
truth = json.loads((run / "paused.truth.json").read_text())["words"]
words = [t["text"] for t in truth]
text = " ".join(words)
model, tokenizer = load_alignment_model("cpu", modelDir)


def emissionsFor(path: Path):
    return generate_emissions(model, load_audio(str(path), model.dtype, model.device))


paused = emissionsFor(run / "paused.wav")


def align(transcript, emissions=paused, language="eng", romanize=True, star="edges"):
    values, stride = emissions
    tokens, chunks = preprocess_text(transcript, romanize, language, "word", star)
    segments, scores, blank = get_alignments(values, tokens, tokenizer)
    return postprocess_results(chunks, get_spans(tokens, segments, blank), stride, scores)


def attempt(*args, **kwargs):
    try:
        return align(*args, **kwargs), None
    except Exception as error:  # the probe records how the tool fails
        return None, f"{type(error).__name__}: {error}"[:200]


facts, numbers = {}, {}


def probe(name, transcript, **kwargs):
    found, error = attempt(transcript, **kwargs)
    facts[name] = {"raises": error.split(":")[0] if error else None}
    numbers[name] = error or [
        [r["text"], round(r["start"], 3), round(r["end"], 3), round(r["score"], 2)] for r in found
    ]
    if found:
        facts[name]["segments"] = len(found)
    return found


def meanScore(found):
    return sum(r["score"] for r in found) / len(found)


right = probe("right", text)
wrong = probe("wholly_wrong", "seven purple elephants dance under a frozen lake while nobody is watching")
probe("missing_word", " ".join(words[:5] + words[6:]))
extra = probe("extra_word", " ".join(words[:5] + ["giraffe"] + words[5:]))
probe("repeated_word", text + " station")
facts["right"]["mean_score_above_wrong"] = bool(wrong) and meanScore(right) > meanScore(wrong)
numbers["mean_score"] = {"right": meanScore(right), "wrong": wrong and meanScore(wrong)}

for code in ("fra", "xxx", "en"):
    found = probe(f"language_{code}", text, language=code)
    facts[f"language_{code}"]["same_starts_as_eng"] = bool(found) and [
        r["start"] for r in found
    ] == [r["start"] for r in right]

digits = probe("digits", text.replace("every quiet", "3 km Dr."))
if digits:
    threeSpan = next(r for r in digits if r["text"] == "3")
    facts["digits"]["digit_word_duration_ms"] = round(1000 * (threeSpan["end"] - threeSpan["start"]))
probe("only_digits", "1 2 3")
probe("empty", "")
probe("punctuation_only_word", text.replace("train", "train -"))
probe("no_romanize", text, romanize=False)
probe("capitalised_no_romanize", text.title(), romanize=False)
probe("cyrillic_no_romanize", "привет мир", romanize=False)

library = probe("library_default_star_segment", text, star="segment")
facts["library_default_star_segment"]["same_starts_as_cli_default"] = bool(library) and [
    r["start"] for r in library
] == [r["start"] for r in right]

# 5 s of extra silence in front: every start should move by exactly 5 s
subprocess.run(
    ["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", str(run / "paused.wav"),
     "-af", "adelay=5000", str(run / "late.wav")],
    check=True,
)
late, _ = attempt(text, emissions=emissionsFor(run / "late.wav"))
shifts = [b["start"] - a["start"] - 5 for a, b in zip(right, late)]
numbers["long_lead_start_shift_error_ms"] = [round(1000 * s) for s in shifts]
facts["long_lead"] = {
    "first_start_stays_within_1s_of_shifted": abs(shifts[0]) <= 1,
    "other_starts_within_100ms_of_shifted": all(abs(s) <= 0.1 for s in shifts[1:]),
}

# audio that is pure silence
subprocess.run(
    ["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-f", "lavfi", "-i",
     "anullsrc=r=16000:cl=mono", "-t", "8", str(run / "silence.wav")],
    check=True,
)
probe("silent_audio", text, emissions=emissionsFor(run / "silence.wav"))

# the CLI names its outputs after the audio file: is a transcript N.txt overwritten?
shutil.copy(run / "paused.wav", run / "overwrite.wav")
(run / "overwrite.txt").write_text(text + "\n")
cli = subprocess.run(
    [str(Path(sys.executable).parent / "ctc-forced-aligner"),
     "--audio_path", str(run / "overwrite.wav"), "--text_path", str(run / "overwrite.txt"),
     "--language", "eng", "--romanize", "--alignment_model", modelDir, "--device", "cpu"],
    capture_output=True,
)
facts["same_stem_transcript"] = {
    "exit_code": cli.returncode,
    "transcript_overwritten": (run / "overwrite.txt").read_text() != text + "\n",
}

(run / "probe-measures.json").write_text(json.dumps(numbers, indent=1, ensure_ascii=False))
print(json.dumps(facts, indent=1))
