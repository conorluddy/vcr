"""Make the masters, judge them with MediaConch and write the checks to output/result.json."""
import hashlib
import json
import os
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from functools import cache
from pathlib import Path

from defects import DEFECTS
from masters import CONFLICT, FAMILIES, SECOND_AAC, colr, encode, facts, make_conflict

HERE = Path(__file__).resolve().parent
TOOL = str(HERE / "output/build/mediaconch")
MASTERS, REPORTS, BROKEN = HERE / "output/masters", HERE / "output/reports", HERE / "output/defects"
MC = "{https://mediaarea.net/mediaconch}"
result: dict = {"checks": {}}


def check(name: str, passed: bool, detail: str) -> None:
    result["checks"][name] = "pass" if passed else "fail"
    print(f"{'PASS' if passed else 'FAIL'} {name}: {detail}")


@cache
def mediaconch(policy: Path, files: tuple[Path, ...], form: str) -> subprocess.CompletedProcess:
    return subprocess.run([TOOL, f"--Policy={policy}", "--PolicyVerbosity=1", f"--Format={form}", *map(str, files)],
                          capture_output=True, text=True, timeout=60, check=False)


def verdicts(xml: str) -> list[tuple[str, list[str], int]]:
    """(outcome, rules that did not pass, rules in the report) for each file, from the XML report."""
    found = []
    for media in ET.fromstring(xml).findall(f"{MC}media"):
        for policy in media.findall(f"{MC}policy"):
            rules = policy.findall(f"{MC}rule")
            found.append((policy.get("outcome"), [r.get("name") for r in rules if r.get("outcome") != "pass"], len(rules)))
    return found


def outcome(policy: Path, master: Path, label: str) -> tuple[str, list[str], int, int]:
    """As verdicts() for one file, plus the exit code; the outcome is 'no report' when there is none to parse."""
    done = mediaconch(policy, (master,), "xml")
    (REPORTS / f"{label}.xml").write_text(done.stdout + done.stderr)
    try:
        found = verdicts(done.stdout)
    except ET.ParseError:
        found = []
    return (*(found[0] if len(found) == 1 else ("no report", [], 0)), done.returncode)


def ahead(jobs: list[tuple]) -> None:
    """Fill the caches eight at a time: every mediaconch call sleeps for half a second."""
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda job: job[0](*job[1:]), jobs))


@cache
def gate(policy: Path, master: Path) -> tuple[int, list[str]]:
    done = subprocess.run([sys.executable, str(HERE / "gate.py"), TOOL, str(policy), str(master)], capture_output=True, text=True, timeout=60, check=False)
    return done.returncode, re.findall(r"^REFUSED (.+?): wanted", done.stdout, re.M)


# Masters. They are made once per version of masters.py and of ffmpeg.
for folder in (MASTERS, REPORTS, BROKEN):
    folder.mkdir(parents=True, exist_ok=True)
stamp = hashlib.sha256((HERE / "masters.py").read_bytes() + subprocess.run(["ffmpeg", "-version"], capture_output=True, check=True).stdout).hexdigest()
fresh = (MASTERS / "stamp").is_file() and (MASTERS / "stamp").read_text() == stamp
wrong_facts, cases = {}, {}
for family_name, family in FAMILIES.items():
    policy = HERE / "policies" / family["policy"]
    right = MASTERS / f"{family_name}-right.{family['suffix']}"
    if not fresh:
        encode(right, family, {})
    base = facts(right)
    cases[f"{family_name}-right"] = (policy, right, [])
    for name, (change, keys, rules) in family["faults"].items():
        path = MASTERS / f"{family_name}-{name}.{family['suffix']}"
        if not fresh:
            encode(path, family, change)
        seen = facts(path)
        changed = [key for key in seen if seen[key] != base[key]]
        if changed != [key for key in seen if key in keys]:
            wrong_facts[f"{family_name}-{name}"] = changed
        cases[f"{family_name}-{name}"] = (policy, path, rules)
conflict = MASTERS / f"web-{CONFLICT[0]}.mp4"
second_aac = MASTERS / "mov-second-aac.mov"
if not fresh:
    make_conflict(cases["web-right"][1], conflict)
    encode(second_aac, FAMILIES["mov"], SECOND_AAC)
    (MASTERS / "stamp").write_text(stamp)
