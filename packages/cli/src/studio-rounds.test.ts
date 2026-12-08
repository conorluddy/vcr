import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { ensureStudioSession, newRound, readFeedback, readyRound, type StudioCommandContext } from "./studio-rounds.js";
import { createFixtureWorkspace, harnessRoot } from "./test-workspace.js";

const FIXTURE_SESSION = join(harnessRoot(), "packages/studio-session/fixtures/demo-session");
const BRIEF = { title: "Poster", direction: "Bold.", required_copy: ["Hi"], canvas: { width_px: 640, height_px: 400 }, max_variants: 3 };

function contextFor(root: string): StudioCommandContext {
  return { harnessRoot: harnessRoot(), workspaceRoot: root, now: new Date("2026-12-02T09:00:00.000Z") };
}

function fixtureWorkspace(): { root: string; context: StudioCommandContext } {
  const { root } = createFixtureWorkspace();
  cpSync(FIXTURE_SESSION, join(root, "studio", "demo"), { recursive: true });
  return { root, context: contextFor(root) };
}

/** A round in rendering with one real variant copied from the fixture. */
function addRenderedVariant(root: string, session: string, round: string, textBoxes?: unknown[]): void {
  const variants = join(root, "studio", session, "rounds", round, "variants");
  cpSync(join(FIXTURE_SESSION, "rounds/01/variants/v01.png"), join(variants, "v01.png"));
  const record = JSON.parse(readFileSync(join(FIXTURE_SESSION, "rounds/01/variants/v01.json"), "utf8"));
  writeFileSync(join(variants, "v01.json"), JSON.stringify({ ...record, responds_to: [], ...(textBoxes ? { text_boxes: textBoxes } : {}) }));
}

describe("vcr studio --session --input", () => {
  test("creates the session brief once and is a no-op on rerun", () => {
    const { root } = createFixtureWorkspace();
    const context = contextFor(root);
    const first = ensureStudioSession(context, "poster", BRIEF);
    expect(first).toMatchObject({ ok: true, value: { json: { created: true } } });
    expect(existsSync(join(root, "studio/poster/brief.json"))).toBe(true);
    const again = ensureStudioSession({ ...context, now: new Date("2027-01-01") }, "poster", BRIEF);
    expect(again).toMatchObject({ ok: true, value: { json: { created: false } } });
  });

  test("a different brief for an existing session is an actionable error", () => {
    const { root } = createFixtureWorkspace();
    const context = contextFor(root);
    ensureStudioSession(context, "poster", BRIEF);
    expect(ensureStudioSession(context, "poster", { ...BRIEF, direction: "Quiet." })).toMatchObject({ ok: false, error: { code: "STUDIO_BRIEF_CONFLICT", retryable: false } });
  });

  test("an invalid brief is rejected and leaves no folder behind", () => {
    const { root } = createFixtureWorkspace();
    const result = ensureStudioSession(contextFor(root), "poster", { title: "No canvas" });
    expect(result).toMatchObject({ ok: false, error: { code: "STUDIO_SCHEMA_INVALID" } });
    expect(existsSync(join(root, "studio/poster"))).toBe(false);
  });
});

describe("vcr studio round new", () => {
  test("is refused while the latest round is not judged", () => {
    const { context } = fixtureWorkspace();
    expect(newRound(context, "demo")).toMatchObject({ ok: false, error: { code: "STUDIO_ROUND_OPEN" } });
  });

  test("creates the first round of a new session in rendering", () => {
    const { root } = createFixtureWorkspace();
    const context = contextFor(root);
    ensureStudioSession(context, "poster", BRIEF);
    const result = newRound(context, "poster");
    expect(result).toMatchObject({ ok: true, value: { json: { round: 1 } } });
    const round = JSON.parse(readFileSync(join(root, "studio/poster/rounds/01/round.json"), "utf8"));
    expect(round).toMatchObject({ status: "rendering", max_variants: 3 });
    expect(existsSync(join(root, "studio/poster/rounds/01/variants"))).toBe(true);
  });

  test("an unknown session says how to create it", () => {
    const { root } = createFixtureWorkspace();
    expect(newRound(contextFor(root), "nope")).toMatchObject({ ok: false, error: { code: "STUDIO_BRIEF_MISSING" } });
  });
});

