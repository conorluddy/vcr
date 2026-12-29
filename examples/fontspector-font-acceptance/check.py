"""Run fontspector on good fonts, on broken copies and on inputs it should refuse; write output/result.json."""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import sys
from collections import Counter
from pathlib import Path

from fontTools.ttLib import TTCollection, TTFont
from PIL import ImageFont

import faults

HERE = Path(__file__).parent
OUT = HERE / "output"
WORK = OUT / "fonts"
BINARY = Path(sys.argv[1])
SWAP = os.environ.get("WRONG_INPUT") == "good-as-broken"
PROFILES = ("opentype", "universal", "googlefonts")
GATING = ("FAIL", "ERROR", "FATAL")
DEAD = {k: "http://127.0.0.1:9" for k in ("http_proxy", "https_proxy", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY")}
LATIN, ARABIC, HINDI = faults.COPY, "مرحبا بالعالم", "नमस्ते दुनिया"
npm = lambda scope, pkg, file: HERE / "node_modules" / scope / pkg / "files" / f"{file}.woff2"
JETBRAINS = HERE.parent / "fonttools-subset-instance/fonts/JetBrainsMono-Bold.ttf"

# file name: (source, text it must set, ordered weight, needs kern). "chosen" fonts shaped the allow-list; "held" did not.
GOOD = {
    "Inter-Regular.ttf": ("chosen", npm("@fontsource", "inter", "inter-latin-400-normal"), LATIN, 400, True),
    "JetBrainsMono-Bold.ttf": ("chosen", JETBRAINS, LATIN, 700, False),
    "NotoSansArabic-Regular.ttf": ("chosen", npm("@fontsource", "noto-sans-arabic", "noto-sans-arabic-arabic-400-normal"), ARABIC, 400, False),
    "Recursive-Variable.ttf": ("chosen", npm("@fontsource-variable", "recursive", "recursive-latin-wght-normal"), LATIN, 300, True),
    "Inter-Bold.ttf": ("held", npm("@fontsource", "inter", "inter-latin-700-normal"), LATIN, 700, True),
    "EBGaramond-Regular.ttf": ("held", npm("@fontsource", "eb-garamond", "eb-garamond-latin-400-normal"), LATIN, 400, True),
    "ArchivoBlack-Regular.ttf": ("held", npm("@fontsource", "archivo-black", "archivo-black-latin-400-normal"), LATIN, 400, False),
    "NotoSansDevanagari-Regular.ttf": ("held", npm("@fontsource", "noto-sans-devanagari", "noto-sans-devanagari-devanagari-400-normal"), HINDI, 400, False),
}
failures: list[str] = []


def expect(name: str, ok: bool, detail: object = "") -> bool:
    print(f"{'PASS' if ok else 'FAIL'} {name}" + ("" if ok else f": {detail}"))
    if not ok:
        failures.append(name)
    return ok


def fontspector(*args: object) -> subprocess.CompletedProcess:
    return subprocess.run([str(BINARY), *map(str, args)], env={**os.environ, **DEAD}, capture_output=True, text=True, timeout=60)


def report(path: Path, profile: object, *extra: object) -> dict:
    """Exit code and findings. The report file is removed first: a crash writes none and would leave the old one."""
    target = OUT / "report.json"
    target.unlink(missing_ok=True)
    done = fontspector("--skip-network", "-q", "-p", profile, "--json", target, *extra, path)
    if not target.exists():
        return {"exit": done.returncode, "findings": set(), "ran": set(), "crashed": True}
    findings, ran = set(), set()
    for sections in json.loads(target.read_text())["results"].values():
        for check in (c for checks in sections.values() for c in checks):
            ran.add(check["check_id"])
            for sub in check["subresults"]:
                if sub["severity"] not in ("PASS", "SKIP", "INFO"):
                    findings.add((sub["severity"], check["check_id"], sub.get("code") or "-"))
    return {"exit": done.returncode, "findings": findings, "ran": ran, "crashed": False}


def configuration(name: str) -> Path:
    _, _, text, weight, kern = GOOD[name]
    config = {"has_unicodes": sorted({ord(c) for c in text}), "field_values": {"OS/2.usWeightClass": weight}}
    if kern:
        config["has_features"] = ["kern"]
    path = OUT / "config" / f"{Path(name).stem}.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(config))
    return path


def accept(path: Path, name: str) -> dict:
    return report(path, HERE / "acceptance.toml", "--configuration", configuration(name))


def second_gate(path: Path, text: str) -> list[str]:
    """What fontspector does not look at: table checksums (fontTools), then every letter drawn by FreeType (Pillow)."""
    try:
        font = TTFont(path, checkChecksums=2, lazy=False)
        for tag in font.keys():
            font[tag]
        face = ImageFont.truetype(str(path), 100, layout_engine=ImageFont.Layout.BASIC)
    except Exception as error:  # any failure to read the file is the finding
        return [f"unreadable: {type(error).__name__}"]
    problems = []
    for char in sorted(set(text) - {" "}):
        try:
            if face.getmask(char).getbbox() is None or face.getlength(char) <= 0:
                problems.append(f"{char} draws nothing or has no width")
        except OSError:
            problems.append(f"{char} refused by FreeType")
    return problems


def ids(findings, levels=GATING) -> list[str]:
    return sorted({f"{s} {check} [{code}]" for s, check, code in findings if s in levels})


def good_fonts() -> tuple[dict, dict]:
    table, baseline = {}, {}
    for name, (group, *_) in GOOD.items():
        path = WORK / "good" / Path(name).stem / name
        row = {"group": group}
        for profile in PROFILES:
            r = report(path, profile)
            baseline[name, profile] = r["findings"]
            count = Counter(s for s, *_ in r["findings"])
            row[profile] = {"exit": r["exit"], "FAIL": count["FAIL"], "WARN": count["WARN"], "ERROR": count["ERROR"]}
            if profile == "universal":
                row[profile]["fails"] = ids(r["findings"])
        r = accept(path, name)
        row["allow_list"] = {"exit": r["exit"], "gating": ids(r["findings"])}
        row["second_gate"] = second_gate(path, GOOD[name][2]) if name != "NotoSansDevanagari-Regular.ttf" else "not run: marks have no width of their own"
        table[name] = row
        expect(f"allow-list accepts {name}", r["exit"] == 0 and not row["allow_list"]["gating"], row["allow_list"])
    return table, baseline


def broken_fonts(built: dict, baseline: dict) -> dict:
    table = {}
    for fault, info in built.items():
        base = info["base"]
        path = WORK / "good" / Path(base).stem / base if SWAP else info["path"]
        proof = faults.FAULTS[fault][3]
        present = bool(proof(path)) and info["base_clean"]
        expect(f"fault is real, by fontTools: {fault}", present, info)
        gate = accept(path, base)
        row = {"allow_list": "crash" if gate["crashed"] else ids(gate["findings"]), "exit": gate["exit"]}
        for profile in PROFILES:
            r = report(path, profile)
            row[profile] = f"crash, exit {r['exit']}, no report" if r["crashed"] else ids(r["findings"] - baseline[base, profile], ("WARN", *GATING))
        row["second_gate"] = second_gate(path, GOOD[base][2])
        table[fault] = row
    return table


def silent_inputs() -> dict:
    """Inputs and command lines that should be refused; the value is fontspector's exit code."""
    good = WORK / "good/Inter-Regular/Inter-Regular.ttf"
    gap = WORK / "broken/ascii-gap/Inter-Regular.ttf"
    odd = WORK / "odd"
    odd.mkdir()
    shutil.copy(GOOD["Inter-Regular.ttf"][1], odd / "font.woff2")
    shutil.copy(GOOD["Inter-Regular.ttf"][1], odd / "woff2-named.ttf")
    shutil.copy(good, odd / "UPPER.TTF")
    (odd / "note.txt").write_text("not a font\n")
    (odd / "note.ttf").write_text("not a font\n")
    (odd / "empty.ttf").write_bytes(b"")
    collection = TTCollection()
    collection.fonts = [faults.load(good), faults.load(WORK / "good/Inter-Bold/Inter-Bold.ttf")]
    collection.save(odd / "pair.ttc")
    shutil.copy(odd / "pair.ttc", odd / "ttc-named.ttf")

    def config(name, value):
        (odd / name).write_text(json.dumps(value))
        return odd / name

    profile = odd / "typo.toml"
    profile.write_text('[sections]\nx = ["opentype/unitsperem", "empty_leters"]\n')
    gate = ("-p", HERE / "acceptance.toml", "--configuration")
    digits = [ord(c) for c in "0123456789"]
    cases = {
        "woff2 file": (odd / "font.woff2",), "ttc file": (odd / "pair.ttc",), "upper-case .TTF": (odd / "UPPER.TTF",),
        "text file .txt": (odd / "note.txt",),
        "woff2 renamed .ttf": (odd / "woff2-named.ttf",), "ttc renamed .ttf": (odd / "ttc-named.ttf",),
        "text file .ttf": (odd / "note.ttf",), "empty .ttf": (odd / "empty.ttf",), "missing file": (odd / "nowhere.ttf",),
        "unknown -c id": ("-c", "no_such_check", good),
        "two ids joined by a comma": ("-c", "opentype/unitsperem,empty_letters", good),
        "-c id outside the profile": ("-c", "googlefonts/fstype", good),
        "misspelt id in a TOML profile": ("-p", profile, good),
        "unknown profile": ("-p", "no_such_profile", good),
        "digits missing, configured": (*gate, config("ok.json", {"has_unicodes": digits}), gap),
        "digits missing, no configuration": ("-p", HERE / "acceptance.toml", gap),
        "digits missing, config key misspelt": (*gate, config("key.json", {"has_unicode": digits}), gap),
        "digits missing, codepoints as strings": (*gate, config("str.json", {"has_unicodes": list("0123456789")}), gap),
        "digits missing, config for another file": (*gate, config("file.json", {"has_unicodes": {"Inter.ttf": digits}}), gap),
    }
    table = {}
    for name, args in cases.items():
        # Without a gate profile, use opentype: a good Inter passes it, so exit 1 can only mean the input was refused.
        given = args if "-p" in args or "-c" in args else ("-p", "opentype", *args)
        table[name] = {"exit": fontspector("--skip-network", *given).returncode}
    return table


def command_line(built: dict) -> dict:
    upem, gpos = built["upem-out-of-range"]["path"], built["gpos-removed"]["path"]
    code = lambda *a: fontspector("--skip-network", *a).returncode
    facts = {
        "FAIL, default threshold": code("-c", "opentype/unitsperem", upem),
        "FAIL, -e error": code("-c", "opentype/unitsperem", "-e", "error", upem),
        "WARN, default threshold": code("-c", "gpos_kerning_info", gpos),
        "WARN, -e warn": code("-c", "gpos_kerning_info", "-e", "warn", gpos),
        "unknown option": code("--no-such-option", gpos),
    }
    # -c matches part of an id
    target = OUT / "report.json"
    fontspector("-q", "-c", "unitsperem", "-p", "googlefonts", "--json", target, upem)
    data = json.loads(target.read_text())
    facts["-c unitsperem in googlefonts runs"] = sorted({c["check_id"] for f in data["results"].values() for s in f.values() for c in s})
    facts["report keys"] = sorted(data)
    check = next(c for f in data["results"].values() for s in f.values() for c in s if c["worst_status"] == "FAIL")
    facts["check keys"], facts["finding keys"] = sorted(check), sorted(check["subresults"][0])
    # the only network check in universal, first allowed to try a dead proxy, then skipped
    facts["namecheck, network allowed"] = fontspector("-c", "fontdata_namecheck", upem).returncode
    facts["namecheck asks for"] = "namecheck.fontdata.com/api/?q=Inter" in "".join(fontspector("-c", "fontdata_namecheck", upem).stdout.split())
    facts["namecheck, --skip-network"] = code("-c", "fontdata_namecheck", upem)
    # freetype_rasterizer draws one character, U+2705, which text fonts lack; FreeType itself refuses real letters
    damaged = built["outline-bytes-overwritten"]["path"]
    face, refused = ImageFont.truetype(str(damaged), 100, layout_engine=ImageFont.Layout.BASIC), 0
    for char in map(chr, range(0x21, 0x7F)):
        try:
            face.getmask(char)
        except OSError:
            refused += 1
    facts["freetype_rasterizer on damaged outlines"] = code("-c", "freetype_rasterizer", damaged)
    facts["ASCII characters (of 94) FreeType refuses to draw there"] = refused
    # --hotfix rewrites the input
    victim = WORK / "odd/hotfix.ttf"
    shutil.copy(built["weight-class-not-axis-default"]["path"], victim)
    before = hashlib.sha256(victim.read_bytes()).hexdigest()
    facts["--hotfix exit"] = code("-c", "opentype/weight_class_fvar", "--hotfix", victim)
    facts["--hotfix changed the input file"] = hashlib.sha256(victim.read_bytes()).hexdigest() != before
    return facts


def main() -> None:
    built = faults.build({name: row[1] for name, row in GOOD.items()}, WORK)
    version = fontspector("--version").stdout.split("\n")[0]
    good, baseline = good_fonts()
    broken = broken_fonts(built, baseline)
    judged = accept(WORK / "good/Recursive-Variable/Recursive-Variable.ttf", "Recursive-Variable.ttf")["ran"]
    listed = {part.split('"')[1] for part in (HERE / "acceptance.toml").read_text().split("[[overrides")[0].splitlines()
              if part.startswith('  "')} | {"freetype_rasterizer"}
    expect("every id in acceptance.toml produced a result", listed == judged, listed ^ judged)
    caught = sorted(f for f, r in broken.items() if r["exit"] != 0)
    missed = sorted(f for f, r in broken.items() if r["exit"] == 0)
    result = {
        "version": version, "faults": len(broken), "allow_list_checks": len(listed), "allow_list_catches": len(caught),
        "allow_list_misses": missed,
        "missed_by_every_profile": [f for f in missed if not any(broken[f][p] for p in PROFILES)],
        "missed_by_both_gates": [f for f in missed if not broken[f]["second_gate"]],
        "opentype_alone_misses": [f for f, r in broken.items() if not r["opentype"]],
        "good": good, "broken": broken, "should_be_refused": silent_inputs(), "command_line": command_line(built),
    }
    expect("allow-list refuses every fault", not missed, missed)
    result["checks_failed"] = failures
    (OUT / "result.json").write_text(json.dumps(result, indent=1, ensure_ascii=False, sort_keys=False) + "\n")


main()
