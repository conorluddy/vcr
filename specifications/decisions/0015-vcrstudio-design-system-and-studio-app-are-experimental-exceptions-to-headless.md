---
id: ADR-0015
title: The VCRStudio design system and studio app are an experimental exception to headless
status: proposed
date: "2026-12-06"
prd: PRD-0001
---

# ADR-0015: The VCRStudio design system and studio app are an experimental exception to headless

## Context

PRD-0001 (static design exploration) introduced two workspace packages: `DesignSystem/` (`@vcr/design-system`, VCRStudio tokens and React components, published as a design-system artifact) and `apps/studio/` (`@vcr/studio`, a Vite and React app for exploring static design directions, built on that system). The studio accepts input, generates rounds, marks and exports; it is an interactive editor-like surface.

ADR-0002 decides headless first: every visual surface is generated and read-only, the only input is a review finding, and there is no in-browser editing. The studio app was merged (#275) labelled experimental, with ADR-0002 "set aside while we explore", but no decision record says so. Until now the exception lived only in `apps/studio/README.md`.

## Options considered

1. **Leave the waiver in the README.** No cost now; the exception is invisible to anyone reading the ADRs, and agents following ADR-0002 would treat the studio as a violation to remove.
2. **Supersede ADR-0002 now.** Honest if the studio is staying, but the exploration is unproven and the headless decision still governs every other surface.
3. **Record a scoped, experimental exception (chosen).** Names exactly what is exempt, keeps ADR-0002 in force elsewhere, and states the trigger for settling it.

## Decision

Until this record is accepted or replaced, `DesignSystem/` and `apps/studio/` are experimental and exempt from ADR-0002's read-only, no-editor rule. The exemption covers only those two packages and static design exploration (PRD-0001). It does not extend to the CLI, the review pages in the plugin PRD, timeline editing or any other surface; ADR-0002 remains accepted and binding there. The studio does not become a source of truth: the files it writes follow the repository's existing contracts, and the CLI stays able to do everything headlessly.

This record is `proposed`: it documents the current state and is not yet an endorsement of the studio as part of the product.

## Consequences

- The README waiver now has a citable record; agents should not delete the studio as an ADR-0002 violation, nor build further editor features outside it.
- The studio is held to the same CI bar as other packages (`verify`, and the end-to-end journey) so the exception does not decay unnoticed.
- If the studio stays, ADR-0002 will need superseding or narrowing, which is a larger decision than this one.

## Revisit when

PRD-0001's success criteria are met or abandoned, or when a second interactive surface is proposed. Then either accept this record and supersede or narrow ADR-0002, or retire the studio.
