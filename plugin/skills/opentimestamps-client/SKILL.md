---
name: opentimestamps-client
description: Make, upgrade, inspect or check an OpenTimestamps .ots proof that a file's exact bytes existed by a given time, with the ots CLI. Load when a delivery master needs an existence-time sidecar. Real calendars and blocks are untested in VCR.
---

# opentimestamps-client

`vcr` below means `node <plugin-root>/cli/vcr.mjs`, where the plugin root is two directories above this file; inside the VCR repository it is `pnpm vcr`.

## Use cases and limits
- **Untested: a real calendar, a real Bitcoin block, a real proof of time.** VCR ran the client against stand-ins on loopback (Linux x86_64), which shows only how the client behaves.
- **A stamp is public for ever.** Ask the person before running `stamp` without `-c`: it posts to four public servers.
- Exit 1 covers wrong file, pending, no node and `--no-bitcoin`. Read the text, not the code.
- `upgrade` says "Success! Timestamp complete" without checking the block. Only `verify` with your own Bitcoin node checks, and it believes that node.
- Stamp last: a stream copy or re-encode no longer matches. A renamed copy does (`verify -f`).
- It proves neither author nor content; for that use `c2patool`. Checksums: `DELIVERY-CHECKSUM`.

## Capability map
- Tested on stand-ins: `stamp`, `upgrade`, `verify`, `info`, `prune`, `--wait`, cache.
- Documented, untested: `--btc-wallet`, `git-extract`, PGP commit signing, `--socks5-proxy`. [README](https://github.com/opentimestamps/opentimestamps-client/blob/opentimestamps-client-v0.8.0/README.md)

## Install and doctor
```sh
uv tool install opentimestamps-client==0.8.0
```
Python 3.11+. The fixture installs with pip; the `uv` line is untested. `vcr doctor` does not check it; run `ots --version`.

## Smoke test
```sh
examples/opentimestamps-offline-proof/run.sh
# expect: opentimestamps-offline-proof: OK
```

## Recipe
Options shown ran on stand-ins; the public servers did not.
```sh
ots stamp master.mp4                  # PUBLIC. Writes master.mp4.ots, still pending
ots --no-cache upgrade master.mp4.ots # hours later; old proof kept as .bak
ots --no-cache --bitcoin-node http://USER:PASS@127.0.0.1:8332/ verify master.mp4.ots
```
- A pending proof holds only a web address: no date, no signature. Don't deliver it as proof.
- `verify` may succeed by fetching the missing part, but does not save it. Run `upgrade` before archiving.
- The calendar gets 32 bytes hidden by a random nonce, no file name. The `.ots` holds the file's plain sha256: sharing it reveals that.
- Files stamped in one command can be linked through their proofs. Stamp separately if that matters.
- Avoid `stamp --wait`: stopped early, it leaves no proof, though the hash was sent.
- The date uses the machine's time zone. Set `TZ=UTC`.
- Own calendar: `stamp -c URL` needs `-m 1` if it is the only one; later commands need `-l URL` before the subcommand, or `--wait` never ends.

## Troubleshooting
- "File exists": an `.ots` is there. The hash was already sent, and later files in the command got no proof. Check before stamping.
- "Could not backup timestamp": move the old `.bak` away.
- "need at least 2 attestations": too few calendars answered; no proof was written. `-m 1` accepts one, but only `-v` names the one that failed.
- "Digest does not match merkleroot" after a successful upgrade: false block. Restore the `.bak` and upgrade with `--no-cache`; the cache (`~/.cache/ots`) keeps false answers. If the stamp itself held it, `prune --no-verify --discard btc`, move the `.bak`, upgrade; this does not always work.
- "Cookie file unusable": no Bitcoin node found. With `--no-bitcoin`, `verify` prints the merkle root to look up, and still exits 1.

## Official docs
- [Release notes](https://github.com/opentimestamps/opentimestamps-client/blob/opentimestamps-client-v0.8.0/release-notes.md), [examples](https://github.com/opentimestamps/opentimestamps-client/tree/opentimestamps-client-v0.8.0/examples)
