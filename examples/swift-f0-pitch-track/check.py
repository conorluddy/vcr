"""Scores SwiftF0 against the known pitch curves. Verdicts go to output/checks.json, numbers to output/measured.json."""
import json
import subprocess
import sys
import warnings
from importlib.metadata import version
from pathlib import Path

import librosa
import numpy as np
import soundfile
import soxr
import swift_f0

import sheet
import synth
from track import digest

warnings.filterwarnings("ignore")
OUT = Path("output")
SR = synth.SR
EDGE = 0.040
detector = swift_f0.SwiftF0()
measured, checks = {}, {}


def cents(a, b):
    return 1200 * np.log2(a / b)


def voiced_mask(r):
    return r.confidence >= 0.5


class Truth:
    def __init__(self, f0, steps, marks):
        self.f0, self.steps, self.marks = f0, steps, marks
        change = np.flatnonzero(np.diff(f0 > 0)) + 1
        self.edges = change / SR
        self.boundaries = np.concatenate([[0], self.edges, steps, [len(f0) / SR]])

    def at(self, t):
        i = np.round(np.asarray(t) * SR).astype(int)
        return np.where((i >= 0) & (i < len(self.f0)), self.f0[np.clip(i, 0, len(self.f0) - 1)], 0)

    def clear(self, t):
        return np.abs(np.asarray(t)[:, None] - self.boundaries[None]).min(axis=1) > EDGE

    def inside(self, t, kinds):
        hit = np.zeros(len(t), bool)
        for kind, a, b in self.marks:
            if kind in kinds:
                hit |= (t > a + EDGE) & (t < b - EDGE)
        return hit


def accuracy(truth, t, pitch, voiced):
    f0, clear = truth.at(t), truth.clear(t)
    on, off = clear & (f0 > 0), clear & (f0 == 0)
    both = on & voiced
    err = np.abs(cents(pitch[both], f0[both]))
    return {
        "frames": len(t), "voiced_frames": int(on.sum()), "unvoiced_frames": int(off.sum()), "left_out": int((~clear).sum()),
        "good_share": float((err <= 50).sum() / on.sum()), "median_cents": float(np.median(err)) if err.size else None,
        "p95_cents": float(np.percentile(err, 95)) if err.size else None, "max_cents": float(err.max()) if err.size else None,
        "octave_share": float((err >= 600).sum() / on.sum()),
        "voiced_recall": float(both.sum() / on.sum()), "false_voiced": float((off & voiced).sum() / max(1, off.sum())),
        "false_voiced_by_kind": {k: f"{int((truth.inside(t, [k]) & voiced).sum())}/{int(truth.inside(t, [k]).sum())}" for k in ("silence", "hiss", "room")},
    }


def pitch_ok(a):
    return a["good_share"] >= 0.95 and a["median_cents"] is not None and a["median_cents"] <= 10


def time_offset(truth, t, pitch, voiced, after=0.0):
    """Shift (ms) that best aligns the track to the truth. Positive: the track shows a pitch before it sounds."""
    use = truth.inside(t, ["glide", "vibrato", "spoken"]) & voiced & (t >= after)
    lags = np.arange(-60, 60.25, 0.5)
    cost = [np.minimum(100, np.abs(cents(pitch[use], np.maximum(truth.at(t[use] + lag / 1000), 1)))).mean() for lag in lags]
    return float(lags[int(np.argmin(cost))])


def picture(truth, r, fps=30):
    """Pitch at each picture time, interpolated in log pitch between the two frames around it if both are voiced."""
    v = voiced_mask(r)
    n = int(len(truth.f0) / SR * fps)
    t = np.arange(n) / fps
    i = np.clip(np.searchsorted(r.timestamps, t, side="right") - 1, 0, len(v) - 2)
    ok = v[i] & v[i + 1]
    line = 2 ** np.interp(t, r.timestamps, np.log2(r.pitch_hz))
    return accuracy(truth, t, line, ok)


def score(audio, sr, kwargs=None):
    r = detector.detect(audio, sr, **(kwargs or {}))
    return r, voiced_mask(r)


