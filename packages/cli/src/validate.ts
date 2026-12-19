import { Ajv2020, type ValidateFunction } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { writeCatalogIndex } from "./catalog.js";
import { listFilesNamed, listJsonFiles, readJsonFile } from "./repository.js";
import { WORKSPACE_MARKER } from "./roots.js";
import type { ExampleManifest, ToolSummary } from "./tools.js";
import { versionScope } from "./evidence.js";
import { TYPOGRAPHY_RULES_PATH, typographyRuleDiagnostics } from "./typography-rules.js";
import { findPillarRule, loadPillarRules, loadPillars, readKnowledgeBaseSection, referencesIndexDiagnostics, type Pillar, type PillarRule } from "./references.js";
import { listTechniqueFiles, routeReference, routeTools, TECHNIQUE_VOCABULARY_PATH, TECHNIQUES_INDEX_PATH, techniquesIndexDiagnostics, type Technique, type TechniqueVocabulary } from "./techniques.js";
import { listRetainedRenderIds, REVIEW_PATHS, reviewDiagnostics, sha256Hex, type Approval, type Finding, type RenderManifest, type VideoReview } from "./review.js";
import { listVideoDirectories } from "./video.js";
import { loadBudgets, storageReport } from "./storage.js";
import { REVIEW_SUMMARY_FILE, reviewSummaryDiagnostics } from "./review-summary.js";
import { BEAT_SHEET_FILE, beatSheetDiagnostics, type BeatSheet } from "./plan-check.js";
import { INSPIRATION_PATHS, inspirationCitationDiagnostics, inspirationDiagnostics, type InspirationItem, type LoadedInspirationItem } from "./inspiration-record.js";
import { listStudioSessionDirectories, readStudioSession } from "./studio-session.js";
import type { SessionIssue } from "@vcr/studio-session";
import { parseVideoBrief, SERIES_BRIEF_FILE, seriesBriefDiagnostics, VIDEO_BRIEF_FILE, videoBriefDiagnostics, type SeriesBrief, type VideoBriefFrontMatter } from "./brief.js";

// === TYPES ===

export type DiagnosticSeverity = "error" | "warning";

export interface Diagnostic {
  severity: DiagnosticSeverity;
  file: string;
  path: string;
  message: string;
  suggestion?: string | undefined;
  /** Machine-parseable code, set by contracts that define one (studio sessions). */
  code?: string | undefined;
  retryable?: boolean | undefined;
}

export interface ValidationReport {
  filesChecked: number;
  diagnostics: Diagnostic[];
}

interface Vocabulary {
  capabilities: string[];
}

interface CategoryList {
  categories: Array<{ id: string; name: string }>;
}

const CATEGORIES_PATH = "catalog/categories.json";

// === BUDGETS ===

/** Byte budgets for the tiers an agent reads whole. */
export const BUDGET_BYTES = { indexMarkdown: 16 * 1024, skill: 12 * 1024 } as const;

/** Evidence dated on or after this day must record an exact version and a scope; older entries are historical and only warn. */
export const EXACT_EVIDENCE_FROM = "2026-11-05";
/** Tiers that must carry a tier 1 card. Every core and catalogued record carries a card since the assessment pass. */
const CARD_REQUIRED_TIERS = new Set(["core", "catalogued"]);
const CARD_MISSING_SEVERITY: DiagnosticSeverity = "error";

// === PUBLIC API ===

