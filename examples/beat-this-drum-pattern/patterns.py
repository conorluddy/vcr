"""Synthesise drum-and-chord patterns with known beat and downbeat times."""

import sys
from pathlib import Path

import numpy as np
import soundfile as sf

RATE_HZ = 44100
FIRST_BEAT_S = 0.05
# name: (bpm, beats per bar, bars, noise seed, kick positions, snare positions, hats per beat), positions in beats
TRACKS = {
    "a": (100, 4, 16, 11, (0, 2, 2.5), (1, 3), 2),
    "b": (140, 3, 20, 23, (0,), (1, 2), 2),
    "c": (76, 4, 8, 37, (0, 1.5, 2), (1, 3), 4),
}
ROOTS_HZ = (146.8, 196.0, 220.0, 164.8)


def truth(bpm: float, beats_per_bar: int, bars: int) -> tuple[np.ndarray, np.ndarray]:
    beats = FIRST_BEAT_S + np.arange(beats_per_bar * bars) * 60 / bpm
    return beats, beats[::beats_per_bar]


def pattern(bpm: float, beats_per_bar: int, bars: int, seed: int, kicks: tuple, snares: tuple, hats: int) -> np.ndarray:
    beat_s = 60 / bpm
    out = np.zeros(round((FIRST_BEAT_S + beats_per_bar * bars * beat_s) * RATE_HZ))
    noise = np.random.default_rng(seed)

    def add(start_beats: float, length_s: float, tau_s: float, voice) -> None:
        start = round((FIRST_BEAT_S + start_beats * beat_s) * RATE_HZ)
        t = np.arange(int(length_s * RATE_HZ)) / RATE_HZ
        sound = (voice(t) * np.exp(-t / tau_s))[: len(out) - start]
        out[start : start + len(sound)] += sound

    for bar in range(bars):
        first = bar * beats_per_bar
        root_hz = ROOTS_HZ[bar % len(ROOTS_HZ)]
        bar_s = beats_per_bar * beat_s
        add(first, bar_s, bar_s, lambda t: np.minimum(1, t / 0.01) * (
            0.06 * sum(np.sin(2 * np.pi * root_hz * ratio * t) for ratio in (1, 1.19, 1.5))
            + 0.18 * np.sin(2 * np.pi * root_hz / 2 * t)))
        for at in kicks:
            add(first + at, 0.25, 0.07, lambda t: 0.55 * np.sin(2 * np.pi * (48 * t + 2.2 * (1 - np.exp(-t / 0.02)))))
        for at in snares:
            add(first + at, 0.18, 0.045, lambda t: 0.22 * noise.standard_normal(len(t)) + 0.15 * np.sin(2 * np.pi * 185 * t))
        for step in range(beats_per_bar * hats):
            add(first + step / hats, 0.04, 0.008, lambda t: 0.08 * np.diff(noise.standard_normal(len(t) + 1)))
    return out


if __name__ == "__main__":
    directory = Path(sys.argv[1])
    directory.mkdir(parents=True, exist_ok=True)
    for name, spec in TRACKS.items():
        sf.write(directory / f"pattern-{name}.wav", pattern(*spec), RATE_HZ, subtype="PCM_16")
