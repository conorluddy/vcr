import "reflect-metadata"; // c2pa-ts needs this first
import { spawn } from "node:child_process";
import { createSign } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { Builder, CallbackSigner, Context, LocalSigner, Reader } from "@contentauth/c2pa-node";
import { createAsset } from "@trustnxt/c2pa-ts/asset";
import { SuperBox } from "@trustnxt/c2pa-ts/jumbf";
import { ActionAssertion, ManifestStore } from "@trustnxt/c2pa-ts/manifest";
import sharp from "sharp";
import { coseSign1, der, RESERVE } from "./cose.js";
import { decoded, EXTS, FORMATS, flip, makeSources, pictureByte, run, videoFrames } from "./media.js";
import type { Ext } from "./media.js";

const out = (name: string): string => `output/${name}`;
const cert = (name: string): Buffer => readFileSync(out(`certs/${name}`));
const pem = (name: string): string => cert(`${name}.pem`).toString("utf8");
const AI = "http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia";
const TITLE = "VCR signed fixture";
const mime = (path: string): string => FORMATS[path.split(".").pop() as Ext];

type Definition = Parameters<typeof Builder.withJsonAsync>[0];
const created = { actions: [{ action: "c2pa.created", digitalSourceType: AI }] };
const define = (assertions: { label: string; data: unknown }[] = [{ label: "c2pa.actions.v2", data: created }], extra: object = {}): Definition =>
  ({ title: TITLE, claim_generator_info: [{ name: "VCRFixture", version: "1.0" }], assertions, ...extra }) as unknown as Definition;

const noVerify = new Context({ verify: { verifyAfterSign: false } });
const local = (name: string, tsa?: string): LocalSigner => LocalSigner.newSigner(cert(`${name}-chain.pem`), cert(`${name}.key`), "es256", tsa);
const callback = (name: string, tsaUrl?: string): CallbackSigner =>
  CallbackSigner.newSigner({ alg: "es256", certs: [cert(`${name}.pem`), cert("inter.pem")], reserveSize: 10240, directCoseHandling: false, ...(tsaUrl ? { tsaUrl } : {}) }, async (data: Buffer) =>
    createSign("SHA256").update(data).sign({ key: cert(`${name}.key`), dsaEncoding: "ieee-p1363" }));

interface SignOptions { definition?: Definition; signer?: LocalSigner; mimeType?: string; context?: Context; prepare?: (b: Builder) => void | Promise<void> }
async function sign(from: string, to: string, o: SignOptions = {}): Promise<Buffer> {
  const builder = await Builder.withJsonAsync(o.definition ?? define(), o.context);
  await o.prepare?.(builder);
  return builder.sign(o.signer ?? local("signer"), { path: out(from), mimeType: o.mimeType ?? mime(from) }, { path: out(to) });
}
/** "ok", or the error with per-run ids and ports taken out. */
async function attempt(work: () => unknown): Promise<string> {
  try { await work(); return "ok"; } catch (error) {
    return (error instanceof Error ? error.message : String(error)).replace(/\s*\((urn|self)[^)]*\)/g, "").replace(/:\d{4,5}\//g, ":PORT/").replace(/\s+/g, " ").trim();
  }
}

const trusting = (anchors: string): Context => new Context({ trust: { trustAnchors: anchors } });
const testRoot = trusting(pem("root"));
interface Status { code: string }
interface Json { active_manifest: string; validation_state: string; manifests: Record<string, { title?: string; claim_generator_info?: { name: string; version?: string }[]; assertions?: { label: string; data: unknown }[]; ingredients?: { relationship?: string; validation_results?: { activeManifest?: { failure?: Status[] } } }[] }>; validation_results?: { activeManifest?: { failure: Status[] }; ingredientDeltas?: { validationDeltas: { failure: Status[] } }[] } }
async function json(name: string, context = testRoot): Promise<Json | null> {
  const reader = await Reader.fromAsset({ path: out(name), mimeType: mime(name) }, context);
  return reader ? (reader.json() as unknown as Json) : null;
}
const active = (j: Json | null) => j?.manifests[j.active_manifest];
const codes = (list?: Status[]): string[] => (list ?? []).map((s) => s.code);
/** The package's own verdict: state, then failures for the active manifest, then failures in its ingredients. */
async function own(name: string, context = testRoot): Promise<string> {
  const j = await json(name, context);
  if (!j) return "no manifest";
  const nested = (j.validation_results?.ingredientDeltas ?? []).flatMap((d) => codes(d.validationDeltas.failure));
  return [j.validation_state, ...codes(j.validation_results?.activeManifest?.failure), ...nested.map((c) => `in ingredient: ${c}`)].join(", ");
}
async function openOther(name: string) {
  const asset = await createAsset(readFileSync(out(name)));
  const jumbf = await asset.getManifestJUMBF();
  return jumbf ? { asset, store: ManifestStore.read(SuperBox.fromBuffer(jumbf)) } : null;
}
/** c2pa-ts's verdict. Its trust code is left out: it says "trusted" for any chain. */
async function other(name: string): Promise<string> {
  const o = await openOther(name);
  if (!o) return "no manifest";
  const v = await o.store.validate(o.asset);
  return [v.isValid ? "valid" : "invalid", ...v.statusEntries.filter((s) => !s.success).map((s) => s.code)].join(", ");
}
const both = async (name: string) => ({ c2pa_node: await own(name), c2pa_ts: await other(name) });
const size = (name: string): number => (existsSync(out(name)) ? statSync(out(name)).size : -1);