/** Validates every catalogue, example, project, reference and environment document, plus cross-references and budgets. Dev mode only. */
export function validateRepository(repositoryRoot: string): ValidationReport {
  const { check, checkDocument, diagnostics, report } = createChecker(loadSchemas(repositoryRoot), repositoryRoot);

  const vocabulary = readJsonFile<Vocabulary>(join(repositoryRoot, "catalog/capabilities/vocabulary.json"));
  const knownCapabilities = new Set(vocabulary.ok ? vocabulary.value.capabilities : []);
  if (!vocabulary.ok) diagnostics.push({ severity: "error", file: "catalog/capabilities/vocabulary.json", path: "", message: vocabulary.error.message });

  const categoryList = readJsonFile<CategoryList>(join(repositoryRoot, CATEGORIES_PATH));
  const knownCategories = categoryList.ok ? categoryList.value.categories.map(({ id, name }) => `${id}. ${name}`) : [];
  if (!categoryList.ok) diagnostics.push({ severity: "error", file: CATEGORIES_PATH, path: "", message: categoryList.error.message });

  const tools = new Map<string, { record: ToolSummary; file: string }>();
  let validToolRecords = true;
  for (const recordPath of listJsonFiles(join(repositoryRoot, "catalog/tools"))) {
    const record = check(recordPath, "toolRecord") as ToolSummary | undefined;
    if (record?.id) tools.set(record.id, { record, file: relative(repositoryRoot, recordPath) });
    else validToolRecords = false;
  }

  const examples = new Map<string, { manifest: ExampleManifest; file: string }>();
  for (const manifestPath of listFilesNamed(join(repositoryRoot, "examples"), "example.json")) {
    const manifest = check(manifestPath, "example") as ExampleManifest | undefined;
    if (manifest?.id) examples.set(manifest.id, { manifest: { ...manifest, directory: relative(repositoryRoot, join(manifestPath, "..")) }, file: relative(repositoryRoot, manifestPath) });
  }

  for (const { record, file } of tools.values()) {
    diagnostics.push(...capabilityDiagnostics(record, knownCapabilities, file));
    diagnostics.push(...categoryDiagnostics(record, knownCategories, file));
    diagnostics.push(...toolReferenceDiagnostics(record, file, tools, examples, repositoryRoot));
    diagnostics.push(...cardDiagnostics(record, file));
  }
  for (const { manifest, file } of examples.values()) diagnostics.push(...exampleDiagnostics(manifest, file, tools, repositoryRoot));
  diagnostics.push(...checkTechniques(check, repositoryRoot, knownCapabilities, tools, examples));

  check(join(repositoryRoot, "catalog/tools.json"), "tool");
  if (validToolRecords) diagnostics.push(...indexFreshnessDiagnostics(repositoryRoot));
  diagnostics.push(...budgetDiagnostics(repositoryRoot, "catalog/INDEX.md", BUDGET_BYTES.indexMarkdown));
  diagnostics.push(...budgetDiagnostics(repositoryRoot, "catalog/CANDIDATES.md", BUDGET_BYTES.indexMarkdown));
  diagnostics.push(...budgetDiagnostics(repositoryRoot, "catalog/LEADS.md", BUDGET_BYTES.indexMarkdown));
  diagnostics.push(...techniquesIndexDiagnostics(repositoryRoot), ...budgetDiagnostics(repositoryRoot, TECHNIQUES_INDEX_PATH, BUDGET_BYTES.indexMarkdown));

  const typographyRulesPath = join(repositoryRoot, TYPOGRAPHY_RULES_PATH);
  if (existsSync(typographyRulesPath) && check(typographyRulesPath, "typographyRules")) diagnostics.push(...typographyRuleDiagnostics(repositoryRoot));
  diagnostics.push(...referencesIndexDiagnostics(repositoryRoot));

  diagnostics.push(...checkWorkspaceDocuments(check, checkDocument, repositoryRoot));
  for (const environmentPath of listJsonFiles(join(repositoryRoot, "environment"))) check(environmentPath, "environment");

  return report();
}

/** Validates a workspace outside the harness: its marker, projects and references, against the harness schemas. */
export function validateWorkspace(harnessRoot: string, workspaceRoot: string): ValidationReport {
  const { check, checkDocument, diagnostics, report } = createChecker(loadSchemas(harnessRoot), workspaceRoot);
  diagnostics.push(...checkWorkspaceDocuments(check, checkDocument, workspaceRoot));
  return report();
}

/** Schema-checks one beat sheet, for commands that act on it without validating the whole workspace. */
export function beatSheetSchemaDiagnostics(harnessRoot: string, document: unknown, file: string): Diagnostic[] {
  return schemaDiagnostics(loadSchemas(harnessRoot).beatSheet, document, file).filter((diagnostic) => diagnostic.severity === "error");
}

/** Checks one studio session folder (schemas and cross-file rules) for the studio commands; every problem carries a code. */
export function validateStudioSession(harnessRoot: string, sessionDirectory: string): SessionIssue[] {
  const { check, diagnostics } = createChecker(loadSchemas(harnessRoot), sessionDirectory);
  const sessionDiagnostics = studioSessionDiagnostics(check, sessionDirectory, sessionDirectory);
  return [...diagnostics, ...sessionDiagnostics]
    .filter((diagnostic) => diagnostic.severity === "error")
    .map((diagnostic) => ({ code: (diagnostic.code ?? "STUDIO_SCHEMA_INVALID") as SessionIssue["code"], message: diagnostic.message, retryable: false, file: diagnostic.file, path: diagnostic.path, ...(diagnostic.suggestion ? { suggestion: diagnostic.suggestion } : {}) }));
}

export function hasErrors(report: ValidationReport): boolean {
  return report.diagnostics.some((diagnostic) => diagnostic.severity === "error");
}

// === PRIVATE HELPERS ===

type Schemas = ReturnType<typeof loadSchemas>;
type Check = (filePath: string, schemaName: keyof Schemas) => unknown;
type CheckDocument = (document: unknown, displayPath: string, schemaName: keyof Schemas) => unknown;

