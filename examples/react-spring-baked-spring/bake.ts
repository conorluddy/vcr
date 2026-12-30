// Runs a real react-spring SpringValue to rest ahead of time and returns its position for every millisecond.
// The frame loop is driven by hand: react-spring's clock and frame scheduler are replaced, and each update is
// released one at a time. Nothing here reads a wall clock.
import { Globals, SpringValue } from "@react-spring/web";

// === TYPES ===

export type SpringConfig = { tension: number; friction: number; mass: number };
export type BakedSpring = {
  /** Position at each whole millisecond of simulated time, index 0 to durationMs. */
  samples: number[];
  /** Simulated millisecond at which react-spring reported the spring idle, or null if it never did. */
  idleAtMs: number | null;
};

// === PUBLIC API ===

/**
 * In react-spring 10.1.2 the first update after a spring starts always advances by 16.667 ms, whatever the clock says
 * (rafz `update`), and the solver integrates in whole 1 ms steps, `Math.ceil(dt)` of them (core `advance`). So the
 * first update is 17 ms of physics, and an update released 1 ms later is exactly 1 ms.
 */
export const FIRST_UPDATE_SIMULATED_MS = 17;

export async function bakeSpring(config: SpringConfig, durationMs: number): Promise<BakedSpring> {
  const spring = new SpringValue(0, { config });
  void spring.start(1);
  await waitForPendingFrame();

  const samples: number[] = [0];
  let idleAtMs: number | null = null;
  while (samples.length <= durationMs) {
    const isFirstUpdate = samples.length === 1;
    clockMs += 1;
    releasePendingFrame();
    const position = spring.get();
    if (isFirstUpdate) {
      // Milliseconds 1 to 16 were never observed; only the value at 17 ms is real. Fill the gap linearly.
      for (let ms = 1; ms <= FIRST_UPDATE_SIMULATED_MS; ms++) samples.push((position * ms) / FIRST_UPDATE_SIMULATED_MS);
    } else {
      samples.push(position);
    }
    if (spring.idle) {
      idleAtMs = samples.length - 1;
      while (samples.length <= durationMs) samples.push(position);
    }
  }
  if (idleAtMs === null) spring.stop();
  drainFrameLoop();
  return { samples: samples.slice(0, durationMs + 1), idleAtMs };
}

/** Position at any time by linear interpolation between millisecond samples. */
export function sampleAt(samples: number[], seconds: number): number {
  const ms = Math.min(samples.length - 1, Math.max(0, seconds * 1000));
  const lower = Math.floor(ms);
  const upper = Math.min(samples.length - 1, lower + 1);
  const lowerValue = samples[lower] ?? 0;
  const upperValue = samples[upper] ?? lowerValue;
  return lowerValue + (upperValue - lowerValue) * (ms - lower);
}

// === FRAME LOOP ===

// Starts above zero: rafz reads a previous timestamp of 0 as "no previous frame".
let clockMs = 1000;
let pendingFrame: (() => void) | undefined;
Globals.assign({
  now: () => clockMs,
  requestAnimationFrame: (frame: () => void) => {
    pendingFrame = frame;
    return 0;
  },
});

function releasePendingFrame(): void {
  const frame = pendingFrame;
  if (!frame) throw new Error("react-spring scheduled no frame; the spring is not running, so there is nothing to sample");
  pendingFrame = undefined;
  frame();
}

/**
 * rafz only resets its timestamp when it stops, and it stops one update after the last spring goes idle. Left warm,
 * the next spring's first update advances by the clock (1 ms here) instead of the fixed 16.667 ms, and its table
 * comes out 16 ms early. Releasing the leftover frames lets the loop stop, so every bake starts cold.
 */
function drainFrameLoop(): void {
  for (let release = 0; release < 10 && pendingFrame; release++) {
    clockMs += 1;
    releasePendingFrame();
  }
  if (pendingFrame) throw new Error("react-spring's frame loop is still scheduling frames after the spring went idle; something else is animating");
}

async function waitForPendingFrame(): Promise<void> {
  for (let attempt = 0; attempt < 20 && !pendingFrame; attempt++) await Promise.resolve();
  if (!pendingFrame) throw new Error("react-spring did not schedule a frame within 20 microtasks of start(); the start path changed");
}
