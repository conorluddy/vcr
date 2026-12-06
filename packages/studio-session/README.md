# @vcr/studio-session

The studio session folder contract (PRD-0002 §1, ADR-0016). The agent renders variants into `studio/<session>/`; the studio app shows them and writes the person's judgments back. This package is the shared, dependency-free part both sides import: types, round status transitions and cross-file checks. It never touches the filesystem, so the browser app can import it.

```
studio/<session>/
  brief.json                       SessionBrief        catalog/schemas/studio-brief.schema.json
  references/references.json       ReferenceManifest   catalog/schemas/studio-references.schema.json
  rounds/<NN>/round.json           RoundRecord         catalog/schemas/studio-round.schema.json
  rounds/<NN>/variants/<id>.json   VariantRecord       catalog/schemas/studio-variant.schema.json
  rounds/<NN>/judgments.json       JudgmentsRecord     catalog/schemas/studio-judgments.schema.json
```

- Round status moves `rendering → ready → judged` only, through `markRoundReady` and `markRoundJudged`. Judgments are editable only while a round is `ready` (`ensureJudgmentsEditable`) and are locked when it is judged (`lockJudgments`).
- Only the latest round may be open. `max_variants` comes from the brief (default 12) and is copied into each round when it starts.
- Field names are snake_case like every other VCR file. Schema version 1.x.
- Reading a folder from disk and schema-checking it is in the CLI (`packages/cli/src/studio-session.ts`, `validateStudioSession` in `validate.ts`); `vcr validate` checks every `studio/*` session in a workspace with `{ code, message, retryable }` errors.
- `fixtures/demo-session/` is a two-round session (round 1 judged, round 2 ready) for tests and demos.
