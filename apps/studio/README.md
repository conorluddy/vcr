# Studio

VCR Studio, the design exploration app from [PRD-0001](../../specifications/prd/0001-static-design-exploration.md), built on the VCRStudio design system (`DesignSystem/`). Experimental: ADR-0002 (headless, no editor) is set aside while we explore. The plan is `vcr-studio-fresh-frontend-app` in the plans vault.

## Commands

Run from `apps/studio/`:

| Command | Does |
| --- | --- |
| `pnpm dev` | builds the design system's `tokens.css`, then serves the app with Vite (http://localhost:5173, or the next free port) |
| `pnpm check` | Biome and strict `tsc` |
| `pnpm test` | Vitest in jsdom |
| `pnpm build` | design system, then the production build in `dist/` |
| `pnpm verify` | all of them; CI runs this |

## Layout

```
src/domain/       the contract: records (studio.types.ts), branded IDs, Result, polarity
src/storage/      IndexedDB StudioRepository and the prototype import
src/generation/   procedural Generator and renderer, GenerationQueue, PNG export
src/services/     StudioServices (repository, generation runner, renderer) and the hooks screens use
src/components/   shared app components; ArtworkCanvas draws any design, whole or cropped
src/routing/      Route (a discriminated union), parse and format, useRoute, RouteLink
src/shell/        AppShell and ScreenFrame: the glass top bar every screen sits under
src/theme/        ThemeProvider: dark by default, remembered in this browser
src/screens/<s>/  one folder per screen; App.tsx picks the screen for the route
```

## Building a screen

- A screen is `XScreen({ route, navigate }: ScreenProps<"name">)` and renders `<ScreenFrame title actions>`.
- Read with `useStudioQuery((repository) => repository.listVariants(id), [id])`, which refreshes after any write.
  Write with `useStudioMutation().run((repository) => …)` and show its `failed` state beside the kept input.
- `useRoundProgress(roundId)` gives live counts and starts or resumes the round's generation, never twice.
- The judgments chosen for the next round: `useJudgmentSelection(workspaceId)` (marked details writes, new round reads).
- Draw designs with `<ArtworkCanvas artwork brief displayWidthPx crop? label>`.
- `pnpm dev`, then open http://localhost:5173/?demo to create the demo workspace (Context poster, R1 of 20,
  two marked regions), the same data the canvas screens show. Dev only.
- Keep to your screen's folder; anything shared goes in `src/components/` in its own PR.

## Decisions

- **Every screen has an address** (PRD §1): `/new`, `/w/:workspace/r/:round`, `/w/:workspace/r/:round/v/:variant` and so on, in `src/routing/routes.ts`. Reloading or opening a link restores the screen.
- **Components come from the design system's source**, so a component fix shows up without republishing. Tokens come from its build (`@vcr/design-system/tokens.css`), which `dev` and `build` run first.
- **The canvas screens are the visual spec.** `DesignSystem/screens/` (`pnpm screens` there) shows each one; build against it.
