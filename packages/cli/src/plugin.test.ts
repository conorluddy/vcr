import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { describe, expect, test } from "vitest";
import { createExample } from "./examples.js";
import { buildPlugin, listPillarReferences, PLUGIN_MAX_BYTES } from "./plugin.js";
import { resolveRoots } from "./roots.js";

describe("buildPlugin", () => {
  const roots = resolveRoots({ cwd: process.cwd(), env: {} });
  if (!roots.ok) throw new Error(roots.error.message);
  const harnessRoot = roots.value.harness;
  const outcome = buildPlugin(harnessRoot, mkdtempSync(join(tmpdir(), "vcr-plugin-test-")));
  if (!outcome.ok) throw new Error(outcome.error.message);
  const { directory, version, totalBytes } = outcome.value;
  const readJson = (path: string) => JSON.parse(readFileSync(join(directory, path), "utf8")) as { name: string; version: string; skills?: string };

  test("both host manifests carry the harness version and the same name", () => {
    expect(readJson(".claude-plugin/plugin.json")).toMatchObject({ name: "vcr", version });
    expect(readJson(".codex-plugin/plugin.json")).toMatchObject({ name: "vcr", version, skills: "./skills/" });
  });

  test("ships the bundled CLI, flat skills and the catalogue, under the size cap", () => {
    expect(existsSync(join(directory, "cli/vcr.mjs"))).toBe(true);
    expect(existsSync(join(directory, "skills/web-animations-api/SKILL.md"))).toBe(true);
    expect(existsSync(join(directory, "skills/ingest/SKILL.md"))).toBe(true);
    expect(existsSync(join(directory, "agents/typographer.md"))).toBe(true);
    for (const reference of ["CANDIDATE-INGESTION.md", "ASSESSMENT-BRIEF.md", "FIXTURE-EVIDENCE-TEMPLATE.md"]) {
      expect(readFileSync(join(directory, "catalog", reference), "utf8")).toBe(readFileSync(join(harnessRoot, "catalog", reference), "utf8"));
    }
    expect(existsSync(join(directory, "catalog/INDEX.md"))).toBe(true);
    for (const pillar of listPillarReferences(harnessRoot)) expect(existsSync(join(directory, "references", pillar, "README.md"))).toBe(true);
    expect(listPillarReferences(harnessRoot)).toEqual(expect.arrayContaining(["typography", "motion-director", "delivery", "accessibility"]));
    expect(existsSync(join(directory, "references/README.md"))).toBe(true);
    expect(existsSync(join(directory, "references/INDEX.md"))).toBe(true);
    expect(existsSync(join(directory, "references/research-prompts"))).toBe(false);
    expect(totalBytes).toBeLessThan(PLUGIN_MAX_BYTES);
  });

  test("repeated example fonts ship once, and example create puts each copy back", () => {
    const shared = JSON.parse(readFileSync(join(directory, "examples/_shared/files.json"), "utf8")) as Record<string, string>;
    expect(Object.keys(shared).length).toBeGreaterThan(1);
    for (const [file, sharedName] of Object.entries(shared)) {
      expect(existsSync(join(directory, "examples", file)), file).toBe(false);
      expect(existsSync(join(directory, "examples/_shared", `${sharedName}.OFL.txt`)), sharedName).toBe(true);
    }
    const workspace = mkdtempSync(join(tmpdir(), "vcr-shared-"));
    for (const exampleId of new Set(Object.keys(shared).map((file) => file.split("/")[0]!))) {
      expect(createExample(directory, workspace, exampleId, "vcr").ok).toBe(true);
    }
    for (const file of Object.keys(shared)) {
      expect(readFileSync(join(workspace, "examples", file)).equals(readFileSync(join(harnessRoot, "examples", file))), file).toBe(true);
    }
  });

  test("ships the exact distribution license and notice files", () => {
    for (const file of ["LICENSE", "NOTICE", "THIRD_PARTY_NOTICES"]) {
      expect(readFileSync(join(directory, file))).toEqual(readFileSync(join(harnessRoot, file)));
    }
  });

  test("compact catalogue JSON preserves every source record, index and schema", () => {
    const files = readdirSync(join(directory, "catalog"), { recursive: true }).filter((file) => file.endsWith(".json"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const bundled = readFileSync(join(directory, "catalog", file), "utf8");
      expect(JSON.parse(bundled)).toEqual(JSON.parse(readFileSync(join(harnessRoot, "catalog", file), "utf8")));
      expect(bundled.trim().split("\n")).toHaveLength(1);
    }
  });

  test("bundled CLI reads a catalogue card outside the repository", () => {
    const stdout = execFileSync(process.execPath, [join(directory, "cli/vcr.mjs"), "tools", "info", "ffmpeg-ffprobe", "--json"], {
      cwd: tmpdir(),
      env: { ...process.env, VCR_HARNESS: directory },
      encoding: "utf8",
    });
    expect(JSON.parse(stdout)).toEqual(JSON.parse(readFileSync(join(harnessRoot, "catalog/tools/ffmpeg-ffprobe.json"), "utf8")));
  });

  test("leaves out node_modules, output and repo-only (scene.tsx) examples", () => {
    expect(existsSync(join(directory, "examples/three-capture/scene.html"))).toBe(true);
    expect(existsSync(join(directory, "examples/three-capture/node_modules"))).toBe(false);
    expect(existsSync(join(directory, "examples/three-capture/output"))).toBe(false);
    expect(existsSync(join(directory, "examples/react-capture"))).toBe(false);
  });

  test("leaves out virtual environments and caches a fixture run creates beside its sources", () => {
    const shipped = readdirSync(join(directory, "examples"), { recursive: true }).map(String);
    const strays = shipped.filter((file) => file.split("/").some((segment) => [".venv", "venv", "__pycache__", ".hyperframes"].includes(segment)));
    expect(strays).toEqual([]);
  });
});
