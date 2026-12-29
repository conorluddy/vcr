"""Measurements of one sound, made from its samples and by FFmpeg, and the per-file checks on them."""
import re
import subprocess
import wave

import numpy as np

RATE = 48000
FRAME = 1000 / 30  # ms
LIMIT = {"impact": FRAME / 2, "whoosh": FRAME, "loudest": FRAME / 2, "arrival": FRAME, "first": FRAME / 2, "parts": FRAME / 2}


def db(v):
    return 20 * np.log10(max(float(v), 1e-9))


def read(path):
    """Samples as floats, one row per channel, plus rate, sample width and the raw 24-bit integers."""
    with wave.open(str(path)) as w:
        ch, width, rate = w.getnchannels(), w.getsampwidth(), w.getframerate()
        raw = np.frombuffer(w.readframes(w.getnframes()), np.uint8).reshape(-1, width)
    wide = np.zeros((len(raw), 4), np.uint8)
    wide[:, 4 - width:] = raw
    ints = wide.view("<i4").ravel()
    return (ints / 2**31).reshape(-1, ch).T, rate, width, ints >> 8


def write(path, x):
    ints = np.clip(np.round(x.T * 2**23), -(2**23), 2**23 - 1).astype("<i4")
    with wave.open(str(path), "wb") as w:
        w.setparams((x.shape[0], 3, RATE, 0, "NONE", ""))
        w.writeframes(ints.reshape(-1, 1).view(np.uint8).reshape(-1, 4)[:, :3].tobytes())


def window(energy, n):
    """Mean energy of every n-sample window that touches the signal, and the index of each window's centre."""
    s = np.concatenate([[0], np.cumsum(np.pad(energy, n))])
    return np.maximum(s[n:] - s[:-n], 0) / n, np.arange(len(s) - n) - n + n / 2


def moment(energy, rate, kind):
    """The moment (ms) that a sound of this kind is placed by. `energy` is the squared signal, averaged over channels."""
    ms = {"impact": 2, "whoosh": 50, "loudest": 10, "arrival": 50, "first": 2}[kind]
    e, at = window(energy, max(1, round(rate * ms / 1000)))
    drop = {"impact": 0.25, "first": 1e-4}.get(kind)  # half the level; 40 dB under it
    i = int(np.argmax(e >= drop * e.max())) if drop else int(np.argmax(e))
    return 1000 * at[i] / rate


def kind_of(s):
    if s["category"] in ("impacts", "cinematic-hits"):
        return "impact"
    if s["sync"]["meets"] == "move-peak":
        return "whoosh"
    if "parts" in s:
        return "parts"
    if abs(s["sync"]["at"] - s["timing"]["peak"]) > 0.0011:
        return "first"
    return "arrival" if s["sync"]["meets"] == "arrival" else "loudest"


def sync_error(energy, rate, s, sync):
    """How late (ms) the measured moment is against the sync point; for parts, None when nothing starts there."""
    kind = kind_of(s)
    if kind != "parts":
        return moment(energy, rate, kind) - 1000 * sync
    e, at = window(energy, round(0.005 * rate))
    t = 1000 * at / rate - 1000 * sync
    near, before = np.abs(t) <= FRAME / 2, (t < -FRAME / 2) & (t >= -FRAME / 2 - 30)
    rise = 10 * np.log10(max(e[near].max(initial=0), 1e-12) / max(e[before].mean() if before.any() else 0, 1e-12))
    return float(t[near][np.argmax(e[near])]) if rise >= 6 else None


