import type { CanvasFactory, default as CloudLayout, PlacedWord } from "d3-cloud";

export interface Word { text: string; size: number }
export interface Position extends Word { x: number; y: number; rotate: number }
export interface CloudOptions {
  canvas?: CanvasFactory;
  random?: () => number;
  box?: [number, number];
  padding?: number;
  rotate?: (word: Word, index: number) => number;
  font?: string;
  overflow?: boolean;
  sort?: boolean;
  strategy?: "archimedean" | "rectangular";
}
export interface Cloud { layout: CloudLayout; placed: PlacedWord[]; dropped: Array<{ text: string; reason: "no-room" | "no-sprite" }> }
export const FAMILY: string;
export const BOX: [number, number];
export const WORDS: Word[];
export function seeded(seed: number): () => number;
export const level: (word: Word, index: number) => number;
export const turned: (word: Word, index: number) => number;
export function makeCloud(words: Word[], options?: CloudOptions): Cloud;
export function fitCloud(words: Word[], options: Omit<CloudOptions, "random"> & { seed: number }): Cloud & { scale: number };
export function plain(placed: PlacedWord[]): Position[];
