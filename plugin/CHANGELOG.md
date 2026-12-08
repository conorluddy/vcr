# Plugin changelog

One entry per release of the plugin (harness, catalogue and plugin share one version). Add the entry in the same PR that bumps `packages/cli/package.json`, even if it is "no functional changes". Copied into `plugin/` by `vcr plugin build`.

## 0.3.0 (2026-12-08)

No functional changes beyond the version: only the two plugin manifests changed. The bump makes hosts, which cache by version, pick up everything merged since 0.2.0, including the CLI site commands (#337).

## 0.2.0 (2026-11-27)

No functional changes beyond the version: only the two plugin manifests changed. Installs were still on 0.1.0 (11 skills, no agents), so this release delivers the agents and the commands `video init`, `plan`, `lint`, `preview`, `review`, `findings`, `inspiration`, `storage`, `rules` and `techniques` (#271).

## 0.1.0 (2026-10-28)

First installable plugin: bundled CLI, flat skills, dual Claude Code and Codex manifests and marketplaces (plugin PRD P1).
