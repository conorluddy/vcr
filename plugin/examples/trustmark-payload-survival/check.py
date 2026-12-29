import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from trustmark import TrustMark

PAYLOAD = "ID-00042"
WIDTH, HEIGHT = 1024, 768
KINDS = ("gradient", "shapes", "plasma", "value-noise", "radial", "stripes")


# === Generated inputs ===
def smooth_noise(rng: np.random.Generator, cells: int) -> np.ndarray:
    small = rng.integers(0, 256, (cells, cells, 3), dtype=np.uint8)
    return np.asarray(Image.fromarray(small).resize((WIDTH, HEIGHT), Image.Resampling.BICUBIC))


def generate(kind: str, seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:HEIGHT, 0:WIDTH].astype(np.float32)
    start, end = rng.uniform(20, 235, (2, 3))
    if kind == "gradient":
        angle = rng.uniform(0, 2 * np.pi)
        ramp = x * np.cos(angle) + y * np.sin(angle)
        ramp = (ramp - ramp.min()) / np.ptp(ramp)
    elif kind == "radial":
        cx, cy = rng.uniform(0, WIDTH), rng.uniform(0, HEIGHT)
        ramp = np.hypot(x - cx, y - cy)
        ramp /= ramp.max()
    elif kind == "stripes":
        period, angle = rng.uniform(24, 160), rng.uniform(0, np.pi)
        ramp = 0.5 + 0.5 * np.sin((x * np.cos(angle) + y * np.sin(angle)) * 2 * np.pi / period)
    elif kind == "value-noise":
        return Image.fromarray(smooth_noise(rng, int(rng.integers(6, 40))))
    elif kind == "plasma":
        mix = sum(smooth_noise(rng, c).astype(np.float32) * w for c, w in ((4, 0.5), (16, 0.3), (64, 0.2)))
        return Image.fromarray(mix.clip(0, 255).astype(np.uint8))
    else:
        image = Image.new("RGB", (WIDTH, HEIGHT), tuple(int(v) for v in start))
        draw = ImageDraw.Draw(image)
        for _ in range(30):
            left, top = int(rng.integers(0, WIDTH)), int(rng.integers(0, HEIGHT))
            box = [left, top, left + int(rng.integers(30, 320)), top + int(rng.integers(30, 320))]
            colour = tuple(int(v) for v in rng.integers(0, 256, 3))
            (draw.ellipse if rng.random() < 0.5 else draw.rectangle)(box, fill=colour)
        return image
    pixels = start + ramp[..., None] * (end - start)
    return Image.fromarray(pixels.round().astype(np.uint8))


# === Measurement ===
def social_reencode(png: Path, jpg: Path, quality: int = 75) -> Image.Image:
    subprocess.run(["magick", png, "-filter", "Lanczos", "-resize", "50%", "-quality", str(quality), jpg], check=True)
    return Image.open(jpg).convert("RGB")


def numpy_psnr(a: Image.Image, b: Image.Image) -> float:
    error = np.mean((np.asarray(a, np.float64) - np.asarray(b, np.float64)) ** 2)
    return float(10 * np.log10(255**2 / error))


def magick_psnr(a: Path, b: Path) -> float:
    run = subprocess.run(["magick", "compare", "-metric", "PSNR", a, b, "null:"], capture_output=True, text=True)
    return float(re.match(r"[\d.]+", run.stderr).group())


def carries(decoded: tuple, expected: str) -> bool:
    secret, detected, _ = decoded
    return bool(detected) and secret == expected


def main(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    mark = TrustMark(verbose=False, device="cpu", model_type="Q", loadRemover=False)
    marked, psnrs, gaps, false_positives = [], [], [], {"clean": [], "reencoded": []}
    for index, kind in enumerate(KINDS):
        original = generate(kind, 1000 + index)
        original.save(out / f"{kind}.png")
        stego = mark.encode(original, PAYLOAD)
        stego.save(out / f"{kind}-marked.png")
        lossless = mark.decode(Image.open(out / f"{kind}-marked.png").convert("RGB"))
        survived = mark.decode(social_reencode(out / f"{kind}-marked.png", out / f"{kind}-marked.jpg"))
        marked.append((lossless, survived))
        psnrs.append(numpy_psnr(original, stego))
        gaps.append(abs(psnrs[-1] - magick_psnr(out / f"{kind}.png", out / f"{kind}-marked.png")))
    for seed in range(200):
        png = out / "unmarked.png"
        image = generate(KINDS[seed % len(KINDS)], seed)
        image.save(png)
        for label, candidate in (("clean", image), ("reencoded", social_reencode(png, out / "unmarked.jpg"))):
            secret, detected, version = mark.decode(candidate)
            if detected:
                false_positives[label].append({"seed": seed, "schema": version, "payload": repr(secret)})
    checks = {
        "capacity_is_61_bits": mark.schemaCapacity() == 61,
        "lossless_6_of_6": all(carries(a, PAYLOAD) for a, _ in marked),
        "psnr_at_least_40_db": min(psnrs) >= 40,
        "psnr_tools_agree_0_1_db": max(gaps) <= 0.1,
        "survives_half_size_q75_6_of_6": all(carries(b, PAYLOAD) for _, b in marked),
        "no_false_positive_clean_200": not false_positives["clean"],
        "no_false_positive_reencoded_200": not false_positives["reencoded"],
        "negative_control_wrong_payload_fails": not any(carries(d, "ID-00043") for pair in marked for d in pair),
    }
    counts = {label: len(found) for label, found in false_positives.items()}
    observed = {"recovered_lossless_of_6": sum(carries(a, PAYLOAD) for a, _ in marked),
                "recovered_after_transform_of_6": sum(carries(b, PAYLOAD) for _, b in marked),
                "min_psnr_db": round(min(psnrs), 1), "false_positives_of_200": counts}
    (out / "result.json").write_text(json.dumps({"checks": checks, "observed": observed}, indent=2) + "\n")
    detail = {"psnr_db": dict(zip(KINDS, (round(p, 2) for p in psnrs))), "psnr_gap_db": max(gaps),
              "marked": dict(zip(KINDS, marked)), "false_positives": false_positives}
    (out / "detail.json").write_text(json.dumps(detail, indent=1) + "\n")
    print(json.dumps({"checks": checks, **detail}))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
