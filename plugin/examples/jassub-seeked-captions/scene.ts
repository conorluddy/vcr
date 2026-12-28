// ASS captions on a transparent canvas, drawn by JASSUB at the time asked for.
import JASSUB from "jassub";

const WIDTH = 640;
const HEIGHT = 360;
const WASM = "./node_modules/jassub/dist/wasm/";
/** A time at which the track has something on screen: the drawn rectangle, which needs no font. */
const WARM_UP_SECONDS = 2.8;
const FONT = "./node_modules/@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2";

export interface LoadOptions {
  track?: string;
  stallMs?: number;
  withFont?: boolean;
  warmUp?: boolean;
}

declare global {
  interface Window {
    __scene: { duration: number; seek: (seconds: number) => void; whenSettled: () => Promise<void> };
    __load: (options?: LoadOptions) => Promise<void>;
    __rawRender: (seconds: number) => Promise<void>;
  }
}

const absolute = (path: string): string => new URL(path, document.baseURI).href;
let captions: JASSUB | undefined;
let settled: Promise<void> = Promise.resolve();

const render = (seconds: number): Promise<void> =>
  captions!.manualRender({ expectedDisplayTime: 0, mediaTime: seconds, width: WIDTH, height: HEIGHT } as Parameters<JASSUB["manualRender"]>[0]);

/** Resolves once the drawing is visible to this thread, not merely sent by the worker. */
async function inkVisible(canvas: HTMLCanvasElement): Promise<void> {
  const probe = new OffscreenCanvas(WIDTH, HEIGHT).getContext("2d", { willReadFrequently: true })!;
  const deadline = performance.now() + 5000;
  while (performance.now() < deadline) {
    probe.clearRect(0, 0, WIDTH, HEIGHT);
    probe.drawImage(canvas, 0, 0);
    if (probe.getImageData(0, 0, WIDTH, HEIGHT).data.some((value) => value > 0)) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("JASSUB drew nothing at the warm-up time");
}

// A canvas can be handed to a worker once, so each load gets a new canvas and a new JASSUB.
window.__load = async ({ track, stallMs = 0, withFont = true, warmUp = true } = {}) => {
  await captions?.destroy();
  const canvas = document.createElement("canvas");
  document.body.replaceChildren(canvas);
  captions = new JASSUB({
    canvas,
    subContent: track ?? (await (await fetch("captions.ass")).text()),
    workerUrl: absolute(`output/worker.js?stall=${stallMs}`),
    wasmUrl: absolute(`${WASM}jassub-worker.wasm`),
    wasmWorkerUrl: absolute(`${WASM}jassub-worker.js`),
    modernWasmUrl: absolute(`${WASM}jassub-worker-modern.wasm`),
    modernWasmWorkerUrl: absolute(`${WASM}jassub-worker-modern.js`),
    fonts: withFont ? [absolute(FONT)] : [],
    defaultFont: "Archivo Black",
    queryFonts: false,
  });
  await captions.ready;
  await render(warmUp ? WARM_UP_SECONDS : 0);
  // The very first draw can reach the page long after its promise resolves, so wait until the page can see it.
  if (warmUp) await inkVisible(canvas);
  settled = Promise.resolve();
};

window.__rawRender = render;
await window.__load();

window.__scene = {
  duration: 3,
  seek(seconds) {
    // Renders are queued: a manualRender that finds JASSUB busy returns before its frame is drawn.
    settled = settled.then(() => render(seconds));
  },
  whenSettled: () => settled,
};