/** Parses and schema-checks one file at a time, collecting diagnostics relative to `displayRoot`. Returns the document when valid. */
function createChecker(schemas: Schemas, displayRoot: string) {
  const diagnostics: Diagnostic[] = [];
  let filesChecked = 0;
  const check: Check = (filePath, schemaName) => {
    filesChecked += 1;
    const parsed = readJsonFile(filePath);
    const displayPath = relative(displayRoot, filePath);
    const code = schemaName.startsWith("studio") ? { code: "STUDIO_SCHEMA_INVALID", retryable: false } : {};
    if (!parsed.ok) {
      diagnostics.push({ severity: "error", file: displayPath, path: "", message: parsed.error.message, ...code });
      return undefined;
    }
    const issues = schemaDiagnostics(schemas[schemaName], parsed.value, displayPath).map((issue) => ({ ...issue, ...code }));
    diagnostics.push(...issues);
    if (issues.some((issue) => issue.severity === "error")) return undefined;
    return parsed.value;
  };
  /** For documents that are not JSON files, such as brief.md front matter. */
  const checkDocument: CheckDocument = (document, displayPath, schemaName) => {
    filesChecked += 1;
    const issues = schemaDiagnostics(schemas[schemaName], document, displayPath);
    diagnostics.push(...issues);
    return issues.some((issue) => issue.severity === "error") ? undefined : document;
  };
  return { check, checkDocument, diagnostics, report: (): ValidationReport => ({ filesChecked, diagnostics }) };
}

/** Schema-checks the workspace's own documents and returns the cross-file review diagnostics. */
function checkWorkspaceDocuments(check: Check, checkDocument: CheckDocument, workspaceRoot: string): Diagnostic[] {
  const markerPath = join(workspaceRoot, WORKSPACE_MARKER);
  if (existsSync(markerPath)) check(markerPath, "workspace");
  for (const projectPath of listFilesNamed(join(workspaceRoot, "projects"), "project.json")) check(projectPath, "project");
  for (const referencePath of listJsonFiles(join(workspaceRoot, "references"))) check(referencePath, "reference");
  const diagnostics: Diagnostic[] = [];
  const inspiration: LoadedInspirationItem[] = [];
  for (const itemPath of listJsonFiles(join(workspaceRoot, INSPIRATION_PATHS.items))) {
    const item = check(itemPath, "inspiration") as InspirationItem | undefined;
    if (item) inspiration.push({ item, file: relative(workspaceRoot, itemPath) });
  }
  diagnostics.push(...inspirationDiagnostics(inspiration, workspaceRoot));
  const inspirationIds = new Set(inspiration.map(({ item }) => item.id));
  const seriesBriefs = new Map<string, SeriesBrief | undefined>();
  const seriesBriefFor = (project: string): SeriesBrief | undefined => {
    if (seriesBriefs.has(project)) return seriesBriefs.get(project);
    const projectDirectory = join(workspaceRoot, "projects", project);
    const path = join(projectDirectory, SERIES_BRIEF_FILE);
    const brief = existsSync(path) ? (check(path, "seriesBrief") as SeriesBrief | undefined) : undefined;
    if (brief) {
      diagnostics.push(...seriesBriefDiagnostics(brief, projectDirectory, relative(workspaceRoot, path)));
      diagnostics.push(...inspirationCitationDiagnostics((brief.inspiration ?? []).map((cited) => cited.id), inspirationIds, relative(workspaceRoot, path), "/inspiration"));
    }
    seriesBriefs.set(project, brief);
    return brief;
  };
  for (const projectPath of listFilesNamed(join(workspaceRoot, "projects"), "project.json")) seriesBriefFor(basename(dirname(projectPath)));
  for (const sessionDirectory of listStudioSessionDirectories(workspaceRoot)) diagnostics.push(...studioSessionDiagnostics(check, sessionDirectory, workspaceRoot));
  const budgetReport = storageReport({ workspace: workspaceRoot, machine: workspaceRoot }, loadBudgets(workspaceRoot));
  diagnostics.push(...budgetReport.warnings.map((warning) => ({ severity: "warning" as const, file: WORKSPACE_MARKER, path: "/storage", message: warning, suggestion: "Budgets warn and never delete; adjust storage in vcr.json if the budget is wrong." })));
  for (const { videoId, directory } of listVideoDirectories(workspaceRoot)) {
    const seriesBrief = seriesBriefFor(videoId.split("/")[0]!);
    const briefPath = join(directory, VIDEO_BRIEF_FILE);
    const videoBrief = existsSync(briefPath) ? checkVideoBrief(checkDocument, briefPath, videoId, seriesBrief, relative(workspaceRoot, briefPath)) : undefined;
    if (videoBrief) diagnostics.push(...videoBrief.diagnostics, ...inspirationCitationDiagnostics(videoBrief.frontMatter?.inspiration ?? [], inspirationIds, relative(workspaceRoot, briefPath), "/inspiration"));
    const look = videoBrief?.frontMatter?.look;
    if (look && !existsSync(join(workspaceRoot, look.path))) diagnostics.push({ severity: "error", file: relative(workspaceRoot, briefPath), path: "/look/path", message: `the picked look ${look.path} does not exist`, suggestion: `Restore the studio session, or pick again with \`vcr studio pick --session <s> --round <n> --variant <id> --video ${videoId}\`.` });
    const beatsPath = join(directory, BEAT_SHEET_FILE);
    const beats = existsSync(beatsPath) ? (check(beatsPath, "beatSheet") as BeatSheet | undefined) : undefined;
    if (beats) diagnostics.push(...beatSheetDiagnostics(beats, videoId, videoBrief?.frontMatter?.deliverables.map(deliverableFps), relative(workspaceRoot, beatsPath)));
    const review = checkVideoReview(check, directory, workspaceRoot);
    diagnostics.push(...reviewDiagnostics(review), ...reviewSummaryDiagnostics(directory, videoId, review, relative(workspaceRoot, join(directory, REVIEW_PATHS.directory, REVIEW_SUMMARY_FILE))));
  }
  return diagnostics;
}