await makeSources("output");
const checks: Record<string, boolean> = {};
const recorded: Record<string, unknown> = {};
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

// 1, 2, 3: sign each format, read it with the other library, compare the decoded content.
const readable: boolean[] = [], exact: boolean[] = [], unchanged: boolean[] = [];
const statuses: Record<string, string[]> = {};
for (const ext of EXTS) {
  await sign(`source.${ext}`, `signed.${ext}`);
  const o = await openOther(`signed.${ext}`);
  const v = o ? await o.store.validate(o.asset) : undefined;
  const passed = v?.statusEntries.filter((s) => s.success).map((s) => String(s.code)) ?? [];
  statuses[ext] = [...new Set(passed)].filter((c) => c !== "signingCredential.trusted").sort();
  readable.push(v?.isValid === true && passed.includes("claimSignature.validated") && passed.includes(ext === "mp4" ? "assertion.bmffHash.match" : "assertion.dataHash.match"));
  const m = o?.store.getActiveManifest();
  const actions = m?.assertions?.assertions.find((a) => a instanceof ActionAssertion)?.actions.map((a) => [a.action, a.digitalSourceType]);
  const claim = m?.claim;
  const theirs = [claim && "title" in claim ? claim.title : undefined, claim?.claimGeneratorName, claim?.claimGeneratorVersion, actions];
  const a = active(await json(`signed.${ext}`));
  const mine = [a?.title, a?.claim_generator_info?.[0]?.name, a?.claim_generator_info?.[0]?.version, (a?.assertions?.find((x) => x.label === "c2pa.actions.v2")?.data as typeof created | undefined)?.actions.map((x) => [x.action, x.digitalSourceType])];
  const given = [TITLE, "VCRFixture", "1.0", [["c2pa.created", AI]]];
  exact.push(same(theirs, given) && same(mine, given));
  unchanged.push((await decoded(`output/source.${ext}`)) === (await decoded(`output/signed.${ext}`)));
}
checks["1_c2pa_ts_validates_signature_and_content_hash_in_png_jpeg_mp4"] = readable.every(Boolean);
checks["2_title_generator_action_and_source_type_exact_in_both_readers"] = exact.every(Boolean);
checks["3_pixels_frames_and_audio_unchanged"] = unchanged.every(Boolean) && videoFrames(out("signed.mp4")) === 25;
recorded["c2pa_ts_success_codes"] = statuses;

// 4: one changed byte. The JPEG and MP4 copies still decode, so they also show that check 3 can fail.
const tamper: Record<string, unknown> = {};
const caught: boolean[] = [];
for (const ext of EXTS) {
  const places: Record<string, (b: Buffer) => number> = { picture: pictureByte[ext], claim_title: (b) => b.lastIndexOf(TITLE) + 4, source_type: (b) => b.indexOf("trainedAlgorithmicMedia") + 4 };
  for (const [place, at] of Object.entries(places)) {
    flip(out(`signed.${ext}`), out(`tampered-${place}.${ext}`), at);
    const verdict = await both(`tampered-${place}.${ext}`);
    tamper[`${ext} ${place}`] = verdict;
    caught.push(verdict.c2pa_node.startsWith("Invalid") && verdict.c2pa_ts.startsWith("invalid"));
  }
}
checks["4_one_changed_byte_is_invalid_to_both_readers"] = caught.every(Boolean);
checks["4_changed_picture_byte_also_fails_the_pixel_comparison"] = (await decoded(out("tampered-picture.jpg"))) !== (await decoded(out("source.jpg"))) && (await decoded(out("tampered-picture.mp4"))) !== (await decoded(out("source.mp4")));
recorded["one_changed_byte"] = tamper;

