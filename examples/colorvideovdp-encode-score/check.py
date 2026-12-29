import csv
import json
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from importlib.metadata import version
from pathlib import Path

import flip_evaluator as flip
import numpy as np
from PIL import Image, ImageDraw

os.chdir(Path(__file__).parent)
OUT, CLIPS, SCORES = Path("output"), Path("output/clips"), Path("output/scores")
SCORES.mkdir()
CVVDP = "output/env/bin/cvvdp"
W, H, N = 320, 180, 12
PATCH = (slice(24, 88), slice(236, 300))
checks, traps, measured = {}, {}, {}


def path(name):
    return str(next(CLIPS.glob(f"{name}.*")))


# Every score below comes from the command line; interactive mode reads one command per line and loads PyTorch once.
SERIES = {
    "crf": ["crf8", "crf18", "crf28", "crf38", "crf48"],
    "noise": ["noise2", "noise4", "noise8"],
    "chroma": ["chroma4", "chroma8", "chroma16"],
    "band": ["band4", "band8", "band16"],
    "flicker": ["flicker2", "flicker4", "flicker8"],
    "hdrcrf": ["hdrcrf20", "hdrcrf32", "hdrcrf44"],
}
sdr = [n for s in SERIES if s != "hdrcrf" for n in SERIES[s]]
JOBS = {  # job: (tests, reference, display, extra arguments)
    "sdr": (["ref", *sdr[:11]], "ref", "fhd", ""),
    "sdr2": ([*sdr[11:], "static8", "half", "late", "tag601", "true601", "full8"], "ref", "fhd", ""),
    "again": (["crf28"], "ref", "fhd", ""),
    "as120": (["flicker8", "static8"], "ref", "fhd", "--fps 120"),
    "symmetric": (["flicker8"], "ref", "fhd", "--temp-padding symmetric"),
    "symmetric120": (["flicker8"], "ref", "fhd", "--temp-padding symmetric --fps 120"),
    "near": (["noise8"], "ref", "fhd_near", ""),
    "far": (["noise8"], "ref", "fhd_far", ""),
    "peak10": (["noise8"], "ref", "peak10", ""),
    "peak100": (["noise8"], "ref", "peak100", ""),
    "peak1000": (["noise8"], "ref", "peak1000", ""),
    "ffmpeg_cc": (["ref", "tag601", "true601", "full8"], "ref", "fhd", "--ffmpeg-cc"),
    "full10": (["ref10", "full10"], "ref10", "fhd", ""),
    "default": (["crf38"], "ref", None, ""),
    "small": (["crf38"], "ref", "small", ""),
    "small_fullscreen": (["crf38"], "ref", "small", "--full-screen-resize bilinear"),
    "hdr": (["hdr", *SERIES["hdrcrf"], "hdrclip203", "hdrhot1600"], "hdr", "hdr1500", ""),
    "hdr_4000": (["hdrhot1600"], "hdr", "hdr4000", ""),
    "sdr_on_hdr": (["crf38"], "ref", "hdr1500", ""),
    "hdr_on_sdr": (["hdrclip203"], "hdr", "fhd", ""),
    "fps30": (["fps30"], "ref", "fhd", ""),
    "smaller": (["smaller"], "ref", "fhd", ""),
}


def command(job):
    tests, ref, display, extra = JOBS[job]
    where = f"--config-paths display_models_vcr.json --display {display}" if display else ""
    return f"--test {' '.join(map(path, tests))} --ref {path(ref)} {where} --device cpu {extra} --result {SCORES}/{job}.csv"


def interactive(jobs):
    run = subprocess.run([CVVDP, "--interactive"], input="".join(command(j) + "\n" for j in jobs), capture_output=True, text=True, timeout=900)
    return run.stderr.replace("\r", "\n")


def cli(*args):
    run = subprocess.run([CVVDP, *args], capture_output=True, text=True, timeout=300)
    return run.returncode, run.stdout, run.stderr


def frames(name, fmt="gray"):
    """Decoded by ffmpeg: the Y plane as stored, or RGB as a player with correct tags shows it."""
    n = 1 if fmt == "gray" else 3
    vf = "extractplanes=y" if fmt == "gray" else "scale=in_color_matrix=auto:out_range=full:flags=accurate_rnd,format=rgb24"
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path(name), "-vf", vf, "-f", "rawvideo", "-pix_fmt", fmt, "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, H, W, n)


