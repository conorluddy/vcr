---
name: studio
description: Open a visible VCR design studio during a conversation to explore static graphic layouts. Use when someone wants a studio session, a contact sheet of design directions for a brief, or to reopen a previous studio exploration.
---

# Launch a design session

`vcr` means `node <plugin-root>/cli/vcr.mjs`, two directories above this SKILL.md, or `pnpm vcr` in the harness checkout. Run it for the person.

- For the studio home, run `vcr studio`. It opens the local desktop browser.
- To explore a brief, choose a short session slug within the selected VCR workspace. Write the supplied fields to a JSON file in its ignored output directory. Supported keys are `name`, `brief`, `copy`, `width`, `height`, `count` (10, 20, 50 or 100) and `image` (PNG, JPEG or WebP path relative to the JSON file). Preserve the requested copy. Use the existing conversation and leave missing creative inputs for the form.
- Run `vcr studio --session <slug> --input <file>`. The visible studio starts one procedural batch when name, brief and copy are present. A partial brief opens prefilled. The local session file includes the initial brief and supplied image.
- For inspection or a retry, reuse the same slug and browser profile. Run `vcr studio --session <slug>` to reopen. A fresh direction requiring a separate exploration gets a new slug. Interactive edits live in browser storage.
- If the host controls a visible local browser directly, `--print-url --json` returns the file URL to open there. A desktop opener requires GUI permission. The browser needs access to the same filesystem as the CLI.
