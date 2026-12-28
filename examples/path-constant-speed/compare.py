"""Judge svgpathtools' answers. Facts go to output/result.json, measurements to output/measured.json."""
import json
import math
from pathlib import Path

import numpy as np

from reference import Reference

POINT, BROWSER_POINT, BROWSER_LENGTH, OUTLINE = 1e-6, 0.05, 1e-4, 0.1
tool = json.loads(Path("output/tool.json").read_text())
browser = json.loads(Path("output/chromium.json").read_text())
cases = json.loads(Path("cases.json").read_text())
measured, result = {"chromium": browser["chromium"]}, {"versions": tool["versions"]}


def z(pair):
    return complex(pair[0], pair[1])


def degrees(a, b):
    return abs(math.degrees(math.atan2((a.conjugate() * b).imag, (a.conjugate() * b).real)))


def worst(a, b):
    return max(abs(z(p) - z(q)) for p, q in zip(a, b, strict=True))


def step_ratio(points):
    steps = [abs(z(b) - z(a)) for a, b in zip(points, points[1:])]
    return max(steps) / min(steps)


result["paths"], measured["paths"] = {}, {}
for name, case in cases.items():
    mine, chrome, reference = tool["cases"][name], browser["cases"][name], Reference(case["absolute"])
    truth = [reference.at(s) for s in mine["distances"]]
    exact = [[p.real, p.imag] for p, _, _ in truth]
    away = [i for i, (_, _, joint) in enumerate(truth) if joint > 1]
    tangents = [complex(*row[2:]) for row in mine["by_distance"]]
    m = measured["paths"][name] = {
        "length": mine["length"],
        "length_error": abs(mine["length"] - reference.length),
        "length_error_chromium": abs(mine["length"] - chrome["length"]) / chrome["length"],
        "chromium_own_length_error": abs(chrome["length"] - reference.length) / reference.length,
        "chromium_own_point_error": worst(chrome["points"], exact),
        "length_error_chromium_original_size": abs(mine["length"] - chrome["length_at_original_size"]) / mine["length"],
        "point_error": worst(mine["by_distance"], exact),
        "point_error_chromium": worst(mine["by_distance"], chrome["points"]),
        "point_error_chromium_original_size": worst(mine["by_distance"], chrome["points_at_original_size"]),
        "tangent_error": max(degrees(tangents[i], truth[i][1]) for i in away),
        "tangent_error_chromium": max(degrees(tangents[i], z(chrome["around"][i][1]) - z(chrome["around"][i][0])) for i in away),
        "even_T_point_error": worst(mine["by_T"], chrome["points"]),
        "step_ratio_even_distance": step_ratio(mine["by_distance"]), "step_ratio_even_T": step_ratio(mine["by_T"])}
    result["paths"][name] = {
        "length": m["length_error"] < POINT, "length_chromium": m["length_error_chromium"] < BROWSER_LENGTH,
        "points": m["point_error"] < POINT, "points_chromium": m["point_error_chromium"] < BROWSER_POINT,
        "tangents": m["tangent_error"] < 0.001 and m["tangent_error_chromium"] < 2,
        "even_T_is_even_distance": m["even_T_point_error"] < BROWSER_POINT}
    if "closed_form" in case:
        formula = eval(case["closed_form"], {"pi": math.pi, "sqrt": math.sqrt, "asinh": math.asinh})
        result["paths"][name]["formula"] = abs(mine["length"] - formula) < POINT and abs(reference.length - formula) < POINT

handle_error = worst(tool["wrong_handle"], browser["cases"]["lopsided cubic"]["points"])
measured["wrong_handle_error"] = handle_error
result["control_moved_handle_passes"] = handle_error < BROWSER_POINT

result["zero_handle_tangent"] = {name: "right" if degrees(z(r["at_joint"]), z(r["true"])) < 1 else f"{degrees(z(r['at_joint']), z(r['true'])):.0f} degrees wrong"
                                 for name, r in tool["zero_handle"].items()}
result["zero_handle_chord_workaround"] = all(degrees(z(r["chord"]), z(r["true"])) < 1 for r in tool["zero_handle"].values())
result["odd_input"] = tool["odd_input"]
result["unclamped_last_frame_can_pass_end"] = tool["last_frame_past_end"]
result["edited_to_50"] = tool["edited_to_50"]
result["crop_share_right"] = {"each segment once": abs(tool["crop_lengths"]["each segment once"] - 0.5) < 1e-9,
                              "same loop twice": abs(tool["crop_lengths"]["same loop twice"] - 0.3) < 1e-9}
