import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { sha256OfFile, type InspirationItem } from "./inspiration-record.js";
import { addStudioReference, annotateStudioReference } from "./studio-references.js";
import { ensureStudioSession, type StudioCommandContext } from "./studio-rounds.js";
import { createFixtureWorkspace, harnessRoot } from "./test-workspace.js";
import { validateStudioSession } from "./validate.js";

const BRIEF = { title: "Poster", direction: "Bold.", required_copy: ["Hi"], canvas: { width_px: 640, height_px: 400 } };
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

function setup() {
  const { root } = createFixtureWorkspace();
  const context: StudioCommandContext = { harnessRoot: harnessRoot(), workspaceRoot: root, now: new Date("2026-12-02T09:00:00.000Z") };
  ensureStudioSession(context, "poster", BRIEF);
  const sources = mkdtempSync(join(tmpdir(), "vcr-refs-"));
  const image = (name: string, bytes = PNG) => { const path = join(sources, name); writeFileSync(path, bytes); return path; };
  return { root, context, image, session: join(root, "studio/poster") };
}

function addInspirationItem(root: string, overrides: Partial<InspirationItem> = {}) {
  const directory = join(root, "inspiration/files/orange-poster");
  mkdirSync(directory, { recursive: true });
  const path = join(directory, "orange.png");
  writeFileSync(path, Buffer.concat([PNG, Buffer.from("orange")]));
  const item: InspirationItem = { schema_version: "1.0.0", id: "orange-poster", kind: "image", title: "Orange poster", note: "The orange I keep coming back to.", use: "inspiration", file: { name: "orange.png", sha256: sha256OfFile(path), bytes: 22, media_type: "image/png" }, observations: [{ aspect: "palette", observed: "Warm orange.", by: { agent: "x", model: "y" }, at: "2026-12-01T00:00:00.000Z" }], added_at: "2026-12-01T00:00:00.000Z", ...overrides };
  mkdirSync(join(root, "inspiration/items"), { recursive: true });
  writeFileSync(join(root, "inspiration/items/orange-poster.json"), JSON.stringify(item));
}

