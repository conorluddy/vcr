---
id: ADR-0018
title: The design studio lives in its own repository
status: accepted
date: "2026-12-26"
supersedes: ADR-0016
---

# ADR-0018: The design studio lives in its own repository

## Context

VCR grew a design studio: an app where a person judges rounds of static designs an agent renders (PRD-0001, PRD-0002), a design system behind it, a shared session package, a skill and a group of `vcr studio` commands. ADR-0015 recorded it as an experiment exempt from the headless rule in ADR-0002, and ADR-0016 settled that the agent makes the rounds.

The studio now has its own repository, ArtificialSelection. Keeping a second copy here means two sources of truth. It also costs about 400 files, two extra CI steps on every pull request and about 0.35 MB of the 13 MiB plugin, for a surface that is not VCR's main job: helping an agent choose a tool, use it properly and check the result.

## Options considered

1. **Keep both copies.** Nothing breaks, but they drift, and every VCR change still pays for the studio's build and tests.
2. **Keep the session contract here and move only the app.** VCR could still validate session folders, but the contract would then have two owners and no consumer in this repository.
3. **Remove all of it (chosen).** One owner for the studio. VCR loses the ability to open or check a studio session.

## Decision

The studio app, `DesignSystem/`, `packages/studio-session`, the older `apps/design-studio` prototype, the `studio` skill, the `vcr studio` commands and the five session schemas leave this repository. This record supersedes ADR-0016. ADR-0015 is rejected, so ADR-0002 applies to every surface in VCR again. PRD-0001 and PRD-0002 are closed here as abandoned, because the work continues elsewhere.

A `look:` line in a video's `brief.md` stays valid and its path is still checked, so briefs written earlier keep working. No VCR command writes one now.

The public site keeps its colours and type through a frozen copy of the design tokens in `packages/cli/site-assets/tokens.css`. Its landing page describes the catalogue instead of replaying a studio session.

## Consequences

- Easier: a smaller plugin, faster CI and a clearer purpose.
- Harder: a person who wants to compare static directions uses the other repository, and a picked design reaches a VCR brief by hand.
- The site's tokens no longer follow the design system. A later change there has to be copied across on purpose.
- ADR-0014 (look frames, proposed) loses its only working route for recording a picked look, so its design has to say where that choice is made.
- Links to the removed paths in earlier decision records and PRDs are history; the files remain in git before this change.

## Revisit when

Productions regularly need a look picked in the studio to arrive in a VCR brief automatically. Then define one small handoff file between the two repositories, not a shared app.