/** Schema-checks a studio session's files and returns its cross-file diagnostics, each with a code. */
function studioSessionDiagnostics(check: Check, sessionDirectory: string, displayRoot: string): Diagnostic[] {
  const { issues } = readStudioSession(sessionDirectory, basename(sessionDirectory), check);
  return issues.map((issue) => ({ severity: "error" as const, file: relative(displayRoot, join(sessionDirectory, issue.file)), path: issue.path, message: issue.message, suggestion: issue.suggestion, code: issue.code, retryable: issue.retryable }));
}

function checkVideoBrief(checkDocument: CheckDocument, briefPath: string, videoId: string, seriesBrief: SeriesBrief | undefined, file: string): { diagnostics: Diagnostic[]; frontMatter?: VideoBriefFrontMatter } {
  const parsed = parseVideoBrief(readFileSync(briefPath, "utf8"));
  if (!parsed.ok) return { diagnostics: [{ severity: "error", file, path: "", message: parsed.error.message }] };
  const frontMatter = checkDocument(parsed.value.frontMatter, file, "videoBrief") as VideoBriefFrontMatter | undefined;
  return frontMatter ? { diagnostics: videoBriefDiagnostics(videoId, frontMatter, parsed.value.body, seriesBrief, file), frontMatter } : { diagnostics: [] };
}

/** `1080x1920@30` → 30 */
function deliverableFps(deliverable: string): number {
  return Number(deliverable.split("@")[1]);
}

function checkVideoReview(check: Check, videoDirectory: string, workspaceRoot: string): VideoReview {
  const review: VideoReview = { manifests: [], findings: [], approvals: [] };
  for (const renderId of listRetainedRenderIds(videoDirectory)) {
    const manifestPath = join(videoDirectory, REVIEW_PATHS.renders, renderId, REVIEW_PATHS.manifestFile);
    const manifest = check(manifestPath, "renderManifest") as RenderManifest | undefined;
    if (manifest) review.manifests.push({ manifest, sha256: sha256Hex(readFileSync(manifestPath)), file: relative(workspaceRoot, manifestPath) });
  }
  for (const findingPath of listJsonFiles(join(videoDirectory, REVIEW_PATHS.findings))) {
    const finding = check(findingPath, "finding") as Finding | undefined;
    if (finding) review.findings.push({ finding, file: relative(workspaceRoot, findingPath) });
  }
  for (const approvalPath of listJsonFiles(join(videoDirectory, REVIEW_PATHS.approvals))) {
    const approval = check(approvalPath, "approval") as Approval | undefined;
    if (approval) review.approvals.push({ approval, file: relative(workspaceRoot, approvalPath) });
  }
  return review;
}

function loadSchemas(repositoryRoot: string) {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats.default(ajv);
  const load = (name: string): object => {
    const schema = readJsonFile(join(repositoryRoot, `catalog/schemas/${name}.schema.json`));
    if (!schema.ok) throw new Error(schema.error.message);
    return schema.value as object;
  };
  const toolRecordSchema = load("tool-record");
  ajv.addSchema(toolRecordSchema);
  return {
    toolRecord: ajv.compile(toolRecordSchema),
    technique: ajv.compile(load("technique")),
    tool: ajv.compile(load("tool")),
    example: ajv.compile(load("example")),
    project: ajv.compile(load("project")),
    reference: ajv.compile(load("reference")),
    environment: ajv.compile(load("environment")),
    workspace: ajv.compile(load("workspace")),
    typographyRules: ajv.compile(load("typography-rules")),
    renderManifest: ajv.compile(load("render-manifest")),
    finding: ajv.compile(load("finding")),
    approval: ajv.compile(load("approval")),
    seriesBrief: ajv.compile(load("series-brief")),
    videoBrief: ajv.compile(load("video-brief")),
    beatSheet: ajv.compile(load("beat-sheet")),
    inspiration: ajv.compile(load("inspiration")),
    studioBrief: ajv.compile(load("studio-brief")),
    studioReferences: ajv.compile(load("studio-references")),
    studioRound: ajv.compile(load("studio-round")),
    studioVariant: ajv.compile(load("studio-variant")),
    studioJudgments: ajv.compile(load("studio-judgments")),
  };
}

/** The committed index files must match what `vcr catalog build` produces from the per-tool files. */
function indexFreshnessDiagnostics(repositoryRoot: string): Diagnostic[] {
  const outcome = writeCatalogIndex(repositoryRoot, true);
  if (!outcome.ok) return [{ severity: "error", file: "catalog/tools", path: "", message: outcome.error.message }];
  return outcome.value.staleFiles.map((file) => ({ severity: "error" as const, file, path: "", message: "index is stale", suggestion: "Run `pnpm vcr catalog build` and commit the result." }));
}

