import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

export const FORMATS = { png: "image/png", jpg: "image/jpeg", mp4: "video/mp4" } as const;
export type Ext = keyof typeof FORMATS;
export const EXTS: Ext[] = ["png", "jpg", "mp4"];

const art = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#112233"/><circle cx="90" cy="90" r="50" fill="#ee6633"/><rect x="180" y="50" width="100" height="80" fill="#33bbdd"/></svg>`;

export const run = (cmd: string, args: string[]): string => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

/** The unsigned inputs: a still as PNG and JPEG, and one second of H.264 with AAC. */
export async function makeSources(dir: string): Promise<void> {
  await sharp(Buffer.from(art)).png().toFile(`${dir}/source.png`);
  await sharp(Buffer.from(art)).jpeg({ quality: 90 }).toFile(`${dir}/source.jpg`);
  run("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=25:d=1", "-f", "lavfi", "-i", "sine=440:d=1", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart", `${dir}/source.mp4`]);
}

/** Decoded content as one comparable string: pixels for a still, one hash per video frame and audio packet for a clip. */
export async function decoded(path: string): Promise<string> {
  if (path.endsWith(".mp4")) return run("ffmpeg", ["-v", "error", "-i", path, "-map", "0:v", "-map", "0:a", "-f", "framemd5", "-"]);
  const { data, info } = await sharp(path).raw().toBuffer({ resolveWithObject: true });
  return `${info.width}x${info.height}x${info.channels} ${createHash("sha256").update(data).digest("hex")}`;
}

export const videoFrames = (path: string): number => Number(run("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v", "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", path]).trim().replace(",", ""));

/** Copy a file with the lowest bit of one byte flipped. */
export function flip(from: string, to: string, at: (bytes: Buffer) => number): void {
  const bytes = readFileSync(from);
  const index = at(bytes);
  const value = bytes[index];
  if (index < 100 || value === undefined) throw new Error(`no byte to change in ${from}`);
  bytes[index] = value ^ 1;
  writeFileSync(to, bytes);
}

/** A byte that belongs to the picture, in the unsigned part of the format. */
export const pictureByte: Record<Ext, (bytes: Buffer) => number> = {
  png: (b) => b.lastIndexOf("IDAT") + 200,
  jpg: (b) => b.length - 300,
  mp4: (b) => b.indexOf("mdat") + 5000,
};
