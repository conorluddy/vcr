"""Encode numbered frames with PyAV, fetch frame N in any order, and check both against system ffmpeg and the BT.709 formula."""
import ctypes
import json
import random
import subprocess
from fractions import Fraction
from pathlib import Path

import av
import numpy as np
from av.video.reformatter import ColorPrimaries, ColorRange, Colorspace, ColorTrc

W, H, COUNT, GOP = 320, 180, 100, 48
RATE = Fraction(30000, 1001)
OUT = Path("output")
PATCHES = [(255, 0, 0), (0, 255, 0), (0, 0, 255), (0, 255, 255), (255, 0, 255), (255, 255, 0), (255, 255, 255), (0, 0, 0)]


def picture(n):
    """Colour patches, the frame number in 40 px bits, the inverted number, and a moving bar."""
    rgb = np.full((H, W, 3), 60, np.uint8)
    for i, colour in enumerate(PATCHES):
        bit = (n >> (7 - i)) & 1
        rgb[0:60, i * 40:i * 40 + 40] = colour
        rgb[60:110, i * 40:i * 40 + 40] = 255 * bit
        rgb[110:160, i * 40:i * 40 + 40] = 255 * (1 - bit)
    rgb[160:, n * 3:n * 3 + 20] = 220
    return rgb


def read_number(planes):
    """Read the number from the luma rows of a yuv420p array; None if the two rows disagree."""
    row = lambda y: sum(int(planes[y, i * 40 + 20] > 126) << (7 - i) for i in range(8))
    return row(85) if row(85) == 255 - row(135) else None


def encode(path, numbers, flush=True, convert=True):
    """Write frames in-process. convert=False leaves the RGB to YUV step to PyAV's default."""
    with av.open(str(path), "w", container_options={"movflags": "+faststart"}) as out:
        stream = out.add_stream("libx264", rate=RATE, options={"crf": "12", "bf": "3", "b_strategy": "0", "sc_threshold": "0"})
        ctx = stream.codec_context
        ctx.width, ctx.height, ctx.pix_fmt, ctx.gop_size = W, H, "yuv420p", GOP
        ctx.colorspace, ctx.color_range = Colorspace.ITU709, ColorRange.MPEG
        ctx.color_primaries, ctx.color_trc = ColorPrimaries.BT709, ColorTrc.BT709
        for position, n in enumerate(numbers):
            frame = av.VideoFrame.from_ndarray(picture(n), format="rgb24")
            if convert:
                frame = frame.reformat(format="yuv420p", dst_colorspace=Colorspace.ITU709, dst_color_range=ColorRange.MPEG)
            frame.pts, frame.time_base = position, 1 / RATE
            out.mux(stream.encode(frame))
        if flush:
            out.mux(stream.encode())


def fetch(container, n):
    """Exact frame n: seek to the keyframe at or before it, then decode forward to its timestamp."""
    stream = container.streams.video[0]
    target = round(n / stream.average_rate / stream.time_base)
    container.seek(target, stream=stream)
    for frame in container.decode(stream):
        if frame.pts >= target:
            return frame if frame.pts == target else None
    return None


def naive(container, n):
    stream = container.streams.video[0]
    container.seek(round(n / stream.average_rate / stream.time_base), stream=stream)
    return next(container.decode(stream))


def numbers_seen(path, getter, order):
    with av.open(str(path)) as container:
        frames = {n: getter(container, n) for n in order}
    return frames, {n: None if f is None else read_number(f.to_ndarray()) for n, f in frames.items()}


def probe(path):
    command = ["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_streams", "-show_frames", "-of", "json", str(path)]
    data = json.loads(subprocess.run(command, check=True, capture_output=True, text=True).stdout)
    return data["streams"][0], data["frames"]


