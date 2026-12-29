"""Thin calls into AudioSeal; samples in and out are mono float32 arrays."""

import numpy as np
import torch
from audioseal import AudioSeal

torch.set_num_threads(4)
MESSAGE = "1011001110001111"


def load():
    generator = AudioSeal.load_generator("audioseal_wm_16bits").eval()
    detector = AudioSeal.load_detector("audioseal_detector_16bits").eval()
    return generator, detector


def mark(generator, samples: np.ndarray, message: str | None = MESSAGE) -> np.ndarray:
    wave = torch.from_numpy(samples)[None, None]
    bits = None if message is None else torch.tensor([[int(b) for b in message]])
    with torch.no_grad():
        return (wave + generator.get_watermark(wave, message=bits))[0, 0].numpy()


def detect(detector, samples: np.ndarray) -> dict:
    wave = torch.from_numpy(samples)[None, None]
    with torch.no_grad():
        fraction, message = detector.detect_watermark(wave)
        scores, _ = detector(wave)
    return {
        "fraction": round(float(fraction), 4),
        "mean_probability": round(float(scores[0, 1].mean()), 4),
        "message": "".join(str(int(b)) for b in message[0]),
    }
