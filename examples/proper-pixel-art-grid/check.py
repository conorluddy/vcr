"""proper-pixel-art fixture. `check.py PART` writes output/PART.json; `check.py judge` prints the metrics."""
import hashlib
import io
import json
import logging
import os
import subprocess
import sys
import time
from importlib.metadata import version
from pathlib import Path

import av
import numpy as np
from PIL import Image, ImageSequence

import sprites
from proper_pixel_art import PixelateConfig, pixelate, pixelate_video

OUT = Path(__file__).resolve().parent / "output"
WORK = OUT / "work"
NEAREST, BILINEAR = Image.Resampling.NEAREST, Image.Resampling.BILINEAR
PPA = str(Path(sys.executable).parent / "ppa")
COLOUR_LIMIT = 16
timings = {}


class Log(logging.Handler):
    lines = []

    def emit(self, record):
        self.lines.append((record.levelname, record.getMessage()))


logging.getLogger("proper_pixel_art").addHandler(Log())
logging.getLogger("proper_pixel_art").setLevel(logging.DEBUG)


def draw(grid, palette):
    """Truth picture: one RGBA pixel per cell."""
    rgba = np.zeros((*grid.shape, 4), np.uint8)
    rgba[grid >= 0, :3] = np.array(palette, np.uint8)[grid[grid >= 0]]
    rgba[grid >= 0, 3] = 255
    return Image.fromarray(rgba)


def spread(image, widths, heights):
    a = np.asarray(image)
    return Image.fromarray(np.repeat(np.repeat(a, heights, 0), widths, 1))


def noise(image, sd, seed=5):
    a = np.asarray(image).astype(float)
    a[..., :3] += np.random.default_rng(seed).normal(0, sd, a[..., :3].shape)
    return Image.fromarray(a.clip(0, 255).round().astype(np.uint8))


def jpeg(image, quality=60):
    buffer = io.BytesIO()
    image.convert("RGB").save(buffer, "JPEG", quality=quality, subsampling=2)
    return Image.open(buffer).convert("RGB")


def scaled(image, factor, method):
    return image.resize((round(image.width * factor), round(image.height * factor)), method)


def uneven(image, seed=11):
    rng = np.random.default_rng(seed)
    return spread(image, rng.integers(9, 15, image.width), rng.integers(9, 15, image.height))


def blur12(image):
    big = scaled(image, 12, NEAREST)
    return scaled(scaled(big, 0.5, BILINEAR), 2, BILINEAR)


def soft103(image):
    return scaled(scaled(image, 16, NEAREST), 10.3 / 16, BILINEAR)


DAMAGE = {
    "whole_x12": lambda i: scaled(i, 12, NEAREST),
    "nearest_x9.5": lambda i: scaled(i, 9.5, NEAREST),
    "bilinear_x10.3": soft103,
    "blur_x12": blur12,
    "noise_x12": lambda i: noise(scaled(i, 12, NEAREST), 8),
    "jpeg60_x12": lambda i: jpeg(scaled(i, 12, NEAREST)),
    "uneven_9_to_14": uneven,
    "crop_x12": lambda i: scaled(i, 12, NEAREST).crop((5, 4, i.width * 12, i.height * 12)),
    "blur_noise_jpeg_x10.3": lambda i: jpeg(noise(soft103(i), 6), 75),
}
LOSES_ALPHA = {"jpeg60_x12", "blur_noise_jpeg_x10.3"}


def score(image, grid, palette):
    """(size ok, cells right, colours right), at the best shift when the size is wrong."""
    got = np.asarray(image.convert("RGBA")).astype(int)
    distance = np.sqrt(((got[:, :, None, :3] - np.array(palette)[None, None]) ** 2).sum(-1))
    index = distance.argmin(-1)
    index[got[..., 3] < 128] = -1
    near = (distance.min(-1) <= COLOUR_LIMIT) | (index < 0)
    h, w = grid.shape
    same = index.shape == grid.shape
    best = (0, 0)
    for dy in [0] if same else range(-3, 4):
        for dx in [0] if same else range(-3, 4):
            y0, x0 = max(0, dy), max(0, dx)
            y1, x1 = min(h, index.shape[0] + dy), min(w, index.shape[1] + dx)
            if y1 <= y0 or x1 <= x0:
                continue
            part = (slice(y0 - dy, y1 - dy), slice(x0 - dx, x1 - dx))
            right = index[part] == grid[y0:y1, x0:x1]
            best = max(best, (int(right.sum()), int((right & near[part]).sum())))
    return same, *best


