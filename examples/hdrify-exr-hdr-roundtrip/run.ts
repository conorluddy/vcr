// Every hdrify call the checks judge. Decoded pixels are dumped as raw float32 RGBA for check.py.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import {
  applyToneMapping, convertLinearColorSpace, decodeGainMap, encodeGainMap, EXR_COMPRESSIONS, type HdrifyImage,
  readExr, readHdr, readJpegGainMap, readJxl, type ToneMappingType, writeExr, writeHdr, writeJpegGainMap, writeJxl,
} from "hdrify";

const IN = "output/in";
const OUT = "output/out";
mkdirSync(OUT, { recursive: true });
interface Entry { width?: number; height?: number; space?: string; error?: string }
const log: Record<string, Entry> = {};

const load = (name: string): Uint8Array => new Uint8Array(readFileSync(`${IN}/${name}`));
function raw(name: string): Float32Array {
  const bytes = load(name);
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4).slice();
}
const save = (name: string, data: Float32Array | Uint8Array | Uint8ClampedArray): void =>
  writeFileSync(`${OUT}/${name}`, new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
function attempt(name: string, read: () => HdrifyImage): void {
  try {
    const image = read();
    log[name] = { width: image.width, height: image.height, space: image.linearColorSpace };
    save(`${name}.f32`, image.data);
  } catch (error) {
    log[name] = { error: error instanceof Error ? error.message : String(error) };
  }
}

const W = 387;
const H = 261;
// A fresh copy each time, because the writers zero negatives in the array they are given.
const scene = (): HdrifyImage => ({ width: W, height: H, data: raw("scene.f32"), linearColorSpace: "linear-rec709" });

// EXR
for (const codec of EXR_COMPRESSIONS) {
  for (const type of ["half", "float"]) attempt(`read-${codec}-${type}`, () => readExr(load(`${codec}-${type}.exr`), { sanitize: false }));
  save(`write-${codec}.exr`, writeExr(scene(), { compression: codec }));
}
for (const type of ["half", "float"]) {
  attempt(`special-${type}-default`, () => readExr(load(`special-${type}.exr`)));
  attempt(`special-${type}-raw`, () => readExr(load(`special-${type}.exr`), { sanitize: false }));
}
const special = (): HdrifyImage => ({ width: 16, height: 9, data: raw("special.f32"), linearColorSpace: "linear-rec709" });
save("special-none.exr", writeExr(special(), { compression: "none", sanitize: false }));
save("special-zip.exr", writeExr(special(), { compression: "zip", sanitize: false }));
const mutated = special();
writeExr(mutated);
const hot: HdrifyImage = {
  width: 8, height: 1, linearColorSpace: "linear-rec709",
  data: Float32Array.from({ length: 32 }, (_, i) => (i < 4 ? 100000 : 1)),
};
save("hot.exr", writeExr(hot));
const hotBack = readExr(writeExr(hot)).data[0];
const hotFloat = readExr(writeExr({ ...hot, data: hot.data.slice() }, { compression: "none" })).data[0];
for (const name of ["window", "overscan", "rec2020", "p3", "acescg", "tiled", "multipart", "layer", "lumachroma", "depth"]) {
  attempt(name, () => readExr(load(`${name}.exr`)));
}
attempt("rec2020-as-709", () => convertLinearColorSpace(readExr(load("rec2020.exr")), "linear-rec709"));

// Radiance HDR
for (const name of ["flat", "rle"]) attempt(`hdr-${name}`, () => readHdr(load(`${name}.hdr`)));
save("scene.hdr", writeHdr(scene()));
const greyFirst: HdrifyImage = {
  width: 16, height: 4, linearColorSpace: "linear-rec709",
  data: Float32Array.from({ length: 256 }, (_, i) => (i % 4 === 3 ? 1 : 0.0098)),
};
save("grey.hdr", writeHdr(greyFirst));
attempt("grey-reread", () => readHdr(writeHdr(greyFirst)));
const textHdr = (head: string): Uint8Array =>
  new Uint8Array(Buffer.concat([Buffer.from(head), Buffer.from([128, 128, 128, 129, 64, 64, 64, 129])]));
attempt("hdr-exposure", () => readHdr(textHdr("#?RADIANCE\nFORMAT=32-bit_rle_rgbe\nEXPOSURE=2\n\n-Y 2 +X 1\n")));
attempt("hdr-exposure-physical", () =>
  readHdr(textHdr("#?RADIANCE\nFORMAT=32-bit_rle_rgbe\nEXPOSURE=2\n\n-Y 2 +X 1\n"), { output: "physicalRadiance" }));
attempt("hdr-bottom-up", () => readHdr(textHdr("#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n+Y 2 +X 1\n")));
attempt("hdr-rgbe-magic", () => readHdr(textHdr("#?RGBE\nFORMAT=32-bit_rle_rgbe\n\n-Y 2 +X 1\n")));

// Gain maps
const encoded = encodeGainMap(scene(), { toneMapping: "reinhard" });
save("gain-sdr.u8", encoded.sdr);
save("gain-map.u8", encoded.gainMap);
save("gain-memory.f32", decodeGainMap(encoded).data);
for (const format of ["ultrahdr", "adobe-gainmap"] as const) {
  save(`${format}.jpg`, writeJpegGainMap(encoded, { quality: 95, format }));
  attempt(`gain-${format}`, () => readJpegGainMap(new Uint8Array(readFileSync(`${OUT}/${format}.jpg`))));
}
attempt("gain-from-libultrahdr", () => readJpegGainMap(load("libultrahdr.jpg")));

// Tone mapping
const curves: ToneMappingType[] = ["reinhard", "aces", "neutral", "agx"];
for (const toneMapping of curves) {
  for (const exposure of [0.5, 1, 2]) {
    save(`tone-${toneMapping}-${exposure}.u8`, applyToneMapping(scene().data, W, H, { toneMapping, exposure }));
  }
}

// JPEG XL
save("float32.jxl", writeJxl(scene(), { bitDepth: "float32" }));
save("default.jxl", writeJxl(scene()));
save("lossy.jxl", writeJxl(scene(), { lossy: true, distance: 1 }));
for (const name of ["lossless", "lossy"]) attempt(`jxl-${name}`, () => readJxl(load(`${name}.jxl`)));

// CLI
const require = createRequire(import.meta.url);
const cliEntry = require.resolve("hdrify-cli/package.json");
const cli = (...args: string[]): string => {
  try {
    execFileSync(process.execPath, [join(dirname(cliEntry), "dist/index.js"), "convert", ...args], { stdio: "pipe" });
    return "exit 0";
  } catch (error) {
    const stderr = typeof error === "object" && error !== null && "stderr" in error ? String(error.stderr) : String(error);
    return `refused: ${stderr.trim()}`;
  }
};
const src = `${IN}/zip-float.exr`;
const acescg = `${IN}/acescg.exr`;
const cliRuns: Record<string, string> = {
  png: cli(src, `${OUT}/cli.png`),
  png_aces: cli(src, `${OUT}/cli-aces.png`, "--tonemapping", "aces"),
  hdr: cli(src, `${OUT}/cli.hdr`),
  jpg_half_exposure: cli(src, `${OUT}/cli-half.jpg`, "--exposure", "0.5", "--quality", "95"),
  acescg_png: cli(acescg, `${OUT}/cli-acescg.png`),
  acescg_jpg: cli(acescg, `${OUT}/cli-acescg.jpg`),
  offset_window_png: cli(`${IN}/window.exr`, `${OUT}/cli-window.png`),
};

const version = (name: string): string => {
  const pkg: unknown = JSON.parse(readFileSync(`node_modules/${name}/package.json`, "utf8"));
  return typeof pkg === "object" && pkg !== null && "version" in pkg ? String(pkg.version) : "unknown";
};
writeFileSync(`${OUT}/run.json`, JSON.stringify({
  versions: { hdrify: version("hdrify"), "hdrify-cli": version("hdrify-cli") },
  log, cli: cliRuns, metadata: encoded.metadata,
  writeExrZeroedCallerData: mutated.data[0] === 0,
  hotReread: hotBack, hotUncompressed: hotFloat,
  windowInMetadata: readExr(load("window.exr")).metadata?.["dataWindow"],
}, null, 1));
