import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

// Several examples carry the same font so each stays standalone. The plugin ships one copy:
// `vcr plugin build` moves repeated files into `examples/_shared/`, and `vcr example create` puts them back.

/** Directory under the plugin's `examples/`; absent in the harness repository, where every example keeps its own files. */
export const SHARED_FILES_DIRECTORY = "_shared";
const MAP_FILE = "files.json";
/** Smaller repeats are not worth an indirection. */
const MIN_SHARED_BYTES = 32 * 1024;
const LICENCE_FILE = "OFL.txt";

/** Example file (relative to `examples/`) → its copy's name in `_shared/`. */
type SharedFileMap = Record<string, string>;

/** Replaces large files that occur more than once under `examplesRoot` with one shared copy. `files` are relative to it. */
export function shareRepeatedFiles(examplesRoot: string, files: string[]): void {
  const byContent = new Map<string, string[]>();
  for (const file of files) {
    const path = join(examplesRoot, file);
    if (statSync(path).size < MIN_SHARED_BYTES) continue;
    const hash = createHash("sha256").update(readFileSync(path)).digest("hex");
    byContent.set(hash, [...(byContent.get(hash) ?? []), file]);
  }
  const map: SharedFileMap = {};
  const sharedDirectory = join(examplesRoot, SHARED_FILES_DIRECTORY);
  for (const [hash, copies] of byContent) {
    if (copies.length < 2) continue;
    const sharedName = `${hash.slice(0, 8)}-${basename(copies[0]!)}`;
    mkdirSync(sharedDirectory, { recursive: true });
    copyFileSync(join(examplesRoot, copies[0]!), join(sharedDirectory, sharedName));
    // A font's licence travels with it.
    const licence = copies.map((file) => join(examplesRoot, dirname(file), LICENCE_FILE)).find((path) => existsSync(path));
    if (licence) copyFileSync(licence, join(sharedDirectory, `${sharedName}.${LICENCE_FILE}`));
    for (const file of copies) {
      map[file] = sharedName;
      rmSync(join(examplesRoot, file));
    }
  }
  if (Object.keys(map).length > 0) writeFileSync(join(sharedDirectory, MAP_FILE), `${JSON.stringify(map, null, 2)}\n`);
}

/** Copies an example's shared files into its new directory. Does nothing in the harness repository. */
export function restoreSharedFiles(examplesRoot: string, exampleId: string, directory: string): void {
  const sharedDirectory = join(examplesRoot, SHARED_FILES_DIRECTORY);
  const mapPath = join(sharedDirectory, MAP_FILE);
  if (!existsSync(mapPath)) return;
  const prefix = `${exampleId}/`;
  for (const [file, sharedName] of Object.entries(JSON.parse(readFileSync(mapPath, "utf8")) as SharedFileMap)) {
    if (!file.startsWith(prefix)) continue;
    const target = join(directory, file.slice(prefix.length));
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(sharedDirectory, sharedName), target);
  }
}