def run(image, **config):
    return pixelate(image, config=PixelateConfig.from_dict(config)).image


def palette_config(count):
    return {"method": "palette", "palette": {"num_colors": count}}


def digest(image):
    return hashlib.sha256(image.tobytes()).hexdigest()[:16]


def cells(ok, right, colour, total):
    return {"size_ok": ok, "cells_right": right, "colours_right": colour, "of": total}


def distinct(image):
    a = np.asarray(image.convert("RGBA")).reshape(-1, 4)
    return len(np.unique(a[a[:, 3] >= 128][:, :3], axis=0))


def sheet(rows, path, box=192):
    canvas = Image.new("RGB", (len(rows[0]) * (box + 8) + 8, len(rows) * (box + 8) + 8), (128, 128, 128))
    for r, row in enumerate(rows):
        for c, image in enumerate(row):
            image = image.convert("RGBA")
            ratio = min(box / image.width, box / image.height)
            image = image.resize((max(1, int(image.width * ratio)), max(1, int(image.height * ratio))), NEAREST)
            canvas.paste(image, (8 + c * (box + 8), 8 + r * (box + 8)), image)
    canvas.save(path)


def round_trip(damaged, result):
    """Mean difference between the input and the result stretched back over it."""
    back = result.resize(damaged.size, NEAREST)
    a, b = (np.asarray(i.convert("RGBA").convert("RGBa")).astype(float)[..., :3] for i in (damaged, back))
    return round(float(np.abs(a - b).mean()), 1)


def timed(name, call):
    start = time.perf_counter()
    result = call()
    timings[name] = round(time.perf_counter() - start, 2)
    return result


# ---- stills -----------------------------------------------------------------------------------

def recovery(originals):
    table, hashes, rows, alpha_ok = {}, {}, [], {}
    for damage, apply in DAMAGE.items():
        table[damage] = {}
        for name, (grid, palette) in originals.items():
            truth = draw(grid, palette)
            if damage in LOSES_ALPHA and (grid < 0).any():
                backdrop = (150, 150, 158)  # JPEG has no alpha: the backdrop becomes a real colour
                grid, palette = np.where(grid < 0, len(palette), grid), [*palette, backdrop]
                truth = draw(grid, palette)
            damaged = apply(truth)
            result = run(damaged)
            plain = damaged.resize(truth.size, NEAREST)
            tool, base = score(result, grid, palette), score(plain, grid, palette)
            table[damage][name] = {
                "input": list(damaged.size), "truth": list(truth.size), "output": list(result.size),
                "tool": cells(*tool, grid.size), "nearest_at_known_size": cells(*base, grid.size),
                "colours_out": distinct(result), "colours_true": distinct(truth),
                "round_trip_error": round_trip(damaged, result)}
            hashes[f"{damage}/{name}"] = digest(result)
            if name == "critter" and damage not in LOSES_ALPHA:
                alpha_ok[damage] = result.size == truth.size and bool(
                    np.array_equal(np.asarray(result)[..., 3], np.asarray(truth)[..., 3]))
            if name != "critter":
                rows.append([damaged, plain, result, truth])
    pairs = [a + b for a, b in zip(rows[::2], rows[1::2], strict=True)]
    sheet(pairs, OUT / "sheet.png")
    return table, hashes, alpha_ok


