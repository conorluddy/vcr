"""Measure nakkash frames against values and formulas typed here, not read from the scene. Uses no nakkash code."""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H, N = 960, 540, 50
BG = np.array([0x24, 0x30, 0x3A], float)
PLATE, MARKER, PIP = ([0xC8, 0x10, 0x2E], [0xF2, 0xA5, 0x41], [0x2E, 0xC4, 0xB6])
GLASS = np.array([0x33, 0x66, 0xCC], float)
QUADS = [(230, 57, 70), (42, 157, 143), (69, 123, 157), (244, 162, 97)]


def load(folder: str) -> np.ndarray:
    files = sorted(Path(folder).glob("*.png"))
    if [f.name for f in files] != [f"frame-{i:05d}.png" for i in range(N)]:
        raise SystemExit(f"judge: unexpected frames in {folder}: {len(files)}")
    return np.stack([np.asarray(Image.open(f).convert("RGBA")) for f in files])  # uint8: 50 frames


def cover(pixels, colour, under=BG):
    """Share of `colour` over `under` in each pixel, by projection."""
    axis = np.array(colour, float) - under
    return ((pixels[..., :3] - under) @ axis) / (axis @ axis)


def progress(frame, start, end):
    return min(max((frame - start) / (end - start), 0.0), 1.0)


def bezier(p, x1, y1, x2, y2):
    def axis(t, a, b):
        return 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t**3
    lo, hi = 0.0, 1.0
    for _ in range(60):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if axis(mid, x1, x2) < p else (lo, mid)
    return axis((lo + hi) / 2, y1, y2)


def out_back(p, s=1.70158):
    q = p - 1
    return 1 + (s + 1) * q**3 + s * q**2


def start_of(line):
    """Sub-pixel start of a run of coverage: its centre less half its length."""
    line = np.where(line > 0.01, line, 0)
    total = line.sum()
    return ((np.arange(len(line)) + 0.5) * line).sum() / total - total / 2


def marker_x(frame):
    return 48 + 80 * bezier(progress(frame, 0, 40), 0.65, 0, 0.35, 1)


def title_mask():
    font = ImageFont.truetype("output/build/inter-bold.ttf", 440)
    image = Image.new("L", (3600, 700))
    ImageDraw.Draw(image).text((40, 500), "Dana Okafor", fill=255, font=font, anchor="ls")
    return np.asarray(image, float).reshape(70, 10, 360, 10).mean(axis=(1, 3)) / 255


def edges(mask):
    cols = np.flatnonzero(mask.max(axis=0) > 0.1)
    rows = np.flatnonzero(mask.max(axis=1) > 0.1)
    return np.array([cols[0], cols[-1] + 1, rows[0], rows[-1] + 1])


