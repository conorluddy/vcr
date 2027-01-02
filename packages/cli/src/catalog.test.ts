import { describe, expect, test } from "vitest";
import { type CatalogIndex, isCardOnlyCandidate, README_TOC_MARKERS, renderCandidatesIndex, renderLeadsIndex, renderReadmeContents, renderReadmeToc, spliceReadmeBlock } from "./catalog.js";
import type { ToolSummary } from "./tools.js";

const { start, end } = README_TOC_MARKERS;

describe("spliceReadmeBlock", () => {
  test("replaces only the marked block and is idempotent", () => {
    const readme = `# Title\n\nProse stays.\n\n${start}\nold list\n${end}\n\nTrailing prose stays.\n`;
    const once = spliceReadmeBlock(readme, README_TOC_MARKERS, "## Tool catalogue\n\n- new");
    expect(once.ok && once.value).toBe(`# Title\n\nProse stays.\n\n${start}\n## Tool catalogue\n\n- new\n${end}\n\nTrailing prose stays.\n`);
    const twice = once.ok ? spliceReadmeBlock(once.value, README_TOC_MARKERS, "## Tool catalogue\n\n- new") : once;
    expect(twice).toEqual(once);
  });

  test.each([["no markers", "# Title\n"], ["markers out of order", `${end}\n${start}\n`]])("%s is an actionable error", (_label, readme) => {
    const outcome = spliceReadmeBlock(readme, README_TOC_MARKERS, "toc");
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.error.code).toBe("README_MARKERS_MISSING");
  });
});

const tool = (id: string, extra: Partial<ToolSummary> = {}): ToolSummary => ({
  id, name: id, category: "A2. Audio", tier: "candidate", role: `${id} role`, official_url: "https://example.test", capabilities: ["audio"],
  installation_status: "unknown", validation: { status: "not-validated" }, adapter_maturity: "none", ...extra,
});

describe("candidate and lead indexes", () => {
  const index: CatalogIndex = {
    schema_version: "1.1.0",
    generated_from: "test",
    resources: [
      tool("guided", { skill: "skills/guided/SKILL.md" }),
      tool("proven", { validation: { status: "partial" } }),
      tool("card-b", { category: "A10. Other" }),
      tool("card-a"),
      tool("routable", { tier: "catalogued" }),
      tool("blocked", { validation: { status: "blocked", evidence: [{ date: "2026-12-19" }] } }),
    ],
  };

  test("a candidate with neither evidence nor a guide is card-only", () => {
    expect(index.resources.map((entry) => [entry.id, isCardOnlyCandidate(entry)])).toEqual([["guided", false], ["proven", false], ["card-b", true], ["card-a", true], ["routable", false], ["blocked", false]]);
  });

  test("CANDIDATES.md keeps proven or guided candidates and LEADS.md takes the rest, by category", () => {
    const candidates = renderCandidatesIndex(index, "/nonexistent");
    expect(candidates).toContain("## candidate (3)");
    expect(candidates).toContain("`blocked`");
    expect(candidates).toContain("`guided`");
    expect(candidates).not.toContain("`card-a`");
    const leads = renderLeadsIndex(index, "/nonexistent");
    expect(leads).toContain("## leads (2)");
    expect(leads.indexOf("### A2. Audio")).toBeLessThan(leads.indexOf("### A10. Other"));
    expect(leads).toContain("- `card-a` — card-a role");
    expect(leads).not.toContain("`routable`");
  });
});

describe("renderReadmeToc", () => {
  const rows = (resources: ToolSummary[]) => renderReadmeToc({ schema_version: "1.1.0", generated_from: "catalog/tools/*.json", resources }).split("\n").filter((line) => line.startsWith("| ")).slice(2);

  test("lists every tier, by category number then name", () => {
    const listed = rows([tool("late", { category: "A10. Other" }), tool("b", { tier: "core" }), tool("a", { tier: "catalogued" })]);
    expect(listed.map((row) => row.split(" | ")[0])).toEqual(["| a", "| b", "| late"]);
  });

  test("links the record and the upstream repository, falling back to the website", () => {
    const [explicit, derived, none] = rows([
      tool("a", { repository_url: "https://gitlab.com/x/a" }),
      tool("b", { official_url: "https://github.com/x/b/tree/main/packages/b", role: "one | two" }),
      tool("c"),
    ]);
    expect(explicit).toContain("| [a](catalog/tools/a.json) | [gitlab.com/x/a](https://gitlab.com/x/a) |");
    expect(derived).toContain("| one \\| two |");
    expect(derived).toContain("[x/b](https://github.com/x/b) |");
    expect(none).toContain("[Website](https://example.test) |");
  });
});

test("renderReadmeContents counts tiers, testing and guides from the records", () => {
  const contents = renderReadmeContents({ schema_version: "1.1.0", generated_from: "catalog/tools/*.json", resources: [
    tool("a", { tier: "core", validation: { status: "validated" }, skill: "skills/a/SKILL.md" }),
    tool("b", { tier: "catalogued", validation: { status: "partial" } }),
    tool("c"),
  ] }, { techniques: 4, pillars: 5, agents: 6 });
  expect(contents).toContain("| 3: 1 core, 1 catalogued, 1 candidates |");
  expect(contents).toContain("| 1 validated, 1 partly |");
  expect(contents).toContain("operating guide | 1 |");
  for (const figure of ["| 4 |", "| 5 |", "| 6 |"]) expect(contents).toContain(figure);
});
