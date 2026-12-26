# Plugin changelog

One entry per release of the plugin (harness, catalogue and plugin share one version). Add the entry in the same PR that bumps `packages/cli/package.json`, even if it is "no functional changes". Copied into `plugin/` by `vcr plugin build`.

## 0.5.0 (2026-12-26)

- **Removed: the design studio.** `vcr studio` and its subcommands, the `studio` skill, the bundled app and the studio session schemas are gone; the studio continues in its own repository (ADR 0018). `vcr validate` no longer checks `studio/<session>/` folders. A `look:` line already in a video's `brief.md` stays valid, and its path is still checked.
- Example fonts that several examples share ship once, in `examples/_shared/`; `vcr example create` copies them into the example it creates. Create an example before running it: the plugin's own copy has no font.
- `vcr example create` leaves out workspace-only packages, so `npm install` works in 36 examples where it failed before.
- `vcr example create` no longer fails on examples whose `package.json` has no `name`.
- `pnpm validate` no longer caps the generated index lists at 16 KB (#383).

## 0.4.0 (2026-12-08)

From the studio → social video field notes (#340):

- `vcr lint`: `TYPO-INSET` measures text against its declared container (`data-vcr-role="container"` or a `regions(t)` role) after transforms; `--min-inset`, `--report-insets`. `--samples` with `--markers`/`--at` is now rejected instead of ignored.
- Studio: briefs take a `safe_zone` preset; the app overlays it and `studio round ready` checks variant text against it. `studio reference annotate` records a note after the fact. `studio pick` records the chosen variant as `look:` in the video's `brief.md`. `studio --serve --input` now writes the session before serving. `studio feedback --wait` exits 3 on timeout.
- `vcr plan check`: `STORY-CLAIM-SOURCE` flags on-screen numbers without `claims`.
- `vcr preview --verify`: recaptures requested frames in shuffled order and reports mismatches.
- `vcr storage discard`: removes a failed render's retained manifest once its frames are gone.
- Skills: iterate layout on stills before a full capture; never invent figures; build studio variants in the scene's medium when the brief targets video.

## 0.3.0 (2026-12-08)

No functional changes beyond the version: only the two plugin manifests changed. The bump makes hosts, which cache by version, pick up everything merged since 0.2.0, including the CLI site commands (#337).

## 0.2.0 (2026-11-27)

No functional changes beyond the version: only the two plugin manifests changed. Installs were still on 0.1.0 (11 skills, no agents), so this release delivers the agents and the commands `video init`, `plan`, `lint`, `preview`, `review`, `findings`, `inspiration`, `storage`, `rules` and `techniques` (#271).

## 0.1.0 (2026-10-28)

First installable plugin: bundled CLI, flat skills, dual Claude Code and Codex manifests and marketplaces (plugin PRD P1).
