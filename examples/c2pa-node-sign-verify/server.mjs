// Loopback stand-in for a timestamp authority and a remote manifest host. Logs every request; no other host is involved.
// It is a separate process because LocalSigner signing blocks Node's event loop.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import http from "node:http";
const [log, manifest] = process.argv.slice(2);
const server = http.createServer((req, res) => {
  req.resume().on("end", () => {
    appendFileSync(log, `${req.method} ${req.url}\n`);
    if (req.url === "/manifest.c2pa" && existsSync(manifest)) res.setHeader("content-type", "application/c2pa").end(readFileSync(manifest));
    else res.writeHead(500).end();
  });
});
server.listen(0, "127.0.0.1", () => console.log(server.address().port));
