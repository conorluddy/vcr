# OpenTimestamps proofs, read and exercised without the real network

## Read this first

**No real calendar, no Bitcoin node and no real attestation was used here.** The public calendars are not reachable from the machine that ran this, and a stamp sent to one is public for ever. The calendar and the "Bitcoin node" below are stand-ins written for this fixture (`standin.py`) on 127.0.0.1, holding made-up blocks. They can only show how the client behaves. **The headline use, proving to someone else when a delivery master existed, is untested**, so the result can be `partial` at most.

## Intent and scope

- **Tool:** `opentimestamps-client` 0.8.0 (`ots`), with `opentimestamps` 0.5.0. Both LGPL-3.0-or-later.
- **Claim:** `ots` ties a `.ots` proof to a file's exact bytes. It reads the proofs shipped in its own repository and refuses a changed file, and it takes a VCR-made MP4 through stamp, upgrade, info and verify against a stand-in calendar and node, writing a proof whose hash path a separate parser can recompute.
- **Independent of the tool:** `otsproof.py`, a small parser that uses only `hashlib` and imports nothing from `ots`. It was written from the format as described in the library's source and docstrings, because no separate specification was found: the code is independent, the knowledge of the format is not. Two outside facts test the parser: the Bitcoin transaction id that the project publishes for the `gdp2q25` proof, and the operations its README prints for `two-calendars`.
- **Excluded:** any real calendar or block, whether the shipped proofs are true, `--btc-wallet`, git and PGP commit stamping, SOCKS, macOS, and any legal weight of a timestamp.
- **Input:** a 1 s clip drawn by ffmpeg (`testsrc2` and a tone). Thirteen proof and text files from the project's repository at commit `f3a9e92e4dcb89ed93396d71ec808b3290a438c4` (tag of release 0.8.0), listed with sha256 in `upstream.sha256` and downloaded to ignored `output/`.

## How real calendars are kept out

- `check.py` runs every `ots` command through one function. It adds `--no-default-whitelist`, and it refuses to start a `stamp` unless every calendar is given with `-c` and is on 127.0.0.1.
- Every proxy variable points at a dead port, with only 127.0.0.1 exempt.
- `HOME` and `XDG_CACHE_HOME` point inside `output/`, so no `bitcoin.conf` or cache of yours is read or written.

## Plan, before running

Run `./run.sh --record`, then `./run.sh`. Written before the first run of the fixture; before it, only `ots --version` and `ots info` on the shipped proofs had been tried, and the client's source read.

1. **Shipped proofs, read.** For `hello-world`, `bad-stamp`, `two-calendars`, `incomplete`, `gdp2q25` and `sha1/a-or-b`, the parser and `ots info` give the same file hash, the same operations and the same attestations. The parser finds the published transaction id in `gdp2q25`, and the README's operations in `two-calendars`.
2. **Shipped proofs, tied to bytes.** The hash in the proof is the hash of the shipped file by `hashlib`. `ots verify` gets past the file check for each, and says "File does not match original!" with exit 1 after one changed byte.
3. **Stamp.** Two stand-in calendars each receive exactly one 32-byte body. It is not the file's sha256, no header or path carries the file name, and stamping the same file again sends a different value. The new `.ots` holds the file's sha256, and the parser gets from there to the exact bytes each calendar received.
4. **Pending.** `verify` of the fresh proof exits 1 and does not say Success.
5. **Upgrade.** After the stand-in block exists, `upgrade` exits 0, keeps the old proof byte for byte as `.bak`, and the parser gets from the MP4's sha256 to the merkle root bytes in the header the stand-in node holds.
6. **Verify.** With the stand-in node, exit 0, naming the block height and the date in its header. It must exit 1 for: one changed byte in the MP4, a header with one changed bit in the root (this proves check 6 can fail), a changed nonce in the proof, a changed height, no node, and a node that is down.
7. **Media.** A renamed copy still verifies with `-f`. An ffmpeg stream copy with changed metadata and a re-encode do not.
8. **The real thing.** A real calendar stamps the clip and a real Bitcoin node confirms it. Not possible here: recorded as NOT RUN, and the reason for `partial`.

Recorded, not predicted: `--no-bitcoin`; `-m` with a calendar that is slow, down or answering nonsense; a calendar that lies with a false block; an existing `.ots` or `.bak`; `--wait` when it is stopped; the cache location and what a bad answer does to it; whether `verify` changes the proof; the time zone; two files in one stamp; a SHA-1 collision.

**Stop:** if 2, 5 or 6 fails the result is `fail`. Any other failed check stays as `KNOWN FAIL`.

## Observation, after running

