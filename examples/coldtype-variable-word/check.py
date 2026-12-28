"""Judge Coldtype's animated word against fontTools and FreeType, then try the ways it goes wrong quietly."""
import hashlib, io, json, os, random, re, shutil, subprocess, sys, tempfile
from importlib.metadata import distribution, version
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "output"
SCENES = HERE / "scenes"
(OUT / "tmp").mkdir(exist_ok=True)
os.environ["TMPDIR"] = str(OUT / "tmp")
sys.path.insert(0, str(SCENES))

import numpy as np
import resvg_py
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from PIL import Image, ImageDraw, ImageFont

import word as scene
from coldtype import Font, Gradient, Rect, StSt, Style, StyledString, hsl
from coldtype.pens.svgpen import SVGPen

FONT = os.environ["FIXTURE_FONT"]
WORD, SIZE, N, X0, Y0 = "Waveform", 160, scene.N, 24, 66
W, H = 960, 240
result, measured = {}, {}


# --- the independent side: fontTools only ---

def pair_adjust(font, left, right):
    """First matching kern pair in GPOS, read straight from the tables."""
    gpos = font["GPOS"].table
    lookups = sorted({i for r in gpos.FeatureList.FeatureRecord if r.FeatureTag == "kern" for i in r.Feature.LookupListIndex})
    total = 0
    for index in lookups:
        for sub in gpos.LookupList.Lookup[index].SubTable:
            sub = getattr(sub, "ExtSubTable", sub)
            if sub.LookupType != 2 or left not in sub.Coverage.glyphs:
                continue
            if sub.Format == 1:
                records = sub.PairSet[sub.Coverage.glyphs.index(left)].PairValueRecord
                value = next((r.Value1 for r in records if r.SecondGlyph == right), None)
                if value is None:
                    continue
            else:
                c1, c2 = sub.ClassDef1.classDefs.get(left, 0), sub.ClassDef2.classDefs.get(right, 0)
                value = sub.Class1Record[c1].Class2Record[c2].Value1
            total += getattr(value, "XAdvance", 0) or 0
            break
    return total


def segments(recorded):
    """Each contour as closed line and single-quadratic segments, without zero-length ones."""
    contours = []
    for op, points in recorded:
        if op == "moveTo":
            contours.append([(points[0],)])
        elif op == "lineTo":
            contours[-1].append((points[0],))
        elif op == "qCurveTo":
            off, end = points[:-1], points[-1]
            for k, control in enumerate(off):
                last = k == len(off) - 1
                on = end if last else tuple((a + b) / 2 for a, b in zip(control, off[k + 1]))
                contours[-1].append((control, on))
        elif op not in ("closePath", "endPath"):
            raise ValueError(op)
    closed = []
    for contour in contours:
        start, kept = contour[0][0], []
        here = start
        for seg in contour[1:] + [(start,)]:
            if len(seg) == 2 or max(abs(a - b) for a, b in zip(seg[0], here)) > 1e-6:
                kept.append(seg)
            here = seg[-1]
        closed.append((start, kept))
    return closed


def flat(contours):
    return [p for start, segs in contours for p in [start] + [q for s in segs for q in s]]


def shape(contours):
    return [[len(s) for s in segs] for _, segs in contours]


def worst(a, b):
    if shape(a) != shape(b):
        return float("inf")
    return max(max(abs(p[0] - q[0]), abs(p[1] - q[1])) for p, q in zip(flat(a), flat(b)))


source = TTFont(FONT)
UPEM = source["head"].unitsPerEm
NAMES = [source.getBestCmap()[ord(c)] for c in WORD]


class Static:
    def __init__(self, weight):
        self.font = instancer.instantiateVariableFont(TTFont(FONT), {"wght": weight})
        self.glyphs = self.font.getGlyphSet()

    def outline(self, name, transform=(1, 0, 0, 1, 0, 0)):
        pen = DecomposingRecordingPen(self.glyphs)
        self.glyphs[name].draw(TransformPen(pen, transform))
        return segments(pen.value)

    def kerns(self):
        return [pair_adjust(self.font, a, b) for a, b in zip(NAMES, NAMES[1:])]

    def steps(self):
        return [self.font["hmtx"][a][0] + k for a, k in zip(NAMES, self.kerns())]

    def origins(self, tracking):
        x, xs = 0, [0]
        for step in self.steps():
            x += step + tracking
            xs.append(x)
        return xs