def colour_counts(originals):
    """How many original colours survive, and cells right, for each -c."""
    table = {}
    for name, (grid, palette) in originals.items():
        truth = draw(grid, palette)
        colours = len(np.unique(grid[grid >= 0]))
        table[name] = {"original_colours": colours}
        for damage in ("whole_x12", "jpeg60_x12"):
            if damage in LOSES_ALPHA and (grid < 0).any():
                continue
            damaged = DAMAGE[damage](truth)
            for count in ("dominant", 8, colours, 16, 32, 64, 256):
                result = run(damaged) if count == "dominant" else run(damaged, colors=palette_config(count))
                out = np.asarray(result.convert("RGB")).reshape(-1, 3).astype(int)
                kept = sum(bool((np.sqrt(((out - palette[i]) ** 2).sum(1)) <= COLOUR_LIMIT).any())
                           for i in np.unique(grid[grid >= 0]))
                label = f"{damage} {count if count == 'dominant' else '-c ' + str(count)}"
                ok, right, colour = score(result, grid, palette)
                table[name][label] = {"kept": kept, "cells_right": right, "colours_right": colour, "size_ok": ok}
    return table


def silent_traps(originals):
    grid, palette = originals["lantern"]
    lantern = draw(grid, palette)
    traps = {}

    def note(name, image, truth_size=None, **config):
        Log.lines.clear()
        try:
            result = run(image, **config)
        except Exception as error:  # recorded, not hidden
            traps[name] = {"error": f"{type(error).__name__}: {error}"[:160]}
            return None
        traps[name] = {"input": list(image.size), "output": list(result.size),
                       "warnings": [m for level, m in Log.lines if level != "INFO"]}
        if truth_size:
            traps[name]["true_size"] = list(truth_size)
        return result

    y, x = np.mgrid[0:240, 0:320]
    smooth = np.stack([x * 255 / 319, y * 255 / 239, 128 + 100 * np.sin(x / 40) * np.cos(y / 30)], -1)
    note("no_grid_smooth_gradient", Image.fromarray(smooth.astype(np.uint8)))
    discs = np.full((240, 320, 3), 60.0)
    for cx, cy, r, c in ((90, 80, 55, 200), (220, 120, 70, 130), (140, 190, 35, 240)):
        discs[(x - cx) ** 2 + (y - cy) ** 2 < r * r] = (c, 255 - c, 90)
    note("no_grid_smooth_discs", Image.fromarray(discs.astype(np.uint8)))
    static = np.random.default_rng(3).integers(0, 256, (240, 320, 3)).astype(np.uint8)
    note("no_grid_noise", Image.fromarray(static))
    note("one_flat_colour", Image.new("RGB", (240, 160), (90, 120, 200)))

    for name in ("lantern", "scene"):
        g, p = originals[name]
        clean = draw(g, p)
        result = note(f"already_clean_{name}", clean, clean.size)
        if result:
            traps[f"already_clean_{name}"]["unchanged"] = digest(result) == digest(clean)

    for cell in (2, 3, 4, 5, 6, 8, 16, 32):
        for name in ("lantern", "scene"):
            g, p = originals[name]
            result = note(f"cell_{cell}px_{name}", scaled(draw(g, p), cell, NEAREST), g.shape[::-1])
            if result:
                ok, right, _ = score(result, g, p)
                traps[f"cell_{cell}px_{name}"].update(size_ok=ok, cells_right=right, of=g.size)
    big = scaled(lantern, 64, NEAREST)
    result = timed("lantern_1280x1664", lambda: note("cell_64px_lantern", big, lantern.size))
    traps["cell_64px_lantern"]["size_ok"] = result is not None and result.size == lantern.size

    # Two colours of equal brightness: the detector works on greys and cannot see their border.
    rng = np.random.default_rng(9)
    pattern = rng.integers(0, 2, (16, 16))
    for name, colours in (("equal_brightness", [(200, 60, 60), (40, 145, 40)]),
                          ("equal_brightness_control", [(200, 60, 60), (40, 45, 40)])):
        result = note(name, scaled(draw(pattern, colours), 12, NEAREST), (16, 16))
        ok, right, _ = score(result, pattern, colours)
        traps[name].update(size_ok=ok, cells_right=right, of=256,
                           greys=[Image.new("RGB", (1, 1), c).convert("L").getpixel((0, 0)) for c in colours])

    # Everything drawn in 2x2 blocks except seven single pixels: which grid is "the" grid?
    chunky = np.repeat(np.repeat(pattern, 2, 0), 2, 1)
    stars = [(3, 4), (9, 2), (14, 13), (20, 7), (25, 22), (6, 27), (29, 17)]
    for sx, sy in stars:
        chunky[sy, sx] = 2
    colours = [(38, 44, 82), (74, 126, 82), (255, 244, 198)]
    result = note("single_pixels_among_doubles", scaled(draw(chunky, colours), 10, NEAREST), (32, 32))
    ok, right, _ = score(result, chunky, colours)
    out = np.asarray(result.convert("RGB")).astype(int)
    traps["single_pixels_among_doubles"].update(
        size_ok=ok, stars_kept=int((np.abs(out - colours[2]).sum(-1) < 48).sum()), stars=len(stars))

    # Eight close shades as wide bands with a dark frame of single cells to carry the grid.
    bands = np.repeat(np.arange(8), 3)[None].repeat(16, 0).copy()
    bands[::2, 0] = bands[::2, -1] = bands[0, ::2] = bands[-1, ::2] = 8
    for step in (3, 5, 8):  # RGB distance step * sqrt(3)
        shades = [(100 + step * i,) * 3 for i in range(8)] + [(10, 10, 20)]
        image = scaled(draw(bands, shades), 12, NEAREST)
        for merge in (12, 0):
            name = f"shades_{step}_apart_merge_{merge}"
            result = note(name, image, (24, 16), colors={"dominant": {"merge_distance": merge}})
            traps[name].update(shades_in=8, shades_out=distinct(result) - 1)

    # -t clears every cell of the border colour, inside the drawing too.
    hole = np.zeros((16, 16), int)
    hole[3:13, 3:13] = rng.integers(1, 3, (10, 10))
    hole[6:8, 6:8] = hole[6:8, 9:11] = 0
    result = note("transparent_flag_holes", scaled(draw(hole, [(240, 240, 240), (30, 30, 50), (180, 70, 60)]), 12, NEAREST),
                  (16, 16), transparent_background=True)
    if result and result.size == (16, 16):
        inner = np.asarray(result)[3:13, 3:13, 3]
        traps["transparent_flag_holes"].update(holes_inside=int((inner == 0).sum()), of=100)

    # Authored partial alpha comes back as on or off.
    glass = np.asarray(lantern).copy()
    glass[10:14, 8:12, 3] = 160
    glass[14:18, 8:12, 3] = 96
    result = note("partial_alpha", scaled(Image.fromarray(glass), 12, NEAREST), lantern.size)
    if result and result.size == lantern.size:
        a = np.asarray(result)[..., 3]
        traps["partial_alpha"].update(alpha_160_becomes=sorted({int(v) for v in a[10:14, 8:12].ravel()}),
                                      alpha_96_becomes=sorted({int(v) for v in a[14:18, 8:12].ravel()}))
    return traps


