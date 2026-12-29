// Loaded before the tool with --import: writes down every fetch and answers 404, so nothing reaches the network.
// (On a 404 the tool gives up at once; on a lost connection it retries for 12 s first.)
import { appendFileSync } from "node:fs";
globalThis.fetch = async (url) => {
  if (process.env.FETCH_LOG) appendFileSync(process.env.FETCH_LOG, `${String(url)}\n`);
  return new Response("refused by the fixture", { status: 404 });
};