weights = [100 + 800 * i / (N - 1) for i in range(N)]
tracking = [120 * (1 - i / (N - 1)) for i in range(N)]
static = [Static(w) for w in weights]
K = SIZE / UPEM

# --- 1, 2: outlines and spacing, in font units ---

def coldtype_glyphs(p):
    return [(g.data("glyphName"), g.data("frame").x, g._val.value) for g in p]


def outline_error(p, judge):
    errors = []
    for (name, _, recorded), expected_name, origin in zip(coldtype_glyphs(p), NAMES, origins_of(p)):
        assert name == expected_name, (name, expected_name)
        local = [(op, tuple(((x - origin) / K, (y - Y0) / K) for x, y in pts)) for op, pts in recorded]
        errors.append(worst(segments(local), judge.outline(name)))
    return max(errors)


def origins_of(p):
    return [x for _, x, _ in coldtype_glyphs(p)]


def step_error(p, judge, track):
    xs = origins_of(p)
    seen = [(b - a) / K for a, b in zip(xs, xs[1:])]
    return max(abs(s - (e + track)) for s, e in zip(seen, judge.steps()))


frames = [scene.frame(i) for i in range(N)]
outline = [outline_error(frames[i], static[i]) for i in range(N)]
step = [step_error(frames[i], static[i], tracking[i]) for i in range(N)]
measured["outline_worst_units"] = max(outline)
measured["step_worst_units"] = max(step)
measured["kerns_at_400ish"] = static[9].kerns()
result["frames"] = N
result["outlines_within_1_unit"] = sum(e <= 1 for e in outline)
result["steps_within_1_unit"] = sum(e <= 1 for e in step)
result["kerned_pairs_in_every_frame"] = min(sum(k != 0 for k in s.kerns()) for s in static) > 0

# --- 3: the SVG files' own coordinates ---

def svg(i):
    return SVGPen.Composite(scene.frame(i), scene.RECT, viewBox=True)


def svg_error(text, judge, track):
    paths = re.findall(r' d="([^"]*)"', text)
    assert len(paths) == len(WORD)
    errors = []
    for d, name, x in zip(paths, NAMES, judge.origins(track)):
        pen = DecomposingRecordingPen(None)
        parse_path(d, pen)
        errors.append(worst(segments(pen.value), judge.outline(name, (K, 0, 0, -K, X0 + x * K, H - Y0))))
    return max(errors)


sequential = [svg(i) for i in range(N)]
svg_errors = [svg_error(sequential[i], static[i], tracking[i]) for i in range(N)]
measured["svg_worst_px"] = max(svg_errors)
result["svg_points_within_quarter_px"] = sum(e <= 0.25 for e in svg_errors)

# --- 4: pixels, resvg on Coldtype's SVG against FreeType on the variable font ---

source.flavor = None
source.save(OUT / "font" / "inter-wght.ttf")


def judge_path(i):
    """fontTools' outlines at fontTools' positions, as one SVG path."""
    paths = []
    for name, x in zip(NAMES, static[i].origins(tracking[i])):
        pen = SVGPathPen(static[i].glyphs)
        static[i].glyphs[name].draw(TransformPen(pen, (K, 0, 0, -K, X0 + x * K, H - Y0)))
        paths.append(pen.getCommands())
    return " ".join(paths)


def coverage_resvg(text):
    png = bytes(resvg_py.svg_to_bytes(svg_string=text))
    image = Image.open(io.BytesIO(png))
    return image, np.asarray(image.getchannel("A"), dtype=float) / 255


ZOOM = 8  # FreeType places and hints on whole pixels, so draw it large and average down