def tone_probe(audio, f, sr=SR):
    r, v = score(audio, sr)
    keep = (r.timestamps > 0.1) & (r.timestamps < len(audio) / sr - 0.1)
    p, v = r.pitch_hz[keep], v[keep]
    good = v & (np.abs(cents(p, f)) <= 50)
    return {"voiced": float(v.mean()), "good": float(good.mean()), "median_hz": float(np.median(p)), "median_cents": float(np.median(cents(p[v], f))) if v.any() else None}


def steady(f, seconds=1.0, **kw):
    return synth.voice(np.full(round(seconds * SR), float(f)), **kw) * synth.fades(round(seconds * SR))


# --- the two lines -----------------------------------------------------------------------------
panels, lines = [], {}
for name, make in (("voice", synth.voice_line), ("melody", synth.melody_line)):
    audio, f0, steps, marks = make()
    wav = OUT / f"{name}.wav"
    soundfile.write(wav, audio, SR, subtype="PCM_16")
    truth = Truth(f0, steps, marks)
    r = detector.detect_file(wav)
    v = voiced_mask(r)
    m = accuracy(truth, r.timestamps, r.pitch_hz, v)
    m["offset_ms"] = time_offset(truth, r.timestamps, r.pitch_hz, v)
    m["picture"] = {k: picture(truth, r)[k] for k in ("voiced_frames", "good_share", "median_cents", "max_cents")}
    # where the voicing starts and stops, against the known edges (ms, positive = late)
    lag = {"on": [], "off": []}
    flips = np.flatnonzero(np.diff(v.astype(int)))
    for e in truth.edges:
        rising = truth.at([e + 0.005])[0] > 0
        times = r.timestamps[flips[(v[flips + 1] == rising)] + (1 if rising else 0)]
        if len(times):
            lag["on" if rising else "off"].append(1000 * float(times[np.abs(times - e).argmin()] - e))
    m["edge_ms"] = {k: {"median": float(np.median(x)), "worst": float(max(x, key=abs)), "n": len(x)} for k, x in lag.items()}
    lat = []
    for s in truth.steps:
        a, b = truth.at([s - 0.01])[0], truth.at([s + 0.01])[0]
        near = (r.timestamps > s - 0.1) & (r.timestamps < s + 0.15)
        t, p = r.timestamps[near], r.pitch_hz[near]
        crossed = t[(np.abs(cents(p, b)) < np.abs(cents(p, a)))]
        if len(crossed):
            lat.append(1000 * float(crossed[0] - s))
    m["step_ms"] = {"median": float(np.median(lat)), "worst": float(max(lat, key=abs)), "n": len(lat)}
    ratios = []
    for kind, a, b in marks:
        if kind != "vibrato":
            continue
        use = (r.timestamps > a + 0.1) & (r.timestamps < b - 0.1) & v
        t, p = r.timestamps[use], r.pitch_hz[use]
        c = cents(p, np.exp(np.mean(np.log(p))))
        basis = np.stack([np.sin(2 * np.pi * 5.5 * t), np.cos(2 * np.pi * 5.5 * t), np.ones_like(t)], 1)
        fit = np.linalg.lstsq(basis, c, rcond=None)[0]
        ratios.append(float(np.hypot(fit[0], fit[1]) / 50))
    m["vibrato_depth_kept"] = ratios
    mono = librosa.resample(audio.astype(np.float32), orig_sr=SR, target_sr=16000)
    py, pv, _ = librosa.pyin(mono, fmin=80, fmax=1200, sr=16000, frame_length=1024, hop_length=256)
    pt = np.arange(len(py)) * 256 / 16000
    m["pyin"] = accuracy(truth, pt, np.nan_to_num(py, nan=1.0), pv)
    m["pyin"]["offset_ms"] = time_offset(truth, pt, np.nan_to_num(py, nan=1.0), pv)
    if name == "melody":
        m["offset_after_30s_ms"] = time_offset(truth, r.timestamps, r.pitch_hz, v, after=30.2)
    measured[name] = m
    lines[name] = (audio, truth, r)
    panels.append((name, truth, r, m))

