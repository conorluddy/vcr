// Chromium side: runs every case on a real canvas and returns raw pixels.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { fontFile, images, kernedFontFile } from "./node-canvas.mjs";

export async function openReference() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.route("**/*", (route) => route.abort()); // offline: everything is injected below
  const module = readFileSync(new URL("cases.mjs", import.meta.url), "utf8");
  await page.evaluate(async ({ module, fonts, images }) => {
    const lib = await import(URL.createObjectURL(new Blob([module], { type: "text/javascript" })));
    for (const [family, weight, base64] of fonts) {
      const face = new FontFace(family, Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)), { weight });
      document.fonts.add(await face.load());
    }
    const resources = { Path2D };
    for (const [name, { size, data }] of Object.entries(images)) {
      const canvas = new OffscreenCanvas(size, size);
      canvas.getContext("2d").putImageData(new ImageData(Uint8ClampedArray.from(data), size), 0, 0);
      resources[name] = canvas;
    }
    const base64 = (bytes) => {
      let text = "";
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(text);
    };
    window.draw = ({ kind, name, width, height }) => {
      const ctx = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
      const draw = {
        case: () => lib.cases[name].draw(ctx, resources),
        operation: () => lib.operationCase(name)(ctx),
        setting: () => lib.settingDraw(lib.settings[name])(ctx, resources),
        frame: () => lib.drawFrame(ctx, resources, name),
      }[kind];
      draw();
      return base64(ctx.getImageData(0, 0, width, height).data);
    };
    window.measure = (family) => lib.measured.map((text) => {
      const ctx = new OffscreenCanvas(10, 10).getContext("2d");
      ctx.textRendering = "geometricPrecision";
      ctx.font = `40px ${family}`;
      return ctx.measureText(text).width;
    });
    window.jpegGrey = async () => { // half transparent white, saved as JPEG by the browser
      const canvas = new OffscreenCanvas(16, 16);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.fillRect(0, 0, 16, 16);
      const bitmap = await createImageBitmap(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.95 }));
      const back = new OffscreenCanvas(16, 16).getContext("2d");
      back.drawImage(bitmap, 0, 0);
      return back.getImageData(0, 0, 1, 1).data[0];
    };
    window.missing = (names) => names.filter((n) => !(n in CanvasRenderingContext2D.prototype));
  }, { module, fonts: [["Inter", 400, fontFile(400)], ["Inter", 700, fontFile(700)], ["Kerned", 400, kernedFontFile]].map(([family, weight, file]) => [family, String(weight), readFileSync(file).toString("base64")]), images: images() });
  return {
    version: browser.version(),
    draw: async (kind, name, { width, height }) => Buffer.from(await page.evaluate((a) => window.draw(a), { kind, name, width, height }), "base64"),
    measure: (family) => page.evaluate((f) => window.measure(f), family),
    jpegGrey: () => page.evaluate(() => window.jpegGrey()),
    missing: (names) => page.evaluate((n) => window.missing(n), names),
    close: () => browser.close(),
  };
}
