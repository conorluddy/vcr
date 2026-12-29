// Prints one SHA-256 per frame, in frame order. "shuffled" draws them in another order first.
import { createHash } from "node:crypto";
import { FRAMES, renderFrame } from "./node-canvas.mjs";

const order = [...Array(FRAMES).keys()];
if (process.argv[2] === "shuffled") order.sort((a, b) => ((a * 7 + 3) % FRAMES) - ((b * 7 + 3) % FRAMES));
const hashes = [];
for (const frame of order) hashes[frame] = createHash("sha256").update(renderFrame(frame).data).digest("hex");
console.log(JSON.stringify(hashes));
