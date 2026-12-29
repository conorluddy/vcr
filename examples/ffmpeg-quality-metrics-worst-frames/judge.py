"""Compare the tool's JSON with values computed from the decoded frames and with Netflix's vmaf CLI."""
import json
import math
import statistics
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from skimage.metrics import structural_similarity

W, H, FRAMES = 640, 360, 72
DAMAGED = [12, 24, 36, 45, 54, 63]
STEPS = {12: 4, 24: 8, 36: 16}
MAIN_KEY = {"psnr": "psnr_avg", "ssim": "ssim_avg", "vmaf": "vmaf"}
out = Path(sys.argv[1])
data = out / "data"


def planes(frame: np.ndarray) -> list[np.ndarray]:
    size = W * H
    return [frame[:size].reshape(H, W), frame[size:size * 5 // 4].reshape(H // 2, W // 2), frame[size * 5 // 4:].reshape(H // 2, W // 2)]


def decibels(mse: float) -> float:
    return math.inf if mse == 0 else 10 * math.log10(255 ** 2 / mse)


def ffmpeg_ssim(a: np.ndarray, b: np.ndarray) -> float:
    """8x8 uniform windows, step 4, with FFmpeg's constants (its C1 lacks a factor of 64)."""
    def window_sum(p: np.ndarray) -> np.ndarray:
        h, w = p.shape[0] // 4 * 4, p.shape[1] // 4 * 4
        blocks = p[:h, :w].reshape(h // 4, 4, w // 4, 4).sum((1, 3))
        return blocks[:-1, :-1] + blocks[1:, :-1] + blocks[:-1, 1:] + blocks[1:, 1:]
    a, b = a.astype(np.int64), b.astype(np.int64)
    s1, s2 = window_sum(a), window_sum(b)
    variances = 64 * (window_sum(a * a) + window_sum(b * b)) - s1 * s1 - s2 * s2
    covariance = 64 * window_sum(a * b) - s1 * s2
    c1, c2 = 0.01 ** 2 * 255 ** 2 * 64, 0.03 ** 2 * 255 ** 2 * 64 * 63
    return float(np.mean((2 * s1 * s2 + c1) * (2 * covariance + c2) / ((s1 * s1 + s2 * s2 + c1) * (variances + c2))))


def measure(master: np.ndarray, other: np.ndarray, name: str) -> dict:
    rows = []
    for a, b in zip(master, other):
        pairs = list(zip(planes(a), planes(b)))
        mse = [float(np.mean((p.astype(float) - q) ** 2)) for p, q in pairs]
        ssim = [ffmpeg_ssim(p, q) for p, q in pairs]
        rows.append({
            "mse_y": mse[0],
            "psnr": [decibels(v) for v in [*mse, (4 * mse[0] + mse[1] + mse[2]) / 6]],
            "ssim": [*ssim, (4 * ssim[0] + ssim[1] + ssim[2]) / 6],
            "textbook": float(structural_similarity(*pairs[0], gaussian_weights=True, sigma=1.5, use_sample_covariance=False, data_range=255)),
        })
    for label, frames in (("master", master), (name, other)):
        (out / f"{label}.yuv").write_bytes(frames.tobytes())
    log = out / f"cli-{name}.json"
    subprocess.run([out / "vmaf", "-r", out / "master.yuv", "-d", out / f"{name}.yuv", "-w", str(W), "-h", str(H), "-p", "420", "-b", "8",
                    "-m", "version=vmaf_v0.6.1", "--json", "-o", log, "-q"], check=True)
    for row, frame in zip(rows, json.loads(log.read_text())["frames"], strict=True):
        row["vmaf"] = frame["metrics"]["vmaf"]
    return rows


def gap(x: float, y: float) -> float:
    return 0.0 if x == y else abs(x - y)


def compare(tool: dict, own: list) -> dict:
    """Largest difference per metric; the pairs stop at the shorter list, and check 1 covers the length."""
    suffixes = ("y", "u", "v", "avg")
    return {
        "psnr": max(gap(t[f"psnr_{s}"], v) for t, o in zip(tool["psnr"], own) for s, v in zip(suffixes, o["psnr"])),
        "ssim": max(gap(t[f"ssim_{s}"], v) for t, o in zip(tool["ssim"], own) for s, v in zip(suffixes, o["ssim"])),
        "vmaf": max(gap(t["vmaf"], o["vmaf"]) for t, o in zip(tool["vmaf"], own)),
    }


LIMITS = {"psnr": 0.006, "ssim": 0.0006, "vmaf": 0.01}


def lowest(tool: dict, metric: str, count=6) -> list[int]:
    return [f["n"] - 1 for f in sorted(tool[metric], key=lambda f: f[MAIN_KEY[metric]])[:count]]


def ranking(tool: dict) -> dict:
    result = {}
    for metric, key in MAIN_KEY.items():
        score = {f["n"] - 1: f[key] for f in tool[metric]}
        ordered = score[12] > score[24] > score[36]
        result[metric] = sorted(lowest(tool, metric)) == DAMAGED and ordered
    return result


def global_gap(tool: dict) -> float:
    worst = 0.0
    for metric in MAIN_KEY:
        for key, stats in tool["global"][metric].items():
            values = [f[key] for f in tool[metric] if math.isfinite(f[key])]
            mine = {"average": statistics.fmean(values), "median": statistics.median(values), "stdev": statistics.pstdev(values), "min": min(values), "max": max(values)}
            worst = max(worst, *(abs(stats[k] - mine[k]) for k in mine))
    return worst


def is_strict(text: str) -> bool:
    def refuse(token: str) -> None:
        raise ValueError(token)
    try:
        json.loads(text, parse_constant=refuse)
        return True
    except ValueError:
        return False


def load(name: str) -> dict:
    return json.loads((out / "runs" / f"{name}.json").read_text())


def probe(name: str) -> dict:
    log = (out / "runs" / f"{name}.log").read_text()
    facts = {
        "exit": int((out / "runs" / f"{name}.exit").read_text()),
        "warnings": [line.split("WARNING - ")[1].split(":")[0].split(" (after")[0] for line in log.splitlines() if "WARNING - " in line],
    }
    if (out / "runs" / f"{name}.json").exists():
        tool = load(name)
        facts["frames"] = {m: len(tool[m]) for m in MAIN_KEY}
        facts["finds_six_by_psnr"] = sorted(lowest(tool, "psnr")) == DAMAGED
        facts["psnr_average_reported_as_zero"] = tool["global"]["psnr"]["psnr_avg"]["average"] == 0
    return facts


def sheet(tool: dict, master: np.ndarray, bad: np.ndarray) -> None:
    shown = [0, 5, *DAMAGED]
    cell_w, cell_h, top = 320, 180, 30
    image = Image.new("RGB", (3 * cell_w + 330, len(shown) * (cell_h + top) + 250), "white")
    draw = ImageDraw.Draw(image)
    for row, n in enumerate(shown):
        y = row * (cell_h + top)
        a, b = planes(master[n])[0], planes(bad[n])[0]
        diff = (np.abs(a.astype(int) - b) * 8).clip(0, 255).astype(np.uint8)
        for column, luma in enumerate((a, b, diff)):
            image.paste(Image.fromarray(luma).resize((cell_w, cell_h)), (column * cell_w, y + top))
        values = "   ".join(f"{m.upper()} {tool[m][n][k]:.3f}" for m, k in MAIN_KEY.items())
        draw.text((8, y + 8), f"frame {n} (n={n + 1})   {values}   | master, judged clip, difference x8 (luma)", fill="black", font_size=15)
        for line, m in enumerate(MAIN_KEY):
            place = [f["n"] - 1 for f in sorted(tool[m], key=lambda f: f[MAIN_KEY[m]])].index(n) + 1
            draw.text((3 * cell_w + 20, y + top + 40 + line * 30), f"{m}: {place} from worst", fill="black", font_size=20)
    base = len(shown) * (cell_h + top) + 230
    for m, colour, low, high in (("psnr", "blue", 20, 50), ("ssim", "green", 0.4, 1), ("vmaf", "red", 0, 100)):
        points = [(40 + i * 16, base - 200 * (min(f[MAIN_KEY[m]], high) - low) / (high - low)) for i, f in enumerate(tool[m])]
        draw.line(points, fill=colour, width=2)
        draw.text((1200, base - {"psnr": 60, "ssim": 40, "vmaf": 20}[m]), m, fill=colour, font_size=16)
    image.save(out / "contact-sheet.png")


def main() -> None:
    master, clean, bad = (np.load(data / f"{n}.npy") for n in ("master", "clean", "damaged"))
    text = (out / "runs" / "damaged.json").read_text()
    tool, encode, late, same = json.loads(text), load("encode"), load("late"), load("same")
    own = measure(master, bad, "damaged")
    gaps = compare(tool, own)
    rises = {n: tool["psnr"][n]["mse_y"] - encode["psnr"][n]["mse_y"] for n in STEPS}
    ranks = ranking(tool)
    average = {name: run["global"]["psnr"]["psnr_avg"]["average"] for name, run in (("damaged", tool), ("same", same))}
    checks = {
        "frames": all([f["n"] for f in tool[m]] == list(range(1, FRAMES + 1)) for m in MAIN_KEY),
        **{m: gaps[m] <= LIMITS[m] for m in MAIN_KEY},
        "known-damage": all(abs(rises[n] / step ** 2 - 1) <= 0.05 for n, step in STEPS.items()),
        **{f"ranking-{m}": good for m, good in ranks.items()},
        "global": global_gap(tool) <= 0.0011,
        "repeat": (out / "runs" / "repeat.json").read_text() == text,
        "strict-json": is_strict(text),
        "identical-global": average["same"] >= average["damaged"],
    }
    wrong = {}
    for name, run in (("undamaged encode", encode), ("one frame late", late)):
        wrong_gaps = compare(run, own)
        wrong[name] = {**{m: wrong_gaps[m] <= LIMITS[m] for m in MAIN_KEY}, "ranking": ranking(run)}
    probes = {path.stem: probe(path.stem) for path in sorted((out / "runs").glob("*.exit"))}
    summary = {
        "checks": checks,
        "failed": [name for name, good in checks.items() if not good],
        "six_lowest_worst_first": {m: lowest(tool, m) for m in MAIN_KEY},
        "frames_with_infinite_psnr": [f["n"] - 1 for f in tool["psnr"] if math.isinf(f["psnr_avg"])],
        "wrong_input_passes": wrong,
        "probes": probes,
    }
    (out / "summary.json").write_text(json.dumps(summary, indent=1) + "\n")
    finite = [sum(o["psnr"][3] != math.inf for o in own)]
    mean_mse = statistics.fmean((255 ** 2) / 10 ** (o["psnr"][3] / 10) if o["psnr"][3] != math.inf else 0 for o in own)
    textbook = [o["textbook"] for o in own]
    measured = {
        "largest_gap": gaps, "global_gap": global_gap(tool), "mse_y_rise": rises, "finite_psnr_frames": finite[0],
        "psnr_average_reported": average, "psnr_from_mean_mse": decibels(mean_mse),
        "wrong_input_gap": {"encode": compare(encode, own), "late": compare(late, own)},
        "textbook_ssim_six_lowest": [int(i) for i in np.argsort(textbook)[:6]],
        "damaged_frames": {n: {**{m: tool[m][n][k] for m, k in MAIN_KEY.items()}, "textbook_ssim_y": round(textbook[n], 4), "ssim_y": tool["ssim"][n]["ssim_y"]} for n in [0, *DAMAGED]},
        "undamaged_range": {m: [f([r[k] for r in tool[m] if r["n"] - 1 not in DAMAGED and r["n"] > 4]) for f in (min, max)] for m, k in MAIN_KEY.items()},
        "ties_at_vmaf_100": sum(f["vmaf"] == 100 for f in tool["vmaf"]),
        "averages": {p: {m: load(p)["global"][m][k]["average"] for m, k in MAIN_KEY.items()} for p in probes if (out / "runs" / f"{p}.json").exists()},
    }
    (out / "measurements.json").write_text(json.dumps(measured, indent=1) + "\n")
    sheet(tool, master, bad)


main()