ref_y, ref_rgb = frames("ref"), frames("ref", "rgb24")


patch = ref_rgb[0].copy()
patch[PATCH] = np.clip(patch[PATCH].astype(int) + 12, 0, 255)
for name, img in {"a": patch, "b": ref_rgb[0]}.items():
    Image.fromarray(img).save(SCORES / f"{name}.png")

good, missing, ref = path("crf28"), str(CLIPS / "not-there.mp4"), path("ref")
base = ["--device", "cpu", "-d", "standard_fhd"]
tasks = {
    "sdr": lambda: interactive(["sdr"]),
    "sdr2": lambda: interactive(["sdr2", "hdr", "fps30", "smaller"]),
    "rest": lambda: interactive([j for j in JOBS if j not in ("sdr", "sdr2", "hdr", "fps30", "smaller")]),
    "missing": lambda: cli("-t", good, missing, good, "-r", ref, *base, "-n", "2", "--result", str(SCORES / "missing.csv")),
    "size": lambda: cli("-t", path("smaller"), "-r", ref, *base, "-q"),
    "half": lambda: cli("-t", path("half"), "-r", ref, *base, "-q"),
    "png": lambda: cli("-t", str(SCORES / "a.png"), "-r", str(SCORES / "b.png"), *base),
}
with ThreadPoolExecutor(3) as pool:
    done = {name: future.result() for name, future in {n: pool.submit(f) for n, f in tasks.items()}.items()}
(OUT / "cvvdp.log").write_text("\n".join(done[k] for k in ("sdr", "sdr2", "rest")))


def table(file):
    with open(file) as f:
        rows = list(csv.reader(f))
    return {Path(r[0]).stem: float(r[2]) for r in rows[1:]}


score = {job: table(SCORES / f"{job}.csv") if (SCORES / f"{job}.csv").exists() else {} for job in JOBS}
measured["jod"] = score
S = score["sdr"] | score["sdr2"]


def luma_psnr(name):
    mse = ((frames(name).astype(float) - ref_y) ** 2).mean()
    return float("inf") if mse == 0 else 10 * np.log10(255**2 / mse)


def flip_mean(name):
    unit = lambda a: a.astype(np.float32) / 255
    test = frames(name, "rgb24")
    ppd = {"ppd": 37.84}
    return float(np.mean([flip.evaluate(unit(ref_rgb[t]), unit(test[t]), "LDR", applyMagma=False, parameters=ppd)[0].mean(dtype=np.float64) for t in (0, 5, 11)]))


falls = lambda values: bool(all(a > b for a, b in zip(values, values[1:])))
psnr = {n: luma_psnr(n) for n in [*sdr, "static8"]}
flips = {n: flip_mean(n) for n in [*SERIES["crf"], *SERIES["chroma"]]}
measured["luma_psnr"] = {k: str(round(v, 2)) for k, v in psnr.items()}
measured["flip_mean"] = flips


def ordered(names, scores):
    return falls([10.00001, *(scores[n] for n in names)])


def chroma_only_seen(name):
    return psnr[name] == float("inf") and S[name] < 9.5


checks["01_identical_is_10_sdr"] = f"{S['ref']:.4f}" == "10.0000"
checks["01_identical_is_10_hdr"] = f"{score['hdr']['hdr']:.4f}" == "10.0000"
for name, names in SERIES.items():
    checks[f"02_{name}_order"] = ordered(names, score["hdr"] if name == "hdrcrf" else S)