// 5: bad certificates. The package refuses them, so cose.ts signs with them to see what readers say.
const badCerts: Record<string, unknown> = {};
for (const name of ["expired", "tlsonly"]) {
  copyFileSync(out("signed.png"), out(`refused-${name}.png`)); // a good earlier delivery at the output path
  const localSays = await attempt(() => sign("source.png", `refused-${name}.png`, { signer: local(name) }));
  const callbackSays = await attempt(async () => (await Builder.withJsonAsync(define())).signAsync(callback(name), { path: out("source.png"), mimeType: mime("x.png") }, { path: out(`refused-cb-${name}.png`) }));
  badCerts[name] = { LocalSigner: localSays, CallbackSigner: callbackSays, output_file_bytes_after_refusal: size(`refused-${name}.png`) };
}
for (const name of ["signer", "expired", "tlsonly"]) {
  const chain = [name, "inter"].map((n) => der(cert(`${n}.pem`)));
  const signer = CallbackSigner.newSigner({ alg: "es256", certs: chain, reserveSize: RESERVE, directCoseHandling: true }, async (claim: Buffer) => coseSign1(claim, cert(`${name}.key`), chain));
  await (await Builder.withJsonAsync(define(), noVerify)).signAsync(signer, { path: out("source.png"), mimeType: mime("x.png") }, { path: out(`cose-${name}.png`) });
  badCerts[`readers on a file signed by ${name}`] = await both(`cose-${name}.png`);
}
const mismatched = LocalSigner.newSigner(cert("signer-chain.pem"), cert("expired.key"), "es256");
badCerts["key of another certificate"] = { sign: await attempt(() => sign("source.png", "mismatch.png", { signer: mismatched })), sign_without_verifyAfterSign: await attempt(() => sign("source.png", "mismatch.png", { signer: mismatched, context: noVerify })), readers: await both("mismatch.png") };
checks["5_expired_and_wrong_purpose_signers_refused_and_invalid_to_both_readers"] =
  ["expired", "tlsonly"].every((n) => { const r = badCerts[n] as Record<string, string>; const v = badCerts[`readers on a file signed by ${n}`] as Record<string, string>; return r["LocalSigner"] !== "ok" && r["CallbackSigner"] !== "ok" && v["c2pa_node"]!.startsWith("Invalid") && v["c2pa_ts"]!.startsWith("invalid"); }) &&
  same(badCerts["readers on a file signed by signer"], { c2pa_node: "Trusted", c2pa_ts: "valid" });
recorded["bad_certificates"] = badCerts;

// 6: sign a signed file again.
const edit: SignOptions = { definition: define([], { title: "VCR second signing" }), prepare: (b) => b.setIntent("edit") };
const chain: Record<string, unknown> = {};
const kept: boolean[] = [];
for (const ext of EXTS) {
  await sign(`signed.${ext}`, `second.${ext}`, edit);
  const j = await json(`second.${ext}`);
  const titles = Object.values(j?.manifests ?? {}).map((m) => m.title).sort();
  const theirs = (await openOther(`second.${ext}`))?.store.manifests.length;
  kept.push(same(titles, ["VCR second signing", TITLE]) && theirs === 2 && active(j)?.ingredients?.[0]?.relationship === "parentOf" && same(await both(`second.${ext}`), { c2pa_node: "Trusted", c2pa_ts: "valid" }));
}
checks["6_edit_intent_keeps_first_manifest_as_parent"] = kept.every(Boolean);
await sign("signed.png", "second-created.png");
chain["signed again as c2pa.created, without edit intent"] = { ...(await both("second-created.png")), manifests_left: Object.keys((await json("second-created.png"))?.manifests ?? {}).length };
flip(out("second.png"), out("parent-damaged.png"), (b) => b.indexOf(TITLE) + 4);
chain["one byte changed inside the parent manifest"] = await both("parent-damaged.png");
await sign("tampered-picture.jpg", "second-over-tampered.jpg", edit);
chain["tampered JPEG signed again with edit intent"] = { ...(await both("second-over-tampered.jpg")), failures_stored_on_the_ingredient: codes(active(await json("second-over-tampered.jpg"))?.ingredients?.[0]?.validation_results?.activeManifest?.failure) };
recorded["second_signing"] = chain;