function budgetDiagnostics(repositoryRoot: string, relativePath: string, maxBytes: number): Diagnostic[] {
  const absolutePath = join(repositoryRoot, relativePath);
  if (!existsSync(absolutePath)) return [];
  const size = statSync(absolutePath).size;
  if (size <= maxBytes) return [];
  return [{ severity: "error", file: relativePath, path: "", message: `${size} bytes exceeds the ${maxBytes} byte budget for a tier read whole`, suggestion: "Shorten one-liners, or move detail to the next tier down." }];
}

function schemaDiagnostics(validator: ValidateFunction, document: unknown, file: string): Diagnostic[] {
  if (validator(document)) return unknownFieldDiagnostics(validator.schema, document, file);
  return (validator.errors ?? []).map((error) => ({
    severity: "error" as const,
    file,
    path: error.instancePath || "/",
    message: error.message ?? "schema violation",
    suggestion: suggestionFor(error.keyword, error.params, error.instancePath),
  }));
}

function suggestionFor(keyword: string, params: Record<string, unknown>, instancePath: string): string | undefined {
  if (keyword === "required" && /^\/beats\/\d+$/.test(instancePath)) return "STORY-BEAT-FIELDS: a beat needs id, purpose, must_show, on_screen_text, vo, duration_s, transition_in and transition_out (null text or VO is explicit), or a builder invents the missing piece.";
  if (keyword === "enum") return `Allowed: ${JSON.stringify(params["allowedValues"])}`;
  if (keyword === "maxLength") return `Budget is ${String(params["limit"])} characters; move detail to the next tier down.`;
  if (keyword === "maxItems") return `At most ${String(params["limit"])} items; keep the strongest.`;
  return undefined;
}

/** PRD §8: unknown fields produce diagnostics rather than silently disappearing. */
function unknownFieldDiagnostics(schema: unknown, document: unknown, file: string): Diagnostic[] {
  const properties = (schema as { properties?: Record<string, unknown> }).properties;
  if (!properties || typeof document !== "object" || document === null) return [];
  return Object.keys(document)
    .filter((key) => !(key in properties))
    .map((key) => ({ severity: "warning" as const, file, path: `/${key}`, message: `unknown field "${key}"`, suggestion: "Add it to the schema or remove it." }));
}

function capabilityDiagnostics(record: ToolSummary, knownCapabilities: Set<string>, file: string): Diagnostic[] {
  return (record.capabilities ?? [])
    .filter((capability) => !knownCapabilities.has(capability))
    .map((capability) => ({
      severity: "error" as const,
      file,
      path: "/capabilities",
      message: `capability "${capability}" is not in catalog/capabilities/vocabulary.json`,
      suggestion: "Use an existing capability or add it to the vocabulary in the same change.",
    }));
}

function categoryDiagnostics(record: ToolSummary, knownCategories: string[], file: string): Diagnostic[] {
  if (knownCategories.includes(record.category)) return [];
  return [{
    severity: "error",
    file,
    path: "/category",
    message: `category "${record.category}" is not in ${CATEGORIES_PATH}`,
    suggestion: `Use one of: ${knownCategories.map((category) => `"${category}"`).join(", ")}. Propose a new category for a human to decide rather than inventing one.`,
  }];
}

/**
 * Scope match at tool level (G0 reopen condition 1, until operations exist): the run must belong to the
 * cited example, and a fixture that keeps no expected/ outputs can only back a fixture-reported claim.
 * Entries before EXACT_EVIDENCE_FROM are history, so they warn instead of failing.
 */
function scopeMatchDiagnostics(evidence: { command?: string; scope?: string }, exampleId: string, path: string, file: string, isNew: boolean, repositoryRoot: string): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const exampleDirectory = `examples/${exampleId}/`;
  if (evidence.command && !evidence.command.startsWith(exampleDirectory)) {
    diagnostics.push({ severity: "error", file, path: `${path}/command`, message: `command "${evidence.command}" does not run the cited example ${exampleDirectory}`, suggestion: "Cite the example whose run produced this result, or record the command under it." });
  }
  const hasRetainedOutputs = existsSync(join(repositoryRoot, exampleDirectory, "expected"));
  if (!hasRetainedOutputs && !/fixture-reported/i.test(evidence.scope ?? "")) {
    diagnostics.push({ severity: isNew ? "error" : "warning", file, path: `${path}/scope`, message: `${exampleDirectory} keeps no expected/ outputs, but the scope does not say the claim is fixture-reported`, suggestion: "Say \"Fixture-reported\" in the scope, or retain the outputs under expected/ and diff them in run.sh." });
  }
  return diagnostics;
}

