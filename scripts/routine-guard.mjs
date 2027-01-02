#!/usr/bin/env node
// Checks a pull request's diff for what an unattended routine must never do (routines/SAFETY.md).
// CI runs the copy on `main` and reads the pull request only as git data, so a branch cannot edit its own check
// and nothing from the branch is executed.
//   node scripts/routine-guard.mjs --base <ref> --head <ref> --branch <head branch name>
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

// Routines name branches by date; `evidence/<topic>` and the like are a person's supervised work.
const ROUTINE_BRANCH = /^(discovery|triage|evidence|coverage)\/\d{4}-/
const TOOL_RECORD = /^catalog\/tools\/([a-z0-9-]+)\.json$/
const INBOX_DIGEST = /^prospects\/inbox\/\d{4}-\d{2}-\d{2}-discovery\.md$/
const SKILL_FILE = /^skills\/([a-z0-9-]+)\/[^/].*$/
const EXAMPLE_FILE = /^examples\/(?!_)([a-z0-9-]+)\/[^/].*$/
// `pnpm validate` fails unless these equal what their sources generate, and no routine may touch the generator.
const GENERATED = /^(catalog\/(tools\.json|INDEX\.md|CANDIDATES\.md|LEADS\.md)|README\.md|plugin\/catalog\/.+|plugin\/skills\/.+|plugin\/examples\/.+)$/
const README_BLOCK = /<!-- vcr:([a-z-]+):start -->[\s\S]*?<!-- vcr:\1:end -->/g

