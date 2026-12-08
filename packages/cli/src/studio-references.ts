import { copyFileSync, existsSync, mkdirSync, rmSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { SESSION_PATHS, SESSION_SCHEMA_VERSION, type ReferenceEntry, type ReferenceManifest, type ReferenceProvenance, type ReferenceRole } from "@vcr/studio-session";
import { findInspiration } from "./inspiration.js";
import { inspirationFilePath, sha256OfFile } from "./inspiration-record.js";
import { fail, ok, type Result } from "./result.types.js";
import type { CommandOutput } from "./review-commands.js";
import { readJson, sessionDirectoryFor, writeJson, type StudioCommandContext } from "./studio-rounds.js";
import { validateStudioSession } from "./validate.js";

// `vcr studio reference add`: copy one reference into studio/<session>/references/ and record it in
// references.json. The note is the person's own words only (ADR 0012); agent observations never go here.

// === TYPES ===

export interface ReferenceRequest {
  /** Exactly one of file or inspirationId. */
  file?: string;
  inspirationId?: string;
  role: ReferenceRole;
  note?: string;
}

// === PUBLIC API ===

export function parseReferenceRole(value: string | undefined): Result<ReferenceRole> {
  if (value === undefined) return ok("guide");
  return value === "fixed" || value === "guide" ? ok(value) : fail("INVALID_ARGUMENT", `--role must be "fixed" (appears unaltered in every variant) or "guide" (steers the look); got "${value}".`);
}

/** Idempotent: the same file content, or the same inspiration item, is recorded once. */
export function addStudioReference(context: StudioCommandContext, session: string, request: ReferenceRequest): Result<CommandOutput> {
  const directory = sessionDirectoryFor(context.workspaceRoot, session);
  if (!existsSync(join(directory, SESSION_PATHS.brief))) return fail("STUDIO_BRIEF_MISSING", `No session ${session} in this workspace. Run \`vcr studio --session ${session} --input <brief>\` first.`);
  if (Boolean(request.file) === Boolean(request.inspirationId)) return fail("INVALID_ARGUMENT", "Supply exactly one of --file <path> or --inspiration <item-id>.");
  const source = request.file ? sourceFromFile(request.file, request.note) : sourceFromInspiration(context.workspaceRoot, request.inspirationId!, request.note);
  if (!source.ok) return source;

  const manifestPath = join(directory, SESSION_PATHS.referenceManifest);
  const previousManifest = readJson<ReferenceManifest>(manifestPath);
  if (existsSync(manifestPath) && !previousManifest) return fail("STUDIO_REFERENCES_UNREADABLE", `${manifestPath} is not valid JSON; fix or remove it.`);
  const manifest: ReferenceManifest = previousManifest ?? { schema_version: SESSION_SCHEMA_VERSION, references: [] };
  const sha256 = sha256OfFile(source.value.path);
  const existing = manifest.references.find((entry) => sameReference(entry, source.value.provenance, sha256));
  if (existing) return ok(result(session, existing, false));
  if (manifest.references.some((entry) => sameProvenanceDifferentContent(entry, source.value.provenance))) {
    return fail("STUDIO_REFERENCE_CHANGED", `The source of this reference changed since it was added. Add it again under a new name, or remove the old entry from ${manifestPath}.`);
  }

  const id = uniqueId(source.value.idBase, manifest.references);
  const fileName = uniqueFileName(join(directory, SESSION_PATHS.references), source.value.fileName, id);
  const entry: ReferenceEntry = { id, file: fileName, role: request.role, sha256, provenance: source.value.provenance, note: source.value.note, added_at: context.now.toISOString() };
  const destination = join(directory, SESSION_PATHS.references, fileName);
  mkdirSync(join(directory, SESSION_PATHS.references), { recursive: true });
  copyFileSync(source.value.path, destination);
  writeJson(manifestPath, { ...manifest, references: [...manifest.references, entry] });
  const issues = validateStudioSession(context.harnessRoot, directory);
  if (issues.length > 0) {
    rmSync(destination, { force: true });
    if (previousManifest) writeJson(manifestPath, previousManifest);
    else rmSync(manifestPath, { force: true });
    const shown = issues.slice(0, 3).map((issue) => `${issue.file}${issue.path}: ${issue.message}`).join("; ");
    return fail("STUDIO_SCHEMA_INVALID", `The reference made the session invalid, so it was not added: ${shown}`);
  }
  return ok(result(session, entry, true));
}

/** Sets the person's words on a reference, verbatim. Idempotent: the same note again writes nothing. */
export function annotateStudioReference(context: StudioCommandContext, session: string, referenceId: string, note: string): Result<CommandOutput> {
  const directory = sessionDirectoryFor(context.workspaceRoot, session);
  if (!existsSync(join(directory, SESSION_PATHS.brief))) return fail("STUDIO_BRIEF_MISSING", `No session ${session} in this workspace. Run \`vcr studio --session ${session} --input <brief>\` first.`);
  const manifestPath = join(directory, SESSION_PATHS.referenceManifest);
  const manifest = readJson<ReferenceManifest>(manifestPath);
  if (!manifest) return fail("STUDIO_REFERENCES_UNREADABLE", `${manifestPath} is missing or not valid JSON; add a reference first with \`vcr studio reference add\`.`);
  const entry = manifest.references.find((candidate) => candidate.id === referenceId);
  if (!entry) return fail("STUDIO_REFERENCE_NOT_FOUND", `No reference "${referenceId}" in session ${session}. Known: ${manifest.references.map((candidate) => candidate.id).join(", ") || "none"}.`);
  const updated: ReferenceEntry = { ...entry, note };
  const isChanged = entry.note !== note;
  if (isChanged) writeJson(manifestPath, { ...manifest, references: manifest.references.map((candidate) => (candidate.id === referenceId ? updated : candidate)) });
  return ok({ json: { session, reference: updated, changed: isChanged }, text: `${isChanged ? "annotated" : "already says this"}: reference ${referenceId} in session ${session}` } as CommandOutput);
}

// === PRIVATE HELPERS ===

interface ReferenceSource {
  path: string;
  idBase: string;
  fileName: string;
  provenance: ReferenceProvenance;
  note: string | null;
}

function sourceFromFile(file: string, note: string | undefined): Result<ReferenceSource> {
  const path = resolve(file);
  if (!existsSync(path) || !statSync(path).isFile()) return fail("STUDIO_REFERENCE_SOURCE_MISSING", `No file at ${path}. Pass --file <path to an image>.`);
  const name = basename(path);
  return ok({ path, idBase: slug(basename(name, extname(name))), fileName: name, provenance: { kind: "file", source_path: path }, note: note ?? null });
}

function sourceFromInspiration(workspaceRoot: string, itemId: string, note: string | undefined): Result<ReferenceSource> {
  const found = findInspiration(workspaceRoot, itemId);
  if (!found.ok) return fail("STUDIO_INSPIRATION_NOT_FOUND", found.error.message);
  const item = found.value;
  if (item.kind !== "image") return fail("STUDIO_INSPIRATION_NOT_IMAGE", `Inspiration "${itemId}" is a ${item.kind}; the studio shows image references only.`);
  const path = inspirationFilePath(workspaceRoot, item);
  if (!path || !existsSync(path)) return fail("STUDIO_INSPIRATION_FILE_MISSING", `The file for inspiration "${itemId}" is absent (copied files are git-ignored). Add the original again with \`vcr inspiration add <file>\`.`);
  // The item's own note is the person's stated words; observations (judged) are deliberately not carried over.
  return ok({ path, idBase: item.id, fileName: item.file!.name, provenance: { kind: "inspiration", item_id: item.id }, note: note ?? item.note ?? null });
}

function sameReference(entry: ReferenceEntry, provenance: ReferenceProvenance, sha256: string): boolean {
  return entry.provenance.kind === provenance.kind && provenanceKey(entry.provenance) === provenanceKey(provenance) && entry.sha256 === sha256;
}

function sameProvenanceDifferentContent(entry: ReferenceEntry, provenance: ReferenceProvenance): boolean {
  return provenance.kind === "inspiration" && entry.provenance.kind === "inspiration" && provenanceKey(entry.provenance) === provenanceKey(provenance);
}

function provenanceKey(provenance: ReferenceProvenance): string {
  return provenance.kind === "file" ? provenance.source_path : provenance.item_id;
}

function uniqueId(base: string, entries: ReferenceEntry[]): string {
  const root = base || "reference";
  const taken = new Set(entries.map((entry) => entry.id));
  for (let suffix = 1; ; suffix += 1) {
    const candidate = suffix === 1 ? root : `${root}-${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}

function uniqueFileName(directory: string, preferred: string, id: string): string {
  const safe = preferred.replace(/^[./]+/, "") || `${id}.bin`;
  return existsSync(join(directory, safe)) ? `${id}${extname(safe)}` : safe;
}

function slug(value: string): string {
  return value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
}

function result(session: string, entry: ReferenceEntry, created: boolean): CommandOutput {
  return { json: { session, reference: entry, created }, text: `${created ? "added" : "already present"}: reference ${entry.id} (${entry.role}) in session ${session}` } as CommandOutput;
}