/** Every pointer from a record to a neighbour, a skill, an example or a skill section must resolve. */
function toolReferenceDiagnostics(record: ToolSummary, file: string, tools: Map<string, unknown>, examples: Map<string, { manifest: ExampleManifest }>, repositoryRoot: string): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const error = (path: string, message: string, suggestion: string) => diagnostics.push({ severity: "error", file, path, message, suggestion });

  for (const neighbour of record.pairs_with ?? []) {
    if (!tools.has(neighbour)) error("/pairs_with", `"${neighbour}" is not a catalogued tool id`, "Use an id from catalog/tools/ or drop it.");
  }
  for (const exampleId of record.examples ?? []) {
    const example = examples.get(exampleId);
    if (!example) error("/examples", `example "${exampleId}" has no examples/<dir>/example.json`, "Add the manifest or remove the reference.");
    else if (!example.manifest.tools.includes(record.id)) error("/examples", `example "${exampleId}" does not list ${record.id} in its tools`, "Add the tool to the example manifest so the link is two-way.");
  }
  const evidenceEntries = record.validation.evidence ?? [];
  for (const [index, evidence] of evidenceEntries.entries()) {
    const scope = versionScope(evidence.version);
    const isNew = typeof evidence.date === "string" && evidence.date >= EXACT_EVIDENCE_FROM;
    if (isNew && (scope === "inexact" || scope === "unknown")) {
      error(`/validation/evidence/${index}/version`, `evidence from ${EXACT_EVIDENCE_FROM} on must record the exact version that ran, not "${evidence.version ?? ""}"`, "Record the version the run reported, e.g. 8.0.1 or Chromium 156.0.8078.4; use n/a only for platform features.");
    }
    // Only the latest entry is what cards show; appending an exact entry clears the warning without editing history.
    if (!isNew && index === evidenceEntries.length - 1 && (scope === "inexact" || scope === "unknown")) {
      diagnostics.push({ severity: "warning", file, path: `/validation/evidence/${index}/version`, message: scope === "inexact" ? `evidence version "${evidence.version ?? ""}" is a range, not the version that ran` : `evidence version "${evidence.version ?? ""}" does not identify what ran`, suggestion: "Leave this entry as is; when re-validating, append a new evidence entry with the exact version and a scope (see catalog/FIXTURE-EVIDENCE-TEMPLATE.md)." });
    }
    // The schema already requires date and version; scope is checked here so old entries get the backfill hint.
    if (!(typeof evidence.scope === "string" && evidence.scope.trim())) {
      error(`/validation/evidence/${index}/scope`, "every evidence entry must set scope", "Say in one line what the run proves and what it does not; for an old entry, start it `Backfilled <YYYY-MM-DD>:` (catalog/FIXTURE-EVIDENCE-TEMPLATE.md).");
    }
    if (!evidence.example) continue;
    // Existing evidence records use repository-relative paths; cards use bare example ids.
    const exampleId = evidence.example.replace(/^examples\//, "");
    const example = examples.get(exampleId);
    if (!example) error(`/validation/evidence/${index}/example`, `evidence example "${evidence.example}" does not exist`, "Point at an existing example id or examples/<id> path.");
    else if (!example.manifest.tools.includes(record.id)) error(`/validation/evidence/${index}/example`, `evidence example "${evidence.example}" does not list ${record.id}`, "Use an example that demonstrates this tool.");
    else diagnostics.push(...scopeMatchDiagnostics(evidence, exampleId, `/validation/evidence/${index}`, file, isNew, repositoryRoot));
  }
  let skillText: string | null = null;
  if (record.skill) {
    const skillPath = join(repositoryRoot, record.skill);
    if (!existsSync(skillPath)) error("/skill", `${record.skill} does not exist`, "Write the SKILL.md or remove the reference.");
    else {
      skillText = readFileSync(skillPath, "utf8");
      diagnostics.push(...budgetDiagnostics(repositoryRoot, record.skill, BUDGET_BYTES.skill));
    }
  }
  if ((record.documentation_status === "skill-written" || record.documentation_status === "skill-verified") && !record.skill) {
    error("/skill", `documentation_status is ${String(record.documentation_status)} but no skill path is set`, "Set skill to skills/<id>/SKILL.md.");
  }
  for (const facet of record.facets ?? []) {
    if (record.tier !== "core") error("/facets", "facets are reserved for the core tier", "Remove facets or promote the tool.");
    if (facet.skill_section && skillText && !hasHeading(skillText, facet.skill_section)) error(`/facets/${facet.id}`, `no heading "${facet.skill_section}" in ${record.skill ?? "the skill"}`, "Match the heading text exactly or add the section.");
    if (facet.example && !examples.has(facet.example)) error(`/facets/${facet.id}`, `example "${facet.example}" does not exist`, "Point at an examples/<dir>/example.json id.");
  }
  return diagnostics;
}

function cardDiagnostics(record: ToolSummary, file: string): Diagnostic[] {
  if (!CARD_REQUIRED_TIERS.has(record.tier)) return [];
  const missing = (["summary", "use_when", "avoid_when"] as const).filter((field) => !record[field] || (Array.isArray(record[field]) && record[field].length === 0));
  if (missing.length === 0) return [];
  return [{ severity: CARD_MISSING_SEVERITY, file, path: "/", message: `${record.tier} record has no tier 1 card: missing ${missing.join(", ")}`, suggestion: "Add summary, use_when and avoid_when, or demote to candidate." }];
}

