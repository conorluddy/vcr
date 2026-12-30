import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { hostname, platform, release, arch } from "node:os";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

// === TYPES ===

export interface Probe {
  tool_id: string;
  command: string;
  args: string[];
  /** First capture group is the version. */
  versionPattern: RegExp;
  /** Absolute fallback when the tool is an app bundle rather than on PATH. */
  fallbackPath?: string;
}

/** A catalogue tool whose executable is looked for but never run. */
export interface PresenceCheck {
  tool_id: string;
  /** A bare command name to find on PATH, or an absolute path that must exist. */
  executable: string;
}

export type ProbeStatus = "installed" | "missing" | "error";

export interface ProbeResult {
  tool_id: string;
  status: ProbeStatus;
  executable: string | null;
  version: string | null;
  detail?: string | undefined;
}

export interface EnvironmentRecord {
  schema_version: "1.0.0";
  hostname: string;
  os: { platform: string; release: string; arch: string };
  checked_at: string;
  tools: ProbeResult[];
}

// === PUBLIC API ===

export const DEFAULT_PROBES: Probe[] = [
  { tool_id: "ffmpeg-ffprobe", command: "ffmpeg", args: ["-version"], versionPattern: /ffmpeg version (\S+)/ },
  { tool_id: "imagemagick", command: "magick", args: ["--version"], versionPattern: /ImageMagick (\S+)/ },
  { tool_id: "resvg", command: "resvg", args: ["--version"], versionPattern: /(\d+\.\d+\.\d+)/ },
  { tool_id: "svgo", command: "svgo", args: ["--version"], versionPattern: /(\d+\.\d+\.\d+)/ },
  { tool_id: "gifski", command: "gifski", args: ["--version"], versionPattern: /(\d+\.\d+\.\d+)/ },
  { tool_id: "inkscape", command: "inkscape", args: ["--version"], versionPattern: /Inkscape (\S+)/ },
  { tool_id: "graphviz", command: "dot", args: ["-V"], versionPattern: /version (\S+)/ },
  { tool_id: "manim-community", command: "manim", args: ["--version"], versionPattern: /v?(\d+\.\d+\.\d+)/ },
  { tool_id: "blender", command: "blender", args: ["--version"], versionPattern: /Blender (\S+)/, fallbackPath: "/Applications/Blender.app/Contents/MacOS/Blender" },
  { tool_id: "node", command: "node", args: ["--version"], versionPattern: /v(\S+)/ },
  { tool_id: "python", command: "python3", args: ["--version"], versionPattern: /Python (\S+)/ },
];

export async function runDoctor(probes: Probe[] = DEFAULT_PROBES, presenceChecks: PresenceCheck[] = []): Promise<EnvironmentRecord> {
  const tools = [...(await Promise.all(probes.map(runProbe))), ...(await Promise.all(presenceChecks.map(runPresenceCheck)))];
  return {
    schema_version: "1.0.0",
    hostname: hostname(),
    os: { platform: platform(), release: release(), arch: arch() },
    checked_at: new Date().toISOString(),
    tools,
  };
}

/**
 * Presence checks for catalogue tools that no probe covers, read from each record's `install.check_command`.
 * Only the first word is used, and only when it names the tool's own executable; the command itself is never run,
 * because records are data and may be written unattended.
 */
export function presenceChecksFor(tools: Array<{ id: string; install?: { check_command?: string } }>, probes: Probe[] = DEFAULT_PROBES): PresenceCheck[] {
  const probed = new Set(probes.map((probe) => probe.tool_id));
  return tools.flatMap((tool) => {
    const executable = probed.has(tool.id) ? null : ownExecutable(tool.install?.check_command);
    return executable ? [{ tool_id: tool.id, executable }] : [];
  });
}

/** The executable a check command starts with, or null when it is a shared runner, a shell builtin or a project-relative path. */
export function ownExecutable(checkCommand: string | undefined): string | null {
  const first = checkCommand?.trim().split(/\s+/)[0] ?? "";
  if (first.startsWith("/")) return first;
  if (!/^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(first)) return null;
  return SHARED_RUNNERS.test(first) ? null : first;
}

/** Parses tool stdout/stderr into a probe result; exported so it can be tested against fixture output. */
export function parseProbeOutput(probe: Probe, executable: string, output: string): ProbeResult {
  const match = probe.versionPattern.exec(output);
  if (!match?.[1]) return { tool_id: probe.tool_id, status: "error", executable, version: null, detail: `could not parse version from: ${output.slice(0, 80)}` };
  return { tool_id: probe.tool_id, status: "installed", executable, version: match[1] };
}

export function formatDoctorTable(record: EnvironmentRecord): string {
  const idWidth = Math.max(18, ...record.tools.map((tool) => tool.tool_id.length));
  const rows = record.tools.map((tool) => `${tool.status.padEnd(10)} ${tool.tool_id.padEnd(idWidth)} ${tool.version ?? "-"}  ${tool.executable ?? tool.detail ?? ""}`);
  return [`${record.hostname} ${record.os.platform} ${record.os.release} ${record.os.arch}`, ...rows].join("\n");
}

// === PRIVATE HELPERS ===

/** Commands that say nothing about one tool: interpreters, package managers and shell builtins. */
const SHARED_RUNNERS = /^(node|python[\d.]*|pnpm|npm|npx|uv|uvx|pip[\d.]*|pipx|cargo|git|brew|conda|sh|bash|zsh|env|test|cd|command|grep|which|pkg-config)$/;

async function runPresenceCheck(check: PresenceCheck): Promise<ProbeResult> {
  const found = check.executable.startsWith("/") ? (existsSync(check.executable) ? check.executable : null) : await findOnPath(check.executable);
  if (!found) return { tool_id: check.tool_id, status: "missing", executable: null, version: null };
  return { tool_id: check.tool_id, status: "installed", executable: found, version: null, detail: "found, not run: version not checked" };
}

async function runProbe(probe: Probe): Promise<ProbeResult> {
  const executable = await resolveExecutable(probe);
  if (!executable) return { tool_id: probe.tool_id, status: "missing", executable: null, version: null };
  try {
    const { stdout, stderr } = await execFileAsync(executable, probe.args, { timeout: 15_000 });
    return parseProbeOutput(probe, executable, `${stdout}\n${stderr}`);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    return { tool_id: probe.tool_id, status: "error", executable, version: null, detail: message.split("\n")[0] };
  }
}

async function resolveExecutable(probe: Probe): Promise<string | null> {
  const found = await findOnPath(probe.command);
  if (found) return found;
  return probe.fallbackPath && existsSync(probe.fallbackPath) ? probe.fallbackPath : null;
}

async function findOnPath(command: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync("which", [command]);
    return stdout.trim() || null;
  } catch {
    return null;
  }
}
