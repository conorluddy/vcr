"""Measurements that owe nothing to plinkfx: FFmpeg for loudness and true peak, numpy for the rest. Run it to measure output/all."""
import hashlib, json, re, subprocess, wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np

RATE = 48000
db = lambda v: 20 * np.log10(max(float(v), 1e-9))


def read(path):
    with wave.open(str(path)) as w:
        return np.frombuffer(w.readframes(w.getnframes()), "<i2") / 32768, w.getframerate()


def write(path, x, rate=RATE):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
        w.writeframes(np.round(np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    return path


def true_peak(x):
    """Peak after 8x band-limited (FFT) interpolation, dBTP."""
    n = 2048 * int(np.ceil((len(x) + 512) / 2048))
    X = np.fft.rfft(x.astype("f4"), n)
    X[-1] /= 2
    return db(np.abs(np.fft.irfft(X, 8 * n) * 8).max())


def ffmpeg(files):
    """One FFmpeg process, many files: stream format, loudest 400 ms (padded with silence) and true peak."""
    cmd = ["ffmpeg", "-nostdin", "-hide_banner"]
    for f in files:
        cmd += ["-i", str(f)]
    cmd += ["-filter_complex", ";".join(f"[{i}:a]apad=pad_dur=0.6,ebur128=peak=true:framelog=info[o{i}]" for i in range(len(files)))]
    for i in range(len(files)):
        cmd += ["-map", f"[o{i}]", "-f", "null", "-"]
    log = subprocess.run(cmd, capture_output=True, text=True, check=True).stderr
    formats = {int(i): f for i, f in re.findall(r"Stream #(\d+):0: Audio: (.+)", log) if "pcm_s16le (" in f or "[1][0]" in f}
    momentary, peaks, current = {}, {}, None
    for line in log.splitlines():
        if m := re.search(r"Parsed_ebur128_(\d+) @", line):
            current = int(m[1]) // 2
        if m := re.search(r" M:\s*(-?[\d.]+)", line):
            momentary[current] = max(momentary.get(current, -120.7), float(m[1]))
        elif m := re.match(r"\s*Peak:\s*(-?[\d.]+)", line):
            peaks[current] = float(m[1])
    return [{"format": formats[i], "momentary": momentary[i], "ff_peak": peaks[i]} for i in range(len(files))]


def measure(path, heard):
    x, rate = read(path)
    a = np.abs(x)
    ms = lambda i: float(i) / rate * 1000
    steps = np.abs(np.diff(x))
    return {**heard, "sha": hashlib.sha256(path.read_bytes()).hexdigest(), "rate": rate, "seconds": len(x) / rate,
            "full": int((a >= 32767 / 32768).sum()), "tp": true_peak(x), "dc": float(x.mean()),
            "first": float(a[0]), "last": float(a[-1]), "end_db": db(a[-rate // 1000:].max()) - db(a.max()),
            "seam_ok": bool(abs(x[0] - x[-1]) <= np.quantile(steps, 0.999)),
            "audible": ms(np.argmax(a > 10 ** (-50 / 20))), "hit": ms(np.argmax(a >= a.max() / 2)), "peak_at": ms(a.argmax())}


def batch(files):
    return {f.stem: measure(f, r) for f, r in zip(files, ffmpeg(files))}


if __name__ == "__main__":
    files = sorted(Path("output/all").glob("*/*.wav"))
    with ThreadPoolExecutor(3) as pool:
        done = pool.map(batch, [files[i:i + 40] for i in range(0, len(files), 40)])
        Path("output/measured.json").write_text(json.dumps({k: v for part in done for k, v in part.items()}))