checks["03_chroma_seen_where_luma_psnr_is_infinite"] = chroma_only_seen("chroma16") and all(psnr[n] == float("inf") for n in SERIES["chroma"])
checks["04_flip_orders_crf_the_same"] = falls([-flips[n] for n in SERIES["crf"]]) and checks["02_crf_order"]
checks["04_flip_sees_chroma"] = min(flips[n] for n in SERIES["chroma"]) > 0
checks["05_further_away_scores_higher"] = score["near"]["noise8"] < S["noise8"] < score["far"]["noise8"]
checks["06_brighter_display_scores_lower"] = falls([score[f"peak{p}"]["noise8"] for p in (10, 100, 1000)])
checks["07_flicker_below_static_at_equal_psnr"] = bool(S["flicker8"] < S["static8"] and abs(psnr["flicker8"] - psnr["static8"]) < 0.1)
checks["08_frame_rate_changes_flicker"] = score["as120"]["flicker8"] > S["flicker8"]
checks["13_flicker_order_with_symmetric_padding"] = score["symmetric"]["flicker8"] < score["symmetric120"]["flicker8"]
checks["10_hdr_clipped_highlights_seen"] = score["hdr"]["hdrclip203"] < 9.5
published = table(OUT / "published.csv")
measured["published"] = published
for name, value in {"noise": 8.89, "sat": 6.59, "wb": 5.68}.items():
    checks[f"11_published_{name}"] = abs(published[f"ferris-test-{name}"] - value) <= 0.1
checks["12_repeat_identical"] = score["again"]["crf28"] == S["crf28"]

# Python interface: same score, threads, heatmap, arrays
import torch  # noqa: E402
import pycvvdp  # noqa: E402

torch.set_grad_enabled(False)
photo = pycvvdp.vvdp_display_photometry.load("fhd", ["display_models_vcr.json"])


def metric(**kw):
    return pycvvdp.cvvdp(display_name="fhd", config_paths=["display_models_vcr.json"], device="cpu", quiet=True, **kw)


def api(name):
    source = pycvvdp.video_source_file(path(name), path("ref"), display_photometry=photo)
    return metric().predict_video_source(source)[0].item()


one = api("crf28")
torch.set_num_threads(4)
four = api("crf28")
torch.set_num_threads(1)
measured["python_crf28"] = {"threads_1": one, "threads_4": four}
checks["12_threads_agree"] = abs(one - four) <= 1e-3
checks["12_command_line_equals_python"] = abs(one - S["crf28"]) <= 1e-4
info = metric().get_info_string()
measured["info"] = info

q, stats = metric(heatmap="raw").predict(patch, ref_rgb[0], dim_order="HWC")
heat = stats["heatmap"].float().numpy().reshape(H, W)
y, x = np.unravel_index(heat.argmax(), heat.shape)
inside = lambda x, y: PATCH[1].start <= x < PATCH[1].stop and PATCH[0].start <= y < PATCH[0].stop
checks["09_heatmap_peak_in_patch"] = bool(inside(x, y))
measured["heatmap"] = {"peak_xy": [int(x), int(y)], "share_in_patch": float(heat[PATCH].sum() / heat.sum()), "jod": q.item()}
as_float = [a.astype(np.float32) for a in (patch, ref_rgb[0])]
measured["float_0_to_255"] = metric().predict(*as_float, dim_order="HWC")[0].item()

# Traps
log = done["rest"]


def section(name, job_log):
    """Log lines between one 'Predicting' line and the next."""
    parts = job_log.split("Predicting the quality of ")
    return next(p for p in parts if p.startswith(f"'{path(name)}'"))


code, out, err = done["missing"]
with open(SCORES / "missing.csv") as f:
    rows = len(list(csv.reader(f))) - 1
