#!/usr/bin/env python3
"""Measure the pngquant output against the predeclared checks and write output/metrics.json. Never raises on a failed check."""
import hashlib
import json
import os
import struct
import subprocess
import sys

# === PREDECLARED THRESHOLDS (README "Plan, before running"; fixed before any pngquant run) ===

SIZE_PX = 512
MAX_PALETTE_COLOURS = 256
MIN_PSNR_DB = 35.0
EXPECTED_PNGQUANT_VERSION = "3.0.3"
TRANSPARENT_PROBE_XY = (4, 4)
BRAND_PROBE_XY = (300, 120)
BRAND_RGB = (255, 94, 58)
BRAND_TOLERANCE_PER_CHANNEL = 2


def run_magick(arguments: list[str]) -> str:
    completed = subprocess.run(["magick", *arguments], capture_output=True, text=True, check=False)
    return (completed.stdout + completed.stderr).strip()


def read_alpha_range(path: str) -> list[float]:
    minimum, maximum = run_magick([path, "-alpha", "extract", "-format", "%[fx:minima] %[fx:maxima]", "info:"]).split()
    return [round(float(minimum), 6), round(float(maximum), 6)]


def read_pixel_rgba(path: str, xy: tuple[int, int]) -> list[int]:
    values = run_magick([path, "-format", f"%[fx:round(255*p{{{xy[0]},{xy[1]}}}.r)] %[fx:round(255*p{{{xy[0]},{xy[1]}}}.g)] %[fx:round(255*p{{{xy[0]},{xy[1]}}}.b)] %[fx:round(255*p{{{xy[0]},{xy[1]}}}.a)]", "info:"])
    return [int(value) for value in values.split()]


def read_png_chunks(path: str) -> dict[str, bytes]:
    with open(path, "rb") as handle:
        data = handle.read()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", f"not a PNG: {path}"
    chunks: dict[str, bytes] = {}
    offset = 8
    while offset < len(data):
        length = struct.unpack(">I", data[offset:offset + 4])[0]
        kind = data[offset + 4:offset + 8].decode("ascii")
        chunks.setdefault(kind, data[offset + 8:offset + 8 + length])
        offset += 12 + length
    return chunks


def sha256_of(path: str) -> str:
    with open(path, "rb") as handle:
        return hashlib.sha256(handle.read()).hexdigest()


def describe_png(path: str) -> dict[str, object]:
    chunks = read_png_chunks(path)
    width, height, bit_depth, colour_type = struct.unpack(">IIBB", chunks["IHDR"][:10])
    return {
        "width": width,
        "height": height,
        "bit_depth": bit_depth,
        "colour_type": colour_type,
        "plte_entries": len(chunks.get("PLTE", b"")) // 3,
        "trns_present": "tRNS" in chunks,
        "bytes": os.path.getsize(path),
        "alpha_range": read_alpha_range(path),
        "sha256": sha256_of(path),
    }


output_directory = sys.argv[1]
path_of = lambda name: os.path.join(output_directory, name)
source_path, palette_path = path_of("source.png"), path_of("palette.png")

exit_status = int(open(path_of("pngquant-exit.txt"), encoding="utf-8").read().strip())
pngquant_version = open(path_of("pngquant-version.txt"), encoding="utf-8").read().strip()
source = describe_png(source_path)
has_palette = os.path.exists(palette_path)
palette = describe_png(palette_path) if has_palette else None

checks = {
    "source_is_512_rgba_with_full_alpha_range": (source["width"], source["height"], source["colour_type"]) == (SIZE_PX, SIZE_PX, 6) and source["alpha_range"] == [0.0, 1.0],
    "source_regenerates_identically": sha256_of(path_of("source-again.png")) == source["sha256"],
    "pngquant_version_is_3_0_3": pngquant_version == EXPECTED_PNGQUANT_VERSION,
    "quality_floor_70_met_exit_0": exit_status == 0,
}
measures: dict[str, object] = {}

if palette:
    unique_colours = int(run_magick(["identify", "-format", "%k", palette_path]))
    psnr_db = round(float(run_magick(["compare", "-metric", "PSNR", source_path, palette_path, "null:"]).split()[0]), 3)
    transparent_probe = read_pixel_rgba(palette_path, TRANSPARENT_PROBE_XY)
    brand_probe = read_pixel_rgba(palette_path, BRAND_PROBE_XY)
    measures = {"unique_colours": unique_colours, "psnr_db": psnr_db, "transparent_probe_rgba": transparent_probe, "brand_probe_rgba": brand_probe}
    checks.update({
        "output_is_512_indexed": (palette["width"], palette["height"], palette["colour_type"]) == (SIZE_PX, SIZE_PX, 3),
        "palette_at_most_256_with_trns": 1 <= palette["plte_entries"] <= MAX_PALETTE_COLOURS and unique_colours <= MAX_PALETTE_COLOURS and palette["trns_present"],
        "alpha_range_kept_0_to_1": palette["alpha_range"] == [0.0, 1.0],
        "transparent_probe_alpha_0": transparent_probe[3] == 0,
        "brand_probe_within_2_of_ff5e3a_and_opaque": all(abs(brand_probe[i] - BRAND_RGB[i]) <= BRAND_TOLERANCE_PER_CHANNEL for i in range(3)) and brand_probe[3] == 255,
        "output_smaller_than_source": palette["bytes"] < source["bytes"],
        "psnr_at_least_35_db": psnr_db >= MIN_PSNR_DB,
        "repeat_is_byte_identical": os.path.exists(path_of("palette-again.png")) and sha256_of(path_of("palette-again.png")) == palette["sha256"],
    })
else:
    checks.update({name: False for name in ["output_is_512_indexed", "palette_at_most_256_with_trns", "alpha_range_kept_0_to_1", "transparent_probe_alpha_0", "brand_probe_within_2_of_ff5e3a_and_opaque", "output_smaller_than_source", "psnr_at_least_35_db", "repeat_is_byte_identical"]})

metrics = {
    "pngquant_version": pngquant_version,
    "pngquant_exit_status": exit_status,
    "imagemagick_version": run_magick(["-version"]).splitlines()[0],
    "source": source,
    "palette": palette,
    "measures": measures,
    "checks": checks,
}
with open(path_of("metrics.json"), "w", encoding="utf-8") as handle:
    json.dump(metrics, handle, indent=2, sort_keys=True)
    handle.write("\n")
