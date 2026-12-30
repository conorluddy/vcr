// A box whose x position is a spring's position, baked ahead of time (bake.ts) and looked up from t on every seek.
import { bakeSpring, sampleAt, type SpringConfig } from "./bake.js";

const DURATION_S = 3;
const SPRING: SpringConfig = { tension: 180, friction: 12, mass: 1 };
const START_X_PX = 200;
const TRAVEL_PX = 600;

const first = await bakeSpring(SPRING, DURATION_S * 1000);
const second = await bakeSpring(SPRING, DURATION_S * 1000);
const box = document.getElementById("box") as HTMLDivElement;

const seek = (seconds: number): void => {
  box.style.transform = `translateX(${TRAVEL_PX * sampleAt(first.samples, seconds)}px)`;
};
seek(0);

const sceneWindow = window as unknown as { __bake: unknown; __scene: unknown };
sceneWindow.__bake = {
  config: SPRING,
  start_x_px: START_X_PX,
  travel_px: TRAVEL_PX,
  samples: first.samples,
  idle_at_ms: first.idleAtMs,
  second_bake_identical: first.idleAtMs === second.idleAtMs && first.samples.length === second.samples.length && first.samples.every((value, index) => value === second.samples[index]),
};
sceneWindow.__scene = { duration: DURATION_S, seek };
