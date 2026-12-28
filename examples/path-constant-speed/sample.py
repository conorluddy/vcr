"""Everything svgpathtools answers. Writes output/tool.json for the judges and output/sheet.svg for the eye."""
import json
import subprocess
import sys
import time
import warnings
from importlib.metadata import version
from pathlib import Path as File

HIDE = "import sys; sys.modules['scipy'] = None; sys.modules['scipy.integrate'] = None\n"
CUBIC = "M60 220 C60 180 70 60 420 60"
STEPS = 60


def lengths_without_scipy():
    """The same questions in a fresh process where importing scipy fails."""
    code = HIDE + f"""
import json, time, svgpathtools.path as module
from svgpathtools import parse_path
rows = {{'scipy_used': module._quad_available}}
for error in (1e-2, 1e-6, 1e-9):
    path, start = parse_path({CUBIC!r}), time.time()
    rows[str(error)] = [path.length(error=error), path.ilength(200, s_tol=1e-6, error=error), time.time() - start]
path, start = parse_path({CUBIC!r}), time.time()
rows['default'] = [path.length(), None, time.time() - start]
print(json.dumps(rows))"""
    return json.loads(subprocess.run([sys.executable, "-c", code], check=True, capture_output=True, text=True).stdout)


def attempt(call):
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            return call()
    except Exception as error:  # the kind of failure is the finding
        return f"{type(error).__name__}: {error}".strip(": ")


def pair(z):
    return z if isinstance(z, str) else [float(z.real), float(z.imag)]


def at_distances(path, distances):
    places = [path.ilength(s) for s in distances]
    return [[*pair(path.point(T)), *pair(path.unit_tangent(T))] for T in places]


def sheet(cases, parse_path):
    chosen = {"lopsided cubic": cases["lopsided cubic"]["d"], "long tilted ellipse arc": cases["long tilted ellipse arc"]["d"],
              "relative and shorthand, closed": cases["relative and shorthand, closed"]["d"], "two subpaths": cases["two subpaths"]["d"],
              "zero-length handle at the start": "M420 220 C420 220 300 60 60 60"}
    parts, count = [], 24
    for column, (name, d) in enumerate(chosen.items()):
        path = parse_path(d)
        for row, title in enumerate(("even distance: point(ilength(s))", "even T: point(i/n)")):
            parts.append(f'<g transform="translate({column * 560} {row * 330 + 10})"><text x="20" y="22">{name}</text>'
                         f'<text x="20" y="42" class="small">{title}</text><path class="track" d="{d}"/>')
            for i in range(count + 1):
                T = path.ilength(min(path.length(), path.length() * i / count)) if row == 0 else i / count
                z, u = path.point(T), path.unit_tangent(T)
                parts.append(f'<path class="mark" transform="matrix({u.real} {u.imag} {-u.imag} {u.real} {z.real} {z.imag})" d="M9 0L-5 5L-5-5Z"/>')
            parts.append("</g>")
    style = ("text{font:16px sans-serif;fill:#111}.small{font-size:13px;fill:#555}.track{fill:none;stroke:#bbb;stroke-width:2}"
             ".mark{fill:#d33;fill-opacity:.75}")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{560 * len(chosen)}" height="680"><style>{style}</style>'
            f'<rect width="100%" height="100%" fill="#fff"/>{"".join(parts)}</svg>')