2026-12-29, host `vm`, Linux x86_64, Python 3.13.18, ffmpeg 6.1.1. Result: **partial**. Checks 1 to 7 hold with no known failure. Check 8, the reason to use the tool, was not run. Full facts are in `expected/result.json`; every command and its answer is in `output/transcript.txt`. A run takes about 25 s of processor time (25 to 60 s on the shared machine, 115 s with three cores kept busy on purpose, same facts).

**What the checks showed**

- Parser and `ots info` agree on six shipped proofs. The published transaction id is found in `gdp2q25`. Whether block 358391 or 912095 really has the root these proofs lead to was **not** checked.
- One changed byte in each of five shipped files, or in the MP4, gives "File does not match original!" and exit 1.
- From the MP4's sha256 the parser reaches the 32 bytes the calendars received, and after the upgrade the merkle root in the stand-in header. **Wrong-input proof:** one changed bit in that header, or in the proof's nonce, gives "Digest does not match merkleroot" and exit 1. The parser alone also ends at a different root for the changed nonce.

**What goes over the network** (seen at the stand-ins; the default hosts are read from the source)

- `stamp`: `POST /digest` with 32 bytes, plus the client's name and version. The bytes are a hash of the file's sha256 and a random 16-byte nonce, not the file's sha256. No file name. The time and your address are visible to the server. With no `-c`, four public servers are used, and what they receive cannot be withdrawn.
- `upgrade`, and also `verify` on a pending proof: `GET /timestamp/<commitment>` to the calendars named in the proof, if they are on the whitelist. The built-in whitelist holds the public ones.
- `verify`: three JSON-RPC calls to the Bitcoin node (`getblockcount`, `getblockhash`, `getblockheader`).
- The `.ots` file itself holds the media file's plain sha256. The nonce hides it from the calendar, not from whoever gets the `.ots`.

**Silent or surprising behaviour**

1. Exit 1 means everything from "wrong file" to "still pending", "no node" and "`--no-bitcoin`". Only the text tells them apart. Without a Bitcoin node nothing ever verifies.
2. `upgrade` prints "Success! Timestamp complete" and exits 0 for a false block: it checks nothing. One calendar that answers a stamp with a false block also stops `upgrade` from ever asking the honest one.
3. A false answer goes into the cache (`$HOME/.cache/ots`). With the calendar honest again and the original proof restored, `upgrade` still took the false answer from the cache. `--no-cache` got the right one.
4. `prune --no-verify --discard btc` followed by `upgrade` repaired such a proof, once its `.bak` was out of the way. It refused ("Nothing has been discarded") when the false block sat directly on the value both calendars share.
5. `verify` can succeed on a pending proof by fetching the rest. It does not write it: the `.ots` stays pending, and fails later without the calendar or cache.
6. `verify` believes the node. A made-up header with no proof of work gave "Success! Bitcoin block 358391 attests existence as of 2020-01-02" for a shipped proof from 2015.
7. `stamp` refuses to overwrite an `.ots`, but only after sending the hash. Files later in the same command get no proof.
8. With `-m 1`, a calendar that is down or never answers is not mentioned unless `-v` is given. With the default `-m 2` too few answers give exit 1 and no proof, though the working calendar already has the hash.
9. `stamp --wait` writes the `.ots` only at the end. Stopped early, it leaves nothing, and the nonce is lost.
10. `--wait` with a calendar that is not on the whitelist kept waiting until it was stopped.
11. An existing `.bak` makes `upgrade` exit 1. Once one calendar has confirmed, the others are never asked again.
12. The date is shown in the machine's time zone: one proof gave 2 January in UTC and 3 January in Tokyo time.
13. Files stamped in one command keep separate nonces, but their proofs share values and can be linked.
14. The shipped SHA-1 proof passes the file check for two different files. `stamp` itself always uses SHA-256 (from the source).

**What a pending proof claims:** nothing yet. It holds a web address and no signature or date, so it is only a promise by whoever runs that address.

**Changed after exploratory runs:** the first run showed that the lying calendar attested the shared value itself, where `prune` cannot help. The stand-in now adds a step first, as the good one does, and the original shape is kept as its own entry. Recorded entries for `-v` and the `GET` line were added, and two repeated commands removed. No planned check changed.

**No outside traffic:** a complete early run passed in a network namespace holding only loopback. A later partial `strace` (stopped at 110 s) showed internet connections to 127.0.0.1 only.

**Looked at:** the transcript, line by line, and the first frame of the clip (ffmpeg's colour bars and counter). There is no picture to judge.

**Licences:** `opentimestamps-client`, `opentimestamps` and `python-bitcoinlib` ship LGPL-3.0-or-later. GitPython, gitdb, smmap, PySocks, pycryptodomex and platformdirs are BSD, public domain or MIT.

**Follow-up:** with the owner's agreement, stamp one real master from a machine that reaches the calendars, upgrade it, and verify it against a synced Bitcoin Core node.
