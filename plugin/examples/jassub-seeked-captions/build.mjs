import { build } from "esbuild";
await build({ entryPoints: ["scene.ts", "worker.ts"], bundle: true, format: "esm", target: "esnext", outdir: "output", logLevel: "error" });
