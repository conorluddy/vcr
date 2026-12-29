"""Place the clips at exact sample positions, and make the noise, music and awkward inputs. Seeded; numpy only."""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

RATE = 16000
GAPS_S = [1.0, 0.5, 0.8, 2.0, 0.4, 1.2, 3.0, 0.6]  # silence before each phrase
PAUSES_MS = [100, 150, 200, 250, 300, 400, 500]
SPEECH_DB = -20
MAIN = ["silence", "room", "pink20", "pink10", "music20", "music10"]


def resample(samples, source, target):
    """ffmpeg, as a production would do it."""
    command = ["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(source), "-ac", "1", "-i", "-",
               "-f", "f32le", "-ar", str(target), "-"]
    done = subprocess.run(command, input=np.float32(samples).tobytes(), stdout=subprocess.PIPE, check=True)
    return np.frombuffer(done.stdout, np.float32)


def db(value):
    return 10 ** (value / 20)


def rms(x):
    return float(np.sqrt(np.mean(np.float64(x) ** 2)))


def to_level(x, level_db):
    return x * db(level_db) / rms(x)


def pink(count, rng):
    spectrum = np.fft.rfft(rng.standard_normal(count))
    return np.fft.irfft(spectrum / np.sqrt(np.maximum(np.arange(len(spectrum)), 20)), count)


def tone(hz, seconds, partials, decay, rate=RATE):
    t = np.arange(int(seconds * rate)) / rate
    wave = sum(np.sin(2 * np.pi * hz * k * t) / k for k in range(1, partials + 1) if hz * k < rate / 2)
    return wave * np.exp(-t * decay) * np.minimum(1, t / 0.01) * np.minimum(1, (seconds - t) / 0.02)


