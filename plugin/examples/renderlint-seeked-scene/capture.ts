// Seeks one page to three times and asks renderlint what is wrong at each.
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openScenePage, settleFrame } from "@vcr/capture";
// @ts-expect-error renderlint 0.2.0 ships no type declarations.
import { renderlint } from "@yitec/renderlint/playwright";
const here = dirname(fileURLToPath(import.meta.url));
rmSync(join(here, ".renderlint"), { recursive: true, force: true });
const open = await openScenePage({ sceneFile: join(here, "scene.html"), width: 1280, height: 720 });
const options = { viewports: ["1280x720"], colorSchemes: ["light"], stress: false, sweep: false, menus: false, screenshots: false, rules: { "missing-viewport-meta": "off" }, outputDir: join(here, "output/renderlint") };
const seek = async (t: number) => { await open.page.evaluate((time) => (window as any).__scene.seek(time), t); await settleFrame(open.page); };
const brief = (issues: any[]) => issues.map((issue) => ({ rule: issue.rule, severity: issue.severity, element: issue.selector, message: issue.message }));
const found: Record<string, any[]> = {};
for (const t of [0, 1, 2]) { await seek(t); await open.page.screenshot({ path: join(here, `output/t${t}.png`) }); found[`t${t}`] = brief(await renderlint(open.page, `t=${t}`, { ...options, role: `t${t}` })); }
// The same three seeks under one role: everything after the first is skipped as already checked.
const oneRole: number[] = [];
for (const t of [0, 1, 2]) { await seek(t); oneRole.push((await renderlint(open.page, `t=${t}`, { ...options, role: "shared" })).length); }
const chromium = open.page.context().browser()!.version();
await open.close();
const rules = (key: string) => [...new Set(found[key]!.map((issue) => issue.rule))].sort();
const result = { version: JSON.parse(readFileSync(join(here, "node_modules/@yitec/renderlint/package.json"), "utf8")).version, rules: { t0: rules("t0"), t1: rules("t1"), t2: rules("t2") }, one_role_finds_nothing_after_the_first_seek: oneRole[1] === 0 && oneRole[2] === 0 };
writeFileSync(join(here, "output/measured.json"), JSON.stringify({ chromium, found, oneRole }, null, 2));
writeFileSync(join(here, "output/result.json"), `${JSON.stringify(result, null, 2)}\n`);
if (result.rules.t0.length || !result.rules.t1.includes("text-clipped") || !result.rules.t2.includes("contrast") || !result.one_role_finds_nothing_after_the_first_seek) { console.error(JSON.stringify({ result, found, oneRole }, null, 1)); process.exit(1); }
