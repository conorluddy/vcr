import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { createFixtureWorkspace, harnessRoot } from "./test-workspace.js";
import { validateStudioSession, validateWorkspace } from "./validate.js";

const FIXTURE_SESSION = join(harnessRoot(), "packages/studio-session/fixtures/demo-session");

/** A temp workspace holding a copy of the fixture session at studio/<id>. */
function workspaceWithSession(id = "demo-session"): { root: string; session: string } {
  const { root } = createFixtureWorkspace();
  const session = join(root, "studio", id);
  cpSync(FIXTURE_SESSION, session, { recursive: true });
  return { root, session };
}

function edit(path: string, change: (document: Record<string, unknown>) => void): void {
  const document = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  change(document);
  writeFileSync(path, JSON.stringify(document));
}

function codes(session: string): string[] {
  return validateStudioSession(harnessRoot(), session).map((issue) => issue.code);
}

describe("studio session validation", () => {
  test("the fixture session passes", () => {
    expect(validateStudioSession(harnessRoot(), FIXTURE_SESSION)).toEqual([]);
  });

  test("vcr validate checks studio sessions in a workspace and reports codes", () => {
    const { root, session } = workspaceWithSession();
    expect(validateWorkspace(harnessRoot(), root).diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
    rmSync(join(session, "brief.json"));
    const errors = validateWorkspace(harnessRoot(), root).diagnostics.filter((diagnostic) => diagnostic.severity === "error");
    expect(errors).toEqual([expect.objectContaining({ code: "STUDIO_BRIEF_MISSING", retryable: false, file: "studio/demo-session/brief.json" })]);
  });

  test("every issue is actionable: code, message, retryable and a suggestion", () => {
    const { session } = workspaceWithSession();
    rmSync(join(session, "rounds/02/variants/v01.png"));
    const [issue] = validateStudioSession(harnessRoot(), session);
    expect(issue).toMatchObject({ code: "STUDIO_VARIANT_IMAGE", retryable: false, file: "rounds/02/variants/v01.json", path: "/image" });
    expect(issue?.suggestion).toBeTruthy();
  });

  test.each<[string, string, (session: string) => void]>([
    ["STUDIO_SCHEMA_INVALID", "a round with an unknown status", (s) => edit(join(s, "rounds/02/round.json"), (d) => { d["status"] = "done"; })],
    ["STUDIO_SCHEMA_INVALID", "a ready round without a summary", (s) => edit(join(s, "rounds/02/round.json"), (d) => { d["summary"] = null; })],
    ["STUDIO_SCHEMA_INVALID", "a judged round without judged_at", (s) => edit(join(s, "rounds/01/round.json"), (d) => { delete d["judged_at"]; })],
    ["STUDIO_SCHEMA_INVALID", "a judgment rated 6", (s) => edit(join(s, "rounds/01/judgments.json"), (d) => { (d["judgments"] as Array<Record<string, unknown>>)[0]!["rating"] = 6; })],
    ["STUDIO_SCHEMA_INVALID", "unparseable JSON", (s) => writeFileSync(join(s, "brief.json"), "{")],
    ["STUDIO_SESSION_ID", "a session folder with an invalid name", () => undefined],
    ["STUDIO_BRIEF_MISSING", "a missing brief", (s) => rmSync(join(s, "brief.json"))],
    ["STUDIO_REFERENCE_MISSING", "a missing reference file", (s) => rmSync(join(s, "references/palette-swatch.png"))],
    ["STUDIO_REFERENCE_CHANGED", "a changed reference file", (s) => writeFileSync(join(s, "references/palette-swatch.png"), "changed")],
    ["STUDIO_REFERENCE_DUPLICATE", "a duplicated reference ID", (s) => edit(join(s, "references/references.json"), (d) => { const list = d["references"] as unknown[]; list.push(list[0]); })],
    ["STUDIO_ROUND_MISSING", "a round folder without round.json", (s) => rmSync(join(s, "rounds/02/round.json"))],
    ["STUDIO_ROUND_SEQUENCE", "a gap in round folders", (s) => cpSync(join(s, "rounds/02"), join(s, "rounds/04"), { recursive: true })],
    ["STUDIO_ROUND_SEQUENCE", "a round folder that is not two digits", (s) => mkdirSync(join(s, "rounds/draft"))],
    ["STUDIO_ROUND_NUMBER", "a round number that does not match its folder", (s) => edit(join(s, "rounds/02/round.json"), (d) => { d["number"] = 3; })],
    ["STUDIO_ROUND_OPEN", "an earlier round that is not judged", (s) => edit(join(s, "rounds/01/round.json"), (d) => { d["status"] = "ready"; delete d["judged_at"]; delete d["person_note"]; })],
    ["STUDIO_ROUND_LIMIT", "a round limit above the brief's", (s) => edit(join(s, "rounds/02/round.json"), (d) => { d["max_variants"] = 20; })],
    ["STUDIO_ROUND_LIMIT", "more variants than the round allows", (s) => edit(join(s, "rounds/02/round.json"), (d) => { d["max_variants"] = 1; })],
    ["STUDIO_VARIANT_COUNT", "a variant count that does not match the files", (s) => edit(join(s, "rounds/02/round.json"), (d) => { d["variant_count"] = 3; })],
    ["STUDIO_VARIANT_ID", "a variant ID that does not match its file", (s) => edit(join(s, "rounds/02/variants/v02.json"), (d) => { d["id"] = "v09"; })],
    ["STUDIO_VARIANT_NUMBER", "two variants at the same position", (s) => edit(join(s, "rounds/02/variants/v02.json"), (d) => { d["number"] = 1; })],
    ["STUDIO_VARIANT_IMAGE", "a variant whose image is missing", (s) => rmSync(join(s, "rounds/02/variants/v02.png"))],
    ["STUDIO_VARIANT_RESPONDS_TO", "a variant responding to an unknown judgment", (s) => edit(join(s, "rounds/02/variants/v01.json"), (d) => { d["responds_to"] = ["j-99"]; })],
    ["STUDIO_JUDGMENTS_ROUND", "judgments filed under the wrong round", (s) => edit(join(s, "rounds/02/judgments.json"), (d) => { d["round"] = 1; })],
    ["STUDIO_JUDGMENTS_EARLY", "judgments on a round still rendering", (s) => edit(join(s, "rounds/02/round.json"), (d) => { d["status"] = "rendering"; delete d["ready_at"]; })],
    ["STUDIO_JUDGMENTS_LOCK", "a judged round with unlocked judgments", (s) => edit(join(s, "rounds/01/judgments.json"), (d) => { d["locked"] = false; })],
    ["STUDIO_JUDGMENTS_LOCK", "a ready round with locked judgments", (s) => edit(join(s, "rounds/02/judgments.json"), (d) => { d["locked"] = true; })],
    ["STUDIO_JUDGMENTS_LOCK", "a judged round with no judgments file", (s) => rmSync(join(s, "rounds/01/judgments.json"))],
    ["STUDIO_JUDGMENTS_REFERENCE", "a region on a variant not in the round", (s) => edit(join(s, "rounds/01/judgments.json"), (d) => { (d["regions"] as Array<Record<string, unknown>>)[0]!["variant_id"] = "v09"; })],
    ["STUDIO_JUDGMENTS_DUPLICATE", "a duplicated judgment ID", (s) => edit(join(s, "rounds/01/judgments.json"), (d) => { const list = d["judgments"] as unknown[]; list.push(list[0]); })],
  ])("%s: %s", (code, _scenario, damage) => {
    const { session } = workspaceWithSession(code === "STUDIO_SESSION_ID" ? "Bad Name" : "demo-session");
    damage(session);
    expect(codes(session)).toContain(code);
  });
});