def main():
    from svgpathtools import CubicBezier, Document, Line, Path, parse_path, svg2paths

    cases = json.loads(File("cases.json").read_text())
    out = {"versions": {name: version(name) for name in ("svgpathtools", "numpy", "scipy", "svgwrite")}, "cases": {}}
    for name, case in cases.items():
        path = parse_path(case["d"])
        length = path.length()
        distances = [min(length, length * i / STEPS) for i in range(STEPS + 1)]  # rounding can pass the end
        out["cases"][name] = {"length": length, "distances": distances, "by_distance": at_distances(path, distances),
                              "by_T": [pair(path.point(i / STEPS)) for i in range(STEPS + 1)]}
    wrong = parse_path("M60 220 C62 180 70 60 420 60")
    out["wrong_handle"] = at_distances(wrong, [min(wrong.length(), wrong.length() * i / STEPS) for i in range(STEPS + 1)])

    # Handle of zero length at the start: the true direction is towards the second handle.
    out["zero_handle"] = {}
    for x, y in ((1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)):
        path = parse_path(f"M200 200 L{200 - 50 * x} {200 - 50 * y} M200 200 C200 200 {200 + 60 * x} {200 + 60 * y} {200 + 90 * x - 30 * y} {200 + 90 * y + 30 * x}")
        curve = Path(path[1])
        out["zero_handle"][f"{x},{y}"] = {"at_joint": pair(curve.unit_tangent(0)), "true": [x, y],
                                          "chord": pair(curve.point(curve.ilength(0.01)) - curve.point(0))}

    out["odd_input"] = {
        "zero-length segment, tangent at start": attempt(lambda: pair(parse_path("M0 0L0 0L10 0").unit_tangent(0))),
        "zero-length segment, point halfway": attempt(lambda: pair(parse_path("M0 0L0 0L10 0").point(0.5))),
        "arc ending where it starts": attempt(lambda: parse_path("M0 0A10 10 0 1 1 0 0L10 0").length()),
        "distance a hair past the end": attempt(lambda: parse_path("M0 0L10 0").ilength(10.0000001)),
        "circle radius in mm": attempt(lambda: len(svgstr("<circle r='5mm'/>"))),
    }
    changed = parse_path("M0 0L10 0")
    changed.length()
    changed[0].end = 50 + 0j
    replaced = parse_path("M0 0L10 0")
    replaced.length()
    replaced[0] = Line(0j, 50 + 0j)
    out["edited_to_50"] = {"segment.end changed": changed.length(), "path[0] replaced": replaced.length()}
    square = "L10 0L10 10L0 10L0 0"
    out["crop_lengths"] = {
        "each segment once": parse_path("M0 0" + square).cropped(0.3, 0.8).length() / 40,
        "same loop twice": parse_path("M0 0" + square + square).cropped(0.3, 0.6).length() / 80}
    jump = parse_path(cases["two subpaths"]["d"])
    out["jump"] = [pair(jump.point(jump.ilength(s))) for s in (99.9, 100.1)]

    big = parse_path("M50000 200000 C50000 50000 350000 50000 350000 200000")
    out["big"] = {name: [attempt(lambda: isinstance(big.ilength(big.length() * f, **options), float)) for f in (0.123, 0.37, 0.77)]
                  for name, options in (("default", {}), ("s_tol=1e-6", {"s_tol": 1e-6}))}
    hd = [parse_path(f"M{a} 1000 C{a} 0 {b} 2000 {b} 90") for a, b in ((10, 1900), (300, 1500), (900, 1100), (0, 3840))]
    out["hd_failures"] = sum(isinstance(attempt(lambda: p.ilength(min(p.length(), p.length() * i / 200))), str) for p in hd for i in range(201))

    # Tolerance and SciPy.
    out["with_scipy"] = {}
    for error in (1e-2, 1e-6, 1e-9):
        path, start = parse_path(CUBIC), time.time()
        out["with_scipy"][str(error)] = [path.length(error=error), path.ilength(200, s_tol=1e-6, error=error), time.time() - start]
    out["without_scipy"] = lengths_without_scipy()

    document = Document("artwork.svg")
    out["document"] = {}
    for path in document.paths():
        points = [path.point(i / 400) for i in range(401)]
        out["document"][path.element.get("id")] = {"length": path.length(), "points": [pair(z) for z in points]}
    out["svg2paths_ids"] = [attributes["id"] for attributes in svg2paths("artwork.svg")[1]]

    def crossings(a, b):
        first = parse_path(a)
        return sorted(pair(first.point(hit[0][0])) for hit in first.intersect(parse_path(b)))

    whole_lengths = [parse_path(case["d"]).length() for case in cases.values()]
    out["last_frame_past_end"] = any(length * i / i > length for length in whole_lengths for i in range(1, 601))

    out["crossings"] = {"lines": crossings("M0 0L100 50", "M0 50L100 0"),
                        "circle and line": crossings("M100 50A50 50 0 1 1 0 50A50 50 0 1 1 100 50", "M-10 80L110 80"),
                        "circle edge": crossings("M100 50A50 50 0 1 1 0 50A50 50 0 1 1 100 50", "M-10 50L110 50")}
    whole = parse_path(cases["relative and shorthand, closed"]["d"])
    out["crop_sum"] = [whole.cropped(0, 0.37).length() + whole.cropped(0.37, 1).length(), whole.length()]

    out["milliseconds_per_ilength"] = {}
    for name, d, options in (("one cubic", CUBIC, {}), ("one cubic, s_tol=1e-6", CUBIC, {"s_tol": 1e-6}),
                             ("one ellipse arc", cases["long tilted ellipse arc"]["d"], {}), ("nine segments", cases["relative and shorthand, closed"]["d"], {}),
                             ("200 cubics", "M0 0" + "c5-10 15 10 20 0" * 200, {})):
        path = parse_path(d)
        length, start = path.length(), time.time()
        for i in range(100):
            path.ilength(min(length, length * i / 99), **options)
        out["milliseconds_per_ilength"][name] = round((time.time() - start) * 10, 3)
    assert isinstance(parse_path(CUBIC)[0], CubicBezier)
    File("output/tool.json").write_text(json.dumps(out, indent=1))
    File("output/sheet.svg").write_text(sheet(cases, parse_path))


def svgstr(body):
    from svgpathtools import svgstr2paths
    return svgstr2paths(f"<svg xmlns='http://www.w3.org/2000/svg'>{body}</svg>")[0]


main()
