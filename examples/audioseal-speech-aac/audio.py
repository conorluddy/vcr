"""ffmpeg-only audio I/O: every read and resample is independent of the tool under test."""

import subprocess
from pathlib import Path

import numpy as np

FFMPEG = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-y"]


def read(path: Path, rate_hz: int, filters: str | None = None) -> np.ndarray:
    """Mono float32 samples of a file, resampled to rate_hz."""
    args = [*FFMPEG, "-i", str(path)]
    if filters:
        args += ["-af", filters]
    args += ["-ac", "1", "-ar", str(rate_hz), "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(args, check=True, capture_output=True).stdout, "<f4").copy()


def write(path: Path, samples: np.ndarray, rate_hz: int) -> None:
    args = [*FFMPEG, "-f", "f32le", "-ar", str(rate_hz), "-ac", "1", "-i", "-", "-c:a", "pcm_f32le", str(path)]
    subprocess.run(args, check=True, input=samples.astype("<f4").tobytes())


def aac_round_trip(source: Path, bitrate: str) -> Path:
    """Encode to AAC in M4A, decode to float WAV; returns the decoded WAV."""
    encoded = source.with_suffix(f".{bitrate}.m4a")
    decoded = source.with_suffix(f".{bitrate}.wav")
    subprocess.run([*FFMPEG, "-i", str(source), "-c:a", "aac", "-b:a", bitrate, str(encoded)], check=True)
    subprocess.run([*FFMPEG, "-i", str(encoded), "-c:a", "pcm_f32le", str(decoded)], check=True)
    return decoded


def codec_name(path: Path) -> str:
    args = ["ffprobe", "-v", "error", "-show_entries", "stream=codec_name", "-of", "csv=p=0", str(path)]
    return subprocess.run(args, check=True, capture_output=True, text=True).stdout.strip()
