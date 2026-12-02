import type { AssetId, VariantId, WorkspaceId } from "../domain/ids";
import { asId } from "../domain/ids";
import type { Brief } from "../domain/studio.types";
import type { DrawingContext } from "./drawing.types";
import type { GenerationRequest } from "./generator.types";

// Test helpers: a recording 2D context and request builders.

export interface RecordedCall {
  method: string;
  args: readonly unknown[];
  font: string;
}

export interface RecordingContext extends DrawingContext {
  calls: RecordedCall[];
  textDrawn(): string[];
}

export function createRecordingContext(): RecordingContext {
  const calls: RecordedCall[] = [];
  const state = { font: '10px "Georgia"' };
  const record =
    (method: string) =>
    (...args: unknown[]): void => {
      calls.push({ method, args, font: state.font });
    };
  const context = {
    calls,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    textBaseline: "alphabetic",
    get font() {
      return state.font;
    },
    set font(value: string) {
      state.font = value;
    },
    measureText(text: string) {
      const sizePx = Number(/(\d+(?:\.\d+)?)px/.exec(state.font)?.[1] ?? 10);
      return { width: text.length * sizePx * 0.5 } as TextMetrics;
    },
    textDrawn: () => calls.filter((call) => call.method === "fillText").map((call) => String(call.args[0])),
  } as unknown as RecordingContext;
  for (const method of [
    "save",
    "restore",
    "translate",
    "scale",
    "rotate",
    "beginPath",
    "rect",
    "clip",
    "ellipse",
    "arc",
    "fill",
    "stroke",
    "fillRect",
    "fillText",
    "drawImage",
  ]) {
    (context as unknown as Record<string, unknown>)[method] = record(method);
  }
  return context;
}

export function createBrief(overrides: Partial<Brief> = {}): Brief {
  return {
    direction: "A poster",
    requiredCopy: ["Open Studio", "Saturday 14 June, Dublin"],
    canvas: { widthPx: 1080, heightPx: 1350 },
    assets: [],
    batchSize: 10,
    ...overrides,
  };
}

export function createRequest(overrides: Partial<GenerationRequest> = {}): GenerationRequest {
  return {
    brief: createBrief(),
    direction: "",
    variantNumber: 1,
    roundSeed: 42,
    siblingSeeds: [],
    judgments: [],
    ...overrides,
  };
}

export function variantId(number: number): VariantId {
  return asId<VariantId>(`variant-${number}`);
}

export function assetId(name: string): AssetId {
  return asId<AssetId>(name);
}

export const workspaceId = asId<WorkspaceId>("workspace-1");
