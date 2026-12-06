---
name: studio
description: Open a visible VCR design studio during a conversation to explore static graphic layouts. Use when someone wants a studio session, a contact sheet of design directions for a brief, or to reopen a previous studio exploration.
---

# Launch a design session

`vcr` means `node <plugin-root>/cli/vcr.mjs`, two directories above this SKILL.md, or `pnpm vcr` in the harness checkout. Run it for the person.

- For the studio home, run `vcr studio`. It starts (or reuses) a local server for the built studio app and opens the desktop browser. The server stays up between runs; workspaces live in that browser per address, so keep the default port (`--port` changes it).
- To explore a brief, choose a short session slug within the selected VCR workspace. Write the supplied fields to a JSON file in its ignored output directory. Supported keys are `name`, `brief`, `copy`, `width`, `height`, `count` (10, 20, 50 or 100) and `image` (PNG, JPEG or WebP path relative to the JSON file). Preserve the requested copy. Use the existing conversation and leave missing creative inputs for the form.
- Run `vcr studio --session <slug> --input <file>`. The studio creates the workspace and its first batch when `brief` and `copy` are present (`name` defaults to the slug, one copy line per line). A partial brief opens the new-exploration form prefilled. The seed is held by the running server, so it applies once per browser.
- For inspection or a retry, reuse the same slug and browser profile. Run `vcr studio --session <slug>` to reopen. A fresh direction requiring a separate exploration gets a new slug. Interactive edits live in browser storage. In a checkout, `--rebuild` rebuilds the app after source changes.
- If the host controls a visible local browser directly, `--print-url --json` returns the local URL to open there. A desktop opener requires GUI permission. The browser must reach 127.0.0.1 on this machine.
