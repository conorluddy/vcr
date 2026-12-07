---
name: studio
description: Open a visible VCR design studio during a conversation to explore static graphic layouts. Use when someone wants a studio session, a contact sheet of design directions for a brief, or to reopen a previous studio exploration.
---

# Run a design session

`vcr` means `node <plugin-root>/cli/vcr.mjs`, two directories above this SKILL.md, or `pnpm vcr` in the harness checkout. Run it for the person.

You render the variants; the studio shows them and records the person's judgments (PRD-0002, ADR-0016). Everything lives in `studio/<session>/` in the selected VCR workspace.

1. Choose a short session slug. Write a session brief JSON with `title`, `direction`, `required_copy` (array, rendered exactly), `canvas` (`width_px`, `height_px`) and optional `max_variants` (default 12). Preserve the requested copy.
2. Run `vcr studio --session <slug> --input <brief.json>`. It creates the session, starts (or reuses) the local server and opens the studio on it. Reopen later with `vcr studio --session <slug>`.
3. Run `vcr studio round new --session <slug> --json`, render PNG variants into its `variants_path` with a `<id>.json` record beside each (`schema_version`, `id`, `number`, `image`, `tool`, `settings`, `seed`, `responds_to`, `created_at`). The person sees them land as you write them.
4. Run `vcr studio round ready --session <slug> --summary "<what changed and why, and why this many>"`.
5. Run `vcr studio feedback --session <slug> --wait`. It returns when the person presses Send to agent: their regions, judgments and round note. Act on them in the next round and list the judgment IDs each variant answers in `responds_to`.

If the host controls a visible local browser directly, `--print-url --json` returns the local URL to open there. In a checkout, `--rebuild` rebuilds the app after source changes.