// 7: trust, against openssl.
const openssl = async (root: string, leaf: string, inter = true): Promise<boolean> => (await attempt(() => run("openssl", ["verify", "-CAfile", out(`certs/${root}.pem`), ...(inter ? ["-untrusted", out("certs/inter.pem")] : []), out(`certs/${leaf}.pem`)]))) === "ok";
const leafOnly = LocalSigner.newSigner(cert("signer.pem"), cert("signer.key"), "es256");
await sign("source.png", "leaf-only.png", { signer: leafOnly });
const trust = {
  "no root configured": await own("signed.png", new Context()),
  "test root as PEM text": await own("signed.png"),
  "unrelated root": await own("signed.png", trusting(pem("otherroot"))),
  "test root, intermediate left out when signing": await own("leaf-only.png"),
  "test root as a file path": await own("signed.png", trusting(out("certs/root.pem"))),
  "file path that does not exist": await own("signed.png", trusting("output/certs/nothing.pem")),
};
checks["7_trust_matches_openssl_for_root_unrelated_root_and_missing_intermediate"] =
  (trust["test root as PEM text"] === "Trusted") === (await openssl("root", "signer")) && trust["test root as PEM text"] === "Trusted" &&
  (trust["unrelated root"] === "Trusted") === (await openssl("otherroot", "signer")) &&
  (trust["test root, intermediate left out when signing"] === "Trusted") === (await openssl("root", "signer", false)) &&
  trust["no root configured"] === "Valid, signingCredential.untrusted";
recorded["trust"] = trust;

// 8: network. The stand-in server counts requests.
const log = out("requests.log");
writeFileSync(log, "");
const server = spawn(process.execPath, ["server.mjs", log, out("remote.c2pa")], { stdio: ["ignore", "pipe", "inherit"] });
try {
  const port = await new Promise<string>((resolve) => server.stdout.once("data", (d: Buffer) => resolve(d.toString().trim())));
  const base = `http://127.0.0.1:${port}`;
  const requests = (): string[] => { const lines = readFileSync(log, "utf8").split("\n").filter(Boolean); writeFileSync(log, ""); return lines; };
  await sign("source.png", "offline.png");
  await own("offline.png");
  checks["8_plain_sign_and_read_makes_no_request"] = requests().length === 0;
  const net: Record<string, unknown> = {};
  net["LocalSigner with a timestamp URL"] = { sign: await attempt(() => sign("source.png", "tsa.png", { signer: local("signer", `${base}/tsa`) })), requests: requests() };
  net["CallbackSigner with a timestamp URL that answers 500"] = { sign: await attempt(async () => (await Builder.withJsonAsync(define())).signAsync(callback("signer", `${base}/tsa`), { path: out("source.png"), mimeType: mime("x.png") }, { path: out("tsa2.png") })), requests: requests() };
  writeFileSync(out("remote.c2pa"), await sign("source.png", "remote.png", { prepare: (b) => { b.setRemoteUrl(`${base}/manifest.c2pa`); b.setNoEmbed(true); } }));
  net["sign with a remote manifest URL, not embedded"] = { requests: requests() };
  net["read it with default settings"] = { ...(await both("remote.png")), requests: requests() };
  net["read it with remoteManifestFetch false"] = { c2pa_node: await attempt(() => own("remote.png", new Context({ verify: { remoteManifestFetch: false } }))), requests: requests() };
  recorded["network"] = net;
  checks["8_counter_sees_a_request_when_there_is_one"] = same((net["read it with default settings"] as { requests: string[] }).requests, ["GET /manifest.c2pa"]);
} finally { server.kill(); }

// 9: recorded, not predicted.
run("ffmpeg", ["-y", "-v", "error", "-i", out("signed.mp4"), "-map", "0", "-c", "copy", "-map_metadata", "0", out("remuxed.mp4")]);
await sharp(out("signed.png")).keepMetadata().png().toFile(out("reencoded.png"));
await sharp(out("signed.jpg")).keepMetadata().jpeg().toFile(out("reencoded.jpg"));
recorded["after_other_tools"] = { "ffmpeg -c copy": await both("remuxed.mp4"), "sharp PNG with keepMetadata": await both("reencoded.png"), "sharp JPEG with keepMetadata": await both("reencoded.jpg") };

