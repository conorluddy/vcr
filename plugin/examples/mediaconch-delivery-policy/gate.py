#!/usr/bin/env python3
"""Judge one master with MediaConch and turn the report into an exit code.

gate.py <mediaconch> <policy.xml> <master>: exit 0 passed, 1 refused (failed rules on stdout), 2 not judged.
Accepts only flat policies whose rules must find their field, and only reports in which every rule ran.
"""
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

NAMESPACE = "{https://mediaarea.net/mediaconch}"
COMPARISONS = {"=", "<", "<=", ">", ">="}  # each is false when the field is absent
NOT_TRUNCATED = {"tracktype": "General", "occurrence": "1", "value": "extra/IsTruncated", "operator": "must not exist"}
TRACKS = {"General", "Video", "Audio", "Text", "Other", "Image", "Menu"}
RULE_ATTRIBUTES = {"name", "tracktype", "occurrence", "value", "operator"}


class NotJudged(Exception):
    pass


def read_policy(path: Path) -> list[dict]:
    try:
        root = ET.parse(path).getroot()
    except (OSError, ET.ParseError) as error:
        raise NotJudged(f"policy cannot be read: {error}") from error
    if root.tag != "policy" or root.get("type") != "and" or not set(root.attrib) <= {"type", "name"}:
        raise NotJudged('the root must be <policy type="and" name="...">')
    rules, names = [], set()
    for node in root:
        if node.tag == "description":
            continue
        label = f"rule {node.get('name')!r}"
        if node.tag != "rule" or len(node):
            raise NotJudged(f"<{node.tag}> is not a plain rule")
        if set(node.attrib) != RULE_ATTRIBUTES:
            raise NotJudged(f"{label}: attributes must be exactly {sorted(RULE_ATTRIBUTES)}")
        if {k: v for k, v in node.attrib.items() if k != "name"} == NOT_TRUNCATED and not node.text:
            pass  # the one absence test allowed: misspelt, it would pass everything
        elif node.get("operator") not in COMPARISONS or node.get("tracktype") not in TRACKS:
            raise NotJudged(f"{label}: unknown operator or tracktype")
        elif not node.get("occurrence", "").isdigit() or not node.get("value") or not (node.text or "").strip():
            raise NotJudged(f"{label}: occurrence must be a number, and field and wanted value must not be empty")
        elif node.get("operator") != "=" and not re.fullmatch(r"\d+(\.\d+)?", node.text):
            raise NotJudged(f"{label}: a limit must be a plain number, or it is compared as text")
        if not node.get("name") or node.get("name") in names:
            raise NotJudged(f"{label}: names must be present and unique")
        names.add(node.get("name"))
        rules.append({**node.attrib, "wanted": node.text or ""})
    counted = {rule["value"] for rule in rules if rule["tracktype"] == "General" and rule["operator"] == "="}
    for track in {rule["tracktype"] for rule in rules} & {"Video", "Audio", "Text"}:
        if f"{track}Count" not in counted:
            raise NotJudged(f"no rule fixes General/{track}Count, so extra {track} tracks would go unjudged")
    if not rules:
        raise NotJudged("the policy has no rules")
    return rules


def judge(tool: str, policy: Path, master: Path) -> list[dict]:
    """Every rule's outcome, or NotJudged."""
    rules = read_policy(policy)
    if not master.is_file() or master.stat().st_size == 0:
        raise NotJudged("the master is missing or empty")
    done = subprocess.run([tool, f"--Policy={policy}", "--PolicyVerbosity=1", "--Format=xml", str(master)],
                          capture_output=True, text=True, timeout=120, check=False)
    try:
        report = ET.fromstring(done.stdout)
    except ET.ParseError as error:
        raise NotJudged(f"no XML report: {(done.stdout + done.stderr).strip()[:200]}") from error
    media = report.findall(f"{NAMESPACE}media")
    policies = media[0].findall(f"{NAMESPACE}policy") if len(media) == 1 else []
    if len(policies) != 1 or media[0].get("ref") != str(master):
        raise NotJudged("the report does not hold exactly one policy for this master")
    results = [dict(node.attrib) for node in policies[0].findall(f"{NAMESPACE}rule")]
    ran = [(r.get("name"), r.get("tracktype"), r.get("occurrence"), r.get("value"), r.get("operator"), r.get("requested")) for r in results]
    asked = [(r["name"], r["tracktype"], r["occurrence"], r["value"], r["operator"], r["wanted"]) for r in rules]
    if ran != asked or policies[0].get("rules_run") != str(len(rules)):
        raise NotJudged(f"{len(ran)} of {len(asked)} rules came back as written")
    if any(r["tracktype"] == "General" and r["occurrence"] == "1" and r["value"] == "Format" and not r["actual"] for r in results):
        raise NotJudged("MediaInfo does not recognise the file")
    if (policies[0].get("outcome") == "pass") != all(r["outcome"] == "pass" for r in results):
        raise NotJudged("the policy outcome contradicts its rules")
    return results


if __name__ == "__main__":
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(2)
    try:
        failed = [r for r in judge(sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])) if r["outcome"] != "pass"]
    except (NotJudged, OSError, subprocess.TimeoutExpired) as reason:
        print(f"NOT JUDGED: {reason}")
        sys.exit(2)
    for rule in failed:
        print(f"REFUSED {rule['name']}: wanted {rule['operator']} {rule['requested']}, found {rule['actual'] or 'nothing'}")
    print("REFUSED" if failed else "PASSED")
    sys.exit(1 if failed else 0)
