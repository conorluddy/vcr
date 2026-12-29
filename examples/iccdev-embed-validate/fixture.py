"""Embed, validate and extract ICC profiles with iccDEV; judge the files with our own parsers and Pillow.

Usage: fixture.py <iccDEV Tools dir> <work dir> <facts.json>
"""
import hashlib
import io
import json
import re
import struct
import subprocess
import sys
import zlib
from pathlib import Path

from PIL import Image, ImageCms, ImageDraw, features

TOOLS, WORK, FACTS = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
ICC_MARK = b"ICC_PROFILE\0"

# --- colour maths, typed from memory of the published standards -------------------------------------------------
D50 = (0.9642, 1.0, 0.8249)
D65_XY = (0.3127, 0.3290)
P3_XY = ((0.680, 0.320), (0.265, 0.690), (0.150, 0.060))
SRGB_XY = ((0.64, 0.33), (0.30, 0.60), (0.15, 0.06))
VALID = {"exit": 0, "verdict": "Profile is valid"}
PLAIN = "VCR plain RGB"
BRADFORD = ((0.8951, 0.2664, -0.1614), (-0.7502, 1.7135, 0.0367), (0.0389, -0.0685, 1.0296))


def mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(len(b))) for j in range(len(b[0]))] for i in range(len(a))]


def apply(m, v):
    return [sum(m[i][k] * v[k] for k in range(3)) for i in range(3)]


def inverse(m):
    (a, b, c), (d, e, f), (g, h, i) = m
    det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
    adj = ((e * i - f * h, c * h - b * i, b * f - c * e),
           (f * g - d * i, a * i - c * g, c * d - a * f),
           (d * h - e * g, b * g - a * h, a * e - b * d))
    return [[x / det for x in row] for row in adj]


def xyz_of(xy):
    return [xy[0] / xy[1], 1.0, (1 - xy[0] - xy[1]) / xy[1]]


def adaptation():
    src, dst = apply(BRADFORD, xyz_of(D65_XY)), apply(BRADFORD, D50)
    scale = [[dst[i] / src[i] if i == j else 0.0 for j in range(3)] for i in range(3)]
    return mul(inverse(BRADFORD), mul(scale, BRADFORD))


def rgb_to_xyz_d50(primaries):
    columns = [list(row) for row in zip(*(xyz_of(p) for p in primaries))]
    gain = apply(inverse(columns), xyz_of(D65_XY))
    return mul(adaptation(), [[columns[i][j] * gain[j] for j in range(3)] for i in range(3)])


def decode_srgb(v):
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def encode_srgb(v):
    v = min(1.0, max(0.0, v))
    return 12.92 * v if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055


WIDE_TO_SRGB = mul(inverse(rgb_to_xyz_d50(SRGB_XY)), rgb_to_xyz_d50(P3_XY))


def formula(rgb):
    """Wide RGB in 0..1 to sRGB in 0..1, clipped."""
    return [encode_srgb(v) for v in apply(WIDE_TO_SRGB, [decode_srgb(c) for c in rgb])]


# --- profiles, byte by byte -------------------------------------------------------------------------------------
def s15(*values):
    return b"".join(struct.pack(">i", round(v * 65536)) for v in values)


def mluc(text):
    data = text.encode("utf-16-be")
    return b"mluc" + struct.pack(">IIIHHII", 0, 1, 12, 0x656E, 0x5553, len(data), 28) + data


def xyz_tag(values):
    return b"XYZ " + bytes(4) + s15(*values)


def with_id(profile):
    p = bytearray(profile)
    p[84:100] = bytes(16)
    blank = bytearray(p)
    blank[44:48] = blank[64:68] = bytes(4)
    p[84:100] = hashlib.md5(blank).digest()
    return bytes(p)