def judge(f: np.ndarray) -> tuple[dict, dict]:
    ok, seen = {}, {}
    rest = f[-1]
    ok["opaque"] = bool((f[..., 3] == 255).all())

    # Rows 484-489 of the plate are below both texts.
    rows = [cover(x[484:489, :], PLATE).mean(axis=0) for x in f]
    want = [520 * (1 - (1 - progress(i, 0, 16)) ** 3) for i in range(N)]
    width = max(abs(np.where(r[:590] > 0.01, r[:590], 0).sum() - w) for r, w in zip(rows, want))
    left = max(abs(start_of(r[:590]) - 48) for r in rows[1:])
    seen["plate_width_err_px"], seen["plate_left_err_px"] = width, left
    ok["plate out-cubic"] = width <= 0.5 and left <= 0.5

    err = max(abs(start_of(cover(x[345:355, :400], MARKER).mean(axis=0)) - marker_x(i)) for i, x in enumerate(f))
    seen["marker_err_px"] = err
    ok["marker cubic-bezier"] = err <= 0.5

    ys = [start_of(cover(x[150:300, 885:895], PIP).mean(axis=1)) + 150 for x in f]
    err = max(abs(y - (200 + 20 * out_back(progress(i, 5, 25)))) for i, y in enumerate(ys))
    seen["pip_err_px"], seen["pip_overshoot_px"] = err, max(ys) - 220
    ok["pip out-back"] = err <= 0.5 and max(ys) - 220 >= 1.5

    err = 0.0
    for i, x in enumerate(f):
        for q, colour in enumerate(QUADS):
            y0, x0 = 395 + q // 2 * 40, 600 + q % 2 * 40
            want_c = BG + (np.array(colour) - BG) * progress(i, 10, 20)
            err = max(err, np.abs(x[y0 + 8:y0 + 32, x0 + 8:x0 + 32, :3] - want_c).max())
    col = cover(rest[400:430, 590:640], QUADS[0]).mean(axis=0)
    row = cover(rest[385:435, 605:635], QUADS[0]).mean(axis=1)
    edge = max(abs(start_of(col) - 10), abs(start_of(row) - 10))
    seen["logo_colour_err"], seen["logo_edge_err_px"] = err, edge
    ok["logo fade and place"] = err <= 2 and edge <= 0.5

    flats = {"bg": (rest[10, 10], BG), "plate": (rest[486, 300], PLATE), "marker": (rest[350, 138], MARKER),
             "pip": (rest[230, 890], PIP), "glass": (rest[90, 760], (GLASS + BG) / 2)}
    err = max(np.abs(a[:3] - np.array(b, float)).max() for a, b in flats.values())
    seen["flat_colour_err"] = err
    ok["flat colours"] = err <= 1

    ink = np.clip(cover(rest[380:450, 60:420], [255, 255, 255], np.array(PLATE, float)), 0, 1)
    ink[63:] = 0  # the role line's ascenders start below this row
    ref = title_mask()
    side = np.abs(edges(ink) - edges(ref)).max()
    area, diff = ink.sum() / ref.sum() - 1, np.abs(ink - ref).mean()
    early = max(cover(x[395:445, 60:420], [255, 255, 255], np.array(PLATE, float))[:, :200].max() for x in f[8:12])
    seen.update(title_edges=edges(ink).tolist(), pillow_edges=edges(ref).tolist(), title_area_err=area, title_mean_diff=diff,
                title_ink_before_12=early)
    ok["title against Pillow"] = bool(side <= 1 and abs(area) <= 0.03 and diff < 0.02 and early < 0.02)
    return {k: bool(v) for k, v in ok.items()}, seen


def judge_alpha(a: np.ndarray, opaque: np.ndarray) -> tuple[bool, dict]:
    glass, empty = a[-1, 90, 760], a[-1, 10, 10]
    err = 0.0
    for x, y in zip(a, opaque):
        share = x[..., 3:] / 255
        err = max(err, np.abs(x[..., :3] * share + BG * (1 - share) - y[..., :3]).max())
    good = np.abs(glass - [*GLASS, 128]).max() <= 1 and empty[3] == 0 and err <= 2
    return bool(good), {"glass_rgba": glass.tolist(), "empty_rgba": empty.tolist(), "composite_err": err}


def probe(path: str) -> dict:
    keys = "codec_name,width,height,pix_fmt,r_frame_rate,color_range,color_space,color_transfer,color_primaries,nb_read_frames"
    done = subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries",
                           f"stream={keys}", "-of", "json", path], check=True, capture_output=True)
    return json.loads(done.stdout)["streams"][0]