describe("vcr studio reference add", () => {
  test("two files and one inspiration item are copied, recorded and valid", () => {
    const { root, context, image, session } = setup();
    addInspirationItem(root);
    expect(addStudioReference(context, "poster", { file: image("logo.png"), role: "fixed", note: "Do not redraw" }).ok).toBe(true);
    expect(addStudioReference(context, "poster", { file: image("mood.png", Buffer.concat([PNG, Buffer.from("m")])), role: "guide" }).ok).toBe(true);
    expect(addStudioReference(context, "poster", { inspirationId: "orange-poster", role: "guide" }).ok).toBe(true);
    const manifest = JSON.parse(readFileSync(join(session, "references/references.json"), "utf8"));
    expect(manifest.references.map((entry: { id: string; role: string }) => [entry.id, entry.role])).toEqual([["logo", "fixed"], ["mood", "guide"], ["orange-poster", "guide"]]);
    expect(manifest.references[0]).toMatchObject({ file: "logo.png", note: "Do not redraw", provenance: { kind: "file" } });
    expect(manifest.references[2]).toMatchObject({ file: "orange.png", note: "The orange I keep coming back to.", provenance: { kind: "inspiration", item_id: "orange-poster" } });
    expect(JSON.stringify(manifest)).not.toContain("Warm orange");
    expect(existsSync(join(session, "references/orange.png"))).toBe(true);
    expect(validateStudioSession(harnessRoot(), session)).toEqual([]);
  });

  test("adding the same file or item twice is a no-op", () => {
    const { root, context, image, session } = setup();
    addInspirationItem(root);
    const logo = image("logo.png");
    addStudioReference(context, "poster", { file: logo, role: "fixed" });
    addStudioReference(context, "poster", { inspirationId: "orange-poster", role: "guide" });
    const again = addStudioReference(context, "poster", { file: logo, role: "fixed" });
    expect(again).toMatchObject({ ok: true, value: { json: { created: false } } });
    expect(addStudioReference(context, "poster", { inspirationId: "orange-poster", role: "guide" })).toMatchObject({ ok: true, value: { json: { created: false } } });
    expect(JSON.parse(readFileSync(join(session, "references/references.json"), "utf8")).references).toHaveLength(2);
  });

  test("a different file with the same name gets its own id and file name", () => {
    const { context, image, session } = setup();
    addStudioReference(context, "poster", { file: image("logo.png"), role: "guide" });
    const second = image("logo.png", Buffer.concat([PNG, Buffer.from("other")]));
    expect(addStudioReference(context, "poster", { file: second, role: "guide" }).ok).toBe(true);
    const ids = JSON.parse(readFileSync(join(session, "references/references.json"), "utf8")).references.map((entry: { id: string; file: string }) => `${entry.id}:${entry.file}`);
    expect(ids).toEqual(["logo:logo.png", "logo-2:logo-2.png"]);
  });

  test.each([
    ["no session", (r: ReturnType<typeof setup>) => addStudioReference(r.context, "nope", { file: r.image("a.png"), role: "guide" }), "STUDIO_BRIEF_MISSING"],
    ["neither source", (r: ReturnType<typeof setup>) => addStudioReference(r.context, "poster", { role: "guide" }), "INVALID_ARGUMENT"],
    ["both sources", (r: ReturnType<typeof setup>) => addStudioReference(r.context, "poster", { file: r.image("a.png"), inspirationId: "x", role: "guide" }), "INVALID_ARGUMENT"],
    ["missing file", (r: ReturnType<typeof setup>) => addStudioReference(r.context, "poster", { file: "/no/such.png", role: "guide" }), "STUDIO_REFERENCE_SOURCE_MISSING"],
    ["unknown item", (r: ReturnType<typeof setup>) => addStudioReference(r.context, "poster", { inspirationId: "ghost", role: "guide" }), "STUDIO_INSPIRATION_NOT_FOUND"],
  ])("%s is an actionable error", (_name, run, code) => {
    const outcome = run(setup());
    expect(outcome).toMatchObject({ ok: false, error: { code, retryable: false } });
  });

  test("an inspiration item that is not an image, or has lost its file, is refused", () => {
    const { root, context } = setup();
    addInspirationItem(root, { kind: "font" });
    expect(addStudioReference(context, "poster", { inspirationId: "orange-poster", role: "guide" })).toMatchObject({ ok: false, error: { code: "STUDIO_INSPIRATION_NOT_IMAGE" } });
    addInspirationItem(root, { file: { name: "gone.png", sha256: "0".repeat(64), bytes: 1, media_type: "image/png" } });
    expect(addStudioReference(context, "poster", { inspirationId: "orange-poster", role: "guide" })).toMatchObject({ ok: false, error: { code: "STUDIO_INSPIRATION_FILE_MISSING" } });
  });
});

describe("vcr studio reference annotate", () => {
  test("stores the person's words verbatim, once", () => {
    const { context, image, session } = setup();
    addStudioReference(context, "poster", { file: image("logo.png"), role: "fixed" });
    const words = "  Keep it   exactly like this, 'quoted' ";
    expect(annotateStudioReference(context, "poster", "logo", words)).toMatchObject({ ok: true, value: { json: { changed: true } } });
    expect(JSON.parse(readFileSync(join(session, "references/references.json"), "utf8")).references[0].note).toBe(words);
    expect(annotateStudioReference(context, "poster", "logo", words)).toMatchObject({ ok: true, value: { json: { changed: false } } });
    expect(validateStudioSession(harnessRoot(), session)).toEqual([]);
  });

  test("an unknown reference id names the known ones", () => {
    const { context, image } = setup();
    addStudioReference(context, "poster", { file: image("logo.png"), role: "fixed" });
    expect(annotateStudioReference(context, "poster", "nope", "x")).toMatchObject({ ok: false, error: { code: "STUDIO_REFERENCE_NOT_FOUND", message: expect.stringContaining("logo") } });
  });
});
