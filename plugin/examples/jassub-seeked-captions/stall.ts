// Test aid: an optional busy-wait before every message, so a slow render can be produced on purpose.
const stallMs = Number(new URL(self.location.href).searchParams.get("stall") ?? 0);
if (stallMs > 0) {
  self.addEventListener("message", () => {
    const until = performance.now() + stallMs;
    while (performance.now() < until);
  });
}
export {};
