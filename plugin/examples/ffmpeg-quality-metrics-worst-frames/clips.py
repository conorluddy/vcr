"""Author the master, encode it, damage six known frames and write the clips the probes need."""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter

WIDTH, HEIGHT, FPS, FRAMES, BLACK = 640, 360, 24, 72, 4
NOISE = {12: 4, 24: 8, 36: 16}
BLUR, PATCH, STALE = 45, 54, 63
FRAME_BYTES = WIDTH * HEIGHT * 3 // 2
LOSSLESS = ("-c:v", "libx264", "-preset", "ultrafast", "-qp", 0)

out = Path(sys.argv[1])
ffmpeg = sys.argv[2]


def run(args: list, data: bytes | None = None) -> bytes:
    return subprocess.run([ffmpeg, "-v", "error", "-y", *map(str, args)], input=data, stdout=subprocess.PIPE, check=True).stdout


def store(name: str, frames: np.ndarray, codec=LOSSLESS, rate=FPS, threads=4) -> None:
    """Lossless unless another codec is given."""
    run(["-f", "rawvideo", "-pix_fmt", "yuv420p", "-s", f"{WIDTH}x{HEIGHT}", "-r", rate, "-i", "-",
         "-threads", threads, *codec, "-pix_fmt", "yuv420p", out / name], frames.tobytes())


def decode(name: str) -> np.ndarray:
    raw = run(["-i", out / name, "-f", "rawvideo", "-pix_fmt", "yuv420p", "-"])
    return np.frombuffer(raw, np.uint8).reshape(-1, FRAME_BYTES).copy()


def make_master() -> np.ndarray:
    rng = np.random.default_rng(7)
    grain = gaussian_filter(rng.standard_normal((HEIGHT, WIDTH * 2)), 1.6, mode="wrap")
    grain *= 14 / grain.std()
    y, x = np.mgrid[0:HEIGHT, 0:WIDTH]
    frames = np.zeros((FRAMES, FRAME_BYTES), np.uint8)
    frames[:, :WIDTH * HEIGHT] = 16
    frames[:, WIDTH * HEIGHT:] = 128
    for n in range(BLACK, FRAMES):
        luma = 125 + 30 * np.sin((x + 3 * n) / 47) * np.cos((y - n) / 31) + grain[:, 4 * n:4 * n + WIDTH].clip(-35, 35)
        left, top = 40 + 6 * n, 60 + int(50 * np.sin(n / 9))
        luma[top:top + 90, left:left + 90] = 70 + 120 * (((x + y)[:90, :90] // 9) % 2)
        chroma = [128 + 40 * np.sin((x[::2, ::2] + 2 * n) / 60 + p) for p in (0, 2)]
        planes = [luma, *chroma]
        frames[n] = np.concatenate([np.rint(p).clip(24, 230).astype(np.uint8).ravel() for p in planes])
    return frames


def damage(clean: np.ndarray) -> np.ndarray:
    rng = np.random.default_rng(11)
    bad, size = clean.copy(), WIDTH * HEIGHT
    for n, amount in NOISE.items():
        # The sign is random except where it would leave 0 to 255, so the change is exactly `amount` everywhere.
        luma = clean[n, :size].astype(int)
        sign = rng.choice([-1, 1], size)
        sign[luma + sign * amount > 255] = -1
        sign[luma + sign * amount < 0] = 1
        bad[n, :size] = luma + sign * amount
    blurred = gaussian_filter(clean[BLUR, :size].reshape(HEIGHT, WIDTH).astype(float), 3)
    bad[BLUR, :size] = np.rint(blurred).ravel()
    bad[PATCH, :size].reshape(HEIGHT, WIDTH)[200:290, 100:260] = 128
    bad[STALE] = clean[STALE - 3]
    return bad


def main() -> None:
    master = make_master()
    store("master.mp4", master)
    assert np.array_equal(decode("master.mp4"), master), "the master is not lossless"
    store("encode.mp4", master, ("-c:v", "libx264", "-preset", "veryfast", "-crf", 20), threads=1)
    clean = decode("encode.mp4")
    bad = damage(clean)
    store("damaged.mp4", bad)
    assert np.array_equal(decode("damaged.mp4"), bad), "the damaged clip is not lossless"
    for name, frames in (("master", master), ("clean", clean), ("damaged", bad)):
        np.save(out / f"{name}.npy", frames)
    # Probes.
    late = np.concatenate([bad[1:], bad[-1:]])
    store("late.mp4", late)
    np.save(out / "late.npy", late)
    store("short.mp4", bad[:-1])
    store("short.mkv", bad[:-1])
    store("master.mkv", master)
    store("late-short.mkv", bad[1:])
    store("half-rate.mp4", bad[::2], rate=FPS // 2)
    store("tagged-25.mp4", bad, rate=25)
    store("master 12 fps.mp4", master)
    source = ["-i", out / "master.mp4", "-vf"]
    to_full = "scale=in_range=tv:out_range=pc,format=yuv420p"
    run([*source, "scale=320:180", *LOSSLESS, out / "small.mp4"])
    run([*source, to_full, "-color_range", "pc", *LOSSLESS, out / "full-range.mp4"])
    run([*source, f"{to_full},setparams=range=tv", "-color_range", "tv", *LOSSLESS, out / "full-range-mistagged.mp4"])
    run([*source, "format=yuv420p10le", "-c:v", "ffv1", out / "ten-bit.mkv"])
    whole = (out / "master.mkv").read_bytes()
    (out / "cut.mkv").write_bytes(whole[:len(whole) // 2])


main()
