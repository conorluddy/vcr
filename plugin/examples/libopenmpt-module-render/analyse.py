"""Measures a WAV with numpy alone: format, a blind list of notes, pitch, level per side."""

import struct
from pathlib import Path

import numpy as np

SILENCE_GAP_S = 0.02
GATE = 0.03  # of the peak


# === PUBLIC API ===


def read_wav(path: Path) -> tuple[dict, np.ndarray]:
    data = path.read_bytes()
    if data[:4] != b"RIFF" or data[8:12] != b"WAVE":
        raise ValueError("not a RIFF WAVE file")
    fmt, pcm, position = None, b"", 12
    while position + 8 <= len(data):
        chunk, size = data[position:position + 4], struct.unpack_from("<I", data, position + 4)[0]
        content = data[position + 8:position + 8 + size]
        if chunk == b"fmt ":
            fmt = struct.unpack_from("<HHIIHH", content)
            if fmt[0] == 0xFFFE:  # extensible: the real tag opens the subformat field
                fmt = (struct.unpack_from("<H", content, 24)[0], *fmt[1:])
        elif chunk == b"data":
            pcm = content
        position += 8 + size + (size & 1)
    tag, channels, rate, _, _, bits = fmt
    samples = np.frombuffer(pcm, "<f4" if tag == 3 else "<i2").reshape(-1, channels)
    samples = samples.astype(float) / (1 if tag == 3 else 32768)
    return {"float": tag == 3, "channels": channels, "rate": rate, "bits": bits, "frames": len(samples)}, samples


def find_notes(samples: np.ndarray, rate: int) -> list[dict]:
    """Every stretch of sound between gaps of silence. Knows nothing about the score."""
    level = np.abs(samples).max(axis=1)
    if not len(level) or level.max() == 0:
        return []
    active = np.flatnonzero(level > GATE * level.max())
    breaks = np.flatnonzero(np.diff(active) > SILENCE_GAP_S * rate)
    starts = active[np.r_[0, breaks + 1]]
    stops = active[np.r_[breaks, len(active) - 1]] + 1
    return [measure(samples, rate, int(a), int(b)) for a, b in zip(starts, stops)]


def image_db(samples: np.ndarray, rate: int, note: dict, sample_length: int) -> float:
    """Level of the first image of a one-cycle sample, at (sample_length - 1) times the note, against the note."""
    middle = steady(samples, rate, note).sum(axis=1)
    return db(tone(middle, rate, note["hz"] * (sample_length - 1)) / tone(middle, rate, note["hz"]))


def db(ratio: float) -> float:
    return 20 * float(np.log10(max(ratio, 1e-9)))


# === HELPERS ===


def measure(samples: np.ndarray, rate: int, start: int, stop: int) -> dict:
    note = {"start": start / rate, "stop": stop / rate}
    middle = steady(samples, rate, note)
    left, right = np.sqrt((middle ** 2).mean(axis=0)) if len(middle) else (0.0, 0.0)
    louder = middle[:, 0] if left >= right else middle[:, 1]
    return {**note, "left": float(left), "right": float(right), "hz": pitch(louder, rate)}


def steady(samples: np.ndarray, rate: int, note: dict) -> np.ndarray:
    return samples[int((note["start"] + 0.03) * rate):int((note["stop"] - 0.03) * rate)]


def pitch(signal: np.ndarray, rate: int) -> float:
    if len(signal) < 1024:
        return 0.0
    size = 1 << 18
    spectrum = np.log(np.abs(np.fft.rfft(signal * np.hanning(len(signal)), size)) + 1e-12)
    k = int(spectrum[1:-1].argmax()) + 1
    a, b, c = spectrum[k - 1:k + 2]
    return float((k + 0.5 * (a - c) / (a - 2 * b + c)) * rate / size)


def tone(signal: np.ndarray, rate: int, hz: float) -> float:
    wave = np.exp(-2j * np.pi * hz * np.arange(len(signal)) / rate)
    return float(abs((signal * np.hanning(len(signal)) * wave).sum()))
