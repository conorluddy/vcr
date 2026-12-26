---
id: ADR-0016
title: Studio rounds are made by the agent, not the app
status: superseded
date: "2026-12-06"
prd: PRD-0002
superseded-by: ADR-0018
---

# ADR-0016: Studio rounds are made by the agent, not the app

## Context

PRD-0001 §2 has the studio generate its own variants, and `apps/studio` does this with a procedural generator in the browser. That generator was a stand-in. It cannot use VCR's catalogue, toolkits or creative pillars, and the person's judgments stay in IndexedDB where no agent can read them. VCR is headless and agent-first (ADR-0002). The studio is an experimental exception to that only for review (ADR-0015). PRD-0002 asks for a loop in which a person judges and an agent makes.

## Options considered

- **Keep generation in the app and improve it.** It keeps everything in one place, but it rebuilds the catalogue's toolkits inside a browser, never reaches the agent, and grows the editor surface that ADR-0002 avoids.
- **The app calls a model directly.** The loop is fast, but it needs model keys in a local app, bypasses the plugin's agents and skills, and ties the studio to one host.
- **The agent makes rounds and a session folder carries them (chosen).** The agent renders variants with VCR tools into `studio/<session>/`. The app only displays them and writes judgments back through the local server. It costs a file contract, a watcher and a `--wait` command, and the loop is only as fast as the agent.

## Decision

Studio variants are made by the agent with VCR's toolkits, never by the app. The session folder described in PRD-0002 is the only interface between them. The app reads rounds and writes judgments through the local `vcr studio` server, and holds no generation code and no model access. This replaces the generation part of PRD-0001 §2. The rest of PRD-0001 (marking, judgments, history, export) stands.

## Consequences

- Rounds can use any catalogued still-image toolkit, and the review UI stays thin, in line with ADR-0002's intent.
- Sessions are plain files that can be inspected, validated by `vcr validate` and committed to git.
- Any host that can run the CLI and follow the `studio` skill can be the agent.
- The studio does nothing without an agent, so a demo needs a fixture session instead of the generator.
- The session folder schema becomes a versioned contract that has to be kept compatible.
- The in-browser generator and its tests are deleted.

## Revisit when

The person needs variations faster than an agent round allows, such as live parameter tweaking on one variant, or the session folder schema needs a breaking change.