def coverage_freetype(i, zoom=ZOOM):
    font = ImageFont.truetype(str(OUT / "font" / "inter-wght.ttf"), SIZE * zoom, layout_engine=ImageFont.Layout.BASIC)
    font.set_variation_by_axes([weights[i]])
    canvas = Image.new("L", (W * zoom, H * zoom))
    pen = ImageDraw.Draw(canvas)
    for letter, x in zip(WORD, static[i].origins(tracking[i])):
        pen.text(((X0 + x * K) * zoom, (H - Y0) * zoom), letter, font=font, fill=255, anchor="ls")
    return np.asarray(canvas.reduce(zoom) if zoom > 1 else canvas, dtype=float) / 255


def overlap(a, b):
    return float(np.minimum(a, b).sum() / np.maximum(a, b).sum())


SAMPLE = [0, 6, 12, 18, 24]
pictures = {i: coverage_resvg(sequential[i]) for i in range(N)}
overlaps = {i: overlap(pictures[i][1], coverage_freetype(i)) for i in SAMPLE}
measured["pixel_overlap"] = overlaps
measured["pixel_overlap_freetype_at_1x"] = {i: overlap(pictures[i][1], coverage_freetype(i, 1)) for i in SAMPLE}
result["raster_size"] = list(pictures[0][0].size)
result["pixel_overlap_above_0.98"] = {str(i): v > 0.98 for i, v in overlaps.items()}  # KNOWN FAIL: frame 0

# Added after the first run, to find out whose error that is.
# a: the same comparison with Coldtype taken out (fontTools' outlines through resvg).
# b: Coldtype's SVG through resvg at 8 times the size and averaged down, against the same FreeType picture.


def judge_svg(i):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}"><path d="{judge_path(i)}"/></svg>'


def coverage_resvg_large(i):
    image = Image.open(io.BytesIO(bytes(resvg_py.svg_to_bytes(svg_string=sequential[i], width=W * ZOOM))))
    assert image.size == (W * ZOOM, H * ZOOM), image.size
    return np.asarray(image.getchannel("A").reduce(ZOOM), dtype=float) / 255


without_coldtype = {i: overlap(coverage_resvg(judge_svg(i))[1], coverage_freetype(i)) for i in SAMPLE}
large = {i: overlap(coverage_resvg_large(i), coverage_freetype(i)) for i in SAMPLE}
measured["pixel_overlap_without_coldtype"] = without_coldtype
measured["pixel_overlap_resvg_at_8x"] = large
result["same_shortfall_without_coldtype"] = {str(i): v <= 0.98 for i, v in without_coldtype.items()}

# --- 5: the same checks on wrong inputs ---

late = [outline_error(frames[i], static[i + 1]) for i in range(N - 1)]
unkerned = [step_error(StSt(WORD, scene.FONT, SIZE, wght=i / (N - 1), tu=tracking[i], kern=False).translate(X0, Y0), static[i], tracking[i]) for i in range(N)]
wrong_overlap = {i: overlap(pictures[i][1], coverage_freetype(i + 3)) for i in SAMPLE[:-1]}
measured["wrong_input"] = {"outline_smallest_units": min(late), "step_smallest_units": min(unkerned), "overlap_largest": max(wrong_overlap.values())}
result["wrong_input_rejected"] = {
    "outline_one_frame_late": f"{sum(e > 1 for e in late)} of {N - 1}",
    "kerning_off": f"{sum(e > 1 for e in unkerned)} of {N}",
    "pixels_three_frames_late": f"{sum(v <= 0.98 for v in wrong_overlap.values())} of {len(wrong_overlap)}",
}

# --- 6, 7: order, a second process, and the CLI ---

order = list(range(N))
random.Random(7).shuffle(order)
shuffled = {i: svg(i) for i in order}
result["shuffled_same_bytes"] = sum(shuffled[i] == sequential[i] for i in range(N))
digest = lambda texts: hashlib.sha256("\0".join(texts).encode()).hexdigest()
second = subprocess.run(
    [sys.executable, "-c", "import sys,hashlib;sys.path.insert(0,sys.argv[1]);import word as s;from coldtype.pens.svgpen import SVGPen as P;"
     "t={i:P.Composite(s.frame(i),s.RECT,viewBox=True) for i in reversed(range(s.N))};"
     "print(hashlib.sha256('\\0'.join(t[i] for i in range(s.N)).encode()).hexdigest())", str(SCENES)],
    capture_output=True, text=True, timeout=60, check=True)
