# Internet Archive: find an item, read its rights, download one file

## Intent and scope

- Tool/version: `internetarchive` 5.13.0 (released 2026-11-16), `ia` CLI, Python 3.12.13, pins in `requirements.txt`.
- Claim: anonymously, `ia search` finds a named item, `ia metadata` returns its rights and file fields, and `ia download` fetches one named small file whose size, md5 and sha1 match the metadata.
- Items: `Ap11KSC69P632` (NASA photo of 1969-07-16, `licenseurl` Public Domain Mark), `S69-39815` (NASA, `rights` but no `licenseurl`), `godchildrennovel00mart` (lending-only book, access restricted).
- Exclusions: upload, configure, login and every write; search counts and ordering; whether a stated licence is true (uploaders type it); dark items; `--search` and `--itemlist` downloads; large files, resume; Linux.
- Rights: the downloaded photo is a NASA (US government) work marked Public Domain. A third party uploaded it, not NASA, so the mark is the uploader's statement and the NASA creator field is what supports it. NASA insignia and likeness rules are separate. Nothing downloaded is committed.
- Licence: the tool is AGPL-3.0-only (dist metadata and LICENSE file). Running `ia` as a separate program does not place VCR output under the AGPL; importing the library into code that is distributed or served over a network brings AGPL obligations. Dependencies: certifi MPL-2.0, tqdm MPL-2.0 AND MIT, requests Apache-2.0, charset-normalizer and urllib3 MIT, idna, jsonpatch, jsonpointer BSD-3-Clause.
- Security: 5.5.0 and earlier allow directory traversal in `File.download()` (GHSA-wx3r-v6h7-frjp, CVE-2025-58438, fixed 5.5.1). Checked by reading the advisory and the guard in 5.13.0 `files.py`; no exploit was run.
- Network: anonymous GETs to archive.org, plus two plain-HTTP requests sent through a local capture proxy in this process (`ia --insecure` with `HTTP_PROXY`), which answers them itself. No home-directory config: `HOME` is `output/home`, `IA_CONFIG_FILE` an empty `output/ia.ini`, `IA_*` keys unset.

## Plan, before running

Written after reading the 5.13.0 source and choosing items with `curl`, before the first `ia` command against archive.org.

- `./run.sh --record`, inspect `output/`, then `./run.sh` twice and once from a deleted `output/`.
- Positive checks: version is 5.13.0; search on title and creator includes `Ap11KSC69P632`; its identifier, licence, creator, date and the JPEG's name, size, md5, sha1 are as pinned and equal to a plain `curl` of `/metadata/<id>`; download exits 0, writes exactly that one file, and `hashlib` of it equals both; JPEG magic bytes.
- Negative control: the same verifier given a copy with one byte changed must reject it.
- Rights: `S69-39815` has `rights` and no `licenseurl`; the lending book has neither, is `access-restricted-item`, and downloading its private `_loans.json` (about 1 KB) exits non-zero and leaves no file.
- Behaviours predicted from source, recorded as observed: nonexistent item gives `{}` and exit 0 from `metadata`, exit 1 from `metadata --exists`, exit 0 from `download`; missing file name, unmatched `--glob`, unmatched `--format` and one-good-one-missing all exit 0; `-q` on a missing file prints nothing; a same-size altered local file with its mtime kept is left altered, with or without `--checksum`; a missing `IA_CONFIG_FILE` falls back to the home config.
- Privacy: the User-Agent on the wire holds no user name, host name or `@`.
- Limits: 180 s per command. The restricted file is the only file requested that is not ours to have; one refused request per run.
- Stop: archive.org unreachable fails the run (curl preflight). A failed check prints `KNOWN FAIL` and the result is partial.

## Observation

2026-12-29, `MAC-218F58.station`, macOS 26 (Darwin 25.6.0), arm64. `./run.sh --record`, two verify runs, then a verify run from a deleted `output/` (venv rebuilt): all 17 checks passed each time and `expected/checks.json` matched. One earlier `--record` attempt stopped in the harness, not in a planned check: it captured headers with `ia --host 127.0.0.1:port`, and `--host` appends `.archive.org` to a name without it, so the URL did not parse and nothing was sent. The plan's capture step now uses `HTTP_PROXY`.

- The download is a 640x804 greyscale JPEG, 138413 bytes: Wernher von Braun at a desk with binoculars and an Apollo badge, matching the item's description. `shasum` and `md5` agree with the metadata (`b560654f...`, `2051fd34...`). He is an identifiable person; personality rights are not covered by a copyright mark.
- Exit 0 with no file: nonexistent item, missing file name, unmatched `--glob` or `--format`. Each says `skipping ...` on stderr, and `--quiet` removes that too. One good and one missing name: exit 0, one file, nothing about the missing one.
- A same-size altered file with the server's mtime stayed altered, exit 0, "skipping, file already exists based on length and date", also with `--checksum`.
- `ia metadata` on a nonexistent item printed `{}`, exit 0. `metadata --exists`, `list` exit 1. A search matching nothing exits 0 with no output.
- The restricted file returned 403, exit 1, no file left. Its metadata (md5 included) is still listed, and the flag is per file (`private`).
- `S69-39815` states rights only in `rights`; its JPEG is a 5.7 MB derivative of a 126 MB TIFF, so it was not fetched.
- The `uploader` field of the photo item is a third party's email address, so saved metadata carries personal data.
- User-Agent sent: `internetarchive/5.13.0 (Darwin arm; N; en; None) Python/3.12.13`. OS, processor, locale language, access key (`None`) and Python version; no user or host name.
- With `IA_CONFIG_FILE` naming a missing file, a key in `$HOME/.config/internetarchive/ia.ini` was sent in the User-Agent (a fake key, to the local proxy).
- Seen while choosing items (a `curl` search, not part of the run): user uploads named after Getty Images and iStock files carrying CC0 or Public Domain Mark `licenseurl` values, for example `gettyimages-518816467-612x612`. The field is whatever the uploader set.

Result: pass for the claim. Not established: that any stated licence is true, dark items, multi-item downloads, large files or resume, Linux.
