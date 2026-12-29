# git-sim: before and after stills of one Git operation

## Intent and scope

- Tool: `git-sim` 0.4.0 (PyPI, released 2026-10-10), GPL-2.0, run as a separate process. Drawing by `skia-python` 144.1 (BSD-3-Clause).
- Claim: from a throwaway repository, git-sim draws a merge, a cherry-pick, a rebase and a hard reset as SVG and PNG, unattended and offline, and the before and after stills made from that SVG show the commits, parents and labels that real Git has before and after the same command.
- Not covered: `--animate` (Manim), the HTML page and hosted viewer, `live`, the MCP server, the agent hook, `fetch`/`pull`/`push`/`clone`, real project histories, other operating systems.
- Input: `fixture.sh` writes the repository into ignored `output/work/`. The author "Ada Example", the dates and the files are invented; fixed dates keep commit ids the same everywhere.
- Install: a venv in `output/venv` from the pinned `requirements.txt` (every package at least a week old on 2026-12-29). skia needs `libEGL.so.1`; where the system has none, `run.sh` unpacks Ubuntu's `libegl1` package into `output/libs`, pinned by checksum and never installed.

## Safety

Read in the 0.4.0 source before the first run:

- No telemetry, version check or upload. The default output opens `https://initialcommit.com/tools/git-sim/viewer#...` in a browser; the compressed graph (commit ids, messages, author names, branch names) sits in the `#fragment`, which browsers do not send. The page's Share menu can store the graph on that site ("Public link"); its share links also put the command and a text graph in the address.
- `-d` before the subcommand opens nothing; SVG output never opens anything.
- `git-sim wire-agents` edits the settings of every coding agent on the machine. `git-sim-mcp` and `git-sim-hook` are installed as commands. None of the three is run here.
- `fetch`, `pull`, `push`, `clone` and `ls-remote` run real Git against the remote from a temporary clone.
- At start it deletes `$TMPDIR/git_sim/<repository name>`.

`env.sh` points HOME, TMPDIR and Git's configuration into `output/`, stops Git looking above `output/work`, sends proxies to a dead port and replaces `xdg-open` with a recorder.

## Plan, before running

Written after reading the source and one trial merge that only confirmed the install; before any of the checks ran.

1. Operations: for each of merge, cherry-pick, rebase and reset, `still.py` makes before and after SVGs. `judge.py` reads commits, arrows and labels from the drawn geometry, not from git-sim's `data-parents`. The after still must equal a clone where real Git ran the command; the before still must equal the untouched clone.
2. The judge can fail: the merge drawing against a clone that was rebased must be reported as different.
3. PNG: git-sim's PNG must match the after SVG drawn by Chromium (small share of clearly different pixels), and must not match the before SVG.
4. Removed elements: for a command that removes something, the untouched SVG shows it and the after still does not.
5. Side effects: refs, HEAD, index and status of the fixture repository and of the VCR checkout are the same before and after; new files under `.git` are counted.
6. Offline: a Python audit hook records every socket connection and program started; no connection, no Git network command, nothing opened.
7. Repeatable: the same SVG bytes twice, and from a copy of the repository in another folder.
8. Errors: a missing branch, a folder outside a repository and an already merged branch exit non-zero and give no picture.
9. Conflict: a merge and a rebase that conflict name the file real Git names, and draw no finished result.
10. Already applied commit: a rebase of a branch whose first commit is already upstream (Git skips it) must match real Git.
11. Long history: a 7-commit branch merged with the default `-n` must either draw every commit or show that some are missing.
12. Two branches on one commit: after a fast-forward merge both labels must be on the picture.
13. Long subject: a 70-character subject must not overlap the next commit's text, and must be shown whole or visibly cut.

## Observation, after running (2026-12-29, Linux x86_64, Git 2.43.0, Python 3.13.18, Chromium 159.0.8154.112)

Partial: 29 of 37 checks pass. The eight that fail are recorded as KNOWN FAIL; `run.sh` exits 0 only while they fail in the same way.

What holds:

- Clean merge and rebase: before and after stills equal real Git in commits, parents and labels. So do a fast-forward, `merge --no-ff`, `branch -D` and a conflicting rebase.
- The PNG is the after still: 0.4 to 0.8% of pixels clearly differ from Chromium's drawing, at most 1 of them outside the text. The before still differs in 6,763 to 38,091 pixels outside the text.
- Same SVG bytes from another folder. No connection. Refs, HEAD, index and status unchanged. A merge leaves one or two loose objects in `.git/objects` (`git merge-tree --write-tree`).

What fails:

- 1, cherry-pick and reset: the branch that is not named in the command is missing with its commits. `--all` repairs the cherry-pick; for reset it changes nothing. Nothing that is drawn is false.
- 9b: a cherry-pick that conflicts is drawn as a finished commit with both labels moved, exit 0. Real Git stops. (A conflicting merge and rebase also exit 0, but the picture names the file.)
- 10: a rebase draws a copy of a commit that is already upstream; Git skips it.
- 11: with the default `-n` 5, a 7-commit branch loses its two oldest commits and its link to `main`, with no mark. `-n 20` repairs the merge. For the rebase `-n 20` crashes with an IndexError (exit 1); adding `git_sim_n_default=20` to the environment repairs it.
- 13: subjects are cut at 40 characters with no sign. No overlap.

Also seen: two branches on one commit show one label until `--max-branches-per-commit` is raised; `merge --no-ff` hides the arrowhead to its second parent under the disc and runs the line through a subject; merge parents and "copied from" trails are the same dotted arrow; new commits carry invented ids (`abcdef`, or the parent's id with each character raised by one). git-sim ignores `GIT_CEILING_DIRECTORIES`: in a folder without its own repository it drew the VCR checkout during a trial (read-only), which the `below_ceiling` case repeats safely. With `--stdout` the error text lands in the picture file.

Changes after the first run: check 9b, 3b (shapes outside text) and the recorder control in 6 were added; "outside a repository" moved to `/`, because anywhere in `output/` is inside VCR. The judge was corrected three times before recording: two commits may share a subject, wrapped subjects have more than one line, and arrowheads can lie hidden under a disc. No check from the plan was removed or relaxed.

Judge proof: the merge drawing compared with a rebased repository gives five differences.

Not tested: `--animate`. `git-sim[extras]` needs Manim, whose `manimpango` has no Linux wheel and asks for the system package `pangocairo`.

Inspection: `output/sheet.png` shows before and after for the four operations, then the four problem cases. Pictures are clean and readable at 1920x1080, but the graph sits left of centre with room for invisible placeholder commits, and the reset picture is half empty.

Duration: 66 s from an empty `output/`, venv included, with the four cores shared with other heavy jobs (load 13); not timed idle.