def profile(name, primaries, large=False, skip=(), white=D50):
    m = rgb_to_xyz_d50(primaries)
    if large:
        table = [round(65535 * decode_srgb(i / 16383)) for i in range(16384)]
        curve = b"curv" + struct.pack(">II", 0, len(table)) + struct.pack(f">{len(table)}H", *table)
    else:
        curve = b"para" + struct.pack(">IHH", 0, 3, 0) + s15(2.4, 1 / 1.055, 0.055 / 1.055, 1 / 12.92, 0.04045)
    entries = [(b"desc", mluc(name)), (b"cprt", mluc("CC0 test profile")), (b"wtpt", xyz_tag(white)),
               (b"chad", b"sf32" + bytes(4) + s15(*(v for row in adaptation() for v in row)))]
    entries += [(tag, xyz_tag([row[i] for row in m])) for i, tag in enumerate((b"rXYZ", b"gXYZ", b"bXYZ"))]
    entries += [(tag, curve) for tag in (b"rTRC", b"gTRC", b"bTRC")]
    entries = [e for e in entries if e[0].decode() not in skip]
    offset = 132 + 12 * len(entries)
    table_bytes, body, shared = struct.pack(">I", len(entries)), b"", {}
    for tag, data in entries:
        if large or data not in shared:
            shared[data] = offset + len(body)
            body += data + bytes(-len(data) % 4)
        table_bytes += tag + struct.pack(">II", shared[data], len(data))
    size = 128 + len(table_bytes) + len(body)
    header = struct.pack(">I4sI4s4s4s6H4s", size, bytes(4), 0x04400000, b"mntr", b"RGB ", b"XYZ ",
                         2026, 1, 1, 0, 0, 0, b"acsp")
    header += bytes(28) + s15(*D50) + bytes(48)
    return with_id(header + table_bytes + body)


def tag_entry(p, tag):
    count = struct.unpack(">I", p[128:132])[0]
    for at in range(132, 132 + 12 * count, 12):
        if p[at:at + 4] == tag:
            return (at, *struct.unpack(">II", p[at + 4:at + 12]))
    raise KeyError(tag)


def patched(p, at, data, keep_id=False):
    out = p[:at] + data + p[at + len(data):]
    return out if keep_id else with_id(out)