def system_decode(path, pix_fmt):
    command = ["ffmpeg", "-v", "error", "-i", str(path), "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", pix_fmt, "-"]
    raw = np.frombuffer(subprocess.run(command, check=True, capture_output=True).stdout, np.uint8)
    return raw.reshape(-1, H, W, 3) if pix_fmt == "rgb24" else raw.reshape(-1, H * 3 // 2, W)


def limited_yuv(rgb, kr, kb):
    """Textbook 8-bit limited-range Y'CbCr from the matrix's two luma weights."""
    r, g, b = (c / 255 for c in rgb)
    y = kr * r + (1 - kr - kb) * g + kb * b
    return 16 + 219 * y, 128 + 224 * (b - y) / (2 * (1 - kb)), 128 + 224 * (r - y) / (2 * (1 - kr))


def colour_errors(path):
    """Largest patch-centre error of the stored planes against each matrix, and of system ffmpeg's RGB against the source."""
    planes, rgb = system_decode(path, "yuv420p")[10], system_decode(path, "rgb24")[10]
    u, v = planes[H:H + H // 4].reshape(H // 2, W // 2), planes[H + H // 4:].reshape(H // 2, W // 2)
    stored = [(planes[30, i * 40 + 20], u[15, i * 20 + 10], v[15, i * 20 + 10]) for i in range(8)]
    error = lambda kr, kb: max(abs(float(a) - b) for s, c in zip(stored, PATCHES) for a, b in zip(s, limited_yuv(c, kr, kb)))
    seen = max(abs(int(a) - b) for i, c in enumerate(PATCHES) for a, b in zip(rgb[30, i * 40 + 20], c))
    return {"bt709": round(error(0.2126, 0.0722), 2), "bt601": round(error(0.299, 0.114), 2), "rgb": seen}


def moov_first(path):
    data, at, names = path.read_bytes(), 0, []
    while at < len(data):
        names.append(data[at + 4:at + 8].decode())
        at += int.from_bytes(data[at:at + 4], "big")
    return names.index("moov") < names.index("mdat")


def float_rate_rejected():
    with av.open(str(OUT / "float.mp4"), "w") as out:
        try:
            out.add_stream("libx264", rate=29.97)
        except AttributeError:
            return True
    return False


def bundled_ffmpeg():
    package = Path(av.__file__).parent
    libs = next(p for p in (package.parent / "av.libs", package / ".dylibs") if p.is_dir())  # Linux, macOS (macOS not run)
    avcodec = ctypes.CDLL(str(next(libs.glob("libavcodec*"))))
    text = {}
    for name in ("avcodec_license", "avcodec_configuration"):
        getattr(avcodec, name).restype = ctypes.c_char_p
        text[name] = getattr(avcodec, name)().decode()
    dist = next(package.parent.glob("av-*.dist-info"))
    return {
        "ffmpeg": av.ffmpeg_version_info,
        "reports_itself_as": text["avcodec_license"],
        "enable_gpl_flag": "--enable-gpl" in text["avcodec_configuration"],
        "ships": sorted({p.name.split("-")[0].split(".")[0] for p in libs.iterdir() if p.name.startswith(("libx264", "libx265"))}),
        "licence_files_in_wheel": sorted(p.name for p in (dist / "licenses").iterdir()),
    }, text


order = list(range(COUNT))
random.Random(7).shuffle(order)
clip, unflushed, mistagged, dropped = (OUT / f"{name}.mp4" for name in ("clip", "unflushed", "mistagged", "dropped"))
encode(clip, range(COUNT))
encode(unflushed, range(COUNT), flush=False)
encode(mistagged, range(COUNT), convert=False)
encode(dropped, [n for n in range(COUNT) if n != 40])

stream, frames = probe(clip)
base = Fraction(stream["time_base"])
fetched, seen = numbers_seen(clip, fetch, order)
_, first = numbers_seen(clip, naive, order)
_, wrong = numbers_seen(dropped, fetch, order)
reference = system_decode(clip, "yuv420p")
good, bad = colour_errors(clip), colour_errors(mistagged)
kept = int(probe(unflushed)[0]["nb_read_frames"])
library, details = bundled_ffmpeg()

result = {
    "version": av.__version__,
    "stream": {key: stream.get(key) for key in ("codec_name", "width", "height", "pix_fmt", "r_frame_rate", "avg_frame_rate", "nb_read_frames", "color_space", "color_transfer", "color_primaries", "color_range")},
    "moov_before_mdat": moov_first(clip),
    "timestamps_exact": [f["pts"] * base for f in frames] == [n / RATE for n in range(COUNT)],
    "keyframes": [n for n, f in enumerate(frames) if f["key_frame"]],
    "has_b_frames": any(f["pict_type"] == "B" for f in frames),
    "shuffled_fetch_correct": sum(seen[n] == n for n in order),
    "same_bytes_as_system_ffmpeg": sum(np.array_equal(fetched[n].to_ndarray(), reference[n]) for n in order),
    "system_ffmpeg_numbers_correct": sum(read_number(reference[n]) == n for n in order),
    "naive_seek_wrong": sum(first[n] != n for n in order),
    "naive_seek_returns_previous_keyframe": all(first[n] == n // GOP * GOP for n in order),
    "unflushed_loses_tail": kept < COUNT,
    "colour_planes_match_bt709": good["bt709"] <= 2,
    "colour_rgb_within_4": good["rgb"] <= 4,
    "default_conversion_ignores_bt709_tags": bad["rgb"] > 10 and bad["bt601"] <= 2 < bad["bt709"],
    "dropped_frame_wrong_numbers": sorted(n for n in order if wrong[n] != n) == list(range(40, COUNT)),
    "float_rate_rejected": float_rate_rejected(),
    "bundled_ffmpeg": library,
}
measured = {"unflushed_frames": kept, "colour_error_converted": good, "colour_error_default": bad, "system_ffmpeg": subprocess.run(["ffmpeg", "-version"], capture_output=True, text=True).stdout.splitlines()[0], **details}
(OUT / "measured.json").write_text(json.dumps(measured, indent=2) + "\n")
(OUT / "result.json").write_text(json.dumps(result, indent=2) + "\n")

# Contact sheet: fetched frames 0, 47, 48, 71, 99; what naive seeking gives for 71; and the mistagged clip, all as system ffmpeg shows them.
shown, off = system_decode(clip, "rgb24"), system_decode(mistagged, "rgb24")
sheet = np.hstack([np.vstack([shown[0], shown[47], shown[48]]), np.vstack([shown[71], shown[first[71]], shown[99]]), np.vstack([off[0], off[71], off[99]])])
for column, frame in enumerate((0, 47, 48)):
    sheet[H * column:H * (column + 1), :W] = fetched[frame].to_ndarray(format="rgb24")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W * 3}x{H * 3}", "-i", "-", str(OUT / "contact.png")], input=sheet.tobytes(), check=True)

assert result["stream"] == {"codec_name": "h264", "width": W, "height": H, "pix_fmt": "yuv420p", "r_frame_rate": "30000/1001", "avg_frame_rate": "30000/1001", "nb_read_frames": "100", "color_space": "bt709", "color_transfer": "bt709", "color_primaries": "bt709", "color_range": "tv"}, result
assert result["keyframes"] == [0, 48, 96] and result["naive_seek_wrong"] == 97, result
assert all(result[key] == COUNT for key in ("shuffled_fetch_correct", "same_bytes_as_system_ffmpeg", "system_ffmpeg_numbers_correct")), result
assert not [key for key, value in result.items() if value is False], result
