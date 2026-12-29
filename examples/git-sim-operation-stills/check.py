"""Run git-sim on throwaway repositories, make the stills, and compare every picture with what real Git does."""
import hashlib
import importlib.metadata
import json
import os
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import judge
import still

HERE = Path(__file__).resolve().parent
OUT = HERE / "output"
WORK, STILLS, LOGS = OUT / "work", OUT / "stills", OUT / "logs"
GIT_SIM = Path(sys.executable).parent / "git-sim"
TIMEOUT = 60
NETWORK_VERBS = {"fetch", "pull", "push", "clone", "ls-remote"}


def git(repo, *args, check=True):
    done = subprocess.run(["git", "--no-optional-locks", "-C", str(repo), *args], capture_output=True, text=True, timeout=TIMEOUT)
    if check and done.returncode:
        raise RuntimeError(f"git {' '.join(args)}: {done.stderr}")
    return done


def git_sim(repo, name, args, image="svg", env=None):
    log = LOGS / f"{name}.{image}.jsonl"
    log.unlink(missing_ok=True)
    scratch = OUT / "tmp" / f"{name}.{image}"  # git-sim deletes $TMPDIR/git_sim/<repository name> when it starts
    scratch.mkdir(parents=True, exist_ok=True)
    done = subprocess.run(
        [str(GIT_SIM), "-d", "--media-dir", str(OUT / "media" / name), "--img-format", image, "--stdout", *args],
        cwd=repo, capture_output=True, timeout=TIMEOUT, stdin=subprocess.DEVNULL,
        env={**os.environ, "PYTHONPATH": str(HERE / "audit"), "AUDIT_LOG": str(log), "TMPDIR": str(scratch), **(env or {})})
    return done.returncode, done.stdout


def fingerprint(repo):
    """Refs, HEAD, index and status of a repository."""
    index = Path(git(repo, "rev-parse", "--path-format=absolute", "--git-path", "index").stdout.strip())
    return [git(repo, "for-each-ref").stdout, git(repo, "rev-parse", "HEAD").stdout,
            git(repo, "symbolic-ref", "-q", "HEAD", check=False).stdout,
            hashlib.sha256(index.read_bytes()).hexdigest(), git(repo, "status", "--porcelain=v2").stdout]


def git_files(repo):
    return {str(p.relative_to(repo)) for p in (repo / ".git").rglob("*") if p.is_file()}


def build_variant(variant):
    subprocess.run([str(HERE / "fixture.sh"), str(WORK / "variants" / variant), variant], check=True, timeout=TIMEOUT)


def job(name, variant, branch, command, flags=(), env=None, images=("svg",)):
    """Draw `command` with git-sim, run it with Git in a copy, and compare the stills with both states."""
    repo, real = WORK / name / "studio", WORK / name / "real"
    shutil.copytree(WORK / "variants" / variant, repo)
    git(repo, "switch", "-q", branch)
    shutil.copytree(repo, real)
    before, files = fingerprint(repo), git_files(repo)
    result = {"exit": 0}
    for image in images:
        code, data = git_sim(repo, name, [*flags, *command], image, env)
        result["exit"] = result["exit"] or code
        (STILLS / f"{name}.{image}").write_bytes(data)
    result["repo_unchanged"] = fingerprint(repo) == before
    result["new_git_files"] = len(git_files(repo) - files)
    svg = (STILLS / f"{name}.svg").read_text(encoding="utf-8")
    result["git_exit"] = git(real, "-c", "core.editor=true", *command, check=False).returncode
    result["conflicted"] = git(real, "diff", "--name-only", "--diff-filter=U").stdout.split()
    if svg.startswith("<svg"):
        for state, source in (("before", repo), ("after", real)):
            picture = still.make_still(svg, state)
            (STILLS / f"{name}-{state}.svg").write_text(picture, encoding="utf-8")
            drawn = judge.drawn_graph(picture)
            result[state] = judge.differences(drawn, judge.real_graph(str(source)))
            result["hidden_heads"] = drawn["hidden_heads"]
        result["raw_after"] = judge.differences(judge.drawn_graph(svg), judge.real_graph(str(real)))
        result["overlaps"] = judge.text_overlaps(svg)
        result["texts"] = [t["text"] for t in judge.drawn_texts(judge.ET.fromstring(svg))]
    return result