def k_weighted(x):
    """ITU-R BS.1770 K-weighting at 48 kHz, applied as a frequency response on a padded signal."""
    n = 1 << int(np.ceil(np.log2(x.shape[1] + 2 * RATE)))
    z = np.exp(-2j * np.pi * np.arange(n // 2 + 1) / n)
    shelf = (1.53512485958697 - 2.69169618940638 * z + 1.19839281085285 * z**2) / (1 - 1.69065929318241 * z + 0.73248077421585 * z**2)
    high = (1 - z) ** 2 / (1 - 1.99004745483398 * z + 0.99007225036621 * z**2)
    return np.fft.irfft(np.fft.rfft(x, n) * shelf * high, n)[:, : x.shape[1] + RATE // 2]


def lufs(energy):
    return -0.691 + 10 * np.log10(max(float(energy), 1e-12))


def ffmpeg_levels(path):
    """Largest momentary loudness, true peak and stream format by FFmpeg. One second of silence each side fills its 400 ms window."""
    chain = "adelay=1000:all=1,apad=pad_dur=1,ebur128=peak=true:dualmono=true:metadata=1,ametadata=print:key=lavfi.r128.M:file=-"
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", chain, "-f", "null", "-"], capture_output=True, text=True, check=True)
    m = [float(v) for v in re.findall(r"r128\.M=(-?[\d.]+)", r.stdout)]
    codec, rate, layout = re.search(r"Stream #0:0.*?: Audio: (\w+).*?, (\d+) Hz, ([\w ]+)", r.stderr).groups()
    form = {"codec": codec, "rate": int(rate), "channels": {"mono": 1, "stereo": 2}.get(layout) or int(layout.split()[0])}
    return max(m), float(re.search(r"True peak:\s+Peak:\s+(-?[\d.]+|-inf)", r.stderr)[1]), form


def measure(job):
    s, path = job
    x, rate, width, ints = read(path)
    peak = float(np.abs(x).max())
    energy = (x**2).mean(axis=0)
    k = (k_weighted(x) ** 2).sum(axis=0) * (2 if len(x) == 1 else 1)
    sums = np.concatenate([[0], np.cumsum(np.pad(k, (19200, 0)))])
    grid = np.arange(19200, len(sums), 4800)
    m_ff, tp_ff, form = ffmpeg_levels(path)
    ms = (x**2).mean(axis=1)
    out = {
        "id": s["id"], "kind": kind_of(s), **form,
        "seconds": x.shape[1] / rate, "low bits used": bool(width == 3 and (ints & 255).any()), "equal channels": bool(len(x) == 2 and (x[0] == x[1]).all()),
        "lufs150": lufs(window(k, 7200)[0].max()), "m400": lufs((sums[grid] - sums[grid - 19200]).max() / 19200), "m400 ffmpeg": m_ff, "tp": tp_ff,
        "sample peak": db(peak), "sync error": sync_error(energy, rate, s, s["sync"]["at"]), "sync error, moved": sync_error(energy, rate, s, s["sync"]["at"] + 0.1),
        "file start error": sync_error(energy, rate, s, 0), "half level": moment(energy, rate, "impact"),
        "dc": float(np.abs(x.mean(axis=1)).max()), "first": float(np.abs(x[:, 0]).max()), "last": float(np.abs(x[:, -1]).max()),
        "tail": db(np.abs(x[:, -rate // 1000:]).max()) - db(peak),
        "fold": 10 * np.log10((x.mean(axis=0) ** 2).mean() / energy.mean()) if len(x) == 2 else 0.0,
        "balance": 10 * np.log10(ms[0] / ms[1]) if len(x) == 2 else 0.0,
    }
    return {key: float(v) if isinstance(v, np.floating) else v for key, v in out.items()}


def failures(s, m, sync="sync error"):
    """The per-file checks this measurement fails against its record."""
    ok = {
        "format": (m["codec"], m["rate"], m["channels"], m["low bits used"], m["equal channels"]) == ("pcm_s24le", RATE, s["channels"], True, False),
        "length": abs(m["seconds"] - s["duration"]) <= 0.001,
        "loudness": abs(m["lufs150"] - s["level"]["lufs"]) <= 0.3,
        "true-peak": abs(m["tp"] - s["level"]["true_peak_dbtp"]) <= 0.5 and m["tp"] <= -2.9,
        "sync": m[sync] is not None and abs(m[sync]) <= LIMIT[m["kind"]],
        "dc": m["dc"] < 0.001,
        "edges": max(m["first"], m["last"]) < 0.001 and m["tail"] <= -40,
        "mono-fold": m["fold"] >= -3,
        "mono-centred": abs(m["balance"]) <= 1,
    }
    return [name for name, good in ok.items() if not good]