measured["missing_file"] = {"exit": code, "rows_of_3": rows, "message": [m for m in err.splitlines() if "ERROR" in m]}
traps["A_missing_file_exits_0_and_stops_the_batch"] = code == 0 and rows == 1 and "not found" in err
code, out, err = done["size"]
measured["size_mismatch"] = {"exit": code, "stdout": out, "message": err.strip()}
traps["A_size_mismatch_exits_0"] = code == 0 and out == "" and "different resolutions" in err
traps["A_frame_rate_mismatch_gives_no_score"] = score["fps30"] == {} and "different frame rates" in done["sdr2"]
shown = np.abs(frames("tag601", "rgb24").astype(int) - ref_rgb).max()
same = np.abs(frames("true601", "rgb24").astype(int) - ref_rgb).max()
measured["matrix"] = {"wrong_tag_largest_rgb_difference": int(shown), "true_601_largest_rgb_difference": int(same)}
traps["B_wrong_matrix_tag_scores_10"] = bool(f"{S['tag601']:.4f}" == "10.0000" and shown > 10)
traps["B_correct_601_copy_scores_damaged"] = S["true601"] < 9.5
traps["B_ffmpeg_cc_gets_both_right"] = score["ffmpeg_cc"]["tag601"] < 9.5 < score["ffmpeg_cc"]["true601"]
traps["C_10_bit_full_range_scores_damaged"] = score["full10"]["full10"] < 9.5 and f"{score['full10']['ref10']:.4f}" == "10.0000"
traps["C_8_bit_full_range_is_refused"] = "full8" not in S and "chroma subsampling j42" in done["sdr2"]
traps["C_ffmpeg_cc_reads_8_bit_full_range"] = score["ffmpeg_cc"]["full8"] > 9.9
traps["D_half_length_scores_10"] = f"{S['half']:.4f}" == "10.0000" and "different number of frames" in section("half", done["sdr2"])
code, out, err = done["half"]
measured["half_quiet"] = {"exit": code, "stdout": out.strip(), "stderr": err.strip()}
traps["D_quiet_hides_the_warning"] = out.strip() == "10.0000" and "WARNING" not in err
traps["E_one_frame_late_scores_damaged"] = S["late"] < 9.5
traps["F_default_display_changes_the_score"] = abs(score["default"]["crf38"] - S["crf38"]) > 0.1 and "(standard_4k)" in log
traps["G_pq_on_sdr_display_only_warns"] = "hdrclip203" in score["hdr_on_sdr"] and "inconsistent with EOTF" in log
sdr_log = [p for p in log.split("Predicting the quality of ") if p.startswith(f"'{path('crf38')}'")]
traps["G_sdr_on_pq_display_says_nothing"] = "crf38" in score["sdr_on_hdr"] and not any("EOTF" in p for p in sdr_log)
traps["H_change_above_the_display_peak_scores_10"] = f"{score['hdr']['hdrhot1600']:.4f}" == "10.0000" and score["hdr_4000"]["hdrhot1600"] < 9.99
traps["I_full_screen_resize_lowers_the_score"] = score["small_fullscreen"]["crf38"] < score["small"]["crf38"]
code, out, err = done["png"]
measured["png"] = {"exit": code, "last_line": err.strip().splitlines()[-1]}
traps["J_png_tries_to_download_freeimage"] = "Downloading it with imageio.plugins.freeimage.download()" in err
traps["J_png_input_fails_without_freeimage"] = code == 1 and "PNG-FI" in err
traps["K_float_0_to_255_hides_the_fault"] = measured["float_0_to_255"] > measured["heatmap"]["jod"] and measured["heatmap"]["jod"] < 9.9

swapped = dict(S, crf18=S["crf38"], crf38=S["crf18"])
controls = {
    "order_fails_with_two_files_swapped": not ordered(SERIES["crf"], swapped),
    "chroma_check_fails_on_luma_noise": not chroma_only_seen("noise8"),
}

# Contact sheet: middle frame of each clip with its score and luma PSNR, then the heatmap
tiles = [("ref", "master")] + [(n, n) for n in [*sdr, "static8", "tag601", "true601"]]
cols, th = 5, H + 16
sheet = Image.new("RGB", (cols * W, th * -(-(len(tiles) + 2) // cols)), "#222")
draw = ImageDraw.Draw(sheet)
luma = {n: f", luma {v:.1f} dB" for n, v in psnr.items()}
pictures = [(f"{label}: {S[n]:.3f} JOD{luma.get(n, '')}", frames(n, "rgb24")[6]) for n, label in tiles]
pictures += [(f"patch +12: {q.item():.3f} JOD", patch), ("its raw heatmap, stretched", np.uint8(heat / heat.max() * 255)[..., None].repeat(3, 2))]
for i, (label, img) in enumerate(pictures):
    x0, y0 = i % cols * W, i // cols * th
    draw.text((x0 + 4, y0 + 2), label, fill="white")
    sheet.paste(Image.fromarray(img), (x0, y0 + 16))
sheet.save(OUT / "contact.png")

result = {"cvvdp": version("cvvdp"), "checks": dict(sorted(checks.items())), "traps": traps, "controls": controls}
result = json.loads(json.dumps(result, default=bool))
(OUT / "result.json").write_text(json.dumps(result, indent=2) + "\n")
(OUT / "measured.json").write_text(json.dumps(measured, indent=2) + "\n")
for group in ("checks", "traps", "controls"):
    for name, ok in result[group].items():
        print("pass" if ok else "FAIL", name)