const good = { label: "c2pa.actions.v2", data: created };
const slips: Record<string, Definition> = {
  "label c2pa.action, no other action": define([{ label: "c2pa.action", data: created }]),
  "action c2pa.craeted": define([{ label: "c2pa.actions.v2", data: { actions: [{ action: "c2pa.craeted", digitalSourceType: AI }] } }]),
  "digitalSourceType left out": define([{ label: "c2pa.actions.v2", data: { actions: [{ action: "c2pa.created" }] } }]),
  "digitalSourceType ending in Mediax": define([{ label: "c2pa.actions.v2", data: { actions: [{ action: "c2pa.created", digitalSourceType: `${AI}x` }] } }]),
  "extra label c2pa.metdata": define([good, { label: "c2pa.metdata", data: { note: "x" } }]),
  "unknown manifest field titel": define([good], { titel: "x" }),
};
const slipResults: Record<string, unknown> = {};
let slipNumber = 0;
for (const [name, definition] of Object.entries(slips)) {
  const file = `slip-${++slipNumber}.png`;
  slipResults[name] = { sign: await attempt(() => sign("source.png", file, { definition })), file_left_behind: await both(file) };
}
recorded["misspellings"] = slipResults;

const types: Record<string, string> = {};
for (const [from, type] of [["source.png", "image/jpeg"], ["source.jpg", "image/png"], ["source.mp4", "image/png"], ["source.png", "image/jpg"], ["source.mp4", "video/quicktime"]] as const)
  types[`${from} as ${type}`] = await attempt(() => sign(from, `mime-out.${from.split(".").pop()}`, { mimeType: type }));
recorded["wrong_mime_type"] = types;

const inPlace: Record<string, unknown> = {};
for (const ext of EXTS) {
  copyFileSync(out(`source.${ext}`), out(`in-place.${ext}`));
  const said = await attempt(() => sign(`in-place.${ext}`, `in-place.${ext}`));
  inPlace[ext] = { threw: said !== "ok", bytes_left: size(`in-place.${ext}`) };
}
const buffered = { buffer: readFileSync(out("source.png")), mimeType: mime("x.png") };
const target: { buffer: Buffer | null } = { buffer: null };
(await Builder.withJsonAsync(define())).sign(local("signer"), buffered, target);
if (target.buffer) writeFileSync(out("from-buffer.png"), target.buffer);
recorded["output_path_same_as_input"] = { ...inPlace, "buffer in, buffer out": await both("from-buffer.png") };

await sign("source.png", "again.png");
recorded["rerun"] = { same_size: size("signed.png") === size("again.png"), same_bytes: readFileSync(out("signed.png")).equals(readFileSync(out("again.png"))) };

const version = (name: string): string => (JSON.parse(readFileSync(`node_modules/${name}/package.json`, "utf8")) as { version: string }).version;
const generator = JSON.stringify(active(await json("signed.png"))?.claim_generator_info).match(/c2pa_rs":"([\d.]+)/)?.[1];
const result = { versions: { "@contentauth/c2pa-node": version("@contentauth/c2pa-node"), "c2pa-rs inside it": generator, "@trustnxt/c2pa-ts": version("@trustnxt/c2pa-ts") }, checks, recorded };
writeFileSync(out("result.json"), `${JSON.stringify(result, null, 2)}\n`);
writeFileSync(out("sizes.json"), `${JSON.stringify(Object.fromEntries(EXTS.map((e) => [e, { source: size(`source.${e}`), signed: size(`signed.${e}`) }])), null, 2)}\n`);

// Something to look at: source, signed and second signing, one row per format.
for (const name of ["source", "signed", "second"]) run("ffmpeg", ["-y", "-v", "error", "-ss", "0.5", "-i", out(`${name}.mp4`), "-frames:v", "1", out(`${name}-frame.png`)]);
const cells = ["png", "jpg", "frame"].flatMap((kind, row) => ["source", "signed", "second"].map((name, column) => ({ input: out(kind === "frame" ? `${name}-frame.png` : `${name}.${kind}`), left: column * 330 + 10, top: row * 190 + 10 })));
await sharp({ create: { width: 1000, height: 580, channels: 3, background: "#ffffff" } }).composite(cells).png().toFile(out("sheet.png"));

const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
if (failed.length > 0) { console.error(`FAILED: ${failed.join(", ")}`); process.exitCode = 1; }
