"""Record what the tool does with awkward inputs. Observations, not gates."""

import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

from check import matches, read_beats
from tracks import TRACKS, arrangement, clicks, truth

work = Path(sys.argv[1])
shutil.rmtree(work, ignore_errors=True)
work.mkdir(parents=True)
CLI = str(Path(sys.executable).parent / "beat_this")


def run(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run([CLI, *args], capture_output=True, text=True, timeout=600)


def cpu(*args: str) -> subprocess.CompletedProcess:
    return run(*args, "--gpu=-1")


def analyse(name: str, signal: np.ndarray, rate_hz: int = 44100, spec: tuple | None = None) -> dict:
    sf.write(work / f"{name}.wav", signal, rate_hz, subtype="PCM_16")
    done = cpu(str(work / f"{name}.wav"), "-o", str(work / f"{name}.beats"))
    result = {"exit": done.returncode}
    if done.returncode:
        result["error"] = done.stderr.strip().splitlines()[-1].split(" from ")[0]
        return result
    times, numbers = read_beats(work / f"{name}.beats")
    ones = np.flatnonzero(numbers == 1)
    result.update(beats=len(times), downbeats=len(ones), warned="WARNING" in done.stdout + done.stderr)
    result["bar_lengths"] = sorted(set(np.diff(ones).tolist()))
    if len(times) > 2:
        result["median_bpm"] = round(60 / float(np.median(np.diff(times))), 1)
    if spec:
        beats, downbeats = truth(*spec)
        result["true_beats"] = len(beats)
        result["true_downbeats"] = len(downbeats)
        result["beats_match"] = matches(times, beats)
        result["downbeats_match"] = matches(times[ones], downbeats)
    return result


four = (120, 4, 8)
mono = clicks(*four)
probes = {
    "silence_10s": analyse("silence", np.zeros(441000)),
    "white_noise_10s": analyse("noise", np.random.default_rng(1).uniform(-0.3, 0.3, 441000)),
    "length_0_05s": analyse("tiny", mono[22050:24255]),
    "length_1s": analyse("short", mono[:44100]),
    "rate_8000": analyse("r8k", clicks(*four, rate_hz=8000), 8000, four),
    "rate_96000": analyse("r96k", clicks(*four, rate_hz=96000), 96000, four),
    "stereo": analyse("stereo", np.stack([mono, mono], axis=1), spec=four),
    "stereo_anti_phase": analyse("antiphase", np.stack([mono, -mono], axis=1), spec=four),
    "bpm_40": analyse("slow", clicks(40, 4, 6), spec=(40, 4, 6)),
    "bpm_240": analyse("fast", clicks(240, 4, 16), spec=(240, 4, 16)),
    "equal_clicks_4_4": analyse("flat4", clicks(120, 4, 12, accent=False), spec=(120, 4, 12)),
    "accented_2_4": analyse("two", clicks(120, 2, 16), spec=(120, 2, 16)),
    "accented_5_4": analyse("five", clicks(120, 5, 8), spec=(120, 5, 8)),
    "accented_7_4": analyse("seven", clicks(120, 7, 6), spec=(120, 7, 6)),
}

done = cpu(str(work / "stereo.wav"), "--model", "fianl0", "-o", str(work / "typo.beats"))
probes["misspelt_model"] = {"exit": done.returncode, "output_written": (work / "typo.beats").exists(),
                            "error": done.stderr.strip().splitlines()[-1]}

done = run(str(work / "stereo.wav"), "--gpu=3", "-o", str(work / "gpu.beats"))
probes["gpu_3_without_cuda"] = {"exit": done.returncode, "stderr_mentions_cpu": "cpu" in done.stderr.lower(),
                                "same_as_cpu": (work / "gpu.beats").read_bytes() == (work / "stereo.beats").read_bytes()}

folder = work / "folder"
folder.mkdir()
shutil.copy(work / "stereo.wav", folder / "song.wav")
(folder / "notes.txt").write_text("not audio\n")
done = cpu(str(folder), "-o", str(work / "folder-out"))
probes["folder_with_text_file"] = {"exit": done.returncode, "failure_printed": "Could not process" in done.stderr,
                                   "outputs": sorted(p.name for p in (work / "folder-out").iterdir())}

pair = work / "pair"
pair.mkdir()
sf.write(pair / "take.wav", clicks(120, 4, 8), 44100)
sf.write(pair / "take.flac", clicks(90, 3, 8), 44100)
done = cpu(str(pair / "take.wav"), str(pair / "take.flac"), "-o", str(work / "pair-out"))
probes["two_inputs_one_stem"] = {"exit": done.returncode, "outputs": sorted(p.name for p in (work / "pair-out").iterdir())}

# A plain `pip install beat-this` has no soundfile: hide it and load a WAV.
code = ("import sys; sys.modules['soundfile'] = None\n"
        "from beat_this.preprocessing import load_audio\nload_audio(sys.argv[1])")
done = subprocess.run([sys.executable, "-c", code, str(work / "stereo.wav")], capture_output=True, text=True)
probes["wav_without_soundfile"] = {"exit": done.returncode,
                                   "error": done.stderr.strip().splitlines()[-1].split(" from ")[0] if done.returncode else ""}


def within_span(path: Path, spec: tuple) -> dict:
    """Split the output into beats inside the sounding span and extras in the silence around it."""
    times, numbers = read_beats(path)
    beats, downbeats = truth(*spec)
    inside = (times >= beats[0] - 0.07) & (times <= beats[-1] + 0.07)
    ones = times[inside & (numbers == 1)]
    return {"extra_before": int(np.sum(times < beats[0] - 0.07)),
            "extra_after": int(np.sum(times > beats[-1] + 0.07)),
            "beats_match": matches(times[inside], beats),
            "downbeats_match": matches(ones, downbeats),
            "downbeats_found": len(ones), "downbeats_true": len(downbeats)}


# Added after the click checks failed: where they fail, and the same grid as drums and chords.
for name, spec in TRACKS.items():
    probes[f"click_{name}_within_span"] = within_span(Path("output/run-a") / f"click-{name}.beats", spec)
    analyse(f"arrangement_{name}", arrangement(*spec))
    probes[f"arrangement_{name}_within_span"] = within_span(work / f"arrangement_{name}.beats", spec)
print(json.dumps(probes, indent=2))