function exampleDiagnostics(manifest: ExampleManifest, file: string, tools: Map<string, { record: ToolSummary }>, repositoryRoot: string): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const error = (path: string, message: string, suggestion: string) => diagnostics.push({ severity: "error", file, path, message, suggestion });
  const expectedDirectory = `examples/${manifest.id}`;
  if (manifest.directory !== expectedDirectory) error("/id", `manifest lives in ${manifest.directory} but its id says ${expectedDirectory}`, "Rename the directory or the id.");
  const runScript = manifest.run.replace(/^\.\//, "").split(" ")[0] ?? "";
  if (!existsSync(join(repositoryRoot, manifest.directory, runScript))) error("/run", `${runScript} not found in ${manifest.directory}`, "Point run at the reproduction script.");
  for (const toolId of manifest.tools) {
    const tool = tools.get(toolId);
    if (!tool) error("/tools", `"${toolId}" is not a catalogued tool id`, "Use an id from catalog/tools/.");
    else if (!(tool.record.examples ?? []).includes(manifest.id)) error("/tools", `${toolId} does not list this example in its examples`, `Add "${manifest.id}" to catalog/tools/${toolId}.json examples.`);
  }
  if (manifest.report && !existsSync(join(repositoryRoot, manifest.report))) error("/report", `${manifest.report} does not exist`, "Fix the path or remove it.");
  return diagnostics;
}

// === TECHNIQUES (ADR 0010) ===

interface TechniqueContext {
  repositoryRoot: string;
  vocabulary: TechniqueVocabulary;
  pillars: Pillar[];
  rules: PillarRule[];
  knownCapabilities: Set<string>;
  tools: Map<string, { record: ToolSummary }>;
  retiredToolIds: Set<string>;
  examples: Map<string, { manifest: ExampleManifest }>;
  techniqueIds: Set<string>;
}

/** Schema-checks every technique record, then resolves each link it holds and each route an example claims. */
function checkTechniques(check: Check, repositoryRoot: string, knownCapabilities: Set<string>, tools: Map<string, { record: ToolSummary }>, examples: Map<string, { manifest: ExampleManifest; file: string }>): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const techniques = new Map<string, { record: Technique; file: string }>();
  for (const recordPath of listTechniqueFiles(repositoryRoot)) {
    const record = check(recordPath, "technique") as Technique | undefined;
    if (!record) continue;
    const file = relative(repositoryRoot, recordPath);
    if (basename(recordPath) !== `${record.id}.json`) diagnostics.push({ severity: "error", file, path: "/id", message: `file must be named ${record.id}.json to match its id`, suggestion: "Rename the file or the id." });
    techniques.set(record.id, { record, file });
  }
  for (const { manifest, file } of examples.values()) {
    for (const reference of manifest.techniques ?? []) {
      const [techniqueId, routeId] = reference.split("/");
      const route = techniques.get(techniqueId ?? "")?.record.routes.find((candidate) => candidate.id === routeId);
      if (!route) diagnostics.push({ severity: "error", file, path: "/techniques", message: `"${reference}" is not a route of a technique in catalog/techniques/`, suggestion: "Use <technique>/<route> from an existing record, or remove it." });
      else if (route.example !== manifest.id) diagnostics.push({ severity: "error", file, path: "/techniques", message: `route ${reference} does not cite this example`, suggestion: `Set "example": "${manifest.id}" on the route in catalog/techniques/${techniqueId}.json so the link is two-way, or remove the claim here.` });
    }
  }
  if (techniques.size === 0) return diagnostics;

  const vocabulary = readJsonFile<TechniqueVocabulary>(join(repositoryRoot, TECHNIQUE_VOCABULARY_PATH));
  if (!vocabulary.ok) diagnostics.push({ severity: "error", file: TECHNIQUE_VOCABULARY_PATH, path: "", message: vocabulary.error.message });
  const pillars = loadPillars(repositoryRoot);
  if (!pillars.ok) diagnostics.push({ severity: "error", file: "catalog/techniques", path: "", message: `craft pointers cannot be resolved: ${pillars.error.message}` });
  const context: TechniqueContext = {
    repositoryRoot,
    vocabulary: vocabulary.ok ? vocabulary.value : { purposes: [], mechanisms: [] },
    pillars: pillars.ok ? pillars.value : [],
    rules: pillars.ok ? loadPillarRules(repositoryRoot, pillars.value) : [],
    knownCapabilities,
    tools,
    retiredToolIds: new Set(listJsonFiles(join(repositoryRoot, "catalog/retired")).map((filePath) => basename(filePath, ".json"))),
    examples,
    techniqueIds: new Set(techniques.keys()),
  };
  for (const { record, file } of techniques.values()) diagnostics.push(...techniqueDiagnostics(record, file, context));
  return diagnostics;
}