result["second_process_same_bytes"] = second.stdout.strip() == digest(sequential)
measured["svg_sha256"] = digest(sequential)

CLI = str(Path(sys.executable).parent / "coldtype")


def cli(name, *flags, timeout=60, env=None):
    folder = OUT / "cli" / name
    try:
        run = subprocess.run([CLI, *flags, "-of", str(folder)], cwd=HERE, stdin=subprocess.DEVNULL, capture_output=True,
                             text=True, timeout=timeout, env={**os.environ, **(env or {})})
        code, log = run.returncode, run.stdout + run.stderr
    except subprocess.TimeoutExpired:
        code, log = "still running", ""
    return code, sorted(folder.glob("*")) if folder.exists() else [], log


code, files, _ = cli("good", "scenes/word.py", "-nv", "1", "-a")
result["cli"] = {"exit": code, "files": len(files), "same_bytes_as_api": sum(f.read_text() == s for f, s in zip(files, sequential))}
check_command = subprocess.run([CLI, "--version"], capture_output=True, text=True, timeout=60)
result["check_command"] = [check_command.returncode, check_command.stdout.strip()]
result["version"] = version("coldtype")

# --- 8: how the CLI fails ---

code, files, _ = cli("no-value", "scenes/word.py", "-a", "-nv")
result["trap_nv_without_value"] = {"exit": code, "files": len(files)}
code, files, _ = cli("no-all", "scenes/word.py", "-nv", "1", "-sv", timeout=12)
result["trap_without_all"] = {"exit": code, "files": len(files)}
code, files, log = cli("raises", "scenes/raises.py", "-nv", "1", "-a")
result["trap_script_raises"] = {"exit": code, "files": len(files), "error_printed": "frame 5 is broken on purpose" in log}
code, files, log = cli("broken", "scenes/broken.py", "-nv", "1", "-a")
result["trap_script_cannot_load"] = {"exit": code, "files": len(files), "error_printed": "NameError" in log}
api = subprocess.run([sys.executable, "-c", "import sys;sys.path.insert(0,sys.argv[1]);import raises\nfor i in range(25): raises.word.frame_result(i)", str(SCENES)],
                     capture_output=True, text=True, timeout=60)
result["api_script_raises"] = {"exit": api.returncode, "error_printed": "frame 5 is broken on purpose" in api.stderr}

# --- 9: Skia hidden, so this reads the same on every machine ---

shadow = OUT / "no-skia"
shadow.mkdir(exist_ok=True)
(shadow / "skia.py").write_text('raise ImportError("hidden by the fixture")\n')
hide = {"PYTHONPATH": str(shadow)}
code, files, log = cli("default-png", "scenes/default_png.py", "-nv", "1", "-a", env=hide)
result["trap_png_without_skia"] = {"exit": code, "suffixes": sorted({f.suffix for f in files}), "says_not_installed": "skia-python not installed" in log}
code, files, _ = cli("r-svg", "scenes/default_png.py", "-nv", "1", "-a", "-r", "svg", env=hide)
result["trap_r_svg_without_fmt"] = {"exit": code, "suffixes": sorted({f.suffix for f in files}), "content_is_svg": all(f.read_bytes().startswith(b"<svg") for f in files)}
code, files, _ = cli("scale", "scenes/word.py", "-nv", "1", "-a", "-s", "2", env=hide)
result["trap_scale_2_on_svg"] = {"exit": code, "unchanged": sum(f.read_text() == s for f, s in zip(files, sequential))}
probe = subprocess.run([sys.executable, "-c", "import skia; print(skia.__version__)"], capture_output=True, text=True, timeout=60)
measured["real_skia_import"] = (probe.stdout or probe.stderr).strip().splitlines()[-1]

# --- 10, 11, 12: inputs accepted and got wrong ---

def styled(text=WORD, font=scene.FONT, **style):
    return StyledString(text, Style(font, SIZE, **style))


