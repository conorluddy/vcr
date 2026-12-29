"""Judge the renders without the tool: own PDB reading, own camera maths, own colour lookup. Imports neither molecularnodes nor bpy."""

import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

import structure

OUT = Path(__file__).resolve().parent / "output"
FRAMES, SIZE, STILL, DISCS = 12, (256, 144), (640, 360), (960, 540)
NUMBER = {"C": 6, "N": 7, "O": 8, "P": 15, "S": 16, "CL": 17, "CA": 20}
RADIUS = {"C": 1.7, "N": 1.55, "O": 1.52, "P": 1.8, "S": 1.8, "CL": 1.75, "CA": 2.31}
CHAIN_COLOURS = {"A": (0x2F, 0x6F, 0xDE), "B": (0xE8, 0x74, 0x3B)}


def read_pdb(path):
    """Models of a PDB file by its columns: lists of (chain, element, xyz)."""
    models = []
    for line in path.read_text().splitlines():
        if line.startswith("MODEL"):
            models.append([])
        elif line[:6] in ("ATOM  ", "HETATM"):
            models[-1].append((line[21], line[76:78].strip(), [float(line[k : k + 8]) for k in (30, 38, 46)]))
    return models


def project(points, camera, size, turn=0.0):
    """Pixel places and depths of file coordinates in angstrom, turned about the vertical through `centre`."""
    centre = np.array(camera["centre"])
    c, s = np.cos(turn), np.sin(turn)
    world = (points / 10 - centre) @ np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]).T + centre
    a, b, g = camera["euler"]  # Blender XYZ euler: about x first, then y, then z
    rx = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    ry = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    rz = np.array([[np.cos(g), -np.sin(g), 0], [np.sin(g), np.cos(g), 0], [0, 0, 1]])
    seen = (world - np.array(camera["location"])) @ (rz @ ry @ rx)
    depth = -seen[:, 2]
    focal = camera["lens"] / camera["sensor"] * size[0]
    return np.column_stack([size[0] / 2 + focal * seen[:, 0] / depth, size[1] / 2 - focal * seen[:, 1] / depth]), depth, focal


def picture(path):
    return np.asarray(Image.open(path).convert("RGB")).astype(int)


def places(path, atoms, camera, turn):
    """Distance in px between each unobstructed disc's centre and the judge's projection. A missing disc counts as 999."""
    image = picture(path)
    xy, depth, focal = project(np.array([a[2] for a in atoms]), camera, DISCS, turn)
    radius = np.array([RADIUS[a[1]] for a in atoms]) * 0.012 * focal / depth
    codes, errors = structure.codes(len(atoms)), []
    for i in range(len(atoms)):
        near = [j for j in range(len(atoms)) if j != i and depth[j] < depth[i] and np.linalg.norm(xy[j] - xy[i]) < radius[i] + radius[j] + 1]
        if near:
            continue
        rows, columns = np.nonzero((np.abs(image - codes[i]) <= 2).all(axis=2))
        errors.append(float(np.hypot(columns.mean() + 0.5 - xy[i, 0], rows.mean() + 0.5 - xy[i, 1])) if len(rows) >= 5 else 999.0)
    return errors


def video(path):
    fields = "stream=nb_read_frames,width,height,avg_frame_rate,codec_name"
    text = subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v", "-show_entries", fields, "-of", "json", path], capture_output=True, text=True, check=True).stdout
    s = json.loads(text)["streams"][0]
    return [s["codec_name"], int(s["nb_read_frames"]), s["width"], s["height"], s["avg_frame_rate"]]


def flat_colours(atoms, camera):
    """Per chain: the median colour's worst channel error, and the share of its pixels nearest to that chain's atoms."""
    image = picture(OUT / "flat.png")
    xy, _, _ = project(np.array([a[2] for a in atoms]), camera, DISCS)
    chains = np.array([a[0] for a in atoms])
    result = {}
    for chain, colour in CHAIN_COLOURS.items():
        rows, columns = np.nonzero((np.abs(image - colour) <= 2).all(axis=2))
        pixels = np.column_stack([columns, rows]) + 0.5
        nearest = np.array([chains[np.argmin(((xy - p) ** 2).sum(axis=1))] for p in pixels[::7]])
        result[chain] = dict(pixels=len(rows), share=float((nearest == chain).mean()) if len(rows) else 0.0)
    lit = image.sum(axis=2) > 40
    known = [np.array([int(h[k : k + 2], 16) for k in (0, 2, 4)]) for h in ("2F6FDE", "E8743B")]
    result["neither"] = float((lit & np.all([np.abs(image - k).max(axis=2) > 2 for k in known], axis=0)).sum() / lit.sum())
    return result


