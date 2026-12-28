// Preloaded into a process under test: every connection or name lookup is logged and refused.
import { appendFileSync } from "node:fs";
import dns from "node:dns";
import net from "node:net";
import { syncBuiltinESMExports } from "node:module";

const refuse = (kind) => function refused() {
  appendFileSync(process.env.NETWORK_LOG, `${kind}\n`);
  throw new Error(`network blocked: ${kind}`);
};
net.Socket.prototype.connect = refuse("connect");
dns.lookup = refuse("lookup");
dns.promises.lookup = refuse("lookup");
syncBuiltinESMExports();