cases[f"web-{CONFLICT[0]}"] = (cases["web-right"][0], conflict, CONFLICT[1])
if os.environ.get("SABOTAGE"):  # wrong-input proof: judge a right master where a faulty one is expected
    cases["web-height-718"] = (cases["web-right"][0], cases["web-right"][1], cases["web-height-718"][2])

version = subprocess.run([TOOL, "--Version"], capture_output=True, text=True, check=True).stdout
check("version", "25.04" in version, version.strip())
boxes = {name: colr(MASTERS / file) for name, file in {
    "right": "web-right.mp4", "bt2020": "web-primaries-bt2020.mp4", "untagged": "web-colour-untagged.mp4", "conflict": conflict.name}.items()}
boxes_right = boxes == {"right": [1, 1, 1], "bt2020": [9, 1, 1], "untagged": None, "conflict": [1, 1, 1]}
check("masters_as_declared", not wrong_facts and boxes_right and facts(conflict)["v.primaries"] == "bt2020",
      f"{len(cases) - 2} faulty masters; unexpected ffprobe changes {wrong_facts}; colr boxes {boxes}")

# Right and faulty masters
ahead([(mediaconch, p, (m,), form) for p, m, _ in cases.values() for form in ("xml", "json", "text")] + [(gate, p, m) for p, m, _ in cases.values()])
result["masters"], disagreeing, exit_codes, gate_wrong = {}, [], {}, []
for label, (policy, path, expected) in cases.items():
    verdict, failed, count, exit_codes[label] = outcome(policy, path, label)
    result["masters"][label] = {"outcome": verdict, "failed_rules": failed}
    if verdict != ("fail" if expected else "pass") or failed != expected:
        result["masters"][label]["expected_rules"] = expected
    if not expected:
        written = policy.read_text().count("<rule ")
        check(f"right_master_passes_{label.split('-')[0]}", (verdict, count) == ("pass", written), f"{verdict}, {count} of {written} rules ran")
    data = mediaconch(policy, (path,), "json")
    (REPORTS / f"{label}.json").write_text(data.stdout)
    spoken = json.loads(data.stdout)["MediaConch"]["media"][0]["policies"][0]
    text = mediaconch(policy, (path,), "text").stdout
    (REPORTS / f"{label}.txt").write_text(text)
    from_text = re.findall(r"^   Name: (.+)\n   Xpath: .+\n   Outcome: fail", text, re.M)
    if not failed == [r["name"] for r in spoken["rules"] if r["outcome"] != "pass"] == from_text or spoken["outcome"] != verdict:
        disagreeing.append(label)
    if gate(policy, path) != (1 if failed else 0, failed):
        gate_wrong.append(label)
faulty = {k: v for k, v in result["masters"].items() if not k.endswith("-right")}
missed = {k: v for k, v in faulty.items() if "expected_rules" in v}
check("faulty_masters_refused_by_name", not missed, f"{len(faulty) - len(missed)} of {len(faulty)}; not as expected: {missed}")
check("reports_agree", not disagreeing, f"XML, JSON and text for {len(cases)} masters; differing: {disagreeing}")
refused_codes = sorted({exit_codes[k] for k, v in faulty.items() if v["outcome"] == "fail"})
result["exit_codes_when_refused"] = refused_codes
check("exit_code_tells", 0 not in refused_codes, f"exit codes of refused masters: {refused_codes}")

# Policies with a mistake
result["defective_policies"], gate_passed, defects = {}, [], {}
for name, (target, edit) in DEFECTS.items():
    family = FAMILIES[target.split("-")[0]]
    source = (HERE / "policies" / family["policy"]).read_text()
    policy = BROKEN / f"{name}.xml"
    policy.unlink(missing_ok=True)
    if edit:
        text = edit(source)
        if text == source:
            raise SystemExit(f"{name} changed nothing")
        policy.write_text(text)
    defects[name] = (target, policy, MASTERS / f"{target}.{family['suffix']}", cases[f"{target.split('-')[0]}-right"][1])
ahead([(mediaconch, p, (m,), "xml") for _, p, bad, good in defects.values() for m in {bad, good}] + [(gate, p, m) for _, p, m, _ in defects.values()])
for name, (target, policy, path, good) in defects.items():
    verdict, failed, count, exit_code = outcome(policy, path, f"defect-{name}")
    on_right = outcome(policy, good, f"defect-{name}-right")[0]
    code = gate(policy, path)[0]
    result["defective_policies"][name] = {"target": target, "outcome": verdict, "rules_run": count, "exit_code": exit_code, "right_master": on_right, "gate": code}
    if code == 0:
        gate_passed.append(name)
