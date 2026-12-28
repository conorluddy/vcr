// Prints a SHA-256 of every frame, rendered last to first in this process.
import { createHash } from "node:crypto";
import { FPS, FRAMES, frame } from "./scene.js";

const hashes: string[] = [];
for (let i = FRAMES - 1; i >= 0; i--) hashes[i] = createHash("sha256").update(frame(i / FPS)).digest("hex");
console.log(JSON.stringify(hashes));
