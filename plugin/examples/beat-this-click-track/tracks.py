"""Generate click tracks with known beat and downbeat times."""

from pathlib import Path

import numpy as np
import soundfile as sf

FIRST_CLICK_S = 0.5
TRACKS = {"a": (120, 4, 12), "b": (90, 3, 12), "c": (128, 4, 24)}


def truth(bpm: float, beats_per_bar: int, bars: int) -> tuple[np.ndarray, np.ndarray]:
    beats = FIRST_CLICK_S + np.arange(beats_per_bar * bars) * 60 / bpm
    return beats, beats[::beats_per_bar]


def clicks(bpm: float, beats_per_bar: int, bars: int, rate_hz: int = 44100, accent: bool = True) -> np.ndarray:
    beats, _ = truth(bpm, beats_per_bar, bars)
    signal = np.zeros(int((beats[-1] + 1.0) * rate_hz))
    t = np.arange(int(0.03 * rate_hz)) / rate_hz
    for index, start_s in enumerate(beats):
        strong = accent and index % beats_per_bar == 0
        pitch_hz, level = (1500, 0.8) if strong else (1000, 0.4)
        start = round(start_s * rate_hz)
        signal[start : start + len(t)] += level * np.sin(2 * np.pi * pitch_hz * t) * np.exp(-t / 0.004)
    return signal


def arrangement(bpm: float, beats_per_bar: int, bars: int, rate_hz: int = 44100) -> np.ndarray:
    """Synthesised drums and one chord per bar on the same grid. Added after the click result."""
    beats, _ = truth(bpm, beats_per_bar, bars)
    out = np.zeros(int((beats[-1] + 60 / bpm + 1.0) * rate_hz))
    noise = np.random.default_rng(0)

    def add(start_s: float, sound: np.ndarray) -> None:
        start = round(start_s * rate_hz)
        out[start : start + len(sound)] += sound

    def decay(length_s: float, tau_s: float) -> tuple[np.ndarray, np.ndarray]:
        t = np.arange(int(length_s * rate_hz)) / rate_hz
        return t, np.exp(-t / tau_s)

    for index, start_s in enumerate(beats):
        bar, position = divmod(index, beats_per_bar)
        if position == 0:
            root_hz = [220.0, 174.6, 261.6, 196.0][bar % 4]
            bar_s = beats_per_bar * 60 / bpm
            t, env = decay(bar_s, bar_s)
            chord = 0.07 * sum(np.sin(2 * np.pi * root_hz * ratio * t) for ratio in (1, 1.26, 1.5))
            add(start_s, chord * np.minimum(1, t / 0.01) * env + 0.2 * np.sin(2 * np.pi * root_hz / 4 * t) * env)
        t, env = decay(0.05, 0.01)
        add(start_s, 0.12 * noise.standard_normal(len(t)) * env)
        if position == 0 or (beats_per_bar == 4 and position == 2):
            t, env = decay(0.25, 0.07)
            add(start_s, 0.6 * np.sin(2 * np.pi * (50 * t + 2.5 * (1 - np.exp(-t / 0.02)))) * env)
        else:
            t, env = decay(0.15, 0.04)
            add(start_s, 0.25 * noise.standard_normal(len(t)) * env)
    return out


if __name__ == "__main__":
    import sys

    directory = Path(sys.argv[1])
    directory.mkdir(parents=True, exist_ok=True)
    for name, (bpm, beats_per_bar, bars) in TRACKS.items():
        sf.write(directory / f"click-{name}.wav", clicks(bpm, beats_per_bar, bars), 44100, subtype="PCM_16")