def main():
    data, traps = json.loads((OUT / "main.json").read_text()), json.loads((OUT / "traps.json").read_text())
    exits = dict(line.split() for line in (OUT / "exits.txt").read_text().splitlines())
    models = read_pdb(OUT / "in" / "fixture.pdb")
    atoms = models[0]
    truth = [np.array([a[2] for a in m]) for m in models]
    built = structure.build()
    chemistry = [list(p) for p in sorted(structure.bonds(built))]
    ss = [{"A": 1, "B": 2, "C": 0}[a[0]] for a in atoms]
    checks, measured, recorded = {}, {}, {}

    def positions(name):
        return [float(np.abs(np.array(data[name][key]) - t / 10).max()) for key, t in zip(("position", "second"), truth)]

    # The input itself: an alpha helix rises 1.5 angstrom a residue
    ca = np.array([a["xyz"] for a in built if a["name"] == "CA" and a["chain"] == "A"])
    measured["helix rise"] = float(np.linalg.norm(ca[7:].mean(axis=0) - ca[:7].mean(axis=0)) / 7)

    for name in ("fixture.pdb", "fixture.cif"):
        got = data[name]
        measured[f"position error {name}"] = positions(name)
        checks[f"1 atoms, {name}"] = (
            max(positions(name)) < 1e-4 and got["element"] == [NUMBER[a[1]] for a in atoms]
            and got["chain"] == ["ABC".index(a[0]) for a in atoms] and got["sec_struct"] == ss and got["models"] == 2
        )
    checks["1 bonds from CONECT are the chemistry's"] = data["fixture.pdb"]["bonds"] == chemistry

    camera = data["camera"]
    for label, turn, which in (("turn1", 0, 0), ("turn5", 4, 0), ("model2", 0, 1)):
        errors = places(OUT / f"discs-{label}.png", models[which], camera, 2 * np.pi * turn / FRAMES)
        measured[f"places {label}"] = dict(judged=len(errors), worst=max(errors), mean=float(np.mean(errors)))
        checks[f"2 places, {label}"] = len(errors) >= 90 and max(errors) <= 0.5

    colours = flat_colours(atoms, data["flat_camera"])
    measured["chain colours"] = colours
    checks["3 chain colours"] = all(colours[c]["pixels"] > 1000 and colours[c]["share"] >= 0.97 for c in "AB")

    names = [f"{k:04d}.png" for k in range(1, FRAMES + 1)]
    frames = [picture(OUT / "frames" / n) for n in names]
    edges = [np.concatenate([f[0], f[-1], f[:, 0], f[:, -1]]) for f in frames]
    measured["edge spread"] = max(int(np.ptp(e, axis=0).max()) for e in edges)
    different = min(float(np.abs(a - b).mean()) for k, a in enumerate(frames) for b in frames[:k])
    measured["least difference between two frames"] = different
    checks["4 frames"] = (
        sorted(p.name for p in (OUT / "frames").iterdir()) == names and all(f.shape == (SIZE[1], SIZE[0], 3) for f in frames)
        and different > 0.5 and measured["edge spread"] <= 6
    )
    recorded["video"] = video(OUT / "turntable.mp4")
    checks["4 video"] = recorded["video"] == ["h264", FRAMES, *SIZE, "12/1"]

    same = lambda a, b: bool((picture(a) == picture(b)).all())  # noqa: E731
    checks["5 second process, reverse order"] = all(same(OUT / "frames" / n, OUT / "again" / n) for n in names)
    checks["5 frame 9 alone"] = same(OUT / "frames" / "0009.png", OUT / "alone" / "0009.png")
    checks["5 still repeats"] = same(OUT / "still.png", OUT / "again" / "still.png") and picture(OUT / "still.png").shape == (STILL[1], STILL[0], 3)
    checks["6 no connection attempt"] = data["connections"] == []

    wrong = places(OUT / "control" / "discs-turn1.png", atoms, camera, 0)
    measured["control"] = dict(judged=len(wrong), over_half_a_pixel=sum(e > 0.5 for e in wrong), position=positions("swapped.pdb"))
    checks["7 control: exchanged axes are rejected"] = sum(e > 0.5 for e in wrong) > len(wrong) / 2 and max(positions("swapped.pdb")) > 0.1

    # 8. Silent failures, as facts
    bonded = lambda name: len(traps[name]["bonds"])  # noqa: E731
    count = lambda name, value: traps[name]["sec_struct"].count(value)  # noqa: E731
    first = np.array(traps["bare.pdb"]["position"])
    hydrogens = traps["hydrogens.pdb"]
    recorded["bonds"] = {"chemistry": len(chemistry), "PDB with CONECT": len(data["fixture.pdb"]["bonds"]), "PDB without": bonded("bare.pdb"), "mmCIF": bonded("fixture.cif")}
    recorded["no HELIX or SHEET records"] = {"helix atoms of 71": count("bare.pdb", 1), "strand atoms of 35": count("bare.pdb", 2)}
    recorded["mmCIF helix id H1 instead of HELX_P1"] = {"helix atoms": count("helix-named-h1.cif", 1), "loop atoms": count("helix-named-h1.cif", 3), "warnings": len([w for w in traps["helix-named-h1.cif"]["warnings"] if "charge" not in w])}
    moved = np.abs(np.array(traps["altloc.pdb"]["position"]) - first).max()
    recorded["altloc"] = {"atoms": len(traps["altloc.pdb"]["element"]), "kept": "A, occupancy 0.30" if moved < 1e-4 else "B, occupancy 0.70", "warnings": len(traps["altloc.pdb"]["warnings"])}
    recorded["hydrogens"] = {"atoms": hydrogens["element"].count(1), "bonded": sum(any(hydrogens["element"][i] == 1 for i in b) for b in hydrogens["bonds"])}
    recorded["nanometres"] = {"size against angstrom": round(float(np.ptp(np.array(traps["nanometres.pdb"]["position"]), axis=0).max() / np.ptp(first, axis=0).max()), 2), "warnings": len(traps["nanometres.pdb"]["warnings"])}
    recorded["styles"] = {k: dict(points=v["value"], error=(v["error"] or "").split(":")[0], warnings=len(v["warnings"])) for k, v in traps["styles"].items()}
    for key in ("broken.pdb", "missing file", "fetch"):
        recorded[key] = (traps[key]["error"] or "").split(":")[0]
    for key in ("model after load", "scene frame after load", "model after one snapshot", "model at scene frame", "molecules after a second Canvas()", "default canvas"):
        recorded[key] = traps[key]
    recorded["fetch tried the network"] = traps["fetch connections"] > 0
    recorded["black pixels in an empty scene"] = {k: int((picture(OUT / f"compositor-{k}.png").max(axis=2) < 12).sum()) for k in ("on", "off")}
    near, far = traps["look_at distance"]
    recorded["look_at on every frame moves the camera"] = far / near > 1.05
    measured["look_at distance"] = [near, far]
    agx = np.median(picture(OUT / "flat-agx.png")[(np.abs(picture(OUT / "flat.png") - CHAIN_COLOURS["A"]) <= 2).all(axis=2)], axis=0)
    measured["#2F6FDE under AgX"] = agx.tolist()
    recorded["AgX changes the given colours"] = bool(np.abs(agx - CHAIN_COLOURS["A"]).max() > 10)
    recorded["exit codes"] = {k: int(exits[k]) for k in ("nocamera", "badpath")}
    measured["exit codes that depend on the machine"] = {k: int(exits[k]) for k in ("compositor", "eevee")}
    recorded["default Cycles samples"], measured["default Cycles device"] = traps["default Cycles"]
    recorded["files left by failed renders"] = [p for p in ("nocamera.png", "no-such-folder") if (OUT / p).exists()]
    recorded["versions"] = data["versions"]
    measured["seconds per frame"] = data["seconds_per_frame"]

    (OUT / "measured.json").write_text(json.dumps(measured, indent=1))
    result = dict(checks={k: "pass" if v else "KNOWN FAIL" for k, v in checks.items()}, recorded=recorded)
    (OUT / "result.json").write_text(json.dumps(result, indent=1) + "\n")
    for name, state in result["checks"].items():
        print(f"{state}: {name}")
    sheet()


def sheet():
    tiles = [("still", OUT / "still.png"), ("flat, Standard", OUT / "flat.png"), ("flat, AgX", OUT / "flat-agx.png"), ("one disc per atom", OUT / "discs-turn1.png"), ("turned", OUT / "discs-turn5.png"), ("model 2", OUT / "discs-model2.png")]
    tiles += [(f"frame {k}", OUT / "frames" / f"{k:04d}.png") for k in range(1, FRAMES + 1)]
    page = Image.new("RGB", (3 * 480, 2 * 270 + 3 * 203), "#555")
    pen = ImageDraw.Draw(page)
    for k, (label, path) in enumerate(tiles):
        width, height = (480, 270) if k < 6 else (360, 203)
        x, y = ((k % 3) * 480, (k // 3) * 270) if k < 6 else (((k - 6) % 4) * 360, 540 + (k - 6) // 4 * 203)
        page.paste(Image.open(path).convert("RGB").resize((width - 2, height - 2)), (x, y))
        pen.text((x + 5, y + 3), label, fill="white")
    page.save(OUT / "contact.png")


main()
