// Loopback file server. `/ranges/` honours Range requests and logs them; `/plain/` ignores Range and sends the whole file.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";

const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json" };

export async function serve(root: string) {
  const log = { requests: 0, bytes: 0 };
  const server = createServer((request, response) => {
    const [, mode, ...rest] = decodeURIComponent(new URL(request.url!, "http://x").pathname).split("/");
    const path = normalize(join(root, ...rest));
    let body: Buffer;
    try {
      if (!path.startsWith(root)) throw new Error("outside root");
      body = readFileSync(path);
    } catch { response.writeHead(404).end(); return; }
    const headers = { "content-type": TYPES[extname(path)] ?? "application/octet-stream" };
    const range = /^bytes=(\d+)-(\d+)$/.exec(request.headers.range ?? "");
    if (mode === "ranges" && range) {
      const start = Number(range[1]);
      const part = body.subarray(start, Math.min(Number(range[2]) + 1, body.length));
      log.requests += 1;
      log.bytes += part.length;
      response.writeHead(206, { ...headers, "content-range": `bytes ${start}-${start + part.length - 1}/${body.length}` }).end(part);
    } else response.writeHead(200, headers).end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    take: () => { const taken = { ...log }; log.requests = 0; log.bytes = 0; return taken; },
    close: () => { server.closeAllConnections(); server.close(); },
  };
}
