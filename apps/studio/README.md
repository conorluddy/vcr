# Studio

VCR Studio, the review surface between a person and their agent ([PRD-0002](../../specifications/prd/0002-studio-as-the-review-surface-between-person-and-agent.md), ADR-0016), with the judgment UX of [PRD-0001](../../specifications/prd/0001-static-design-exploration.md), built on the VCRStudio design system (`DesignSystem/`). The agent renders rounds into `studio/<session>/` in the person's workspace; this app shows them through the `vcr studio` server and writes the person's judgments back. It generates nothing itself and keeps no workspace data in the browser. Experimental: ADR-0002 (headless, no editor) is set aside while we explore. The plan is `vcr-studio-fresh-frontend-app` in the plans vault.

## Commands

Run from `apps/studio/`:

| Command | Does |
| --- | --- |
| `pnpm dev` | builds the design system's `tokens.css`, then serves the app with Vite (http://localhost:5173). `/__vcr` goes to `scripts/demoSessionServer.ts`, the CLI's session endpoints over a temporary copy of the contract's demo fixture: open `/?demo` |
| `pnpm check` | Biome and strict `tsc` |
| `pnpm test` | Vitest in jsdom |
| `pnpm build` | design system, then the production build in `dist/` |
| `pnpm verify` | all of them; CI runs this |
| `pnpm e2e` | builds the app, serves it with the real `vcr studio --serve` over a temporary workspace, and plays the agent through two rounds with the CLI |

## Layout

```
src/domain/       the app's model (studio.types.ts), branded IDs, Result, polarity
src/session/      the session: HTTP client, the one snake_case → camelCase mapping, the repository screens read,
                  debounced judgment saves, categories kept in this browser, an in-memory server for tests
src/services/     StudioServices (one open session; refreshes on the server's change events) and query hooks
src/components/   shared app components; ArtworkCanvas draws a variant image, whole or cropped
src/routing/      Route (a discriminated union), parse and format, useRoute, RouteLink
src/shell/        AppShell, ScreenFrame and SaveStatus: the glass top bar every screen sits under
src/theme/        ThemeProvider: dark by default, remembered in this browser
src/screens/<s>/  one folder per screen; App.tsx picks the screen for the route
```

## Building a screen

- A screen is `XScreen({ route, navigate }: ScreenProps<"name">)` and renders `<ScreenFrame title actions>`.
- Read with `useStudioQuery((repository) => repository.listVariants(id), [id])`, which refreshes after any write and
  whenever the agent changes the session folder. Write with `useStudioMutation().run((repository) => …)`.
- Region and judgment writes apply at once and reach `judgments.json` shortly after; the top bar shows saving and
  keeps a failure visible with Retry. Only a `ready` round accepts them; `rendering` and `judged` rounds are read-only.
- Draw variants with `<ArtworkCanvas artwork brief displayWidthPx crop? label>`.
- Tests: `openDemoServices()` and `renderWithServices()` from `src/session/testing.tsx` (the demo fixture behind an
  in-memory server).
- Keep to your screen's folder; anything shared goes in `src/components/` in its own PR.

## Decisions

- **Every screen has an address** (PRD-0001 §1): `/w/:session`, `/w/:session/r/:round`, `/w/:session/r/:round/v/:variant`, `/w/:session/r/:round/send` and so on, in `src/routing/routes.ts`. `vcr studio --session s` opens `/?session=s`, which moves to the session's latest round.
- **Rounds start from the agent, not the app.** There is no brief form: home explains how to ask the agent, and the agent writes `brief.json` through `vcr studio --session s --input brief.json`. Send to agent (`/send`) is the only way a round ends; `RoundAction` puts it (or SENT TO AGENT and the next round) in the top bar of every screen within a round. Home lists the workspace's sessions from `GET /__vcr/sessions`, each linking to its latest round.
- **A typed note is never dropped silently.** Leaving the note field, closing the popover or leaving the screen saves a non-empty draft; only CANCEL discards it.
- **Components come from the design system's source**, so a component fix shows up without republishing. Tokens come from its build (`@vcr/design-system/tokens.css`), which `dev` and `build` run first.
- **The canvas screens are the visual spec.** `DesignSystem/screens/` (`pnpm screens` there) shows each one; build against it.