def music(count, rng):
    """120 bpm: a chord every 2 s, a bass note every beat, plucks and hats every half beat."""
    out = np.zeros(count + 3 * RATE)

    def add(at_s, sound, gain):
        i = int(at_s * RATE)
        if i < count:
            out[i:i + len(sound)] += gain * sound
    chords = [(57, 60, 64), (53, 57, 60), (48, 52, 55), (55, 59, 62)]
    hz = lambda note: 440 * 2 ** ((note - 69) / 12)
    for bar in range(count // (2 * RATE) + 1):
        chord = chords[bar % 4]
        for note in chord:
            add(2 * bar, tone(hz(note), 2.0, 6, 0.4), 0.25)
        for beat in range(4):
            add(2 * bar + beat / 2, tone(hz(chord[0] - 12), 0.45, 4, 4), 0.5)
        for half in range(8):
            add(2 * bar + half / 4, tone(hz(int(rng.choice(chord)) + 12), 0.4, 5, 9), 0.35)
            add(2 * bar + half / 4, rng.standard_normal(800) * np.exp(-np.arange(800) / 150), 0.12)
    return out[:count]


def breath(seconds, rng):
    noise = np.fft.rfft(rng.standard_normal(int(seconds * RATE)))
    f = np.fft.rfftfreq(int(seconds * RATE), 1 / RATE)
    shaped = np.fft.irfft(noise * np.exp(-((f - 1600) / 1500) ** 2), int(seconds * RATE))
    return shaped * np.sin(np.pi * np.arange(len(shaped)) / len(shaped)) ** 2


def voice_like_lead(rng):
    """A sung-vowel synth: vibrato, 130-260 Hz, formants at 700, 1200 and 2600 Hz."""
    notes = [48, 52, 55, 60, 55, 52, 50, 53]
    f0 = np.repeat([440 * 2 ** ((n - 69) / 12) for n in notes], RATE)
    t = np.arange(len(f0)) / RATE
    phase = 2 * np.pi * np.cumsum(f0 * (1 + 0.01 * np.sin(2 * np.pi * 5.5 * t))) / RATE
    out = np.zeros(len(t))
    for k in range(1, 30):
        f = k * f0
        gain = sum(a * np.exp(-((f - c) / 120) ** 2) for a, c in ((1, 700), (0.6, 1200), (0.25, 2600))) + 0.02
        out += gain * np.sin(k * phase) * (f < 7500)
    return out * np.minimum(1, (t % 1) / 0.05) * np.minimum(1, (1 - t % 1) / 0.05)


def main(out):
    clips, facts = np.load(out / "clips.npz"), json.loads((out / "clips.json").read_text())
    rng = np.random.default_rng(20261228)
    audio, truth = {}, {}

    def lay(names, gaps_s, trimmed=False):
        """Clips on silence. Each gap runs from one measured end to the next measured start."""
        spans, placed, cursor = [], [], 0
        for name, gap in zip(names, gaps_s):
            clip, a, b = np.float64(clips[name]), facts[name]["start"], facts[name]["end"]
            clip = clip * db(SPEECH_DB) / rms(clip[a:b])
            if trimmed:  # only the measured speech, so that the pause is truly empty
                clip, a, b = clip[a:b].copy(), 0, b - a
            start = cursor + round(gap * RATE)
            placed.append((start - a, clip))
            cursor = start + b - a
            spans.append([start, cursor])
        line = np.zeros(cursor + RATE)
        for at, clip in placed:
            line[at:at + len(clip)] += clip[:len(line) - at]
        return line, spans

    line, spans = lay([f"phrase{i}" for i in range(8)], GAPS_S)
    count = len(line)
    hiss, bed = to_level(pink(count, rng), 0), to_level(music(count, rng), 0)
    audio["silence"] = line
    audio["room"] = line + hiss * db(-60)
    for down in (20, 10, 0):
        audio[f"pink{down}"] = line + hiss * db(SPEECH_DB - down)
        audio[f"music{down}"] = line + bed * db(SPEECH_DB - down)
    for name in list(audio):
        truth[name] = spans

    ten = 10 * RATE
    audio["only_silence"] = np.zeros(ten)
    audio["only_white"] = to_level(rng.standard_normal(ten), SPEECH_DB)
    audio["only_pink"] = to_level(pink(ten, rng), SPEECH_DB)
    audio["only_music"] = to_level(music(ten, rng), SPEECH_DB)
    audio["only_lead"] = to_level(voice_like_lead(rng), SPEECH_DB)
    breaths = np.zeros(ten)
    for i, seconds in enumerate((0.3, 0.4, 0.5, 0.6, 0.8)):
        breaths[(1 + 2 * i) * RATE - RATE // 2:][:int(seconds * RATE)] += to_level(breath(seconds, rng), -35)
    audio["only_breaths"] = breaths

    for pair in range(4):
        for ms in PAUSES_MS:
            name = f"pause{ms}_{pair}"
            audio[name], truth[name] = lay([f"phrase{2 * pair}", f"phrase{2 * pair + 1}"], [0.5, ms / 1000], trimmed=True)
    for kind in ("word", "fast"):
        audio[kind], truth[kind] = lay([f"{kind}{i}" for i in range(14)], [1.0] * 14)
    room = audio["room"]
    # The first 200 ms of each fast word, faded out: shorter than the default minimum speech length
    crops, short = [], np.zeros(15 * RATE)
    for i in range(14):
        a, size = facts[f"fast{i}"]["start"], RATE // 5
        crop = np.float64(clips[f"fast{i}"][a:a + size]) * np.minimum(1, np.arange(size, 0, -1) / 320)
        short[(i + 1) * RATE:][:size] = crop * db(SPEECH_DB) / rms(crop)
        crops.append([(i + 1) * RATE, (i + 1) * RATE + size])
    audio["cropped"], truth["cropped"] = short, crops
    for seed in range(1, 6):  # the same speech over other noise, and over the bed started elsewhere
        other = np.random.default_rng(seed)
        audio[f"pink10_{seed}"] = line + to_level(pink(count, other), SPEECH_DB - 10)
        audio[f"music10_{seed}"] = line + np.roll(bed, int(other.integers(count))) * db(SPEECH_DB - 10)
        truth[f"pink10_{seed}"] = truth[f"music10_{seed}"] = spans
    # Where the phrases would start and end if only sounds within 20, 30 or 50 dB of the loudest counted
    for drop in ("20", "30", "50"):
        truth[f"edges_{drop}"] = [
            [a + facts[f"phrase{i}"]["edges_at_db"][drop][0] - facts[f"phrase{i}"]["start"],
             b + facts[f"phrase{i}"]["edges_at_db"][drop][1] - facts[f"phrase{i}"]["end"]] for i, (a, b) in enumerate(spans)]
    for peak in (-20, -40, -50, -60, -70, -80):
        audio[f"level{peak}"] = line * db(peak) / np.abs(line).max()
        truth[f"level{peak}"] = spans
    for gain in (20, 40):
        audio[f"clipped{gain}"] = np.clip(room * db(gain), -1, 1)
        truth[f"clipped{gain}"] = spans
    np.savez(out / "audio.npz", phrase0_24k=clips["phrase0_24k"], **{k: np.float32(v) for k, v in audio.items()})
    eight = {name: resample(audio[name], RATE, 8000) for name in MAIN}
    np.savez(out / "audio8k.npz", **eight)
    (out / "truth.json").write_text(json.dumps(truth))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
