import { readFileSync } from "node:fs";
import { runChecks } from "./check.mjs";
import { runProbes } from "./probes.mjs";

const version = JSON.parse(readFileSync("output/pkg/node_modules/@zpup/core/package.json", "utf8")).version;
const round = (key, value) => (key === "worstPx" ? Number(value.toFixed(4)) : value);
console.log(JSON.stringify({ version, ...runChecks("output/run-a"), probes: runProbes() }, round, 2));