result["marker_jumps_between_subpaths"] = abs(z(tool["jump"][1]) - z(tool["jump"][0])) > 100
result["big_coordinates_raise"] = {name: any(isinstance(v, str) for v in row) for name, row in tool["big"].items()}
result["hd_failures"] = tool["hd_failures"]
measured["big"], measured["crop_lengths"] = tool["big"], tool["crop_lengths"]

reference = Reference(cases["lopsided cubic"]["absolute"])
result["tolerance"], measured["tolerance"] = {"scipy_used_when_hidden": tool["without_scipy"].pop("scipy_used")}, {}
for name in ("with_scipy", "without_scipy"):
    for error, (length, t, seconds) in tool[name].items():
        point_error = None if t is None else abs(complex(Reference(cases["lopsided cubic"]["absolute"]).curves[0][0](t)) - reference.at(200)[0])
        measured["tolerance"][f"{name} {error}"] = {"length_error": abs(length - reference.length), "point_error": point_error, "seconds": seconds}
        result["tolerance"][f"{name}, error={error}"] = {"length_within_0.001": abs(length - reference.length) < 1e-3, "length_within_1e-6": abs(length - reference.length) < 1e-6}


def distance_to_outline(points, outline):
    """Farthest any point lies from a polyline."""
    p, line = np.array(points), np.array(outline)
    a, step = line[:-1], np.diff(line, axis=0)
    squared = np.maximum((step**2).sum(1), 1e-30)
    t = np.clip(((p[:, None] - a) * step).sum(2) / squared, 0, 1)
    return float(np.sqrt((((a + t[..., None] * step) - p[:, None]) ** 2).sum(2)).min(1).max())


def turning(points):
    """Signed area of a closed outline; positive is clockwise on screen."""
    return sum((z(a).conjugate() * z(b)).imag for a, b in zip(points, points[1:] + points[:1])) / 2


result["file"], measured["file"] = {}, {}
for name, chrome in browser["file"].items():
    if name not in tool["document"]:
        result["file"][name] = "missing"
        continue
    mine = tool["document"][name]["points"]
    gap = max(distance_to_outline(mine, chrome["points"]), distance_to_outline(chrome["points"][::5], mine))
    start = abs(z(mine[0]) - z(chrome["points"][0]))
    same_way = (turning(mine) > 0) == (turning(chrome["points"]) > 0)
    measured["file"][name] = {"gap": gap, "start_gap": start, "same_direction": same_way}
    result["file"][name] = "wrong shape" if gap > OUTLINE else "same" if start < OUTLINE and same_way else "same outline, other start or direction"
result["document_extra"] = sorted(set(tool["document"]) - set(browser["file"]))
result["document_order_is_file_order"] = [n for n in tool["document"]] == [n for n in browser["file"] if n in tool["document"]]
result["viewbox_scale_applied"] = False if next(iter(browser["file"].values()))["ctm_scale"] == 2 and result["file"]["rect"] == "same" else True
result["svg2paths_reads_defs"] = "definition" in tool["svg2paths_ids"]

exact = {"lines": [[50, 25]], "circle and line": [[10, 80], [90, 80]], "circle edge": [[0, 50], [100, 50]]}
result["crossings"] = {name: len(rows) == len(exact[name]) and worst(rows, exact[name]) < POINT for name, rows in tool["crossings"].items()}
measured["crossings"] = tool["crossings"]
result["crop_pieces_add_up"] = abs(tool["crop_sum"][0] - tool["crop_sum"][1]) < POINT
measured["milliseconds_per_ilength"] = tool["milliseconds_per_ilength"]

# Predeclared checks that did not hold. They stay in expected/result.json, so a change in either direction is noticed.
failed = [f"{name}: {check}" for name, row in result["paths"].items() for check, held in row.items() if not held and check != "even_T_is_even_distance"]
failed += [f"tangent at a zero-length handle towards {name}: {told}" for name, told in result["zero_handle_tangent"].items() if told != "right"]
failed += [f"artwork.svg, {name}: {told}" for name, told in result["file"].items() if told != "same"]
failed += [f"crop, {name}" for name, held in result["crop_share_right"].items() if not held]
failed += [f"crossings, {name}" for name, held in result["crossings"].items() if not held]
print("\n".join(f"KNOWN FAIL: {line}" for line in failed))
Path("output/measured.json").write_text(json.dumps(measured, indent=1))
Path("output/result.json").write_text(json.dumps(result, indent=2) + "\n")