def broken_profiles(good):
    """Twelve faults, each put into the sRGB profile, which passes validation without a warning."""
    desc_at, desc_offset, desc_size = tag_entry(good, b"desc")
    red_offset = tag_entry(good, b"rXYZ")[1]
    assert desc_size % 4 == 2, "the description must need padding"
    return {
        "bad-file-signature": patched(good, 36, b"xxxx"),
        "truncated-to-half": good[:len(good) // 2],
        "header-size-too-big": patched(good, 0, struct.pack(">I", len(good) + 64)),
        "header-illuminant-d65": patched(good, 68, s15(*xyz_of(D65_XY))),
        "no-copyright-tag": profile(PLAIN, SRGB_XY, skip=("cprt",)),
        "no-green-curve": profile(PLAIN, SRGB_XY, skip=("gTRC",)),
        "tag-past-end": patched(good, desc_at + 4, struct.pack(">I", len(good) + 1000)),
        "colorant-changed-stale-id": patched(good, red_offset + 8, s15(0.6), keep_id=True),
        "padding-not-zero": patched(good, desc_offset + desc_size, b"\x55\x55"),
        "colorant-wrong-type": patched(good, red_offset, b"text"),
        "reserved-header-bytes-set": patched(good, 100, b"\x01" * 28),
        "white-point-d65": profile(PLAIN, SRGB_XY, white=xyz_of(D65_XY)),
    }


# --- PNG and JPEG, read and written by hand ---------------------------------------------------------------------
def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def png_chunks(data):
    assert data[:8] == PNG_MAGIC
    at, out = 8, []
    while at < len(data):
        size, kind = struct.unpack(">I4s", data[at:at + 8])
        body = data[at + 8:at + 8 + size]
        assert struct.unpack(">I", data[at + 8 + size:at + 12 + size])[0] == zlib.crc32(kind + body)
        out.append((kind, body))
        at += 12 + size
    assert out[-1][0] == b"IEND"
    return out


def png_file(samples, width, height, depth, colour_type, extra=()):
    row = len(samples) // height
    raw = b"".join(b"\0" + samples[y * row:(y + 1) * row] for y in range(height))
    head = struct.pack(">IIBBBBB", width, height, depth, colour_type, 0, 0, 0)
    return (PNG_MAGIC + chunk(b"IHDR", head) + b"".join(chunk(k, d) for k, d in extra)
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def png_samples(data):
    """IHDR and unfiltered sample bytes of a non-interlaced 8 or 16 bit PNG."""
    chunks = png_chunks(data)
    head = chunks[0][1]
    width, height, depth, colour_type, _, _, interlace = struct.unpack(">IIBBBBB", head)
    assert interlace == 0 and depth in (8, 16)
    bpp = {2: 3, 6: 4}[colour_type] * depth // 8
    raw = zlib.decompress(b"".join(d for k, d in chunks if k == b"IDAT"))
    stride, previous, out = width * bpp, bytes(width * bpp), b""
    assert len(raw) == height * (stride + 1)
    for y in range(height):
        kind, line = raw[y * (stride + 1)], bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        for i in range(stride):
            left = line[i - bpp] if i >= bpp else 0
            up, corner = previous[i], previous[i - bpp] if i >= bpp else 0
            if kind == 4:
                guess = left + up - corner
                add = min((left, up, corner), key=lambda v: abs(guess - v))
            else:
                add = (0, left, up, (left + up) // 2)[kind]
            line[i] = (line[i] + add) & 255
        previous = bytes(line)
        out += previous
    return head, out


def png_profiles(data):
    found = []
    for kind, body in png_chunks(data):
        if kind == b"iCCP":
            name, rest = body.split(b"\0", 1)
            assert rest[0] == 0
            found.append((name.decode("latin-1"), zlib.decompress(rest[1:])))
    return found


def jpeg_parts(data):
    """Segments before the scan as (marker, payload), and everything from SOS on."""
    assert data[:2] == b"\xff\xd8"
    at, out = 2, []
    while data[at:at + 2] != b"\xff\xda":
        assert data[at] == 0xFF
        size = struct.unpack(">H", data[at + 2:at + 4])[0]
        out.append((data[at + 1], data[at + 4:at + 2 + size]))
        at += 2 + size
    return out, data[at:]


def is_icc(segment):
    return segment[0] == 0xE2 and segment[1].startswith(ICC_MARK)


def jpeg_profile(data):
    parts = [body for marker, body in jpeg_parts(data)[0] if is_icc((marker, body))]
    assert [p[12] for p in parts] == list(range(1, len(parts) + 1))
    assert all(p[13] == len(parts) for p in parts)
    return b"".join(p[14:] for p in parts), len(parts)


# --- the tool ---------------------------------------------------------------------------------------------------
def tool(name, *args):
    run = subprocess.run([TOOLS / f"I{name[1:]}" / name, *map(str, args)],
                         capture_output=True, timeout=20, check=False)
    return run.returncode, (run.stdout + run.stderr).decode("utf-8", "replace")


def validate(path):
    code, text = tool("iccDumpProfile", "-v", path)
    report = text.split("Validation Report\n", 1)[1].splitlines()
    return {"exit": code, "verdict": report[1].split(" for version")[0]}, [line for line in report[2:] if line.strip()]


def save(name, data):
    path = WORK / name
    path.write_bytes(data)
    return path


def embed(kind, source, icc, name):
    out = WORK / name
    code, text = tool(f"icc{kind}Dump", source, "--write-icc", icc, "--output", out)
    return code, text, out


def extract(kind, source, name):
    out = WORK / name
    code, _ = tool(f"icc{kind}Dump", source, out)
    return code, out.read_bytes() if out.exists() else None


# --- judging ----------------------------------------------------------------------------------------------------
def patch_error(icc):
    """Largest difference, in 8-bit code values, between LittleCMS through this profile and the formula."""
    steps = (0, 64, 128, 191, 255)
    patches = [(r, g, b) for r in steps for g in steps for b in steps]
    image = Image.new("RGB", (len(patches), 1))
    image.putdata(patches)
    result = ImageCms.profileToProfile(image, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile("sRGB"),
                                       renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC)
    got = result.tobytes()
    want = [255 * v for p in patches for v in formula([c / 255 for c in p])]
    return max(abs(a - b) for a, b in zip(got, want))


def littlecms_opens(icc):
    try:
        opened = ImageCms.ImageCmsProfile(io.BytesIO(icc))
        ImageCms.buildTransform(opened, ImageCms.createProfile("sRGB"), "RGB", "RGB")
        return True
    except (OSError, ImageCms.PyCMSError):
        return False


def picture(width=160, height=96):
    """Saturated patches above, ramps below: 8-bit RGB samples."""
    patches = [(255, 0, 0), (0, 255, 0), (0, 0, 255), (230, 140, 30), (200, 40, 120), (128, 128, 128)]
    out = bytearray()
    for y in range(height):
        for x in range(width):
            ramp = x * 255 // (width - 1)
            if y < 56:
                out += bytes(patches[x * len(patches) // width])
            else:
                out += bytes([(ramp, ramp, ramp), (ramp, 0, 0), (0, ramp, 0), (0, 0, ramp)][(y - 56) // 10])
    return bytes(out), width, height


def main():
    metrics, checks, recorded = {}, {}, {}
    good, large = profile("VCR Wide P3", P3_XY), profile("VCR Wide P3", P3_XY, large=True)
    other = profile(PLAIN, SRGB_XY)
    swapped = profile("VCR Wide P3", (P3_XY[1], P3_XY[0], P3_XY[2]))
    paths = {n: save(f"{n}.icc", d) for n, d in
             {"good": good, "large": large, "other": other, "swapped": swapped}.items()}

    version = tool("iccPngDump", "--version")[1].strip()
    metrics["versions"] = {"iccPngDump": version, "pillow": Image.__version__,
                           "littlecms": features.version("littlecms2")}

    # 1 and 2: validation
    verdicts = {n: validate(paths[n])[0] for n in ("good", "large", "other")}
    checks["good-valid"] = all(verdicts[n] == VALID for n in ("good", "large"))
    checks["srgb-valid"] = verdicts["other"] == VALID
    broken, broken_data = {}, broken_profiles(other)
    metrics["reports"] = {"good": validate(paths["good"])[1]}
    for name, data in broken_data.items():
        path = save(f"broken-{name}.icc", data)
        broken[name], metrics["reports"][name] = validate(path)
        broken[name]["has_error_or_noncompliant_line"] = any(
            line.startswith(("Error!", "NonCompliant!")) for line in metrics["reports"][name])
        broken[name]["exit_without_v"] = tool("iccDumpProfile", path)[0]
        broken[name]["littlecms_builds_transform"] = littlecms_opens(data)
    checks["broken-flagged"] = all(v["verdict"] != "Profile is valid" for v in broken.values())

    # 3, 4, 5 and 8: PNG
    rgb, width, height = picture()
    pixels = [rgb[i:i + 3] for i in range(0, len(rgb), 3)]
    rgba = b"".join(p + bytes([255 - i % 256]) for i, p in enumerate(pixels))
    rgb16 = b"".join(struct.pack(">H", (v * 257 + i) % 65536) for i, v in enumerate(rgb))
    exif = b"MM\0*" + struct.pack(">IHHHIHHI", 8, 1, 0x0112, 3, 1, 1, 0, 0)
    metadata = [(b"gAMA", struct.pack(">I", 45455)),
                (b"cHRM", struct.pack(">8I", 31270, 32900, 64000, 33000, 30000, 60000, 15000, 6000)),
                (b"pHYs", struct.pack(">IIB", 5669, 5669, 1)), (b"tEXt", b"Title\0VCR profile fixture"),
                (b"eXIf", exif)]
    old_profile = b"old\0\0" + zlib.compress(other)
    inputs = {
        "rgb8": png_file(rgb, width, height, 8, 2, metadata),
        "rgba8": png_file(rgba, width, height, 8, 6),
        "rgb16": png_file(rgb16, width, height, 16, 2),
        "rgb8-with-old-profile": png_file(rgb, width, height, 8, 2, [(b"iCCP", old_profile)]),
    }
    png_ok, pixel_ok, extract_ok = {}, {}, {}
    for name, data in inputs.items():
        code, _, out = embed("Png", save(f"{name}.png", data), paths["good"], f"{name}-tagged.png")
        tagged = out.read_bytes()
        kinds = [k for k, _ in png_chunks(tagged)]
        png_ok[name] = code == 0 and [p for _, p in png_profiles(tagged)] == [good] and b"sRGB" not in kinds
        same = png_samples(tagged) == png_samples(data)
        if "16" not in name:
            same = same and Image.open(out).tobytes() == Image.open(io.BytesIO(data)).tobytes()
        pixel_ok[name] = same
        extract_ok[name] = extract("Png", out, f"{name}-extracted.icc") == (0, good)
    checks["png-profile-bytes"], checks["png-pixels"] = all(png_ok.values()), all(pixel_ok.values())
    tagged = (WORK / "rgb8-tagged.png").read_bytes()
    kept = {k.decode(): (k, d) in png_chunks(tagged) for k, d in metadata}
    checks["png-metadata"] = all(kept.values())
    recorded["png_profile_name"] = png_profiles(tagged)[0][0]

    # 6, 7 and 8: JPEG
    buffer = io.BytesIO()
    Image.frombytes("RGB", (width, height), rgb).save(buffer, "JPEG", quality=92, dpi=(144, 144), exif=b"Exif\0\0" + exif)
    plain = buffer.getvalue()
    buffer = io.BytesIO()
    Image.frombytes("RGB", (width, height), rgb).save(buffer, "JPEG", quality=92, icc_profile=other)
    cases = {"jpeg-small": (plain, good, 1), "jpeg-large": (plain, large, 2),
             "jpeg-with-old-profile": (buffer.getvalue(), good, 1)}
    jpeg_ok, rest_ok = {}, {}
    for name, (data, icc, segments) in cases.items():
        icc_path = paths["large" if icc is large else "good"]
        code, _, out = embed("Jpeg", save(f"{name}.jpg", data), icc_path, f"{name}-tagged.jpg")
        result = out.read_bytes()
        jpeg_ok[name] = code == 0 and jpeg_profile(result) == (icc, segments)
        (before, scan_before), (after, scan_after) = jpeg_parts(data), jpeg_parts(result)
        rest_ok[name] = (scan_before == scan_after
                         and [s for s in before if not is_icc(s)] == [s for s in after if not is_icc(s)]
                         and Image.open(out).tobytes() == Image.open(io.BytesIO(data)).tobytes())
        extract_ok[name] = extract("Jpeg", out, f"{name}-extracted.icc") == (0, icc)
    checks["jpeg-profile-bytes"], checks["jpeg-rest"] = all(jpeg_ok.values()), all(rest_ok.values())
    checks["extract-bytes"] = all(extract_ok.values())
    recorded["jpeg_first_segments"] = [f"{m:02X}" for m, _ in
                                       jpeg_parts((WORK / "jpeg-small-tagged.jpg").read_bytes())[0][:2]]

    # 9: what the embedded profile does to colour
    extracted = (WORK / "rgb8-extracted.icc").read_bytes()
    errors = {n: patch_error(p) for n, p in {"extracted": extracted, "large": large, "swapped": swapped,
                                             "other": other}.items()}
    metrics["max_error_code_values"] = {n: round(e, 3) for n, e in errors.items()}
    checks["transform"] = errors["extracted"] <= 1.0

    # 10: the checks must be able to fail
    flipped = bytearray(good)
    flipped[tag_entry(good, b"rXYZ")[1] + 9] ^= 1
    bad_profile = png_file(rgb, width, height, 8, 2, [(b"iCCP", b"icc\0\0" + zlib.compress(bytes(flipped)))])
    bad_pixel = png_file(bytes([rgb[0] ^ 1]) + rgb[1:], width, height, 8, 2)
    wrong = {"flipped_profile_byte_fails_bytes_check": png_profiles(bad_profile)[0][1] != good,
             "changed_pixel_fails_pixel_check": png_samples(bad_pixel) != png_samples(inputs["rgb8"]),
             "swapped_primaries_fail_transform": errors["swapped"] > 1.0}
    checks["wrong-input"] = all(wrong.values())

    # a: extraction with nothing to extract
    absent = {}
    for kind, data in (("Png", png_file(rgb, width, height, 8, 2)), ("Jpeg", plain)):
        source = save(f"untagged.{kind.lower()}", data)
        code, got = extract(kind, source, f"none-{kind}.icc")
        save(f"stale-{kind}.icc", b"old file")
        stale_code, stale = extract(kind, source, f"stale-{kind}.icc")
        absent[kind] = {"exit": code, "file_written": got is not None, "exit_over_old_file": stale_code,
                        "old_file_left": stale == b"old file"}
    recorded["extract_from_untagged"] = absent

    # b and h: well formed is not the same as right
    swapped_srgb = profile(PLAIN, (SRGB_XY[1], SRGB_XY[0], SRGB_XY[2]))
    recorded["wide_with_swapped_primaries"] = validate(paths["swapped"])[0]
    recorded["srgb_with_swapped_primaries"] = validate(save("swapped-srgb.icc", swapped_srgb))[0]
    lcms = save("littlecms-srgb.icc", ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes())
    recorded["littlecms_srgb"], metrics["reports"]["littlecms-srgb"] = validate(lcms)

    # c: embedding something that is not a good profile
    bad_inputs = {"text-file": b"This is not an ICC profile.\n",
                  **{n: broken_data[n] for n in ("bad-file-signature", "truncated-to-half", "header-illuminant-d65")}}
    embedded = {}
    for kind, ext in (("Png", "png"), ("Jpeg", "jpg")):
        source = WORK / ("rgb8.png" if kind == "Png" else "jpeg-small.jpg")
        for name, data in bad_inputs.items():
            code, text, out = embed(kind, source, save(f"in-{name}.icc", data), f"bad-{name}.{ext}")
            state = "no file"
            if out.exists():
                found = ([p for _, p in png_profiles(out.read_bytes())] if kind == "Png"
                         else [p for p in [jpeg_profile(out.read_bytes())[0]] if p])
                state = "profile embedded as given" if found == [data] else "file without a profile" if not found else "other"
            embedded[f"{kind.lower()} {name}"] = {"exit": code, "says_success": "success" in text.lower(), "output": state}
    recorded["embed_bad_input"] = embedded

    # d and e: animated PNG, and a cICP chunk
    animated = png_file(rgb, width, height, 8, 2, [(b"acTL", struct.pack(">II", 1, 0)),
                        (b"fcTL", struct.pack(">IIIIIHHBB", 0, width, height, 0, 0, 1, 25, 0, 0))])
    code, _, out = embed("Png", save("animated.png", animated), paths["good"], "animated-tagged.png")
    recorded["animated_png"] = {"exit": code, "file_written": out.exists()}
    cicp = png_file(rgb, width, height, 8, 2, [(b"cICP", bytes([12, 13, 0, 1]))])
    code, text, out = embed("Png", save("cicp.png", cicp), paths["good"], "cicp-tagged.png")
    # Depends on the libpng the tool was built with, so it stays out of the expected facts.
    metrics["png_with_cicp"] = {"exit": code, "cicp_kept": b"cICP" in [k for k, _ in png_chunks(out.read_bytes())],
                                 "mentioned": "cICP" in text}

    # f: .cube table order
    cube, size = WORK / "wide-to-srgb.cube", 5
    code, text = tool("iccApplyToLink", cube, 1, size, 6, "wide to srgb", 0, 1, 1, 1, paths["good"], 1, paths["other"], 1)
    rows = [[min(1.0, max(0.0, float(v))) for v in line.split()]
            for line in cube.read_text().splitlines() if re.match(r"^-?[0-9.]", line)]
    worst = {"red": 0.0, "blue": 0.0}
    for i, row in enumerate(rows):
        fast, middle, slow = (v / (size - 1) for v in (i % size, i // size % size, i // size ** 2))
        for first, rgb_in in (("red", (fast, middle, slow)), ("blue", (slow, middle, fast))):
            worst[first] = max(worst[first], *(abs(a - b) for a, b in zip(row, formula(rgb_in))))
    metrics["cube_max_error"] = worst
    recorded["cube"] = {"exit": code, "rows": len(rows),
                        "matches_formula_if_red_fastest": worst["red"] < 0.005,
                        "matches_formula_if_blue_fastest": worst["blue"] < 0.005}

    # g: --output forgotten
    victim = WORK / "forgot-output.jpg"
    code, text = tool("iccJpegDump", WORK / "jpeg-with-old-profile.jpg", "--write-icc", paths["good"], victim)
    recorded["jpeg_output_flag_forgotten"] = {
        "exit": code, "file_named_jpg_is_the_old_profile": victim.exists() and victim.read_bytes() == other}

    details = {"png": png_ok, "pixels": pixel_ok, "metadata": kept, "jpeg": jpeg_ok, "jpeg_rest": rest_ok,
               "extract": extract_ok, "wrong_input": wrong}
    facts = {"version": re.search(r"IccProfLib_build=(\S+)", version)[1],
             "profile_bytes": {"small": len(good), "large": len(large)},
             "checks": {k: "pass" if v else "KNOWN FAIL" for k, v in checks.items()},
             "verdicts": verdicts, "broken": broken, "details": details, "recorded": recorded}
    FACTS.write_text(json.dumps(facts, indent=1) + "\n")
    FACTS.with_name("metrics.json").write_text(json.dumps(metrics, indent=1) + "\n")
    contact_sheet(rgb, width, height, extracted, swapped)
    for name, result in facts["checks"].items():
        print(f"{result:10} {name}")


def contact_sheet(rgb, width, height, extracted, swapped):
    base = Image.frombytes("RGB", (width, height), rgb)
    srgb = ImageCms.createProfile("sRGB")

    def shown(icc):
        return ImageCms.profileToProfile(base, ImageCms.ImageCmsProfile(io.BytesIO(icc)), srgb)

    panels = [("profile ignored", base), ("through the extracted profile", shown(extracted)),
              ("red/green primaries swapped, same verdict", shown(swapped))]
    sheet = Image.new("RGB", (3 * (width * 2 + 16) + 16, height * 2 + 48), "white")
    draw = ImageDraw.Draw(sheet)
    for i, (label, image) in enumerate(panels):
        x = 16 + i * (width * 2 + 16)
        draw.text((x, 12), label, fill="black")
        sheet.paste(image.resize((width * 2, height * 2), Image.Resampling.NEAREST), (x, 32))
    sheet.save(FACTS.with_name("contact.png"))


main()