v_audio, v_truth, v_r = lines["voice"]
both = [measured["voice"], measured["melody"]]
checks["pitch"] = all(pitch_ok(m) for m in both)
checks["octave"] = all(m["octave_share"] <= 0.005 for m in both)
checks["voicing"] = all(m["voiced_recall"] >= 0.95 and m["false_voiced"] <= 0.05 for m in both)
checks["picture"] = all(m["picture"]["good_share"] >= 0.95 for m in both)
checks["time_offset"] = all(abs(m["offset_ms"]) <= 8 for m in both) and abs(measured["melody"]["offset_after_30s_ms"]) <= 8
checks["vibrato"] = all(x >= 0.8 for m in both for x in m["vibrato_depth_kept"])

# --- range -------------------------------------------------------------------------------------
inside = (48, 55, 65.41, 82.41, 110, 220, 440, 880, 1318.5, 1760, 2080)
outside = (30, 40, 2300, 2800, 3500)
measured["range"] = {f: {"harmonic": tone_probe(steady(f), f), "sine": tone_probe(steady(f, sine=True), f)} for f in inside + outside}
checks["range"] = all(measured["range"][f]["harmonic"]["good"] >= 0.95 for f in inside)
checks["out_of_range"] = all(measured["range"][f]["harmonic"]["voiced"] <= 0.05 for f in outside)

# --- input formats -----------------------------------------------------------------------------
i16 = np.round(v_audio * 32767).astype(np.int16)
variants = {
    "16000 Hz": (soxr.resample(v_audio, SR, 16000), 16000),
    "44100 Hz": (soxr.resample(v_audio, SR, 44100), 44100),
    "int16": (i16, SR),
    "stereo": (np.stack([v_audio, v_audio], 1), SR),
}
measured["formats"] = {}
for name, (a, sr) in variants.items():
    r, v = score(a, sr)
    n = min(len(v), len(v_r.confidence))
    ref = voiced_mask(v_r)[:n]
    shared = ref & v[:n]
    measured["formats"][name] = {"frames": len(v), "same_voicing": float((ref == v[:n]).mean()), "median_cents": float(np.median(np.abs(cents(r.pitch_hz[:n][shared], v_r.pitch_hz[:n][shared]))))}
checks["formats"] = all(m["same_voicing"] >= 0.99 and m["median_cents"] <= 5 for m in measured["formats"].values())

# --- repeatability -----------------------------------------------------------------------------
wav = str(OUT / "voice.wav")
hashes = {"two calls": [digest(detector.detect_file(wav)) for _ in range(2)]}
for threads in (1, 2, 4):
    hashes[f"{threads} threads, two processes"] = [subprocess.run([sys.executable, "track.py", wav, str(threads)], capture_output=True, text=True, check=True).stdout.strip() for _ in range(2)]
measured["hashes"] = {k: [h[:12] for h in x] for k, x in hashes.items()}
spread = [swift_f0.SwiftF0(threads=n).detect_file(wav) for n in (1, 2, 4)]
measured["thread_difference"] = {
    "pitch_hz": max(float(np.abs(s.pitch_hz - spread[0].pitch_hz).max()) for s in spread),
    "confidence": max(float(np.abs(s.confidence - spread[0].confidence).max()) for s in spread),
}
checks["repeat"] = len({h for x in hashes.values() for h in x}) == 1
checks["pyin_agrees"] = all(m["pyin"]["median_cents"] <= 10 for m in both)

# --- controls: the same scoring on wrong input ----------------------------------------------------
r, v = score(v_audio, 44100)
wrong = accuracy(v_truth, r.timestamps * 44100 / 48000, r.pitch_hz, v)
r, v = score(np.concatenate([np.zeros(round(0.040 * SR)), v_audio]), SR)
late = time_offset(v_truth, r.timestamps, r.pitch_hz, v)
measured["controls"] = {"48 kHz declared as 44.1 kHz": wrong, "40 ms late, offset_ms": late}
checks["controls_fail"] = not pitch_ok(wrong) and abs(late) > 8