/** Every link a technique record holds must resolve: vocabulary, pillar section and rules, capabilities, tools, facets, examples and related records. */
function techniqueDiagnostics(record: Technique, file: string, context: TechniqueContext): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const error = (path: string, message: string, suggestion: string) => diagnostics.push({ severity: "error", file, path, message, suggestion });

  for (const field of ["purposes", "mechanisms"] as const) {
    for (const term of record[field].filter((candidate) => !context.vocabulary[field].includes(candidate))) {
      error(`/${field}`, `"${term}" is not in ${TECHNIQUE_VOCABULARY_PATH} ${field}`, "Use an existing term or add it to the vocabulary in the same change.");
    }
  }

  for (const [index, pointer] of record.craft.entries()) {
    const path = `/craft/${index}`;
    const pillar = context.pillars.find((candidate) => candidate.slug === pointer.pillar);
    if (!pillar) {
      error(`${path}/pillar`, `"${pointer.pillar}" is not a pillar directory under references/`, `Use one of: ${context.pillars.map((candidate) => candidate.slug).join(", ")}.`);
      continue;
    }
    const section = readKnowledgeBaseSection(context.repositoryRoot, context.pillars, pillar.slug, pointer.section);
    if (!section.ok) error(`${path}/section`, section.error.message, `Check it with \`vcr refs section ${pillar.slug} ${pointer.section}\`.`);
    for (const ruleId of pointer.rules) {
      const rule = findPillarRule(context.rules, ruleId);
      if (!rule.ok) error(`${path}/rules`, `rule ${ruleId} does not exist`, "Cite an ID that `vcr rules info` resolves; a renamed rule must be migrated here in the same change.");
      else if (rule.value.pillar !== pillar.slug) error(`${path}/rules`, `rule ${ruleId} belongs to ${rule.value.pillar}, not ${pillar.slug}`, `Move it to a craft pointer whose pillar is ${rule.value.pillar}.`);
      else if (rule.value.replacements?.length) error(`${path}/rules`, `rule ${ruleId} is superseded`, `Cite ${rule.value.replacements.join(", ")} instead.`);
    }
  }

  for (const related of record.related ?? []) {
    if (related.id === record.id || !context.techniqueIds.has(related.id)) error("/related", `"${related.id}" is not another technique id`, "Use an id from catalog/techniques/ or drop it.");
  }

  const routeIds = record.routes.map((route) => route.id);
  for (const duplicate of new Set(routeIds.filter((id, index) => routeIds.indexOf(id) !== index))) error("/routes", `route id "${duplicate}" is used more than once`, "Route ids are unique within a technique.");

  for (const [routeIndex, route] of record.routes.entries()) {
    for (const [stepIndex, step] of route.steps.entries()) {
      const path = `/routes/${routeIndex}/steps/${stepIndex}`;
      if (!context.knownCapabilities.has(step.capability)) error(`${path}/capability`, `capability "${step.capability}" is not in catalog/capabilities/vocabulary.json`, "Use an existing capability.");
      for (const toolId of step.tools) {
        const tool = context.tools.get(toolId)?.record;
        if (!tool) {
          const isRetired = context.retiredToolIds.has(toolId);
          error(`${path}/tools`, isRetired ? `"${toolId}" is retired and cannot be routed to (ADR 0009)` : `"${toolId}" is not a catalogued tool id`, "Use an id from catalog/tools/.");
          continue;
        }
        if (!tool.capabilities.includes(step.capability)) error(`${path}/tools`, `${toolId} does not list the capability "${step.capability}"`, `Use a capability the tool record carries (${tool.capabilities.join(", ")}), split the step, or fix the tool record first.`);
        if (step.facet && !(tool.facets ?? []).some((facet) => facet.id === step.facet)) error(`${path}/facet`, `${toolId} has no facet "${step.facet}"`, "Use a facet id from the tool record or drop it.");
      }
    }
    if (!route.example) continue;
    const path = `/routes/${routeIndex}/example`;
    const example = context.examples.get(route.example)?.manifest;
    const reference = routeReference(record.id, route.id);
    if (!example) {
      error(path, `example "${route.example}" has no examples/<dir>/example.json`, "Point at an existing example id or remove it; a route without an example is `documented`, which is allowed.");
      continue;
    }
    if (!(example.techniques ?? []).includes(reference)) error(path, `example "${route.example}" does not list ${reference} in its techniques`, `Add "${reference}" to examples/${route.example}/example.json so the claim is made on the fixture's side too.`);
    const uncovered = routeTools(route).filter((toolId) => !example.tools.includes(toolId));
    if (uncovered.length > 0) error(path, `example "${route.example}" does not use ${uncovered.join(", ")}, so it does not exercise this route`, "Cite a fixture whose tools cover every tool in the route, or remove the example.");
  }
  return diagnostics;
}

function hasHeading(markdown: string, heading: string): boolean {
  return markdown.split("\n").some((line) => /^#{1,6}\s/.test(line) && line.replace(/^#{1,6}\s+/, "").trim() === heading.trim());
}