def command_line(originals):
    WORK.mkdir(exist_ok=True)
    grid, palette = originals["lantern"]
    source = WORK / "lantern.png"
    damaged = DAMAGE["uneven_9_to_14"](draw(grid, palette))
    damaged.save(source)

    def ppa(target, *flags):
        done = subprocess.run([PPA, str(source), "-o", str(target), *flags], capture_output=True, text=True)
        return done, Image.open(target) if target.exists() else None

    _, plain = ppa(WORK / "plain.png")
    done, up = ppa(WORK / "up5.png", "-s", "5")
    _, sixteen = ppa(WORK / "c16.png", "-c", "16")
    blown = Image.fromarray(np.repeat(np.repeat(np.asarray(plain), 5, 0), 5, 1))
    return {"cli_equals_api": digest(plain) == digest(run(damaged)) and
            digest(sixteen) == digest(run(damaged, colors=palette_config(16))),
            "scale_5_is_exact_blocks": digest(up) == digest(blown), "scale_5_size": list(up.size),
            "cli_messages": (done.stdout + done.stderr).strip()}


def forced_width(originals):
    """The wrong-input proof, and what telling the tool the right width does."""
    table = {}
    for width in (6, 9, 11, 12, 13):
        table[f"-w {width}"] = {}
        for name, (grid, palette) in originals.items():
            result = run(DAMAGE["whole_x12"](draw(grid, palette)), pixel_width=width)
            ok, right, _ = score(result, grid, palette)
            table[f"-w {width}"][name] = {"output": list(result.size), "size_ok": ok, "cells_right": right,
                                          "of": grid.size}
    return table