silent = [k for k, v in result["defective_policies"].items() if v["outcome"] == "pass"]
check("defective_policy_never_passes", not silent, f"{len(silent)} of {len(DEFECTS)} pass the master they should refuse: {silent}")

# Files that cannot be judged
policy, right, _ = cases["web-right"]
whole = right.read_bytes()
samples = {"missing": None, "empty": b"", "text": b"This is not a movie.\n" * 50, "no-index": b"", "cut-short": whole[:len(whole) // 2]}
plain = BROKEN / "plain.mp4"
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(right), "-c", "copy", str(plain)], check=True)  # index at the end
samples["no-index"] = plain.read_bytes()[:len(whole) // 2]
result["unjudgeable_files"] = {}
for name, data in samples.items():
    path = BROKEN / f"{name}.mp4"
    path.unlink(missing_ok=True)
    if data is not None:
        path.write_bytes(data)
    verdict, failed, count, exit_code = outcome(policy, path, f"file-{name}")
    decodes = subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-i", str(path), "-f", "null", "-"], capture_output=True, check=False).returncode == 0
    result["unjudgeable_files"][name] = {"outcome": verdict, "rules_failed": len(failed), "rules_run": count, "exit_code": exit_code, "gate": gate(policy, path)[0], "ffmpeg_decodes": decodes}
passed = [k for k, v in result["unjudgeable_files"].items() if v["outcome"] == "pass"]
check("unjudgeable_file_never_passes", not passed, f"passed: {passed}")
gate_files = [k for k, v in result["unjudgeable_files"].items() if v["gate"] == 0 and k != "cut-short"]
check("gate_tells_pass_refused_unjudged", not gate_wrong and not gate_passed and not gate_files,
      f"masters wrong: {gate_wrong}; defective policies passed: {gate_passed}; broken files passed: {gate_files}")

# A policy that checks nothing, on a master with a fault
nothing, faulty_master = BROKEN / "no-rules.xml", cases["web-height-718"][1]
result["checks_nothing"] = {
    "default_output": mediaconch(nothing, (faulty_master,), "simple").stdout.split()[0],
    "default_output_of_a_real_pass": mediaconch(policy, (right,), "simple").stdout.split()[0],
    "xml_rules_run": result["defective_policies"]["no-rules"]["rules_run"], "gate": result["defective_policies"]["no-rules"]["gate"]}
check("empty_policy_is_told_apart", (result["checks_nothing"]["xml_rules_run"], result["checks_nothing"]["gate"]) == (0, 2), str(result["checks_nothing"]))

# Added after the first run: a stricter policy for the two masters that web-mp4.xml let through
strict = HERE / "policies/web-mp4-strict.xml"
wanted = {"web-right": (0, []), "web-colour-conflict": (1, ["primaries agrees"]), "cut-short": (1, ["not truncated"])}
strict_got = {label: gate(strict, BROKEN / "cut-short.mp4" if label == "cut-short" else cases[label][1]) for label in wanted}
ahead([(gate, strict, m) for label, (_, m, _) in cases.items() if label.startswith("web-")])
lost = [label for label, (_, path, rules) in cases.items() if label.startswith("web-") and rules and label != "web-colour-conflict"
        and not set(rules) <= set(gate(strict, path)[1])]
result["strict_policy"] = {label: {"gate": code, "failed_rules": rules} for label, (code, rules) in strict_got.items()}
check("strict_policy_closes_both", strict_got == wanted and not lost, f"{strict_got}; faults no longer refused: {lost}")

# Several files in one command
bad = cases["web-height-718"][1]
result["batch"] = {}
for order, files in {"right-then-wrong": (right, bad), "wrong-then-right": (bad, right)}.items():
    done = mediaconch(policy, files, "xml")
    (REPORTS / f"batch-{order}.xml").write_text(done.stdout)
    result["batch"][order] = [{"outcome": o, "failed_rules": f} for o, f, _ in verdicts(done.stdout)]
want = {"right-then-wrong": ["pass", "fail"], "wrong-then-right": ["fail", "pass"]}
got = {order: [v["outcome"] for v in found] for order, found in result["batch"].items()}
check("batch_judged_file_by_file", got == want, str(got))

(HERE / "output/result.json").write_text(json.dumps(result, indent=1) + "\n")
