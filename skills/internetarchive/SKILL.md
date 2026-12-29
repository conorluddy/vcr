---
name: internetarchive
description: Search archive.org, read an item's rights fields and download named files with the `ia` CLI. Load when a piece needs archive film, audio or scans; not for licence-filtered photo search or reproducible renders without a stored copy.
---

# Internet Archive CLI (`ia`)

Proven with 5.13.0, Python 3.12, macOS arm64, anonymous.

## Silent wrong answers
- `ia download` exits 0 with no file for a nonexistent item, a missing file name, or an unmatched `--glob`/`--format`. Only stderr says `skipping`; `-q` silences that. With one good and one missing name it exits 0 and fetches one. Check each expected file exists.
- A local file with the right size and server mtime but wrong bytes is kept, exit 0, even with `--checksum`. A fresh download is not hash-checked by the code. Compare `md5`/`sha1` yourself.
- `ia metadata <missing>` prints `{}`, exit 0. Use `--exists` (exit 1) or test for `.metadata`.
- `licenseurl` is typed by the uploader: uploads named after Getty and iStock files carry CC0 marks. Judge creator and source too.
- Rights may sit only in `rights` (`S69-39815`), or nowhere (a lending book). Read both fields.
- Omitting file names selects every file, including derivatives and metadata. Preview with `--dry-run`.

## Use cases and limits
Archive film, newsreels, audio and scans. Keep the file and its rights evidence; an upload is not proof of public-domain status. For licence-filtered photos use `openverse-api`; for museum art `met-open-access-api`. Saved metadata can hold the uploader's email.

## Capability map
[CLI reference](https://archive.org/developers/internetarchive/cli.html). Tested: `search --itemlist`, `metadata` (`--exists`), `list` (missing item only), `download` (named file, `--glob`, `--format`, `--checksum`, `--dry-run`, `--destdir`). Untested: `--search`/`--itemlist` downloads, ranges, resume, Python API. Never run: `configure`, `upload`, `delete`, `copy`, `move` and other account commands.

## Install and doctor
`python3.12 -m venv venv && venv/bin/pip install internetarchive==5.13.0`. Require 5.5.1 or later (directory traversal, CVE-2025-58438). `vcr doctor` does not check it; use `ia --version`. AGPL-3.0-only: running the CLI leaves your output alone; importing the library into distributed or served code brings AGPL duties.

To stay anonymous, create an empty file and set `IA_CONFIG_FILE` to it, with `IA_ACCESS_KEY_ID`/`IA_SECRET_ACCESS_KEY` unset. A missing path falls back to the home config, and the access key then goes in the User-Agent.

## Smoke test
```text
examples/internetarchive-item-rights/run.sh
# expect: checks: 17/17 passed  then  OK: internetarchive-item-rights   (needs network)
```

## Recipes
```text
ia search 'title:"Ap11-KSC-69P-632" AND creator:NASA' --itemlist
ia metadata Ap11KSC69P632 > item.json        # .metadata.licenseurl, .metadata.rights, .files[]
ia download Ap11KSC69P632 Ap11-KSC-69P-632.jpg --destdir=out   # out/<identifier>/<name>
shasum out/Ap11KSC69P632/Ap11-KSC-69P-632.jpg   # equals .files[].sha1
```

## Troubleshooting
- 403 and exit 1: the file is restricted (`"private": "true"` in `files[]`, item `access-restricted-item`). No file is left.
- "already exists based on length and date" on a bad file: delete it and download again.
- `--host` appends `.archive.org` to a name lacking it.

## Official docs
https://archive.org/developers/internetarchive/ and https://github.com/jjjake/internetarchive
