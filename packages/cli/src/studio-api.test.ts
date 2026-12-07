import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { serveStudio } from "./studio.js";
import { createFixtureWorkspace, harnessRoot } from "./test-workspace.js";

const FIXTURE_SESSION = join(harnessRoot(), "packages/studio-session/fixtures/demo-session");
const dist = mkdtempSync(join(tmpdir(), "studio-dist-"));
writeFileSync(join(dist, "index.html"), "<div id=root></div>");
const { root: workspaceRoot } = createFixtureWorkspace();
cpSync(FIXTURE_SESSION, join(workspaceRoot, "studio", "demo"), { recursive: true });
const sessionBase = "/__vcr/sessions/demo";
const writeHeaders = { "x-vcr-studio": "1", "content-type": "application/json" };
let origin = "";
let close = () => {};

beforeAll(async () => {
  const probe = await serveStudio(dist, 0);
  const port = (probe.address() as AddressInfo).port;
  probe.close();
  const server = await serveStudio(dist, port, { harnessRoot: harnessRoot(), workspaceRoot });
  origin = `http://127.0.0.1:${port}`;
  close = () => { server.closeAllConnections(); server.close(); };
});
afterAll(() => close());

const get = (path: string) => fetch(origin + path);
const judgmentsPath = (round: string) => join(workspaceRoot, "studio/demo/rounds", round, "judgments.json");

describe("session read endpoints", () => {
  test("reports the workspace the server was started for", async () => {
    expect((await (await get("/__vcr/studio")).json())).toMatchObject({ workspace: workspaceRoot });
  });

  test("GET sessions lists each session with its latest round, newest first", async () => {
    cpSync(FIXTURE_SESSION, join(workspaceRoot, "studio", "newer"), { recursive: true });
    const briefPath = join(workspaceRoot, "studio/newer/brief.json");
    writeFileSync(briefPath, JSON.stringify({ ...JSON.parse(readFileSync(briefPath, "utf8")), title: "Newer study", created_at: "2030-01-01T00:00:00.000Z" }));
    mkdirSync(join(workspaceRoot, "studio", "no-brief"), { recursive: true });
    const body = await (await get("/__vcr/sessions")).json();
    expect(body.sessions.map((entry: { session: string }) => entry.session)).toEqual(["newer", "demo"]);
    expect(body.sessions[1]).toMatchObject({ title: "Poster study", rounds: 2, latest_round: "02", latest_round_status: "ready" });
    expect(typeof body.sessions[1].updated_at).toBe("string");
  });

  test("GET session returns brief, references and rounds", async () => {
    const body = await (await get(sessionBase)).json();
    expect(body.brief.title).toBe("Poster study");
    expect(body.references.references.length).toBeGreaterThan(0);
    expect(body.rounds.map((round: { number: number }) => round.number)).toEqual([1, 2]);
  });

  test("GET round returns the round, its variants and judgments", async () => {
    const body = await (await get(`${sessionBase}/rounds/02`)).json();
    expect(body.round.status).toBe("ready");
    expect(body.variants.map((variant: { id: string }) => variant.id)).toEqual(["v01", "v02"]);
    expect(body.judgments.round).toBe(2);
  });

  test("serves variant images and reference files", async () => {
    const image = await get(`${sessionBase}/rounds/02/variants/v01.png`);
    expect(image.status).toBe(200);
    expect(image.headers.get("content-type")).toBe("image/png");
    expect((await get(`${sessionBase}/references/palette-swatch.png`)).status).toBe(200);
  });

  test("unknown sessions and rounds are structured 404s", async () => {
    expect(await (await get("/__vcr/sessions/missing")).json()).toMatchObject({ error: { code: "STUDIO_BRIEF_MISSING", retryable: false } });
    expect((await get(`${sessionBase}/rounds/09`)).status).toBe(404);
  });

  test("refuses path traversal and non-image files", async () => {
    expect((await get(`${sessionBase}/references/..%2Fbrief.json`)).status).toBe(404);
    expect((await get(`${sessionBase}/rounds/02/variants/v01.json`)).status).toBe(404);
    expect((await get(`${sessionBase}/rounds/..%2F..%2F02/variants/v01.png`)).status).toBe(404);
    expect((await get("/__vcr/sessions/..%2F..")).status).toBe(400);
  });

  test("does not follow a symlink out of the session", async () => {
    writeFileSync(join(workspaceRoot, "outside.png"), "x");
    symlinkSync(join(workspaceRoot, "outside.png"), join(workspaceRoot, "studio/demo/references/escape.png"));
    expect((await get(`${sessionBase}/references/escape.png`)).status).toBe(404);
  });
});

