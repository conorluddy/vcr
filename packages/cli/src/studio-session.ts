import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { checkSession, ROUND_DIRECTORY_PATTERN, SESSION_PATHS, type JudgmentsRecord, type LoadedRound, type LoadedSession, type ReferenceManifest, type RoundRecord, type SessionBrief, type SessionIssue, type VariantRecord } from "@vcr/studio-session";
import { listJsonFiles } from "./repository.js";
import { sha256Hex } from "./review.js";

// Reads studio/<session>/ folders from disk for `vcr validate` and the studio commands. Each JSON file goes
// through the caller's schema check; the cross-file rules live in @vcr/studio-session.

// === TYPES ===

/** Parses and schema-checks one JSON file, reporting its own diagnostics; returns the document when valid. */
export type CheckStudioFile = (filePath: string, schema: StudioSchemaName) => unknown;
export type StudioSchemaName = "studioBrief" | "studioReferences" | "studioRound" | "studioVariant" | "studioJudgments";

// === PUBLIC API ===

/** Session folders under <workspace>/studio, sorted by name. */
export function listStudioSessionDirectories(workspaceRoot: string): string[] {
  return listDirectories(join(workspaceRoot, SESSION_PATHS.root)).map((name) => join(workspaceRoot, SESSION_PATHS.root, name));
}

/** Loads one session and returns its cross-file issues, plus missing required files. Schema problems go through `check`. */
export function readStudioSession(sessionDirectory: string, sessionId: string, check: CheckStudioFile): { session: LoadedSession; issues: SessionIssue[] } {
  const issues: SessionIssue[] = [];
  const briefPath = join(sessionDirectory, SESSION_PATHS.brief);
  if (!existsSync(briefPath)) issues.push(missing("STUDIO_BRIEF_MISSING", SESSION_PATHS.brief, "Every session needs brief.json; run `vcr studio --session <s> --input <brief>` to create it."));
  const manifestPath = join(sessionDirectory, SESSION_PATHS.referenceManifest);
  const roundDirectories = listDirectories(join(sessionDirectory, SESSION_PATHS.rounds));
  const strayDirectories = roundDirectories.filter((name) => !ROUND_DIRECTORY_PATTERN.test(name));
  for (const name of strayDirectories) issues.push(missing("STUDIO_ROUND_SEQUENCE", `${SESSION_PATHS.rounds}/${name}`, "Round folders are two digits: 01, 02 …; move or remove this folder."));
  const session: LoadedSession = {
    id: sessionId,
    brief: existsSync(briefPath) ? (check(briefPath, "studioBrief") as SessionBrief | undefined) : undefined,
    references: existsSync(manifestPath) ? (check(manifestPath, "studioReferences") as ReferenceManifest | undefined) : undefined,
    referenceFiles: hashFiles(join(sessionDirectory, SESSION_PATHS.references)),
    rounds: roundDirectories.filter((name) => ROUND_DIRECTORY_PATTERN.test(name)).map((name) => readRound(join(sessionDirectory, SESSION_PATHS.rounds, name), name, check, issues)),
  };
  return { session, issues: [...issues, ...checkSession(session)] };
}

// === PRIVATE HELPERS ===

function readRound(roundDirectory: string, name: string, check: CheckStudioFile, issues: SessionIssue[]): LoadedRound {
  const roundPath = join(roundDirectory, SESSION_PATHS.roundFile);
  if (!existsSync(roundPath)) issues.push(missing("STUDIO_ROUND_MISSING", `${SESSION_PATHS.rounds}/${name}/${SESSION_PATHS.roundFile}`, "Create rounds with `vcr studio round new`, which writes round.json."));
  const judgmentsPath = join(roundDirectory, SESSION_PATHS.judgmentsFile);
  return {
    directory: name,
    round: existsSync(roundPath) ? (check(roundPath, "studioRound") as RoundRecord | undefined) : undefined,
    variants: listJsonFiles(join(roundDirectory, SESSION_PATHS.variants)).map((variantPath) => ({
      fileId: variantPath.slice(variantPath.lastIndexOf("/") + 1, -".json".length),
      variant: check(variantPath, "studioVariant") as VariantRecord | undefined,
    })),
    judgments: existsSync(judgmentsPath) ? (check(judgmentsPath, "studioJudgments") as JudgmentsRecord | undefined) : undefined,
    files: new Set(listFilesRecursively(roundDirectory).map((path) => relative(roundDirectory, path))),
  };
}

function hashFiles(directory: string): Map<string, string> {
  const hashes = new Map<string, string>();
  for (const name of listFiles(directory)) hashes.set(name, sha256Hex(readFileSync(join(directory, name))));
  return hashes;
}

function listDirectories(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith(".")).map((entry) => entry.name).sort();
}

function listFiles(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory).filter((name) => !name.startsWith(".") && statSync(join(directory, name)).isFile()).sort();
}

function listFilesRecursively(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

function missing(code: SessionIssue["code"], file: string, suggestion: string): SessionIssue {
  return { code, message: `${file} is missing or misplaced.`, retryable: false, file, path: "", suggestion };
}
