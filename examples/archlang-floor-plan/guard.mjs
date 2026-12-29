// Preload: refuses sockets, DNS lookups and child processes, and logs every attempt.
import child from "node:child_process";
import dns from "node:dns";
import { appendFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import net from "node:net";

const refuse = (what) => () => {
  appendFileSync(process.env.GUARD_LOG, `${what}\n`);
  throw new Error(`guard refused ${what}`);
};
net.Socket.prototype.connect = refuse("socket");
dns.lookup = refuse("dns");
for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]) child[name] = refuse("process");
syncBuiltinESMExports();
