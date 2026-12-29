// A COSE_Sign1 signature built with node:crypto alone. c2pa-node refuses an expired or wrong-purpose certificate,
// so this is the only way here to show the readers a file that carries one.
import { createSign, X509Certificate } from "node:crypto";

const head = (major: number, n: number): Buffer => (n < 24 ? Buffer.from([(major << 5) | n]) : n < 256 ? Buffer.from([(major << 5) | 24, n]) : Buffer.from([(major << 5) | 25, n >> 8, n & 255]));
const bytes = (b: Buffer): Buffer => Buffer.concat([head(2, b.length), b]);
const text = (t: string): Buffer => Buffer.concat([head(3, t.length), Buffer.from(t)]);
const array = (...items: Buffer[]): Buffer => Buffer.concat([head(4, items.length), ...items]);

export const RESERVE = 8192;
export const der = (pem: Buffer): Buffer => Buffer.from(new X509Certificate(pem).raw);

export function coseSign1(claim: Buffer, key: Buffer, chain: Buffer[]): Buffer {
  const header = Buffer.concat([head(5, 2), head(0, 1), Buffer.from([0x26]), head(0, 33), array(...chain.map(bytes))]); // alg ES256, x5chain
  const signed = array(text("Signature1"), bytes(header), bytes(Buffer.alloc(0)), bytes(claim));
  const signature = createSign("SHA256").update(signed).sign({ key, dsaEncoding: "ieee-p1363" });
  const build = (pad: number): Buffer => Buffer.concat([Buffer.from([0xd2]), array(bytes(header), Buffer.concat([head(5, 1), text("pad"), bytes(Buffer.alloc(pad))]), Buffer.from([0xf6]), bytes(signature))]);
  return build(RESERVE - (build(1000).length - 1000)); // pad to exactly the reserved size
}
