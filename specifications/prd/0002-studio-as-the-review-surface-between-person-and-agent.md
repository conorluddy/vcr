---
id: PRD-0002
title: Studio as the review surface between person and agent
status: abandoned
date: "2026-12-06"
---

# PRD-0002: Studio as the review surface between person and agent

## Problem

In [PRD-0001](0001-static-design-exploration.md), the studio generates its own variants with a procedural generator that runs in the browser. That generator was always a stand-in. It cannot use VCR's catalogue, toolkits or creative pillars, so its rounds look alike and the person's judgments never reach anything that could act on them. The agent, which can use those tools, cannot see the studio: judgments live in the browser's IndexedDB, and nothing signals when a round has been judged. A person who wants to iterate on a design with an agent has to export files and describe them by hand. The loop the studio exists for (brief, directions, judgments, better directions) is broken at both ends.

## Goals

- The studio sits between a person and an agent. The person brings a brief and references, the agent makes the variants with VCR's tools, and the studio shows them and collects judgments.
- A person can work through several rounds with an agent in one conversation without exporting, copying or describing anything by hand.
- Each round visibly responds to the previous round's judgments, and the agent can say how.
- Any agent host (Claude Code, Codex) can do the agent's side by following a skill and using files and the CLI.

## Non-goals

- Generation inside the browser. The procedural generator is retired, not improved.
- Model or API access from the app. The app never calls a model.
- Motion and video rounds. This PRD covers still images; motion can reuse the contract later.
- Multi-person review, hosting or sync. The studio stays local and single-person.
- Choosing toolkits for the agent. The catalogue and the `start` skill already do that.

## Background

`vcr studio` (PR #315) starts a local server for the built app and passes it a brief with `--input`. Only the brief goes in, and nothing comes back. [ADR-0015](../decisions/0015-vcrstudio-design-system-and-studio-app-are-experimental-exceptions-to-headless.md) records the studio as an experimental exception to ADR-0002. Moving generation out of the app replaces part of PRD-0001 §2 and is recorded in [ADR-0016](../decisions/0016-studio-rounds-are-made-by-the-agent-not-the-app.md).

## Requirements

### 1. Session folder is the contract

1. Each studio session is a folder in the workspace, `studio/<session>/`, holding `brief.json`, `references/` and `rounds/<NN>/`.
2. Each round holds `round.json` (status `rendering`, `ready` or `judged`, plus the agent's summary of what it changed and why), `variants/<id>.png` and `variants/<id>.json`. The variant JSON records how the variant was made: tool, settings, seed, and which judgments it responds to.
3. The app writes the person's judgments to `rounds/<NN>/judgments.json`. Regions, ratings, notes and categories use the PRD-0001 judgment model.
4. Every file has a versioned schema, and `vcr validate` checks it. A malformed file produces an actionable error, never a blank screen.
5. A session folder is plain files that can be committed to git, so its history can be read and replayed.

### 2. Agent side (CLI)

1. `vcr studio --session <s> --input <brief>` creates the session folder and opens the app on it. Running it again is idempotent.
2. `vcr studio round new --session <s>` creates the next round folder in `rendering` status and prints its path.
3. `vcr studio round ready --session <s>` validates the round's variants and moves it to `ready`. The app then shows it without a reload.
4. `vcr studio feedback --session <s> [--wait]` prints the latest round's judgments as structured JSON. `--wait` blocks until the person marks the round judged and supports a timeout. Judged rounds are read-only.
5. Every command returns machine-parseable errors `{ code, message, retryable }`.

### 3. Person side (app)

1. The app reads sessions, rounds and variant images from the local server, not from browser generation. IndexedDB is at most a cache.
2. A round in `rendering` status shows as in progress. Variants appear as their files land.
3. The person judges variants with the existing marking, rating and note UI, and the judgments are saved to the session folder as they are made.
4. The person ends a round with an explicit **Send to agent** action, which sets the round to `judged`. They can add a note for the whole round.
5. The brief screen shows the references next to the brief. Each round shows the agent's summary.
6. The in-browser generator and its code are removed.

### 4. References

1. `--input` accepts reference files and inspiration-library item IDs (ADR-0011). References are copied or linked into `references/`, keeping their provenance.
2. The agent reads references and inspiration observations, kept apart from the person's notes (ADR-0012), before the first round.

### 5. The `studio` skill

1. The skill describes the loop: open the session, read the brief and references, choose still-image toolkits through the catalogue, render a round, mark it ready, wait for feedback, and read it.
2. It sends the agent to the still-facing toolkits (for example `svg`, `satori`, `typst`, `resvg`, `sharp`) and the typography and art-direction pillars, one disclosure tier at a time.
3. It tells the agent how to turn judgments into the next round: keep what was rated well, change what was rated badly, and try new directions where there are none. It also says how many variants to produce.
4. It requires the agent to write each round's summary and each variant's provenance.

### 6. Later (not in the first release)

- Pillar reviewers (`art-director`, `typographer`) review a round before the person sees it, and their findings show as a separate layer.
- Pinned compare and editing a saved region (PRD-0001 gaps).

## Success criteria

- A person can go from a brief and three references to a fourth round in one conversation without leaving the studio, except to talk to the agent.
- The end-to-end test drives a scripted agent through two rounds: brief, round 1 ready, judgments, round 2 ready. It runs in CI.
- Every variant in round 2 or later names the judgments it responds to.
- No generation code remains in `apps/studio`.
- `vcr validate` passes on a session folder, and a damaged session folder gives an actionable error.

## Decisions

- **Live updates:** the local server watches the session folder and pushes changes to the app with server-sent events. Judgments go back to the server as ordinary requests.
- **Round size:** the brief sets an upper limit (default 12). The agent chooses how many variants to make, up to that limit: wide early, narrower as judgments converge. `round.json` records the count and why.
- **Lock on send:** **Send to agent** locks the round's judgments. Anything the person adds afterwards belongs to the next round, so each round's history shows exactly what the agent acted on.
- **Agent reasoning:** lives only in `round.json` (round summary) and the variant JSON (judgments responded to). It is not written as review findings, which stay for critiques.