describe("judgments and judge endpoints", () => {
  const judgments = () => JSON.parse(readFileSync(judgmentsPath("02"), "utf8"));

  test("PUT needs the studio header", async () => {
    expect((await fetch(`${origin}${sessionBase}/rounds/02/judgments`, { method: "PUT", body: JSON.stringify(judgments()) })).status).toBe(403);
  });

  test("PUT refuses a judged round with 409 and a structured error", async () => {
    const response = await fetch(`${origin}${sessionBase}/rounds/01/judgments`, { method: "PUT", headers: writeHeaders, body: JSON.stringify(JSON.parse(readFileSync(judgmentsPath("01"), "utf8"))) });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "STUDIO_JUDGMENTS_LOCKED", retryable: false } });
  });

  test("PUT rejects invalid judgments and leaves the file unchanged", async () => {
    const before = readFileSync(judgmentsPath("02"), "utf8");
    const bad = { ...judgments(), regions: [{ id: "r1", variant_id: "ghost", number: 1, rect: { x_px: 0, y_px: 0, width_px: 5, height_px: 5 }, element_label: null, created_at: "2026-12-01T10:30:00.000Z" }] };
    const response = await fetch(`${origin}${sessionBase}/rounds/02/judgments`, { method: "PUT", headers: writeHeaders, body: JSON.stringify(bad) });
    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toMatch(/^STUDIO_/);
    expect(readFileSync(judgmentsPath("02"), "utf8")).toBe(before);
  });

  test("PUT stores valid judgments, then judge locks the round", async () => {
    const region = { id: "m1", variant_id: "v01", number: 1, rect: { x_px: 10, y_px: 10, width_px: 50, height_px: 40 }, element_label: null, created_at: "2026-12-02T10:00:00.000Z" };
    const judgment = { id: "j1", region_id: "m1", rating: 4, note: "Good", category: null, created_at: "2026-12-02T10:00:00.000Z", updated_at: "2026-12-02T10:00:00.000Z" };
    const put = await fetch(`${origin}${sessionBase}/rounds/02/judgments`, { method: "PUT", headers: writeHeaders, body: JSON.stringify({ ...judgments(), regions: [region], judgments: [judgment] }) });
    expect(put.status).toBe(200);
    expect(judgments().judgments).toHaveLength(1);

    expect((await fetch(`${origin}${sessionBase}/rounds/02/judge`, { method: "POST", body: "{}" })).status).toBe(403);
    const judged = await fetch(`${origin}${sessionBase}/rounds/02/judge`, { method: "POST", headers: writeHeaders, body: JSON.stringify({ person_note: "Go on." }) });
    expect(judged.status).toBe(200);
    expect((await judged.json()).round).toMatchObject({ status: "judged", person_note: "Go on." });
    expect(judgments().locked).toBe(true);

    const again = await fetch(`${origin}${sessionBase}/rounds/02/judge`, { method: "POST", headers: writeHeaders, body: "{}" });
    expect(again.status).toBe(409);
    const late = await fetch(`${origin}${sessionBase}/rounds/02/judgments`, { method: "PUT", headers: writeHeaders, body: JSON.stringify(judgments()) });
    expect(late.status).toBe(409);
  });
});

describe("events", () => {
  test("pushes a change event when the session folder changes", async () => {
    const controller = new AbortController();
    const response = await fetch(`${origin}${sessionBase}/events`, { signal: controller.signal });
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let received = "";
    setTimeout(() => { mkdirSync(join(workspaceRoot, "studio/demo/rounds/03/variants"), { recursive: true }); writeFileSync(join(workspaceRoot, "studio/demo/rounds/03/touch.txt"), "x"); }, 200);
    while (!received.includes("event: change")) {
      const chunk = await reader.read();
      if (chunk.done) break;
      received += decoder.decode(chunk.value);
    }
    controller.abort();
    expect(received).toContain("event: open");
    expect(received).toContain("event: change");
  });
});
