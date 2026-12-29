"""Draw the source scene and write reference files with codecs that share no code with hdrify."""
import os
import imagecodecs
import numpy as np
import OpenEXR
import rgbe

W, H = 387, 261
OUT = "output/in"
CODECS = ["none", "rle", "zips", "zip", "piz", "pxr24", "b44", "b44a", "dwaa", "dwab"]


def comp(name):
    return getattr(OpenEXR, ("NO" if name == "none" else name.upper()) + "_COMPRESSION")


def scene():
    y, x = np.mgrid[0:H, 0:W].astype(np.float64)
    v = y / H
    sky = np.stack([0.25 + 0.6 * v, 0.45 + 0.5 * v, 1.1 - 0.4 * v], -1)
    ground = np.stack([0.006 + 0.02 * x / W, 0.005 + 0.01 * v, 0.003 + 0.004 * v], -1)
    img = np.where((v < 0.62)[..., None], sky, ground)
    d2 = (x - 270) ** 2 + (y - 60) ** 2
    img += np.exp(-d2 / 700)[..., None] * np.array([9.0, 6.0, 3.0])
    img[d2 < 50] = [5000.0, 4200.0, 3000.0]
    for i, c in enumerate([[1, 0, 0], [0, 1, 0], [0, 0, 1], [4, 4, 4], [0.18, 0.18, 0.18], [0, 0, 0]]):
        img[190:225, 20 + 40 * i:50 + 40 * i] = c
    grain = np.random.default_rng(11).uniform(0.97, 1.03, (H, W, 1))
    rgba = np.concatenate([img * grain, (x / (W - 1))[..., None]], -1)
    return rgba.astype(np.float32)


def write(path, channels, codec="zip", **header):
    with OpenEXR.File({"compression": comp(codec), "type": OpenEXR.scanlineimage, **header}, channels) as f:
        f.write(f"{OUT}/{path}")


def chroma(*v):
    return tuple(float(n) for n in v)


def main():
    os.makedirs(OUT, exist_ok=True)
    s = scene()
    s.tofile(f"{OUT}/scene.f32")
    for c in CODECS:
        write(f"{c}-float.exr", {"RGBA": s}, c)
        write(f"{c}-half.exr", {"RGBA": s.astype(np.float16)}, c)
    # Specials: one value per column block, float and half.
    sp = np.ones((9, 16, 4), np.float32)
    sp[:, :8, 0] = [-1.5, -0.001, np.inf, -np.inf, np.nan, 6e-8, 3e-5, 0.0]
    sp.tofile(f"{OUT}/special.f32")
    write("special-float.exr", {"RGBA": sp}, "none")
    write("special-half.exr", {"RGBA": sp.astype(np.float16)}, "zip")
    # A crop: data window starts at (40, 100) inside a larger display window.
    win = ((np.array([40, 100], np.int32), np.array([40 + W - 1, 100 + H - 1], np.int32)))
    disp = ((np.array([0, 0], np.int32), np.array([499, 399], np.int32)))
    over = ((np.array([-20, -10], np.int32), np.array([W - 21, H - 11], np.int32)))
    write("overscan.exr", {"RGBA": s}, "zip", dataWindow=over, displayWindow=disp)
    write("window.exr", {"RGBA": s}, "zip", dataWindow=win, displayWindow=disp)
    small = s[:64, 200:300].copy()  # the wheel writes wrong pixels from a non-contiguous slice, silently
    write("rec2020.exr", {"RGBA": small}, chromaticities=chroma(.708, .292, .170, .797, .131, .046, .3127, .3290))
    write("p3.exr", {"RGBA": small}, chromaticities=chroma(.680, .320, .265, .690, .150, .060, .3127, .3290))
    write("acescg.exr", {"RGBA": small}, chromaticities=chroma(.713, .293, .165, .830, .128, .044, .32168, .33767))
    write("tiled.exr", {"RGBA": small}, type=OpenEXR.tiledimage, tiles=OpenEXR.TileDescription())
    write("layer.exr", {f"beauty.{c}": small[..., i].copy() for i, c in enumerate("RGB")})
    write("depth.exr", {"RGB": small[..., :3].copy(), "depth.Z": small[..., 0].copy() * 10})
    luma = small[..., :3] @ np.array([.2126, .7152, .0722], np.float32)
    ry, by = ((small[..., i] - luma) / np.maximum(luma, 1e-6) for i in (0, 2))
    # Full resolution: the OpenEXR wheel refuses to write subsampled chroma.
    write("lumachroma.exr", {"Y": luma, "RY": ry, "BY": by})
    parts = [OpenEXR.Part({"compression": OpenEXR.ZIP_COMPRESSION, "type": OpenEXR.scanlineimage}, {"RGBA": small}, n)
             for n in ("a", "b")]
    with OpenEXR.File(parts) as f:
        f.write(f"{OUT}/multipart.exr")
    rgb = s[..., :3].astype(np.float64)
    for name, data in {"flat": rgbe.encode_flat(rgb), "rle": rgbe.encode_rle(rgb)}.items():
        open(f"{OUT}/{name}.hdr", "wb").write(data)
    jxl = dict(photometric="RGB", hasalpha=True, transfer="LINEAR", perceptualheuristics=False)
    open(f"{OUT}/lossless.jxl", "wb").write(imagecodecs.jpegxl_encode(s, lossless=True, **jxl))
    open(f"{OUT}/lossy.jxl", "wb").write(imagecodecs.jpegxl_encode(np.clip(s, 0, 1), distance=1.0, **jxl))
    hdr = np.clip(s, 0, 49).astype(np.float16)
    hdr[..., 3] = 1
    open(f"{OUT}/libultrahdr.jpg", "wb").write(imagecodecs.ultrahdr_encode(hdr, 95))


if __name__ == "__main__":
    main()