# --- probes, reported only ------------------------------------------------------------------------
probe = {}
probe["level"] = {}
for db in (-20, -30, -40, -50, -60, -70):
    a = v_audio * 10 ** (db / 20) / np.abs(v_audio).max()
    r, v = score(a, SR)
    m = accuracy(v_truth, r.timestamps, r.pitch_hz, v)
    probe["level"][f"{db} dBFS peak"] = {k: m[k] for k in ("good_share", "voiced_recall", "false_voiced", "median_cents")}
probe["noise"] = {}
speech_rms = np.sqrt(np.mean(v_audio[v_truth.f0 > 0] ** 2))
for snr in (20, 10, 5, 0):
    r, v = score(v_audio + np.random.default_rng(5).normal(0, speech_rms * 10 ** (-snr / 20), len(v_audio)), SR)
    m = accuracy(v_truth, r.timestamps, r.pitch_hz, v)
    probe["noise"][f"{snr} dB SNR"] = {k: m[k] for k in ("good_share", "voiced_recall", "false_voiced", "octave_share", "median_cents")}
probe["missing_fundamental_150"] = tone_probe(steady(150, drop=(1,)), 150)
probe["missing_first_three_150"] = tone_probe(steady(150, drop=(1, 2, 3)), 150)
probe["two_notes_262_and_392_against_262"] = tone_probe((steady(261.63) + steady(392.0)) / 2, 261.63)
r, v = score(np.stack([v_audio, -v_audio], 1), SR)
probe["stereo_opposite_phase_voiced_frames"] = int(v.sum())
r, v = score(i16.astype(np.float32), SR)
m = accuracy(v_truth, r.timestamps, r.pitch_hz, v)
probe["int16_values_as_float32"] = {k: m[k] for k in ("good_share", "voiced_recall", "false_voiced", "false_voiced_by_kind")}
probe["pitch_on_unvoiced_frames"] = {"unvoiced_frames": int((~voiced_mask(v_r)).sum()), "of_which_carry_a_pitch": int((v_r.pitch_hz[~voiced_mask(v_r)] > 0).sum())}


def attempt(call):
    try:
        r = call()
        return f"{len(r.timestamps)} frames, {int(voiced_mask(r).sum())} voiced"
    except Exception as e:
        return f"{type(e).__name__}: {e}"


probe["channels_first_2xN"] = attempt(lambda: detector.detect(np.stack([v_audio, v_audio]), SR))
tone16 = 0.4 * synth.voice(np.full(16000, 220.0), sr=16000)
probe["short"] = {f"{n} samples at 16 kHz ({n / 16:g} ms)": attempt(lambda: detector.detect(tone16[4000 : 4000 + n], 16000)) for n in (0, 1, 100, 256, 400, 800, 1600)}
probe["short_100ms_hz"] = [round(float(x), 1) for x in detector.detect(tone16[4000:5600], 16000).pitch_hz]
r, v = score(v_audio, SR, {"fmin": 80, "fmax": 200})
probe["band_80_200_voiced_frames_truth_above_210"] = f"{int((v & v_truth.clear(r.timestamps) & (v_truth.at(r.timestamps) > 210)).sum())}/{int((v_truth.clear(r.timestamps) & (v_truth.at(r.timestamps) > 210)).sum())}"
# --- added after the first run: what sets off the octave jump on steady high notes ------------------
VOWELS = {"i": (270, 2290), "e": (530, 1840), "a": (730, 1090), "o": (570, 840), "u": (300, 870)}