describe("vcr studio round ready", async () => {
  test("counts variants, writes an empty judgments file and marks the round ready", async () => {
    const { root } = createFixtureWorkspace();
    const context = contextFor(root);
    ensureStudioSession(context, "poster", BRIEF);
    newRound(context, "poster");
    addRenderedVariant(root, "poster", "01");
    const result = await readyRound(context, "poster", "First look.");
    expect(result).toMatchObject({ ok: true, value: { json: { round: 1, variant_count: 1, status: "ready" } } });
    expect(JSON.parse(readFileSync(join(root, "studio/poster/rounds/01/judgments.json"), "utf8"))).toMatchObject({ round: 1, locked: false, judgments: [] });
  });

  test("a round with no variants stays rendering", async () => {
    const { root } = createFixtureWorkspace();
    const context = contextFor(root);
    ensureStudioSession(context, "poster", BRIEF);
    newRound(context, "poster");
    expect(await readyRound(context, "poster", "Nothing.")).toMatchObject({ ok: false, error: { code: "STUDIO_ROUND_LIMIT" } });
    expect(JSON.parse(readFileSync(join(root, "studio/poster/rounds/01/round.json"), "utf8")).status).toBe("rendering");
  });

  test("needs a summary", async () => {
    const { root } = createFixtureWorkspace();
    const context = contextFor(root);
    ensureStudioSession(context, "poster", BRIEF);
    newRound(context, "poster");
    expect(await readyRound(context, "poster", " ")).toMatchObject({ ok: false, error: { code: "STUDIO_ROUND_SUMMARY" } });
  });

  test("a variant record without its image is reported and the round is restored", async () => {
    const { root } = createFixtureWorkspace();
    const context = contextFor(root);
    ensureStudioSession(context, "poster", BRIEF);
    newRound(context, "poster");
    addRenderedVariant(root, "poster", "01");
    rmSync(join(root, "studio/poster/rounds/01/variants/v01.png"));
    const result = await readyRound(context, "poster", "Broken.");
    expect(result).toMatchObject({ ok: false, error: { code: "STUDIO_ROUND_INVALID" } });
    expect(existsSync(join(root, "studio/poster/rounds/01/judgments.json"))).toBe(false);
  });

  test("a tiktok brief reports variant text that crosses the bottom safe edge at y = 1248", async () => {
    const { root } = createFixtureWorkspace();
    const context = contextFor(root);
    ensureStudioSession(context, "social", { ...BRIEF, canvas: { width_px: 1080, height_px: 1920 }, safe_zone: "tiktok" });
    newRound(context, "social");
    addRenderedVariant(root, "social", "01", [{ text: "Swipe up", x_px: 100, y_px: 1200, width_px: 600, height_px: 120 }]);
    const result = await readyRound(context, "social", "First look.");
    expect(result).toMatchObject({ ok: true, value: { json: { status: "ready", safe_zone: { safe_zone: "tiktok", crossings: [{ variant: "v01", edge: "bottom", measured_px: 1320, limit_px: 1248 }], unchecked: [] } } } });
  });

  test("an HTML sidecar is measured in Chromium and its temporary wrapper is removed", async () => {
    const { root } = createFixtureWorkspace();
    const context = contextFor(root);
    ensureStudioSession(context, "social", { ...BRIEF, canvas: { width_px: 1080, height_px: 1920 }, safe_zone: "tiktok" });
    newRound(context, "social");
    addRenderedVariant(root, "social", "01");
    const variants = join(root, "studio/social/rounds/01/variants");
    writeFileSync(join(variants, "v01.html"), `<body style="margin:0"><p style="position:absolute;left:100px;top:1200px;width:600px;font:48px sans-serif">Swipe up</p></body>`);
    const result = await readyRound(context, "social", "First look.");
    expect(result).toMatchObject({ ok: true, value: { json: { safe_zone: { unchecked: [] } } } });
    expect(readdirSync(variants).filter((name) => name.includes("vcr-safe-zone-check"))).toEqual([]);
  }, 60_000);

  test("a variant with no text boxes or sidecar is listed as unchecked", async () => {
    const { root } = createFixtureWorkspace();
    const context = contextFor(root);
    ensureStudioSession(context, "social", { ...BRIEF, canvas: { width_px: 1080, height_px: 1920 }, safe_zone: "tiktok" });
    newRound(context, "social");
    addRenderedVariant(root, "social", "01");
    const result = await readyRound(context, "social", "First look.");
    expect(result).toMatchObject({ ok: true, value: { json: { safe_zone: { crossings: [], unchecked: ["v01"] } } } });
  });

  test("an unknown safe-zone preset is refused when the session is created", () => {
    const { root } = createFixtureWorkspace();
    expect(ensureStudioSession(contextFor(root), "social", { ...BRIEF, safe_zone: "myspace" })).toMatchObject({ ok: false, error: { code: "UNKNOWN_SAFE_ZONE" } });
  });
});

