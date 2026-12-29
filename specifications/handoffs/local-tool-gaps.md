# Handoff: the last 17 tools, for an agent on a local Mac

Written 2026-12-29, after fourteen evidence waves in a Linux cloud container (PRs #393 to #409). 369 of 386 catalogued tools have a guide. The other 17 were left because that container could not reach a site, was not a Mac, or lacked a decision. A local machine can close most of them.

**Goal:** give each tool below an honest result (validated, partial, failed or blocked) from a run on this machine, with a guide where the result is a pass or a partial. A failure is a good answer. Delete a tool's row when its result is merged; delete this file and its pointers in `AGENTS.md` and `backfill-gaps.md` when the tables are empty.

## Start here

Paste this to start or resume:

> Read `specifications/handoffs/local-tool-gaps.md` and do the next group that is not finished. Ask me the questions for that group first, all at once. Use the `evidence` skill for each tool, then the `guide` skill if it passes or partly passes. Stop after opening one pull request for the group.

1. Pull `main`, run `pnpm install --frozen-lockfile`, then `pnpm vcr doctor` and `pnpm vcr tools status`.
2. Confirm what is still open. This should print the 17 ids below, minus any already done:
   ```sh
   jq -r 'select(.skill | not) | .id' catalog/tools/*.json
   ```
3. Read `AGENTS.md`, `skills/evidence/SKILL.md`, `catalog/FIXTURE-EVIDENCE-TEMPLATE.md` and `skills/guide/SKILL.md`. For one tool: `pnpm vcr tools info <id>`.

Everything in the tables comes from the catalogue cards, most of them written from documentation only. Check it against the installed version and correct the card with a dated note.

## Ask the person first

| Tool | Question |
| --- | --- |
| `axe-simulator` | May I add a third-party Homebrew tap (`cameroncooke/axe`)? Current releases are GPL-3.0. |
| `maestro` | May I install it, with Java 17 or later if missing? The documented installer pipes a remote script to `bash`; read it first, or use a pinned release archive. |
| `pocket-tts` | Is a Hugging Face login wanted? Only the voice-sample route needs one, plus accepting terms. Skip that route by default. |
| `ctc-forced-aligner` | May I download the default model (1.26 GB, CC-BY-NC-4.0) for private testing? If not, it stays deferred. |
| `overturemaps` | Is a fixture acceptable whose download cannot be repeated after 60 days, using ODbL data? |
| `zpup` | Is it time to look again? It was deferred on 2026-11-27 as 11 days old. |

Also ask before any other system-wide install (`brew`, global `pip` or `npm`), sign-in or model over 1 GB. Project-local pinned installs inside an example's ignored `output/` do not need a question.

## Group 1: quick wins on this Mac

| Tool | Suggested claim | Watch for |
| --- | --- | --- |
| `node-web-audio-api` | Already written: `examples/node-web-audio-offline`. Run `./run.sh --record`, look at the output, then `./run.sh` | Read samples with `copyFromChannel`; the README warns that `getChannelData` is unreliable |
| `drawbot` | A variable-font title, one page per frame, with axis values as a function of the frame | Install from a pinned commit. Compare glyph outlines with `fonttools` or `harfbuzz` |
| `artic-api` | Fetch one public-domain work and a cropped detail by IIIF address | Licences differ by endpoint. Images are usable only where `is_public_domain` is true |
| `cma-open-access-api` | A CC0-only search, then one work's record and image | Only some works have released images; check `share_license_status` |
| `met-open-access-api` | One object's record, licence flag and image | Images are CC0 only where `isPublicDomain` is true |
| `internetarchive` | Find one item, read its rights fields, download one small file | Use 5.5.1 or later: earlier versions have a directory traversal flaw. An upload is not proof of public-domain status |

For the four online sources, pin a record id and assert stable fields, sizes and the licence flag, not search counts or ordering. Keep downloaded images and films in ignored `output/`; never commit them. Test what a wrong id, a restricted work and a missing image do.

## Group 2: models that need a download

| Tool | Suggested claim | Watch for |
| --- | --- | --- |
| `beat-this` | Beats and downbeats on a synthetic click track at a known tempo and metre, within 70 ms | Pin `--model final0`. `--gpu=-1` forces the CPU |
| `trustmark` | A payload survives JPEG and resize, and an unmarked image is not reported as marked | Usable payload is 40 to 75 bits, not 100. Pin model files by hash |
| `audioseal` | A mark is detected in speech after AAC, and not in clean speech | The default model suits speech at 16 and 24 kHz. Music is not covered |
| `rclip` | Text queries rank the right image first in a small generated folder | A score is not proof of a match. It keeps an index of searched folders, so point it at a copy |
| `sam2` | One click follows an object with a known generated mask across a clip (IoU per frame) | Install from the official repository; the PyPI package `sam2` is from a third party. Set `SAM2_BUILD_CUDA=0` |
| `pocket-tts` | A supplied voice reads one sentence; duration and a transcript check | Weights and each voice have separate terms, some non-commercial. Never clone a voice without explicit consent |
| `ctc-forced-aligner` | Word starts against known times, compared with `echogarden` and `whisperx` | Only if the person approved the non-commercial model |

Download each model once, record its URL, size, hash and licence, then prove that a second run works with the network off.

## Group 3: phones, simulators and decisions

| Tool | Suggested claim | Watch for |
| --- | --- | --- |
| `axe-simulator` | A scripted tap and swipe on a stock simulator app, recorded to a clip | Recordings follow the simulator's clock, so never claim identical frames. `axe agent` needs a third-party key: out of scope |
| `maestro` | The same short flow replayed three times, ending on the same screen each time | It drives the app; another tool records |
| `overturemaps` | One small box of buildings to GeoJSON, inside the box and valid | Always pass `--bbox` or `--within`: without them it downloads the whole dataset. Credit the sources per theme |
| `zpup` | A JSON scene to SVG at two rotations, corners against a hand projection | Overlaps `heerich`; say when to choose which |

Use a throwaway simulator, stock apps and invented content. Do not use the person's phone, accounts or data.

## Rules that kept the evidence honest

- Write the claim, checks and limits in the example's `README.md` **before** the first run. Take limits from a reason, not a guess. A planned check that fails stays as `KNOWN FAIL` and the result is `partial`; never loosen or relabel it.
- Compare with something independent: a formula, another library, a known answer. Then feed the main check a wrong input and show that it fails.
- Look for inputs the tool accepts and gets wrong without an error. That was the most useful content in the guides, so lead with it.
- Open the actual output and look at it. A passing diff of a wrong picture is not evidence.
- For a partial result, `example.json` says `not-validated` with no `validated_on`, and the tool record says `partial`. Failed or blocked: no guide, and a dated note on the record.
- `expected/` holds facts that do not depend on the machine or how busy it is. Model outputs can vary by device, so record tolerances, not hashes.
- Pin exact versions at least a week old. Read the licence files of the tool, its dependencies, its models and its bundled binaries.
- Evidence covers only what ran: name macOS and the architecture in the scope. It says nothing about Linux.
- Guides are at most 4,096 bytes, and every number in them comes from the fixture. Cite only rule ids that `pnpm vcr rules info <ID>` finds.

## Finishing a group

1. One agent and one worktree per tool, three or four at a time, fewer when models are running. Each touches only its example, its guide and its tool record. Merge them into one integration branch.
2. Add rows to `examples/README.md`, then run `pnpm install`, `pnpm vcr catalog build` and `pnpm vcr plugin build`. Check that `pnpm-lock.yaml` only gains entries.
3. Re-run every new fixture from a deleted `output/`, then `pnpm typecheck && pnpm validate && pnpm test`. Tests time out on an overloaded machine, so run them after the fixtures.
4. Remove the finished rows here and update the counts in `backfill-gaps.md` and `AGENTS.md`, then open one pull request. The person decides on merging.

**Plugin size:** 15,317 KB of a 16,384 KB cap on 2026-12-29. Recent tools added 50 to 60 KB each, so all 17 would nearly fill it. Aim for under 40 KB of committed files per tool. If the cap gets close, ask; do not raise it.

## Not part of this handoff

- The 19 unproven guides, some of which need a Mac: `backfill-gaps.md`, section 2. A good next job.
- Waiting for the person: licence questions on `leonardo-contrast-colors`, `coldtype`, the `swift-f0` training data and the `vengi` assets; notes on `jassub` and `pyav`; promoting tested candidates; and one real public timestamp for `opentimestamps-client`, which is permanent. Do not publish a timestamp without an explicit yes.