def how_often(originals):
    """Exact size over several factors and seeds, so one lucky or unlucky case does not decide the story."""
    families = {
        "fractional nearest 6.5 8.5 10.5 12.5": [
            (lambda i, f=f: scaled(i, f, NEAREST), f) for f in (6.5, 8.5, 10.5, 12.5)],
        "fractional bilinear 6.3 8.3 10.3 12.3": [
            (lambda i, f=f: scaled(scaled(i, 16, NEAREST), f / 16, BILINEAR), f) for f in (6.3, 8.3, 10.3, 12.3)],
        "noise sd 8 at x8, four seeds": [
            (lambda i, s=s: noise(scaled(i, 8, NEAREST), 8, s), 8) for s in range(4)],
        "uneven 9-14 px, four seeds": [(lambda i, s=s: uneven(i, s), 11.5) for s in range(4)],
    }
    table = {}
    for family, cases in families.items():
        table[family] = {}
        for name in ("lantern", "scene"):
            truth = draw(*originals[name])
            tally = {"cases": len(cases), "default": 0, "nominal width given": 0, "-u 4": 0, "resized to x10 first": 0}
            for apply, factor in cases:
                damaged = apply(truth)
                tenfold = damaged.resize((truth.width * 10, truth.height * 10), NEAREST)  # needs the true size
                tally["default"] += run(damaged).size == truth.size
                tally["nominal width given"] += run(damaged, pixel_width=round(factor)).size == truth.size
                tally["-u 4"] += run(damaged, initial_upscale_factor=4).size == truth.size
                ok, right, _ = score(run(tenfold), *originals[name])
                tally["resized to x10 first"] += ok and right >= 0.99 * truth.width * truth.height
            table[family][name] = tally
    return table


# ---- clips ------------------------------------------------------------------------------------

def read_clip(path):
    """Decoded frames and the running time in ms."""
    if path.suffix == ".gif":
        with Image.open(path) as image:
            pairs = [(f.convert("RGBA"), f.info["duration"]) for f in ImageSequence.Iterator(image)]
        return [p[0] for p in pairs], round(sum(p[1] for p in pairs))
    with av.open(str(path)) as container:
        stream = container.streams.video[0]
        frames = [f.to_image() for f in container.decode(stream)]
        return frames, round(1000 * len(frames) / float(stream.average_rate))


def write_mp4(frames, path, crf):
    with av.open(str(path), "w") as container:
        stream = container.add_stream("libx264", rate=24)
        codec = stream.codec_context
        codec.width, codec.height = frames[0].size
        codec.pix_fmt, codec.options = "yuv420p", {"crf": str(crf)}
        for frame in frames:
            container.mux(stream.encode(av.VideoFrame.from_image(frame)))
        container.mux(stream.encode())


