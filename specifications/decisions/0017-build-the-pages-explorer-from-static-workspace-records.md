---
id: ADR-0017
title: Build the Pages explorer from static workspace records
status: proposed
date: "2026-12-08"
prd: PRD-0003
---

# ADR-0017: Build the Pages explorer from static workspace records

<!--
status: proposed | accepted | rejected | superseded | deprecated
Optional frontmatter: prd, supersedes, superseded-by.
Once merged with a status other than `proposed`, the body is frozen. To change the decision,
write a new ADR with `supersedes: ADR-0017`.
-->

## Context

Pages serves static files under a repository subpath. The workspace already has reviewed catalogue data and a two-round Studio fixture.

## Options considered

A hosted Studio instance would support interactive judgments but require a session server. The existing two-dimensional graph has a small runtime but splits craft and toolkit connections across views.

## Decision

Generate the replay and library as HTML. Bundle the MIT-licensed react-force-graph-3d renderer locally for the explorer. Compute stable coordinates at build time and share selection through URL fragments. Use the Studio token compiler for the public theme.

## Consequences

The site runs on static hosting. The 3D renderer adds a substantial JavaScript download on desktop exploration. The list shares its data and loads independently.

## Revisit when

Reconsider the renderer if catalogue growth makes selecting connected nodes impractical on supported browsers.
