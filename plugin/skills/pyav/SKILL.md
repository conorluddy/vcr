---
name: pyav
description: Encode NumPy frames to video in-process and fetch exact frame N from a clip in Python with PyAV. Load when a Python step needs frames without pipes or temporary images; use ffmpeg for command-line encodes and node-av in Node.
---

# PyAV

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- Use it when frames must pass through your own Python code. For a plain encode or filter graph, use `ffmpeg`; in Node, `node-av`.
- The wheel bundles its own FFmpeg (9.1 here), separate from the system one.
- Evidence covers 19.1.0 with libx264 `yuv420p` MP4 on Linux x86_64 only.
- Licence: the bindings are BSD-3-Clause, but the wheel ships GPL libx264 and libx265 while its FFmpeg reports LGPL. Review before redistributing it.

## Capability map
| Area | Official reference | VCR |
| --- | --- | --- |
| Containers, `seek`, `decode` | [Containers](https://pyav.basswood.io/docs/stable/api/container.html) | MP4 tested |
| Frames, NumPy, `reformat` | [Video](https://pyav.basswood.io/docs/stable/api/video.html) | RGB and `yuv420p` tested |
| Encoding | [Cookbook](https://pyav.basswood.io/docs/stable/cookbook/numpy.html) | libx264 tested |
| Audio, filters, subtitles, hardware codecs | [Documentation](https://pyav.basswood.io/docs/stable/) | untested |

## Install and doctor
```sh
python3 -m venv .venv && .venv/bin/pip install av==19.1.0 numpy==2.5.5   # Python 3.12+
.venv/bin/python -c "import av; print(av.__version__, av.ffmpeg_version_info)"
```

## Smoke test
```sh
cd examples/pyav-frame-access && ./run.sh
# expect: pyav-frame-access: OK
```
It needs system `ffmpeg` and `ffprobe` as independent checkers.

## Recipe: write frames
```python
from fractions import Fraction
import av
rate = Fraction(30000, 1001)
with av.open("clip.mp4", "w", container_options={"movflags": "+faststart"}) as out:
    stream = out.add_stream("libx264", rate=rate, options={"crf": "12"})
    ctx = stream.codec_context
    ctx.width, ctx.height, ctx.pix_fmt = 320, 180, "yuv420p"
    ctx.colorspace = ctx.color_range = ctx.color_primaries = ctx.color_trc = 1  # tags: BT.709, limited
    for n, rgb in enumerate(frames):  # uint8 arrays, height x width x 3
        frame = av.VideoFrame.from_ndarray(rgb, format="rgb24")
        frame = frame.reformat(format="yuv420p", dst_colorspace=1, dst_color_range=1)  # pixels
        frame.pts, frame.time_base = n, 1 / rate
        out.mux(stream.encode(frame))
    out.mux(stream.encode())  # flush
```
- **Tag and convert.** Tags alone do not choose the matrix: the default conversion is BT.601, and colours came out up to 40 of 255 wrong. See `DELIVERY-COLOR-TAGS`, `DELIVERY-COLOR-MATRIX-MATH` and `DELIVERY-RANGE-LIMITED`.
- **Flush.** Without the last line, 41 of 100 frames were missing and nothing raised an error.

## Recipe: fetch frame N
```python
def fetch(container, n):
    stream = container.streams.video[0]
    target = round(n / stream.average_rate / stream.time_base)
    container.seek(target, stream=stream)  # lands on the keyframe at or before
    for frame in container.decode(stream):
        if frame.pts >= target:
            return frame if frame.pts == target else None
```
- Correct for 100 of 100 frames in shuffled order. Taking the first frame after `seek` was wrong for 97.
- Assumes a constant rate and a first timestamp of 0; other files are untested.
- `frame.to_ndarray(format="rgb24")` gives RGB; with no format you get the stored planes.

## Troubleshooting
- `'float' object has no attribute 'numerator'`: pass `rate` as a `Fraction` or an integer.
- Clip shorter than expected: the flush is missing.
- Reds look orange: the file is tagged BT.709 but holds BT.601 pixels; add the `reformat` arguments.
- No B-frames despite `bf`: x264 chose none for flat art. `b_strategy=0` forced them in the fixture.

## Official docs
- [PyAV documentation](https://pyav.basswood.io/docs/stable/)
- [Repository](https://github.com/PyAV-Org/PyAV)
