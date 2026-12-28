"""Voice-like audio whose pitch curve is known exactly, because the audio is built from it."""
import numpy as np

SR = 48000


def formant_gain(freq, first, second):
    gain = np.zeros_like(freq)
    for centre, width, level in ((first, 90, 1.0), (second, 130, 0.6), (2700, 200, 0.35), (3500, 300, 0.2)):
        gain = gain + level / np.sqrt(1 + ((freq - centre) / width) ** 2)
    return gain + 0.03


def voice(f0, sr=SR, seed=1, breath_db=-35.0, formants=True, sine=False, drop=()):
    """Sum of harmonics that follow f0 (Hz per sample), peak 0.5, without fades."""
    t = np.arange(len(f0)) / sr
    phase = 2 * np.pi * np.cumsum(f0) / sr
    first = 550 + 220 * np.sin(2 * np.pi * 0.9 * t)
    second = 1500 + 450 * np.sin(2 * np.pi * 0.6 * t + 1)
    out = np.zeros(len(f0))
    count = 1 if sine else max(1, int(min(8000, 0.45 * sr) / f0.min()))
    for k in range(1, count + 1):
        if k in drop:
            continue
        freq = k * f0
        fade = np.clip((min(8000, 0.45 * sr) - freq) / 500, 0, 1)
        if k == 1:
            fade = np.ones_like(freq)
        gain = formant_gain(freq, first, second) if formants else 1.0
        out += fade * gain / k * np.sin(k * phase + 0.7 * k * k)
    out *= 0.5 / np.abs(out).max()
    if breath_db is not None and not sine:
        rms = np.sqrt(np.mean(out**2))
        out += np.random.default_rng(seed).normal(0, rms * 10 ** (breath_db / 20), len(out))
    return out


def fades(n, sr=SR, ms=15):
    m = min(int(sr * ms / 1000), n // 2)
    env = np.ones(n)
    ramp = 0.5 - 0.5 * np.cos(np.pi * np.arange(m) / m)
    env[:m], env[n - m:] = ramp, ramp[::-1]
    return env


def cents_curve(base, cents):
    return base * 2 ** (np.asarray(cents) / 1200)


def build(segments, seed):
    """segments: (kind, seconds, curve or level, legato step times). Returns audio, f0 (0 = unvoiced), step times, segment list."""
    rng = np.random.default_rng(seed)
    audio, truth, steps, marks, at = [], [], [], [], 0.0
    for kind, seconds, spec, own_steps in segments:
        n = round(seconds * SR)
        t = np.arange(n) / SR
        if kind == "silence":
            part, f0 = np.zeros(n), np.zeros(n)
        elif kind == "hiss":
            noise = np.diff(rng.normal(0, 1, n + 1))  # high-passed, like a fricative
            part, f0 = spec * noise / np.abs(noise).max() * fades(n), np.zeros(n)
        elif kind == "room":
            noise = np.convolve(rng.normal(0, 1, n), np.ones(24) / 24, "same")
            part, f0 = spec * noise / np.abs(noise).max(), np.zeros(n)
        else:
            f0 = spec(t)
            part = voice(f0, seed=seed + len(audio)) * fades(n)
        audio.append(part)
        truth.append(f0)
        steps += [at + s for s in own_steps]
        marks.append((kind, at, at + seconds))
        at += seconds
    return np.concatenate(audio), np.concatenate(truth), steps, marks


def held(notes, each):
    return lambda t: np.asarray(notes, float)[np.minimum((t / each).astype(int), len(notes) - 1)]


def vibrato(base, depth=50, rate=5.5):
    return lambda t: cents_curve(base, depth * np.sin(2 * np.pi * rate * t))


def glide(a, b, seconds):
    return lambda t: a * (b / a) ** (t / seconds)


def spoken(base):
    return lambda t: cents_curve(base, 300 * np.sin(2 * np.pi * 0.7 * t) + 120 * np.sin(2 * np.pi * 2.3 * t + 1) - 150 * t)


def voice_line():
    return build([
        ("silence", 0.5, 0, []),
        ("glide", 1.5, glide(110, 220, 1.5), []),
        ("hiss", 0.4, 0.15, []),
        ("glide", 1.5, glide(220, 110, 1.5), []),
        ("silence", 0.6, 0, []),
        ("vibrato", 2.0, vibrato(200), []),
        ("room", 1.0, 0.01, []),
        ("steps", 1.6, held([130, 165, 196, 147], 0.4), [0.4, 0.8, 1.2]),
        ("hiss", 0.5, 0.3, []),
        ("spoken", 2.0, spoken(150), []),
        ("silence", 0.4, 0, []),
        ("spoken", 1.6, spoken(250), []),
        ("silence", 0.4, 0, []),
    ], 11)


def melody_line():
    # C major phrase, equal temperament: G3 to C6.
    hz = lambda midi: 440 * 2 ** ((midi - 69) / 12)
    phrase = [("silence", 0.4, 0, [])]
    for midi in (60, 64, 67, 72):
        phrase += [("note", 0.45, held([hz(midi)], 1), []), ("silence", 0.15, 0, [])]
    phrase += [
        ("steps", 2.0, held([hz(m) for m in (76, 74, 72, 67)], 0.5), [0.5, 1.0, 1.5]),
        ("silence", 0.3, 0, []),
        ("glide", 1.0, glide(hz(67), hz(79), 1.0), []),
        ("vibrato", 2.0, vibrato(hz(79)), []),
        ("room", 0.5, 0.01, []),
        ("glide", 1.0, glide(hz(84), hz(72), 1.0), []),
        ("silence", 0.4, 0, []),
        ("vibrato", 1.6, vibrato(hz(55)), []),
        ("silence", 0.4, 0, []),
    ]
    return build(phrase * 3, 23)  # 3 x 12.0 s