result["silent"] = {
    "wght=700": styled(wght=700).variations["wght"],
    "wght=700, scaleVariations=False": styled(wght=700, scaleVariations=False).variations["wght"],
    "wgth=0.9 (misspelt)": styled(wgth=0.9).variations["wght"],
    "wdth=0.9 (font has no such axis)": styled(wdth=0.9).variations,
    "font='/no/such/font.ttf'": Style("/no/such/font.ttf", SIZE).font.path.name,
    "glyphs for 'Wж'": [g.name for g in styled("Wж").glyphs],
}
try:
    Font("/no/such/font.ttf")
    result["Font(missing) raises"] = False
except Exception as error:
    result["Font(missing) raises"] = type(error).__name__
plain, wide = styled(wght=0.5), styled(wght=0.5, tu=100)
gap = (wide.width() - plain.width()) / (len(WORD) - 1)
result["tu_100_adds"] = {"em_thousandths": round(gap / SIZE * 1000, 1), "font_units": round(gap / K, 1), "units_per_em": UPEM}
gradient = lambda: SVGPen.Composite(StSt("W", scene.FONT, SIZE).f(Gradient.H(Rect(W, H), hsl(0.1), hsl(0.6))), Rect(W, H))
one, two = gradient(), gradient()
ids = lambda s: re.sub(r"gradient--?\d+-\d+", "ID", s)
result["gradient_svg"] = {"same_bytes_twice": one == two, "same_after_removing_ids": ids(one) == ids(two)}

# --- 13: licences and what gets loaded ---

def loaded(setup, module):
    code = f"import sys\n{setup}\nimport {module}\nprint(','.join(m for m in ('potrace','easing_functions','exrex','bidi') if m in sys.modules))"
    run = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, timeout=60, check=True)
    return run.stdout.strip().splitlines()[-1].split(",")


stand_in = "from unittest.mock import MagicMock\nsys.modules['skia']=MagicMock(__version__='144.1')"
hidden = "sys.modules['skia']=None"
result["loads"] = {
    "import coldtype": loaded(hidden, "coldtype"),
    "CLI module, no Skia": loaded(hidden, "coldtype.renderer"),
    "CLI module, Skia stand-in": loaded(stand_in, "coldtype.renderer"),
}
result["licence_metadata"] = {n: distribution(n).metadata.get("License") for n in ("potracer", "easing-functions", "exrex")}
result["coldtype_wheels_carry_licence_file"] = any("licen" in str(f).lower() for n in ("coldtype", "coldtype-core") for f in distribution(n).files if ".dist-info" in str(f))

# --- contact sheet: Coldtype's picture, fontTools outline on top ---

def overlay(i):
    body = re.sub(r"^<svg[^>]*>|</svg>$", "", sequential[i])
    text = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}"><rect width="{W}" height="{H}" fill="#fff"/>{body}'
            f'<path d="{judge_path(i)}" fill="none" stroke="#ff5a1f" stroke-width="1.2"/></svg>')
    return Image.open(io.BytesIO(bytes(resvg_py.svg_to_bytes(svg_string=text)))).convert("RGB")


label = ImageFont.truetype(str(OUT / "font" / "inter-wght.ttf"), 16)
rows = [0, 5, 10, 14, 19, 24]
sheet = Image.new("RGB", (W * 2, (H + 4) * 3), "#ccc")
for n, i in enumerate(rows):
    tile = overlay(i)
    ImageDraw.Draw(tile).text((8, 6), f"frame {i}   wght {weights[i]:.0f}   tracking {tracking[i]:.0f}", font=label, fill="#333")
    sheet.paste(tile, ((n // 3) * W, (n % 3) * (H + 4)))
sheet.save(OUT / "contact.png")

(OUT / "result.json").write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
(OUT / "measured.json").write_text(json.dumps(measured, indent=2, ensure_ascii=False) + "\n")
print(json.dumps(measured, indent=2, ensure_ascii=False))
for i, passed in result["pixel_overlap_above_0.98"].items():
    if not passed:
        print(f"KNOWN FAIL: check 4, frame {i}: overlap {overlaps[int(i)]:.3f}, not above 0.98")