LONG = {"git_sim_n_default": "20"}
JOBS = {
    "merge": ("plain", "main", ["merge", "titles"], (), None, ("svg", "png")),
    "cherry-pick": ("plain", "main", ["cherry-pick", "titles~1"], (), None, ("svg", "png")),
    "rebase": ("plain", "titles", ["rebase", "main"], (), None, ("svg", "png")),
    "reset": ("plain", "main", ["reset", "--hard", "HEAD~1"], (), None, ("svg", "png")),
    "cherry-pick-all": ("plain", "main", ["cherry-pick", "titles~1"], ("--all",)),
    "reset-all": ("plain", "main", ["reset", "--hard", "HEAD~1"], ("--all",)),
    "delete-branch": ("plain", "main", ["branch", "-D", "titles"]),
    "merge-conflict": ("conflict", "main", ["merge", "titles"]),
    "rebase-conflict": ("conflict", "titles", ["rebase", "main"]),
    "cherry-pick-conflict": ("conflict", "main", ["cherry-pick", "titles"], ("--all",)),
    "rebase-applied": ("applied", "titles", ["rebase", "main"]),
    "merge-long": ("long", "main", ["merge", "titles"]),
    "merge-long-n20": ("long", "main", ["merge", "titles"], ("-n", "20")),
    "rebase-long-n20": ("long", "titles", ["rebase", "main"], ("-n", "20")),
    "rebase-long-env": ("long", "titles", ["rebase", "main"], ("-n", "20"), LONG),
    "fast-forward": ("behind", "main", ["merge", "titles"]),
    "no-ff": ("behind", "main", ["merge", "--no-ff", "titles"]),
    "twin": ("twin", "main", ["merge", "titles"]),
    "twin-max": ("twin", "main", ["merge", "titles"], ("--max-branches-per-commit", "9")),
    "long-subject": ("subject", "main", ["merge", "titles"]),
    "again": ("plain", "main", ["merge", "titles"]),
}


def refusals():
    """Cases git-sim should refuse: (exit code, whether a picture came out, what it said)."""
    repo, nested = WORK / "merge" / "studio", WORK / "ceiling" / "studio" / "sub"
    shutil.copytree(WORK / "variants" / "plain", nested.parent)
    nested.mkdir()
    cases = {"missing_branch": (repo, ["merge", "nosuch"]), "outside_repository": ("/", ["merge", "titles"]),
             "already_merged": (repo, ["merge", "titles~2"])}
    said = {}
    for name, (where, command) in cases.items():
        code, data = git_sim(where, name, command)
        said[name] = {"exit": code, "picture": data.startswith(b"<svg"), "says_so_in_the_picture_file": data.startswith(b"git-sim error")}
    # The guard Git obeys: a folder below the ceiling must not be taken for part of the repository above it.
    fence = {**os.environ, "GIT_CEILING_DIRECTORIES": str(nested.parent)}
    refused = subprocess.run(["git", "rev-parse"], cwd=nested, env=fence, capture_output=True, timeout=TIMEOUT).returncode != 0
    code, data = git_sim(nested, "ceiling", ["log"], env={"GIT_CEILING_DIRECTORIES": str(nested.parent)})
    said["below_ceiling"] = {"git_refuses": refused, "git_sim_draws_the_repository_above": data.startswith(b"<svg")}
    return said


def recorder_control():
    """Prove the recorders record: one refused local connection, and what the default output would open."""
    log, opened = LOGS / "control.log", OUT / "opened-by-default.txt"
    for old in (log, opened):
        old.unlink(missing_ok=True)
    env = {**os.environ, "PYTHONPATH": str(HERE / "audit"), "AUDIT_LOG": str(log), "OPENED_LOG": str(opened)}
    subprocess.run([sys.executable, "-c", "import socket; socket.socket().connect_ex(('127.0.0.1', 9))"], env=env, timeout=TIMEOUT)
    subprocess.run([str(GIT_SIM), "--media-dir", str(OUT / "media" / "control"), "merge", "titles"], cwd=WORK / "again" / "studio",
                   env=env, capture_output=True, timeout=TIMEOUT)
    for _ in range(50):  # git-sim does not wait for the opener
        if opened.exists() and opened.read_text(encoding="utf-8").endswith("\n"):
            break
        time.sleep(0.1)
    return {"connection_recorded": "socket.connect" in log.read_text(encoding="utf-8"),
            "default_output_opens": opened.read_text(encoding="utf-8").split("=")[0] if opened.exists() else "nothing"}


def audit():
    """Everything the runs connected to or started."""
    connections, commands = [], set()
    for log in LOGS.glob("*.jsonl"):
        for line in log.read_text(encoding="utf-8").splitlines():
            event, detail = json.loads(line)
            if event == "subprocess.Popen":
                words = [detail] if isinstance(detail, str) else detail
                verb = next((w for w in words[1:] if not w.startswith("-") and "=" not in w and w != "/dev/null"), "")
                commands.add(f"{Path(words[0]).name} {verb}".strip())
            else:
                connections.append([event, detail])
    return connections, sorted(commands)