def judge_video(path: str) -> tuple[bool, dict]:
    if not Path(path).exists():
        return False, {"missing": path}
    info = probe(path)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", "scale=in_color_matrix=bt709:in_range=tv:flags=accurate_rnd",
                          "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], check=True, capture_output=True).stdout
    f = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)
    flats = [((20, 20), BG), ((486, 300), PLATE), ((350, 138), MARKER), ((230, 890), PIP), ((90, 760), (GLASS + BG) / 2)]
    colour = max(np.abs(f[-1, y - 2:y + 3, x - 2:x + 3].mean(axis=(0, 1)) - np.array(c, float)).max() for (y, x), c in flats)
    # Lossy ringing would shift a sum over the whole row, so measure within 6 px of the marker.
    place = 0.0
    for i, x in enumerate(f):
        lo = int(marker_x(i)) - 6
        line = cover(x[345:355, lo:lo + 33], MARKER).mean(axis=0)
        place = max(place, abs(start_of(np.where(line > 0.1, line, 0)) + lo - marker_x(i)))
    tags = [info.get(k) for k in ("color_primaries", "color_transfer", "color_space", "color_range")]
    facts = {"codec": info["codec_name"], "size": [info["width"], info["height"]], "rate": info["r_frame_rate"],
             "frames": int(info["nb_read_frames"]), "tags": tags, "pix_fmt": info["pix_fmt"]}
    good = (facts["size"] == [W, H] and facts["rate"] == "25/1" and facts["frames"] == len(f) == N
            and tags == ["bt709", "bt709", "bt709", "tv"] and colour <= 4 and place <= 1)
    return bool(good), {**facts, "colour_err": colour, "marker_err_px": place}


def main() -> None:
    runs = Path("output/runs")
    frames = load("output/runs/main")
    checks, seen = judge(frames)
    alpha = load("output/runs/alpha")
    checks["no bg gives straight alpha"], seen["no bg"] = judge_alpha(load("output/runs/no-bg"), frames)
    checks["bg #00000000 gives straight alpha"], seen["alpha"] = judge_alpha(alpha, frames)
    checks["frame alone equals frame in sequence"] = all(
        (runs / f"alone/frame-{i:05d}.png").read_bytes() == (runs / f"main/frame-{i:05d}.png").read_bytes() for i in (0, 7, 13, 30))
    checks["second run on one thread identical"] = all(
        (runs / f"again/frame-{i:05d}.png").read_bytes() == (runs / f"main/frame-{i:05d}.png").read_bytes() for i in range(N))
    for kind in ("mp4", "mov"):
        checks[f"{kind} frames, rate, tags, colour, marker"], seen[kind] = judge_video(f"output/runs/film.{kind}")

    wrong = {"place": "plate out-cubic", "ease": "plate out-cubic", "colour": "flat colours", "size": "title against Pillow",
             "time": "marker cubic-bezier", "image": "logo fade and place"}
    rejected = {}
    for name, by in wrong.items():
        failed = [k for k, v in judge(load(f"output/runs/wrong-{name}"))[0].items() if not v]
        rejected[f"wrong {name}"] = failed
        checks[f"judge rejects wrong {name}"] = by in failed
    pre = alpha.copy()
    for x in pre:
        x[..., :3] = np.round(x[..., :3] * (x[..., 3:] / 255))
    checks["judge rejects premultiplied alpha"] = not judge_alpha(pre, frames)[0]

    Path("output/measured.json").write_text(json.dumps({"seen": seen, "rejected_by": rejected}, indent=1, default=float) + "\n")
    Path("output/judge.json").write_text(json.dumps({"checks": checks, "rejected_by": rejected}, indent=1) + "\n")

    sheet = Image.new("RGB", (3 * 480 + 40, 3 * 270 + 40), (90, 90, 90))
    picks = [("main", i) for i in (0, 4, 8, 14, 18)] + [("no-bg", 49), ("alpha", 49)]
    for n, (run, i) in enumerate(picks):
        image = Image.open(runs / f"{run}/frame-{i:05d}.png").convert("RGBA")
        ground = Image.new("RGBA", image.size, (200, 200, 200, 255))
        draw = ImageDraw.Draw(ground)
        for y in range(0, H, 40):
            for x in range(y // 40 % 2 * 40, W, 80):
                draw.rectangle((x, y, x + 39, y + 39), fill=(150, 150, 150, 255))
        ground.alpha_composite(image)
        sheet.paste(ground.convert("RGB").resize((480, 270), Image.Resampling.LANCZOS), (10 + n % 3 * 490, 10 + n // 3 * 280))
    crop = Image.open(runs / "main/frame-00049.png").convert("RGB").crop((40, 370, 700, 500))
    sheet.paste(crop.resize((970, 191), Image.Resampling.LANCZOS), (500, 610))
    sheet.save("output/sheet.png")


if __name__ == "__main__":
    sys.exit(main())
