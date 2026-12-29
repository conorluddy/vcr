---
name: git-sim
description: Draw before and after stills of one Git merge, rebase, cherry-pick or reset as SVG and PNG with git-sim, offline. Load before using one in a teaching video, because some pictures are wrong with exit 0. VCR evidence is partial (Linux x86_64).
---

# git-sim

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- One Git command on a small commit graph. Clean merges and rebases matched real Git. Whole histories: `gource`; other graphs: `graphviz`.
- Wrong or incomplete with exit 0:
  - a cherry-pick that conflicts is drawn as finished;
  - a rebase copies a commit that is already upstream; Git skips it;
  - past `-n` (default 5) older commits vanish without a mark;
  - subjects are cut at 40 characters without a mark;
  - cherry-pick and reset leave out branches not named in the command; `--all` repairs only cherry-pick;
  - two branches on one commit show one label.
- So run the real command in a copy of the repository and compare before you publish; `judge.py` in the example does it.
- New commits carry invented ids (`abcdef`). Merge parents and "copied from" trails are the same dotted arrow.
- Small subject text: check it against `TYPO-SIZE`.

## Capability map
- Tested: `merge`, `rebase`, `cherry-pick`, `reset --hard`, `branch -D`; SVG, PNG, `--stdout`.
- Untested: other subcommands, dark mode, `--font`, the HTML page, `live`, `preflight`, `--animate` (Manim needs system packages).
- Do not run `git-sim wire-agents`: it edits every coding agent's settings.

## Install and doctor
```sh
python3 -m venv venv && venv/bin/pip install git-sim==0.4.0
venv/bin/git-sim --version   # needs libEGL.so.1 on Linux to draw
```
GPL-2.0: run it as a separate process. `vcr doctor` reports the tool.

## Smoke test
```sh
examples/git-sim-operation-stills/run.sh
# expect: git-sim-operation-stills: 29 of 37 checks pass
# expect: git-sim-operation-stills: OK (matches expected/summary.json)
```
Eight `KNOWN FAIL` lines come first.

## Recipe
Build a throwaway repository with fixed author and dates (`fixture.sh`), then run inside it:
```sh
git-sim -d --media-dir ../media --img-format svg --stdout merge titles > ../merge.svg
python3 still.py before merge.svg before.svg   # still.py is in the example
python3 still.py after merge.svg after.svg
```
- Flags go before the subcommand; after `branch`, `-d` means delete.
- Never publish the raw SVG: it still shows what the command removed. Before still: drop `data-phase="after"`, move elements by `data-dx`, `data-dy`. After still: drop `data-phase="removed"`.
- `--img-format png` gives the after state only.
- For both stills use `viewBox="0 0 1920 1080"`, so nothing jumps on the cut.
- Longer branches: `git_sim_n_default=20 git-sim -n 20 ...`. With `-n` alone a long rebase crashes.
- More labels per commit: `--max-branches-per-commit 9`.

## Safety
- The default output opens a page on initialcommit.com with the graph in the link's fragment. SVG opens nothing; use `-d` for the rest.
- It takes the nearest repository above the folder and ignores `GIT_CEILING_DIRECTORIES`.
- Refs, HEAD, index and status stay as they were; a merge adds loose objects.

## Troubleshooting
- The picture file holds `git-sim error: ...`: errors go to stdout. Check the exit code (1 for a missing branch, no repository or nothing to merge).
- A conflicting merge or rebase exits 0; the picture names the file.
- `merge --no-ff` hides an arrowhead under a disc.

## Official docs
- [README and command reference](https://github.com/initialcommit-com/git-sim#supported-git-commands)
- [PyPI 0.4.0](https://pypi.org/project/git-sim/0.4.0/)
