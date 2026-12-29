// Bundles every effect of the pinned library plus lab.js into output/lab.js.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "output/src");
const { effects } = JSON.parse(readFileSync(join(source, "catalog.json"), "utf8")) as { effects: { id: string; file: string }[] };
const imports = effects.map(({ file }, index) => `import create${index} from "./src/${file}";`);
const entries = effects.map(({ id }, index) => `  ${JSON.stringify(id)}: create${index},`);
writeFileSync(join(here, "output/registry.js"), `${imports.join("\n")}\nexport const registry = {\n${entries.join("\n")}\n};\n`);
await build({ entryPoints: [join(here, "lab.js")], outfile: join(here, "output/lab.js"), bundle: true, format: "esm", logLevel: "error" });