// Zero-width, bidirectional-control and Unicode tag characters: text a model reads and a reviewer cannot see.
const HIDDEN_CHARACTERS = /[\u200b\u2060-\u2064\u202a-\u202e\u2066-\u2069\ufeff\u{e0000}-\u{e007f}]/u
const PIPE_TO_INTERPRETER = /\b(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?((ba|z|da)?sh|python3?|node)\b|\b(ba|z)?sh\b[^\n]*<\(\s*(curl|wget)\b/
/** Files an agent reads as guidance; checked on every pull request, whatever its branch. */
const AGENT_FACING = /^(skills\/|agents\/|routines\/|references\/|catalog\/|prospects\/|AGENTS\.md$|CLAUDE\.md$|README\.md$|examples\/[^/]+\/README\.md$)/
const RUNNABLE_ADVICE = /^(skills\/|agents\/|catalog\/tools\/)/

const COMMON_HOSTS = new Set(['www.npmjs.com', 'npmjs.com', 'registry.npmjs.org', 'pypi.org', 'crates.io', 'docs.rs', 'pkg.go.dev', 'www.w3.org', 'developer.mozilla.org', 'ffmpeg.org', '127.0.0.1', 'localhost'])
const COVERAGE_RECORD_FIELDS = new Set(['skill', 'documentation_status', 'documentation_urls'])
const INSTALL_HOOKS = ['preinstall', 'install', 'postinstall', 'prepare']

/**
 * @typedef {{ path: string, status: string, mode: string, before: string | null, after: string | null, added: string[], removed: string[] }} Change
 * `before` and `after` are null when the file is absent on that side or binary.
 */

/** @param {string} branch @param {Change[]} changes @param {(path: string) => string | null} readHead @returns {string[]} problems */
export function checkPullRequest(branch, changes, readHead) {
  const routine = branch.match(ROUTINE_BRANCH)?.[1]
  const problems = changes.flatMap(checkAgentFacingText)
  const scopeCheck = { discovery: checkDiscovery, triage: checkTriage, evidence: checkEvidence, coverage: checkCoverage }[routine]
  if (!scopeCheck) return problems
  return [...problems, ...changes.flatMap(checkFileKind), ...changes.flatMap(checkReadme), ...scopeCheck(changes), ...changes.flatMap((change) => checkGuideLinks(change, changes, readHead))]
}

// === EVERY PULL REQUEST ===

function checkAgentFacingText({ path, added }) {
  if (!AGENT_FACING.test(path)) return []
  const problems = []
  if (added.some((line) => HIDDEN_CHARACTERS.test(line))) problems.push(`${path}: adds invisible or bidirectional-control characters; write them as an escape such as \\u200b`)
  if (RUNNABLE_ADVICE.test(path) && added.some((line) => PIPE_TO_INTERPRETER.test(line))) problems.push(`${path}: tells a reader to pipe a download into an interpreter`)
  return problems
}

// === ROUTINE BRANCHES ===

function checkFileKind({ path, mode }) {
  return mode === '120000' || mode === '160000' ? [`${path}: a routine may not add a symlink or submodule`] : []
}

function checkReadme({ path, before, after }) {
  if (path !== 'README.md') return []
  const prose = (text) => (text ?? '').replace(README_BLOCK, '')
  return prose(before) === prose(after) ? [] : ['README.md: only the generated blocks may change']
}

function checkDiscovery(changes) {
  const problems = changes.filter(({ path, status }) => !(INBOX_DIGEST.test(path) && status === 'A')).map(({ path }) => outside(path, 'discovery'))
  if (changes.length > 1) problems.push('discovery: adds more than one file')
  return problems
}

function checkTriage(changes) {
  return changes.flatMap((change) => {
    const { path, status, removed, added, after } = change
    if (GENERATED.test(path)) return []
    if (INBOX_DIGEST.test(path) && status === 'M') {
      const changesOnlyTriage = removed.every((line) => /^- \[ \] triage: /.test(line)) && added.every((line) => /^(- \[x\] triage: (assess|defer|retire)$|  \S)/.test(line))
      return changesOnlyTriage ? [] : [`${path}: triage may change only triage lines and the reason under each`]
    }
    if (TOOL_RECORD.test(path) && status === 'A') {
      const record = parse(after)
      const isUnproven = record?.tier === 'candidate' && record.validation?.status === 'not-validated' && !record.validation.evidence?.length && !record.skill && !record.examples?.length
      return isUnproven ? [] : [`${path}: a triaged record must be an unproven candidate, with no evidence, skill or examples`]
    }
    return [outside(path, 'triage')]
  })
}

function checkEvidence(changes) {
  return changes.flatMap((change) => {
    const { path, status, removed, added } = change
    if (GENERATED.test(path) || path === 'examples/README.md') return []
    if (TOOL_RECORD.test(path) && status === 'M') return checkTier(change)
    if (status !== 'D' && SKILL_FILE.test(path)) return []
    if (status !== 'D' && EXAMPLE_FILE.test(path)) return checkExampleInstalls(change)
    if (path === 'pnpm-lock.yaml') {
      const problems = removed.length > 0 ? [`${path}: evidence may only add entries, not change existing ones`] : []
      if (added.some((line) => /tarball:|git\+|git@|type: git/.test(line))) problems.push(`${path}: adds a dependency that does not come from the npm registry`)
      return problems
    }
    return [outside(path, 'evidence')]
  })
}

function checkCoverage(changes) {
  const sources = changes.filter(({ path }) => !GENERATED.test(path))
  const problems = sources.flatMap((change) => {
    if (SKILL_FILE.test(change.path) && change.status !== 'D') return []
    if (!TOOL_RECORD.test(change.path) || change.status !== 'M') return [outside(change.path, 'coverage')]
    const [before, after] = [parse(change.before) ?? {}, parse(change.after) ?? {}]
    return [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter((field) => !COVERAGE_RECORD_FIELDS.has(field) && JSON.stringify(before[field]) !== JSON.stringify(after[field]))
      .map((field) => `${change.path}: coverage may not change \`${field}\``)
  })
  for (const pattern of [SKILL_FILE, TOOL_RECORD]) {
    const names = new Set(sources.flatMap(({ path }) => path.match(pattern)?.[1] ?? []))
    if (names.size > 1) problems.push(`coverage: touches more than one tool (${[...names].join(', ')})`)
  }
  return problems
}

function checkTier({ path, before, after }) {
  return parse(before)?.tier === parse(after)?.tier ? [] : [`${path}: a routine may not change a tier; a person decides promotion`]
}

/** Installs must not be able to run a stranger's code, or fetch something other than what was reviewed. */
function checkExampleInstalls({ path, after, added }) {
  const problems = []
  if (/\.test\.[cm]?[jt]sx?$/.test(path)) problems.push(`${path}: pnpm test would run this outside the sandbox`)
  if (path.endsWith('.sh') && added.some((line) => /^\s*[^#\s].*\b(curl|wget)\b|^\s*(curl|wget)\b/.test(line)) && !/\bsha256sum\b/.test(after ?? '')) problems.push(`${path}: downloads a file without checking its SHA-256`)
  if (path.endsWith('/package.json')) {
    const manifest = parse(after)
    if (!manifest) return [`${path}: is not valid JSON`]
    if (INSTALL_HOOKS.some((hook) => manifest.scripts?.[hook])) problems.push(`${path}: defines a script that runs on install`)
    if (manifest.pnpm) problems.push(`${path}: sets pnpm options, which can switch install scripts back on`)
    for (const [name, version] of Object.entries({ ...manifest.dependencies, ...manifest.devDependencies, ...manifest.optionalDependencies })) {
      if (!/^(\d+\.\d+\.\d+[\w.+-]*|workspace:\*|npm:[@\w./-]+@\d+\.\d+\.\d+[\w.+-]*)$/.test(version)) problems.push(`${path}: ${name} is not pinned to an exact registry version`)
    }
  }
  if (path.endsWith('.sh') && joinContinuations(added).some((line) => /\bpip3?\b.*\binstall\b/.test(line) && !(line.includes('--require-hashes') && /--only-binary[= ]:all:/.test(line)))) {
    problems.push(`${path}: pip install needs --require-hashes and --only-binary :all:`)
  }
  return problems
}

/** A guide may link to hosts its tool's record names, hosts it already linked to, and a few shared registries and standards. */
function checkGuideLinks({ path, before, added }, changes, readHead) {
  const skill = path.match(SKILL_FILE)?.[1]
  if (!skill || !path.endsWith('.md')) return []
  const record = readHead(`catalog/tools/${skill}.json`) ?? changes.find((change) => TOOL_RECORD.test(change.path) && parse(change.after)?.skill === `skills/${skill}/SKILL.md`)?.after
  const known = new Set([...COMMON_HOSTS, ...linkOrigins(before ?? ''), ...linkOrigins(record ?? '')])
  const unknown = linkOrigins(added.join('\n')).filter((origin) => !known.has(origin))
  return [...new Set(unknown)].map((origin) => `${path}: links to ${origin}, which the tool's record does not name; if it is an official source, add it to \`documentation_urls\``)
}

// === HELPERS ===

/** Hosts linked from a text; on shared code hosts the owner counts too, because anyone can have one. */
function linkOrigins(text) {
  return [...text.matchAll(/https?:\/\/([^/\s)"'`<>?#:\\\]]+)(?::\d+)?(?:\/([^/\s)"'`<>?#\\\]]+))?/g)].map(([, host, owner]) => {
    const name = host.toLowerCase().replace(/[.,;]+$/, '')
    return /^(github\.com|raw\.githubusercontent\.com|gitlab\.com|codeberg\.org|huggingface\.co)$/.test(name) && owner ? `${name.replace('raw.githubusercontent', 'github')}/${owner.toLowerCase()}` : name
  })
}

function joinContinuations(lines) {
  return lines.join('\n').replace(/\\\n/g, ' ').split('\n')
}

function parse(text) {
  try {
    return JSON.parse(text ?? '')
  } catch {
    return null
  }
}

function outside(path, routine) {
  return `${path}: outside what the ${routine} routine may change`
}

// === GIT ===

const git = (...args) => execFileSync('git', args, { maxBuffer: 1 << 28 })

function readAt(ref, path) {
  try {
    const content = execFileSync('git', ['show', `${ref}:${path}`], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })
    return content.includes(0) ? null : content.toString('utf8')
  } catch {
    return null
  }
}

/** @returns {Change[]} */
export function readChanges(base, head) {
  const fields = git('diff', '--raw', '-z', '--no-renames', '--no-ext-diff', base, head).toString('utf8').split('\0')
  const changes = []
  for (let index = 0; index + 1 < fields.length; index += 2) {
    const [, mode, , , status] = fields[index].split(' ')
    const path = fields[index + 1]
    const lines = git('diff', '--unified=0', '--no-renames', '--no-ext-diff', '--no-textconv', base, head, '--', `:(literal)${path}`).toString('utf8').split('\n')
    const hunks = lines.slice(Math.max(0, lines.findIndex((line) => line.startsWith('@@'))))
    const body = lines.some((line) => line.startsWith('@@')) ? hunks : []
    const side = (sign) => body.filter((line) => line.startsWith(sign)).map((line) => line.slice(1))
    changes.push({ path, status, mode, before: readAt(base, path), after: readAt(head, path), added: side('+'), removed: side('-') })
  }
  return changes
}

function main(argv) {
  const option = (name) => argv[argv.indexOf(`--${name}`) + 1]
  const [base, head, branch] = ['base', 'head', 'branch'].map((name) => (argv.includes(`--${name}`) ? option(name) : undefined))
  if (!base || !head || !branch) {
    console.error('usage: routine-guard.mjs --base <ref> --head <ref> --branch <name>')
    return 2
  }
  const mergeBase = git('merge-base', base, head).toString().trim()
  const problems = checkPullRequest(branch, readChanges(mergeBase, head), (path) => readAt(head, path))
  // Paths come from the pull request: strip control characters so none can write a workflow command.
  for (const problem of problems) console.error(`- ${problem.replace(/[\x00-\x1f\x7f]/g, '?')}`)
  console.log(`routine-guard: ${problems.length} problem(s) on ${branch.replace(/[^\w./-]/g, '?')}`)
  return problems.length > 0 ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main(process.argv.slice(2)))