def judge_clip(frames, running, grids, palette, block=1):
    shapes = {f.size for f in frames}
    small = [f.resize((f.width // block, f.height // block), NEAREST) if block > 1 else f for f in frames]
    report = {"frames": len(frames), "running_ms": running, "size": list(frames[0].size)}
    if len(shapes) != 1 or len(frames) != len(grids):
        return report
    h, w = grids[0].shape
    sized = small[0].size == (w, h)
    small = [f.crop((0, 0, w, h)) for f in small]
    scores = [score(f, g, palette) for f, g in zip(small, grids, strict=True)]
    still = np.all(np.stack(grids) == grids[0], axis=0)
    stack = np.stack([np.asarray(f.convert("RGB")) for f in small])[:, still]
    report.update(size_exact=sized, cells_right=sum(s[1] for s in scores), colours_right=sum(s[2] for s in scores),
                  of=len(grids) * h * w, unchanging_cells=int(still.sum()),
                  unchanging_cells_that_flicker=int((stack != stack[0]).any(axis=(0, 2)).sum()),
                  colours_in_clip=len(np.unique(np.concatenate([np.asarray(f.convert("RGB")).reshape(-1, 3)
                                                                for f in small]), axis=0)))
    return report


def clips():
    from proper_pixel_art.video import FramePipeline, compute_video_mesh

    WORK.mkdir(exist_ok=True)
    grids, palette = sprites.ground_clip()
    truth = [draw(g, palette).convert("RGB") for g in grids]
    enlarged = [scaled(f, 10, NEAREST) for f in truth]
    # Varying GIF delays; the held pose is one long frame, as a GIF stores it.
    gif_grids = [g for i, g in enumerate(grids) if i == 0 or (g != grids[i - 1]).any()]
    delays = [120 if i == 10 else 40 + 10 * (i % 3) for i in range(len(gif_grids))]
    drawn = [scaled(draw(g, palette).convert("RGB"), 10, NEAREST) for g in gif_grids]
    drawn[0].save(WORK / "in.gif", save_all=True, append_images=drawn[1:], duration=delays, loop=0)
    write_mp4(enlarged, WORK / "in.mp4", 20)

    result = {"palette_colours": len(np.unique(np.stack(grids))), "inputs": {}, "routes": {}}
    for name in ("in.gif", "in.mp4"):
        frames, running = read_clip(WORK / name)
        result["inputs"][name] = {"frames": len(frames), "running_ms": running, "size": list(frames[0].size)}
    outputs = {}
    for source, target, block in (("in.gif", "g.gif", 1), ("in.gif", "g2.mp4", 2), ("in.mp4", "m.gif", 1),
                                  ("in.mp4", "m1.mp4", 1), ("in.mp4", "m8.mp4", 8)):
        Log.lines.clear()
        pixelate_video(WORK / source, WORK / target, PixelateConfig(scale_result=block))
        frames, running = read_clip(WORK / target)
        outputs[target] = frames
        label = f"{source[3:]} to {target.split('.')[1]} at x{block}"
        # GIF output folds repeated frames together; judge the pictures against the distinct poses then.
        expected = grids if len(frames) == len(grids) else gif_grids
        result["routes"][label] = judge_clip(frames, running, expected, palette, block)
        result["routes"][label]["warnings"] = [m for level, m in Log.lines if level != "INFO"]

    try:
        pixelate_video(WORK / "in.mp4", WORK / "frames.png")
        result["png_output"] = "written"
    except ValueError as error:
        result["png_output"] = f"ValueError: {error}"

    # Each frame on its own, through the still route.
    decoded, _ = read_clip(WORK / "in.mp4")
    alone = [run(f) for f in decoded[::2]]
    result["every_other_frame_on_its_own"] = {"frames_at_true_size": sum(f.size == (25, 19) for f in alone),
                                              **judge_clip(alone, 2000, grids[::2], palette)}

    # PNG frames from the tool's own parts, without a delivery format in between.
    sample = [decoded[i].convert("RGBA") for i in np.linspace(0, len(decoded) - 1, 8, dtype=int)]
    mesh, factor = compute_video_mesh(sample)
    pipeline = FramePipeline(mesh, factor, decoded[0].size, sample)
    frames = [pipeline.process(f.convert("RGBA")) for f in decoded]
    result["png_frames_through_python"] = judge_clip(frames, 2000, grids, palette)
    result["true_running_ms"] = {"in.gif": sum(delays), "in.mp4": 2000}
    picks = (0, 13, 26, 39)
    sheet([[enlarged[i], outputs["m.gif"][min(i, len(outputs["m.gif"]) - 1)], outputs["m1.mp4"][i], outputs["m8.mp4"][i],
            frames[i], truth[i]] for i in picks], OUT / "clip-sheet.png")
    return result


def clip_hashes():
    """Two routes again, for the repeat run."""
    hashes = {}
    for target, block in (("m.gif", 1), ("m8.mp4", 8)):
        again = WORK / f"again-{target}"
        pixelate_video(WORK / "in.mp4", again, PixelateConfig(scale_result=block))
        hashes[target] = [hashlib.sha256((WORK / n).read_bytes()).hexdigest()[:16] for n in (target, again.name)]
    return hashes


def judge(part):
    table, counts, traps = part["stills"]["recovery"], part["stills"]["colour_counts"], part["traps"]["traps"]
    cli, forced, clip = part["stills"]["command_line"], part["stills"]["forced_width"], part["clips"]
    alpha_ok = part["stills"]["alpha_mask"]

    def recovered(row):
        return all(r["size_ok"] and r["cells_right"] >= 0.99 * r["of"] for r in row)

    checks = {f"recovers_{d}": recovered([c["tool"] for c in row.values()]) for d, row in table.items()}
    total = {who: sum(c[who]["cells_right"] for row in table.values() for c in row.values())
             for who in ("tool", "nearest_at_known_size")}
    checks["more_cells_right_than_baseline"] = total["tool"] > total["nearest_at_known_size"]
    checks["exact_colour_count_keeps_every_colour"] = all(
        t[f"whole_x12 -c {t['original_colours']}"]["kept"] == t["original_colours"] for t in counts.values())
    checks["scale_5_is_exact_blocks"] = cli["scale_5_is_exact_blocks"]
    checks["alpha_mask_exact"] = all(alpha_ok.values())
    checks["cli_equals_api"] = cli["cli_equals_api"]
    for label, r in clip["routes"].items():
        source = clip["inputs"]["in." + label.split()[0]]
        key = "clip_" + label.replace(" ", "_")
        frame = source["running_ms"] / source["frames"]
        checks[f"{key}_frame_count"] = r["frames"] == source["frames"]
        checks[f"{key}_running_time"] = abs(r["running_ms"] - source["running_ms"]) <= frame
        checks[f"{key}_picture"] = bool(r.get("size_exact") and r["cells_right"] >= 0.99 * r["of"]
                                        and r["unchanging_cells_that_flicker"] == 0)
    checks["wrong_width_is_caught"] = not recovered(forced["-w 9"].values())
    again = part["repeat"]
    checks["second_process_identical"] = (again["hashes"] == part["stills"]["hashes"]
                                          and all(a == b for a, b in again["clips"].values()))
    tool = version("proper-pixel-art")
    if tool != "2.0.0":
        raise SystemExit(f"unexpected proper-pixel-art version {tool}")
    print(compact({"version": tool, "passed": f"{sum(checks.values())} of {len(checks)}",
                      "failed": sorted(k for k, v in checks.items() if not v), "cells_right_total": total,
                      "alpha_mask": alpha_ok, "recovery": table, "how_often": part["often"]["how_often"],
                      "colour_counts": counts, "traps": traps, "command_line": cli, "forced_width": forced,
                      "clips": clip}))


def compact(metrics):
    """JSON with one line for each entry of a section, to keep the record short and its diffs readable."""
    lines = []
    for key, value in metrics.items():
        if isinstance(value, dict):
            inner = ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in value.items())
            lines.append(f" {json.dumps(key)}: {{\n{inner}\n }}")
        else:
            lines.append(f" {json.dumps(key)}: {json.dumps(value)}")
    return "{\n" + ",\n".join(lines) + "\n}"


def main(name):
    WORK.mkdir(parents=True, exist_ok=True)
    originals = {"lantern": sprites.lantern(), "scene": sprites.scene(), "critter": sprites.critter()}
    if name == "judge":
        judge({p: json.loads((OUT / f"{p}.json").read_text()) for p in ("stills", "often", "traps", "clips", "repeat")})
        return
    start = time.perf_counter()
    if name == "stills":
        table, hashes, alpha_ok = recovery(originals)
        part = {"recovery": table, "hashes": hashes, "alpha_mask": alpha_ok, "colour_counts": colour_counts(originals),
                "command_line": command_line(originals), "forced_width": forced_width(originals)}
    elif name == "repeat":
        part = {"hashes": recovery(originals)[1], "clips": clip_hashes()}
    else:
        part = {"often": lambda: {"how_often": how_often(originals)},
                "traps": lambda: {"traps": silent_traps(originals)}, "clips": clips}[name]()
    timings[name] = round(time.perf_counter() - start, 2)
    (OUT / f"{name}.json").write_text(json.dumps(part, indent=1))
    print(json.dumps(timings))


if __name__ == "__main__":
    main(sys.argv[1])