def note(f, vowel="a", noise_db=None, pink=False, wobble=0, seconds=0.6):
    """One held note at 16 kHz with a fixed vowel, optional noise floor (dB under the note) and vibrato (cents)."""
    n = round(seconds * 16000)
    t = np.arange(n) / 16000
    phase = 2 * np.pi * np.cumsum(synth.cents_curve(f, wobble * np.sin(2 * np.pi * 5.5 * t))) / 16000
    k = np.arange(1, int(7000 // f) + 1)
    a = synth.formant_gain(k * f, *VOWELS[vowel]) / k
    x = sum(g * np.sin(i * phase + 0.7 * i * i) for i, g in zip(k, a))
    if noise_db is not None:
        noise = np.random.default_rng(3).normal(0, 1, n)
        if pink:
            spectrum = np.fft.rfft(noise)
            noise = np.fft.irfft(spectrum / np.sqrt(np.maximum(1, np.arange(len(spectrum)))), n)
        x = x + noise * np.sqrt(np.mean(x**2) / np.mean(noise**2)) * 10 ** (noise_db / 20)
    return 0.5 * x / np.abs(x).max()


def jumps(pitch, voiced, f):
    keep = slice(6, -6)
    return float((voiced[keep] & (np.abs(cents(pitch[keep], f)) >= 600)).mean())


def octave_up(f, **kw):
    r, v = score(note(f, **kw), 16000)
    return round(jumps(r.pitch_hz, v, f), 2)


hz = lambda midi: 440 * 2 ** ((midi - 69) / 12)
C5 = hz(72)
held = {}
for floor in (None, -60, -35):
    held[f"noise {floor} dB"] = {m: [octave_up(hz(m), vowel=w, noise_db=floor) for w in VOWELS] for m in range(48, 85)}
probe["steady_note_octave_jumps"] = {
    "columns": list(VOWELS),
    "midi_notes_with_a_jump": {k: {m: row for m, row in g.items() if max(row) > 0.05} for k, g in held.items()},
    "C5_vowel_a": {
        "clean": octave_up(C5),
        **{f"white {db} dB": octave_up(C5, noise_db=db) for db in (-70, -60, -50, -40, -30, -20)},
        **{f"pink {db} dB": octave_up(C5, noise_db=db, pink=True) for db in (-50, -40, -30, -20)},
        **{f"white -35 dB, vibrato +/-{w} cents": octave_up(C5, noise_db=-35, wobble=w) for w in (5, 10, 20, 50)},
    },
}
x = note(C5, noise_db=-35).astype(np.float32)
py, pv, _ = librosa.pyin(x, fmin=80, fmax=1200, sr=16000, frame_length=1024, hop_length=256)
probe["steady_note_octave_jumps"]["C5_vowel_a"]["pyin, white -35 dB"] = jumps(np.nan_to_num(py, nan=1.0), pv, C5)
m_audio, m_truth, _ = lines["melody"]
probe["melody_with_band"] = {}
for band in ((180, 1100), (180, 1000)):
    r, v = score(m_audio, SR, {"fmin": band[0], "fmax": band[1]})
    a = accuracy(m_truth, r.timestamps, r.pitch_hz, v)
    probe["melody_with_band"][str(band)] = {k: a[k] for k in ("good_share", "octave_share", "voiced_recall")}
midi = np.arange(33, 97, 1)
probe["pure_sine_voiced_share"] = {int(m): tone_probe(steady(hz(m), 0.6, sine=True), hz(m))["voiced"] for m in midi}
measured["probes"] = probe
measured["versions"] = {p: version(p) for p in ("swift-f0", "onnxruntime", "numpy", "librosa")} | {"python": sys.version.split()[0]}

checks = {k: bool(x) for k, x in checks.items()}
facts = {
    "swift_f0": version("swift-f0"),
    "constants": {"sample_rate": swift_f0.SAMPLE_RATE, "frame_period_s": swift_f0.FRAME_PERIOD, "fmin": swift_f0.FMIN, "fmax": swift_f0.FMAX},
    "frames": {m: measured[m]["frames"] for m in ("voice", "melody")},
    "checks": checks,
}
(OUT / "checks.json").write_text(json.dumps(facts, indent=2) + "\n")
(OUT / "measured.json").write_text(json.dumps(measured, indent=1, default=float) + "\n")
sheet.draw(panels, OUT / "contact.png", SR)
