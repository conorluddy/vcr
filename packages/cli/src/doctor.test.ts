import { describe, expect, test } from "vitest";
import { DEFAULT_PROBES, ownExecutable, parseProbeOutput, presenceChecksFor, runDoctor } from "./doctor.js";

const probe = (toolId: string) => DEFAULT_PROBES.find((candidate) => candidate.tool_id === toolId)!;

describe("parseProbeOutput", () => {
  test("extracts ffmpeg version from its banner", () => {
    const result = parseProbeOutput(probe("ffmpeg-ffprobe"), "/opt/homebrew/bin/ffmpeg", "ffmpeg version 8.0.1 Copyright (c) 2000-2025");
    expect(result).toMatchObject({ status: "installed", version: "8.0.1", executable: "/opt/homebrew/bin/ffmpeg" });
  });

  test("extracts Blender version from app bundle output", () => {
    const result = parseProbeOutput(probe("blender"), "/Applications/Blender.app/Contents/MacOS/Blender", "Blender 4.4.0\n\tbuild date: 2025-03-31");
    expect(result.version).toBe("4.4.0");
  });

  test("reports error status when output has no version", () => {
    const result = parseProbeOutput(probe("resvg"), "/usr/bin/resvg", "usage: resvg [OPTIONS]");
    expect(result.status).toBe("error");
    expect(result.detail).toContain("could not parse version");
  });
});

describe("presence checks", () => {
  test("a tool's own command is looked for by name", () => {
    expect(ownExecutable("sox --version")).toBe("sox");
    expect(ownExecutable("/Applications/Godot.app/Contents/MacOS/Godot --version")).toBe("/Applications/Godot.app/Contents/MacOS/Godot");
  });

  test("shared runners, builtins and project paths say nothing about one tool", () => {
    for (const command of ["python3 -c \"import skyfield\"", "pnpm list motion", "npx tegaki --help", "test -d node_modules", "examples/x/output/venv/bin/python -V", "~/venv/bin/ns-train -h", "$(rm -rf x)", undefined]) expect(ownExecutable(command)).toBeNull();
  });

  test("tools with a full probe are not checked twice", () => {
    const checks = presenceChecksFor([{ id: "resvg", install: { check_command: "resvg --version" } }, { id: "sox", install: { check_command: "sox --version" } }, { id: "d3" }]);
    expect(checks).toEqual([{ tool_id: "sox", executable: "sox" }]);
  });

  test("a found executable is reported without a version and a missing one as missing", async () => {
    const record = await runDoctor([], [{ tool_id: "present", executable: process.execPath }, { tool_id: "absent", executable: "vcr-no-such-command" }]);
    expect(record.tools[0]).toMatchObject({ tool_id: "present", status: "installed", executable: process.execPath, version: null });
    expect(record.tools[1]).toMatchObject({ tool_id: "absent", status: "missing", executable: null });
  });
});
