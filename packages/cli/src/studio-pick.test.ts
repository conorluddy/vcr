import { cpSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { parseVideoBrief } from "./brief.js";
import { writeFileAtomic } from "./repository.js";
import { pickStudioVariant } from "./studio-pick.js";
import { createFixtureWorkspace, harnessRoot } from "./test-workspace.js";
import { validateWorkspace } from "./validate.js";

const FIXTURE_SESSION = join(harnessRoot(), "packages/studio-session/fixtures/demo-session");
const BRIEF = "---\nvideo_id: demo/teaser\ndeliverables: [1080x1920@30]\n---\n\n## Objective\nA.\n\n## Audience and placement\nB.\n\n## Content\nC.\n\n## Constraints\nD.\n\n## Review notes\nE.\n";
const PICK = { session: "demo", round: 1, variant: "v02", videoId: "demo/teaser" };

function workspace() {
  const { root, videoDirectory } = createFixtureWorkspace();
  cpSync(FIXTURE_SESSION, join(root, "studio/demo"), { recursive: true });
  writeFileAtomic(join(videoDirectory, "brief.md"), BRIEF);
  const context = { harnessRoot: harnessRoot(), workspaceRoot: root, now: new Date("2026-12-08T09:00:00.000Z") };
  return { root, briefPath: join(videoDirectory, "brief.md"), context };
}

describe("vcr studio pick", () => {
  test("records the variant, its settings and its judgments as the brief's look", () => {
    const { briefPath, context } = workspace();
    expect(pickStudioVariant(context, PICK)).toMatchObject({ ok: true, value: { json: { changed: true } } });
    const parsed = parseVideoBrief(readFileSync(briefPath, "utf8"));
    expect(parsed).toMatchObject({ ok: true, value: { frontMatter: { look: { session: "demo", round: 1, variant: "v02", path: "studio/demo/rounds/01/variants/v02.json", image: "studio/demo/rounds/01/variants/v02.png", tool: "svg", judgments: ["j-01"] } } } });
  });

  test("a # inside a variant string survives the pick and the parse, including CRLF briefs", () => {
    const { root, briefPath, context } = workspace();
    const recordPath = join(root, "studio/demo/rounds/01/variants/v02.json");
    const record = JSON.parse(readFileSync(recordPath, "utf8"));
    writeFileAtomic(recordPath, JSON.stringify({ ...record, tool: "svg #2 draft" }));
    writeFileAtomic(briefPath, BRIEF.replace(/\n/g, "\r\n"));
    expect(pickStudioVariant(context, PICK)).toMatchObject({ ok: true });
    const text = readFileSync(briefPath, "utf8");
    expect(text).not.toMatch(/[^\r]\n/);
    expect(parseVideoBrief(text)).toMatchObject({ ok: true, value: { frontMatter: { look: { tool: "svg #2 draft" } } } });
  });

  test("picking the same variant again changes nothing; another variant replaces it", () => {
    const { briefPath, context } = workspace();
    pickStudioVariant(context, PICK);
    const first = readFileSync(briefPath, "utf8");
    expect(pickStudioVariant(context, PICK)).toMatchObject({ ok: true, value: { json: { changed: false } } });
    expect(readFileSync(briefPath, "utf8")).toBe(first);
    pickStudioVariant(context, { ...PICK, variant: "v03" });
    expect(readFileSync(briefPath, "utf8").match(/^look:/gm)).toHaveLength(1);
  });

  test("vcr validate accepts the picked look and flags it once the variant is gone", () => {
    const { root, context } = workspace();
    pickStudioVariant(context, PICK);
    expect(validateWorkspace(harnessRoot(), root).diagnostics.filter((diagnostic) => diagnostic.severity === "error")).toEqual([]);
    rmSync(join(root, "studio/demo/rounds/01/variants/v02.json"));
    expect(validateWorkspace(harnessRoot(), root).diagnostics.map((diagnostic) => diagnostic.path)).toContain("/look/path");
  });

  test.each([
    ["an unknown session", { session: "nope" }, "STUDIO_BRIEF_MISSING"],
    ["an unknown round", { round: 9 }, "STUDIO_ROUND_MISSING"],
    ["an unknown variant", { variant: "v99" }, "STUDIO_VARIANT_MISSING"],
    ["an unknown video", { videoId: "demo/other" }, "VIDEO_NOT_FOUND"],
  ])("%s is a structured error", (_label, override, code) => {
    const { context } = workspace();
    expect(pickStudioVariant(context, { ...PICK, ...override })).toMatchObject({ ok: false, error: { code, retryable: false } });
  });
});