describe("vcr studio feedback", () => {
  test("prints the latest judged round with its note and summary", async () => {
    const { root, context } = fixtureWorkspace();
    // Make round 02 judged by hand so the latest round is judged.
    const roundPath = join(root, "studio/demo/rounds/02/round.json");
    const round = JSON.parse(readFileSync(roundPath, "utf8"));
    writeFileSync(roundPath, JSON.stringify({ ...round, status: "judged", judged_at: "2026-12-01T11:00:00.000Z", person_note: "Nearly." }));
    const judgmentsPath = join(root, "studio/demo/rounds/02/judgments.json");
    writeFileSync(judgmentsPath, JSON.stringify({ ...JSON.parse(readFileSync(judgmentsPath, "utf8")), locked: true }));
    const result = await readFeedback(context, "demo", { wait: false, timeoutSeconds: 1 });
    expect(result).toMatchObject({ ok: true, value: { json: { round: 2, person_note: "Nearly.", summary: expect.stringContaining("Narrowed") } } });
  });

  test("without --wait a ready round is a retryable error", async () => {
    const { context } = fixtureWorkspace();
    expect(await readFeedback(context, "demo", { wait: false, timeoutSeconds: 1 })).toMatchObject({ ok: false, error: { code: "STUDIO_FEEDBACK_PENDING", retryable: true } });
  });

  test("--wait times out with a retryable error", async () => {
    const { context } = fixtureWorkspace();
    expect(await readFeedback(context, "demo", { wait: true, timeoutSeconds: 0.3 })).toMatchObject({ ok: false, error: { code: "STUDIO_FEEDBACK_TIMEOUT", retryable: true } });
  });

  test("--wait returns once the round is judged", async () => {
    const { root, context } = fixtureWorkspace();
    const roundPath = join(root, "studio/demo/rounds/02/round.json");
    const round = JSON.parse(readFileSync(roundPath, "utf8"));
    const waiting = readFeedback(context, "demo", { wait: true, timeoutSeconds: 10 });
    setTimeout(() => {
      const judgmentsPath = join(root, "studio/demo/rounds/02/judgments.json");
      writeFileSync(judgmentsPath, JSON.stringify({ ...JSON.parse(readFileSync(judgmentsPath, "utf8")), locked: true }));
      writeFileSync(roundPath, JSON.stringify({ ...round, status: "judged", judged_at: "2026-12-01T11:00:00.000Z", person_note: null }));
    }, 300);
    expect(await waiting).toMatchObject({ ok: true, value: { json: { round: 2 } } });
  });

  test("a rendering round cannot be waited on", async () => {
    const { root } = createFixtureWorkspace();
    const context = contextFor(root);
    ensureStudioSession(context, "poster", BRIEF);
    newRound(context, "poster");
    expect(await readFeedback(context, "poster", { wait: true, timeoutSeconds: 1 })).toMatchObject({ ok: false, error: { code: "STUDIO_ROUND_OPEN" } });
  });
});
