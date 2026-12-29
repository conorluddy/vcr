// Runs the installed CLI the way a script would, with the guard refusing sockets, DNS and child processes.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const here = dirname(fileURLToPath(import.meta.url));
export const out = (name: string): string => join(here, "output", name);
export const packageDirectory = join(here, "node_modules/@chanmeng666/archlang");
mkdirSync(out("home"), { recursive: true });
const dead = "http://127.0.0.1:9";
const env = { PATH: process.env.PATH, HOME: out("home"), HTTP_PROXY: dead, HTTPS_PROXY: dead, http_proxy: dead, https_proxy: dead };

export const guarded = (args: string[], log: string): { status: number | null; stdout: string } => {
  const run = spawnSync(process.execPath, ["--import", join(here, "guard.mjs"), ...args], { env: { ...env, GUARD_LOG: out(log) }, encoding: "utf8", timeout: 30_000 });
  return { status: run.status, stdout: run.stdout };
};
type Report = { ok: boolean; diagnostics: { code: string }[]; summary?: { rooms: { label: string; net_area_m2: number }[] } };
export const compile = (source: string, target: string, flags: string[] = []): { status: number | null; report: Report; written: boolean } => {
  const file = out(`${target}.arch`);
  writeFileSync(file, source);
  const { status, stdout } = guarded([join(packageDirectory, "dist/cli.js"), "compile", file, "-o", out(target), "--json", ...flags], "guard.log");
  return { status, report: JSON.parse(stdout) as Report, written: existsSync(out(target)) };
};
export const read = (name: string): string => readFileSync(out(name), "utf8");
export const remove = (name: string): void => rmSync(out(name), { force: true });
export const withSplit = (source: string, split: number): string => source.replace("let SPLIT = 5400", `let SPLIT = ${split}`);