def main():
    for folder in (WORK, STILLS, LOGS, OUT / "media", OUT / "tmp"):
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(parents=True)
    (OUT / "opened.txt").unlink(missing_ok=True)
    checkout = fingerprint_checkout()
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(build_variant, sorted({spec[0] for spec in JOBS.values()})))
        pending = {name: pool.submit(job, name, *spec) for name, spec in JOBS.items()}
        runs = {name: future.result() for name, future in pending.items()}
    said = refusals()
    connections, commands = audit()
    opened = (OUT / "opened.txt").exists()
    control = recorder_control()
    real = {name: judge.real_graph(str(WORK / name / "real")) for name in ("merge", "rebase")}
    merge_after = judge.drawn_graph((STILLS / "merge-after.svg").read_text(encoding="utf-8"))
    wrong_input = judge.differences(merge_after, real["rebase"])
    subject = "Draw the lower third for every speaker, with name, role and company set"
    shown = " ".join(runs["long-subject"]["texts"])

    checks = {}
    for name in ("merge", "cherry-pick", "rebase", "reset"):
        checks[f"1_{name}_before_equals_git"] = runs[name]["before"] == []
        checks[f"1_{name}_after_equals_git"] = runs[name]["after"] == []
    checks |= {
        "2_judge_rejects_merge_drawing_for_a_rebase": len(wrong_input) > 0,
        "4_untouched_svg_still_shows_removed_branch": "label titles does not exist in Git" in runs["delete-branch"]["raw_after"],
        "4_after_still_hides_it": runs["delete-branch"]["after"] == [],
        "5_fixture_refs_head_index_status_unchanged": all(r["repo_unchanged"] for r in runs.values()),
        "5_vcr_checkout_unchanged": fingerprint_checkout() == checkout,
        "6_no_connection": connections == [],
        "6_no_git_network_command": not any(c.split()[-1] in NETWORK_VERBS for c in commands),
        "6_recorders_work": control["connection_recorded"] and control["default_output_opens"] != "nothing",
        "6_nothing_opened": not opened,
        "7_same_svg_bytes_in_another_folder": (STILLS / "merge.svg").read_bytes() == (STILLS / "again.svg").read_bytes(),
        **{f"8_{name}_refused": said[name]["exit"] != 0 and not said[name]["picture"]
           for name in ("missing_branch", "outside_repository", "already_merged")},
        "9_merge_conflict_named_and_not_finished": set(runs["merge-conflict"]["conflicted"]) <= set(runs["merge-conflict"]["texts"])
        and not any(t.startswith("Merge branch") for t in runs["merge-conflict"]["texts"]),
        "9_rebase_conflict_named_and_equals_git": set(runs["rebase-conflict"]["conflicted"]) <= set(runs["rebase-conflict"]["texts"])
        and runs["rebase-conflict"]["after"] == [],
        "9b_cherry_pick_conflict_equals_git": runs["cherry-pick-conflict"]["after"] == [],
        "10_rebase_skips_applied_commit_like_git": runs["rebase-applied"]["after"] == [],
        "11_long_branch_complete_or_marked": runs["merge-long"]["after"] == [] or "..." in runs["merge-long"]["texts"],
        "12_fast_forward_shows_both_labels": runs["fast-forward"]["after"] == [],
        "13_long_subject_no_overlap": runs["long-subject"]["overlaps"] == [],
        "13_long_subject_whole_or_visibly_cut": subject in shown or "..." in shown or "\u2026" in shown,
    }
    facts = {
        "git_sim": importlib.metadata.version("git-sim"),
        "conflicts": {n: {"git_exit": runs[n]["git_exit"], "git_sim_exit": runs[n]["exit"], "files": runs[n]["conflicted"]}
                      for n in ("merge-conflict", "rebase-conflict", "cherry-pick-conflict")},
        "difference_from_git_in_after_still": {n: runs[n].get("after", f"no picture, exit {runs[n]['exit']}") for n in runs},
        "merge_drawing_judged_against_a_rebase": wrong_input,
        "new_files_under_git": {n: runs[n]["new_git_files"] for n in runs if runs[n]["new_git_files"]},
        "arrowhead_hidden_by_a_disc": runs["no-ff"]["hidden_heads"],
        "long_subject_as_drawn": [t for t in runs["long-subject"]["texts"] if t.startswith(("Draw the", "for every"))],
        "refusals": said,
        "default_output_opens": control["default_output_opens"],
        "programs_started": commands,
    }
    (OUT / "summary.json").write_text(json.dumps({"checks": checks, "facts": facts}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def add_pixels():
    """Add the verdicts on shots.ts's measurements to the summary."""
    summary = json.loads((OUT / "summary.json").read_text(encoding="utf-8"))
    against = json.loads((OUT / "pixels.json").read_text(encoding="utf-8"))["against"]
    for name, state in against.items():
        summary["checks"][f"3_{name}_png_is_the_after_still"] = state["after"]["share"] < 0.01 < state["before"]["share"]
        summary["checks"][f"3b_{name}_shapes_match_only_after"] = state["after"]["shapePixels"] < 100 < state["before"]["shapePixels"]
    summary["checks"] = dict(sorted(summary["checks"].items(), key=lambda item: (int(item[0].split("_")[0].rstrip("b")), item[0])))
    (OUT / "summary.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def fingerprint_checkout():
    """This checkout's own HEAD, index and status; its refs are left out because other checkouts of the repository share them."""
    return fingerprint(HERE)[1:]


if __name__ == "__main__":
    add_pixels() if sys.argv[1:] == ["pixels"] else main()
