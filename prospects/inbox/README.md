# Prospects inbox

Daily discovery digests from the scout routine ([../../routines/SCOUT.md](../../routines/SCOUT.md)), triaged by the triage routine ([../../routines/TRIAGE.md](../../routines/TRIAGE.md)). Each entry is an unassessed lead, not a catalogue record: nothing here is catalogued, installed or validated.

- One file per run: `YYYY-MM-DD-discovery.md` (Europe/Dublin date), added by a `discovery/<YYYY-Www>` PR.
- Replace each triage template with one explicit choice, e.g. `- [x] triage: assess`; use `defer` or `retire` when appropriate. Do not leave the alternatives in place. Put the reason on the next line, indented two spaces; a defer ends with `Revisit when …`.
- Promotion follows [catalog/CANDIDATE-INGESTION.md](../../catalog/CANDIDATE-INGESTION.md): a maintainer writes the `candidate` record in `catalog/tools/`.
- Past digests are append-only history; edit them only to tick triage boxes. The routine dedupes against them.
