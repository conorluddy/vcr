// Drawing code shared by pureimage (Node) and Chromium's canvas (browser). No imports: the browser loads this file as text.
export const WIDTH = 160;
export const HEIGHT = 100;

const star = (ctx, cx, cy, r) => {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
    ctx[i ? "lineTo" : "moveTo"](cx + r * Math.cos(a), cy + r * Math.sin(a));
  }
  ctx.closePath();
};
const zigzag = (ctx, x, y) => {
  ctx.beginPath();
  ctx.moveTo(x, y + 50);
  ctx.lineTo(x + 18, y);
  ctx.lineTo(x + 36, y + 50);
};
const stops = (gradient, ...colours) => {
  colours.forEach((c, i) => gradient.addColorStop(i / (colours.length - 1), c));
  return gradient;
};
const font = (ctx, size, prefix = "") => {
  ctx.textRendering = "geometricPrecision"; // stops Chromium rounding advances; pureimage never rounds them
  ctx.font = `${prefix} ${size}px Inter`.trim();
};

// `sprite` is a 16 x 16 opaque image, `ghost` the same with varying alpha.
export const cases = {
  "initial-canvas": { raw: true, draw: () => {} },
  "rect-whole-pixels": { draw: (c) => { c.fillStyle = "#e4572e"; c.fillRect(20, 15, 90, 60); c.clearRect(40, 30, 20, 20); } },
  "rect-fractional": { smooth: true, draw: (c) => { c.fillStyle = "#e4572e"; c.fillRect(20.5, 15.5, 90, 60); } },
  "path-nonzero": { smooth: true, draw: (c) => { c.fillStyle = "#17bebb"; star(c, 80, 52, 45); c.fill(); } },
  "path-evenodd": { draw: (c) => { c.fillStyle = "#17bebb"; star(c, 80, 52, 45); c.fill("evenodd"); } },
  "arc-ellipse": { smooth: true, draw: (c) => { c.fillStyle = "#2e4057"; c.beginPath(); c.arc(45, 50, 32.5, 0, Math.PI * 1.5); c.lineTo(45, 50); c.fill(); c.beginPath(); c.ellipse(115, 50, 36, 18, 0.5, 0, Math.PI * 2); c.fill(); } },
  "arcTo-roundRect": { draw: (c) => { c.fillStyle = "#2e4057"; c.beginPath(); c.roundRect(10, 10, 60, 80, [20, 5]); c.fill(); c.beginPath(); c.moveTo(90, 85); c.arcTo(120, 5, 150, 85, 14); c.lineTo(150, 85); c.fill(); } },
  "curves": { draw: (c) => { c.fillStyle = "#7768ae"; c.beginPath(); c.moveTo(10, 80); c.quadraticCurveTo(40, -20, 75, 80); c.fill(); c.beginPath(); c.moveTo(85, 50); c.bezierCurveTo(95, -20, 145, 120, 152, 40); c.lineTo(120, 92); c.fill(); } },
  "path2d-svg": { draw: (c, r) => { c.fillStyle = "#7768ae"; c.fill(new r.Path2D("M20 80 C 20 10 90 10 90 80 Z M110 20 h30 v50 a15 15 0 0 1 -30 0 z")); } },
  "line-joins": { draw: (c) => { c.strokeStyle = "#111"; c.lineWidth = 12; ["miter", "round", "bevel"].forEach((j, i) => { c.lineJoin = j; zigzag(c, 14 + i * 50, 28); c.stroke(); }); } },
  "miter-limit": { draw: (c) => { c.strokeStyle = "#111"; c.lineWidth = 10; [10, 2].forEach((m, i) => { c.miterLimit = m; zigzag(c, 25 + i * 70, 35); c.stroke(); }); } },
  "line-caps": { draw: (c) => { c.strokeStyle = "#111"; c.lineWidth = 16; ["butt", "round", "square"].forEach((k, i) => { c.lineCap = k; c.beginPath(); c.moveTo(30, 20 + i * 30); c.lineTo(130, 20 + i * 30); c.stroke(); }); } },
  "stroke-curve": { smooth: true, draw: (c) => { c.strokeStyle = "#111"; c.lineWidth = 7; c.beginPath(); c.arc(45, 50, 30, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.moveTo(90, 80); c.bezierCurveTo(100, -10, 140, 110, 150, 20); c.stroke(); } },
  "hairline-shallow": { smooth: true, draw: (c) => { c.strokeStyle = "#000"; c.lineWidth = 1; c.beginPath(); c.moveTo(5, 20); c.lineTo(155, 32); c.stroke(); } },
  "line-dash": { draw: (c) => { c.setLineDash([12, 6]); c.lineWidth = 5; c.beginPath(); c.moveTo(10, 50); c.lineTo(150, 50); c.stroke(); } },
  "gradient-linear": { draw: (c) => { c.fillStyle = stops(c.createLinearGradient(10, 10, 150, 90), "#ff0055", "#ffee00", "#0055ff"); c.fillRect(0, 0, 160, 100); } },
  "gradient-radial": { draw: (c) => { c.fillStyle = stops(c.createRadialGradient(70, 45, 8, 80, 50, 48), "#fff", "#0055ff", "#001122"); c.fillRect(0, 0, 160, 100); } },
  "gradient-conic": { draw: (c) => { c.fillStyle = stops(c.createConicGradient(0.4, 80, 50), "#ff0055", "#00cc88", "#ff0055"); c.fillRect(0, 0, 160, 100); } },
  "gradient-fade-out": { draw: (c) => { c.fillStyle = stops(c.createLinearGradient(0, 0, 160, 0), "rgba(255,0,0,1)", "rgba(0,0,255,0)"); c.fillRect(0, 0, 160, 100); } },
  "gradient-stroke": { draw: (c) => { c.strokeStyle = stops(c.createLinearGradient(20, 0, 140, 0), "#ff0055", "#0055ff"); c.lineWidth = 20; c.strokeRect(20, 20, 120, 60); } },
  "alpha": { draw: (c) => { c.globalAlpha = 0.5; c.fillStyle = "#ff0000"; c.fillRect(10, 10, 80, 60); c.fillStyle = "rgba(0,0,255,0.5)"; c.fillRect(50, 30, 80, 60); } },
  "clip-rect": { draw: (c) => { c.beginPath(); c.rect(30, 20, 100, 60); c.clip(); c.fillStyle = "#17bebb"; c.fillRect(0, 0, 160, 100); } },
  "clip-circle": { smooth: true, draw: (c) => { c.beginPath(); c.arc(80, 50, 40, 0, Math.PI * 2); c.clip(); c.fillStyle = "#17bebb"; c.fillRect(0, 0, 160, 100); } },
  "clip-nested": { draw: (c) => { c.save(); c.beginPath(); c.arc(60, 50, 40, 0, Math.PI * 2); c.clip(); c.save(); c.beginPath(); c.arc(100, 50, 40, 0, Math.PI * 2); c.clip(); c.fillStyle = "#e4572e"; c.fillRect(0, 0, 160, 100); c.restore(); c.fillStyle = "#17bebb"; c.fillRect(20, 40, 25, 20); c.restore(); c.fillRect(145, 5, 10, 10); } },
  "transforms": { smooth: true, draw: (c) => { c.fillStyle = "#2e4057"; c.translate(50, 50); c.rotate(0.4); c.scale(1.5, 0.8); c.fillRect(-20, -20, 40, 40); c.setTransform(1, 0.3, -0.4, 1, 110, 10); c.fillRect(0, 0, 40, 40); } },
  "stroke-scaled": { draw: (c) => { c.strokeStyle = "#111"; c.lineWidth = 6; c.scale(3, 1); c.beginPath(); c.arc(26, 50, 18, 0, Math.PI * 2); c.stroke(); } },
  "save-restore": { draw: (c) => { c.fillStyle = "#ff0000"; c.lineWidth = 9; c.save(); c.fillStyle = "#0000ff"; c.lineWidth = 2; c.globalAlpha = 0.3; c.translate(70, 0); c.fillRect(10, 10, 40, 40); c.restore(); c.fillRect(10, 10, 40, 40); c.strokeRect(20, 65, 100, 20); } },
  "image-1to1": { draw: (c, r) => { c.drawImage(r.sprite, 20, 20); c.drawImage(r.ghost, 60, 20); c.globalAlpha = 0.5; c.drawImage(r.sprite, 100, 20); } },
  "image-crop": { draw: (c, r) => { c.drawImage(r.sprite, 4, 4, 8, 8, 30, 30, 8, 8); } },
  "image-upscale": { draw: (c, r) => { c.drawImage(r.sprite, 10, 10, 80, 80); } },
  "image-upscale-nearest": { draw: (c, r) => { c.imageSmoothingEnabled = false; c.drawImage(r.sprite, 10, 10, 80, 80); } },
  "image-downscale": { draw: (c, r) => { c.drawImage(r.stripes, 20, 20, 37, 37); } },
  "image-rotated": { smooth: true, draw: (c, r) => { c.imageSmoothingEnabled = false; c.translate(80, 50); c.rotate(0.5); c.drawImage(r.sprite, -32, -32, 64, 64); } },
  "image-mirrored": { draw: (c, r) => { c.imageSmoothingEnabled = false; c.translate(100, 10); c.scale(-1, 1); c.drawImage(r.sprite, 0, 0, 64, 64); } },
  "pattern": { draw: (c, r) => { c.fillStyle = c.createPattern(r.sprite, "repeat"); c.fillRect(8, 8, 140, 80); } },
  "putImageData": { draw: (c) => { c.fillStyle = "#e4572e"; c.fillRect(10, 10, 30, 30); const d = c.getImageData(10, 10, 30, 30); c.putImageData(d, 90, 50); } },
  "smoothing-off-shapes": { draw: (c) => { c.imageSmoothingEnabled = false; c.fillStyle = "#000"; c.beginPath(); c.arc(80, 50, 40.3, 0, Math.PI * 2); c.fill(); } },
  "text": { smooth: true, draw: (c) => { font(c, 34); c.fillStyle = "#111"; c.fillText("Hamburg", 6, 60); } },
  "text-kerned": { draw: (c) => { font(c, 40); c.fillStyle = "#111"; c.fillText("AVATo", 4, 62); } },
  "text-kerning-none": { draw: (c) => { font(c, 40); c.fontKerning = "none"; c.fillText("AVATo", 4, 62); } },
  "text-align-right": { draw: (c) => { font(c, 40); c.textAlign = "right"; c.fillText("AVATo", 152, 62); } },
  "text-align-centre": { draw: (c) => { font(c, 40); c.textAlign = "center"; c.fillText("AVATo", 80, 62); } },
  "text-baselines": { smooth: true, draw: (c) => { font(c, 26); ["top", "middle", "bottom", "hanging"].forEach((b, i) => { c.textBaseline = b; c.fillText("Hx", 4 + i * 39, 50); }); } },
  "text-letter-spacing": { draw: (c) => { font(c, 24); c.letterSpacing = "6px"; c.fillText("Hamburg", 4, 60); } },
  "text-stroke": { smooth: true, draw: (c) => { font(c, 48); c.lineWidth = 2; c.strokeText("Bog", 20, 66); } },
  "text-max-width": { draw: (c) => { font(c, 34); c.fillText("Hamburg", 10, 60, 90); } },
  "text-bold": { draw: (c) => { font(c, 34, "bold"); c.fillText("Hamb", 6, 60); } },
  "text-pt-size": { draw: (c) => { c.textRendering = "geometricPrecision"; c.font = "30pt Inter"; c.fillText("Hag", 6, 60); } },
  "text-keeps-path": { draw: (c) => { font(c, 20); c.fillStyle = "#e4572e"; c.beginPath(); c.rect(60, 50, 80, 40); c.fillText("Hi", 6, 30); c.fill(); } },
  "shadow": { draw: (c) => { c.shadowColor = "#000"; c.shadowBlur = 8; c.shadowOffsetX = 10; c.shadowOffsetY = 10; c.fillStyle = "#e4572e"; c.fillRect(30, 20, 70, 40); } },
  "filter-blur": { draw: (c) => { c.filter = "blur(4px)"; c.fillStyle = "#e4572e"; c.fillRect(30, 20, 70, 40); } },
};

// Deliberately wrong versions of "path-nonzero" and "rect-whole-pixels": the comparison has to reject them.
export const controls = {
  "path-nonzero": (c) => { c.translate(3, 0); cases["path-nonzero"].draw(c); },
  "rect-whole-pixels": (c) => { c.fillStyle = "#e44b2e"; c.fillRect(20, 15, 90, 60); c.clearRect(40, 30, 20, 20); },
};

export const operations = ["source-over", "source-in", "source-out", "source-atop", "destination-over", "destination-in", "destination-out", "destination-atop", "lighter", "copy", "xor", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity"];
export const operationCase = (op) => (c) => {
  c.fillStyle = "rgba(200,120,40,0.8)";
  c.fillRect(20, 20, 80, 50);
  c.globalCompositeOperation = op;
  c.fillStyle = "rgba(60,90,220,0.6)";
  c.fillRect(60, 40, 80, 50);
};

// Each setting is applied before the same drawing. "Ignored" means: reads back, same pixels here, different pixels in Chromium.
export const settings = {
  shadowBlur: (c) => { c.shadowColor = "#000"; c.shadowBlur = 8; },
  filter: (c) => { c.filter = "blur(4px)"; },
  fontKerning: (c) => { c.fontKerning = "none"; },
  fontVariantCaps: (c) => { c.fontVariantCaps = "small-caps"; },
  letterSpacing: (c) => { c.letterSpacing = "4px"; },
  wordSpacing: (c) => { c.wordSpacing = "12px"; },
  "font (bold)": (c) => { c.font = "bold 40px Inter"; },
  "font (italic)": (c) => { c.font = "italic 40px Inter"; },
  imageSmoothingEnabled: (c) => { c.imageSmoothingEnabled = false; },
  globalAlpha: (c) => { c.globalAlpha = 0.5; },
};
export const settingDraw = (set) => (c, r) => {
  font(c, 40);
  if (set) set(c);
  c.fillText("AV To", 4, 45);
  c.drawImage(r.sprite, 20, 55, 40, 40);
};

export const measured = ["Hamburg", "AVATo", "office"];

// The sequence uses only features the cases check. Everything comes from the frame number.
export const FRAMES = 24;
export const SEQUENCE = { width: 320, height: 180 };
export const drawFrame = (c, r, frame) => {
  const t = frame / FRAMES;
  c.clearRect(0, 0, 320, 180);
  c.fillStyle = stops(c.createLinearGradient(0, 0, 320, 180), "#10243e", "#2e4057");
  c.fillRect(0, 0, 320, 180);
  c.fillStyle = "#17bebb";
  c.beginPath();
  c.arc(60 + 200 * t, 60, 28, 0, Math.PI * 2);
  c.fill();
  c.save();
  c.translate(250, 120);
  c.rotate(t * Math.PI);
  c.fillStyle = "#e4572e";
  c.beginPath();
  c.rect(-24, -24, 48, 48);
  c.fill();
  c.restore();
  c.strokeStyle = "#ffc914";
  c.lineWidth = 6;
  c.lineCap = "round";
  c.beginPath();
  c.arc(60, 125, 32, -Math.PI / 2, -Math.PI / 2 + 0.01 + t * Math.PI * 1.9);
  c.stroke();
  c.globalAlpha = Math.min(1, t * 2);
  font(c, 32);
  c.fillStyle = "#ffffff";
  c.fillText(`Frame ${frame}`, 105, 140);
  c.globalAlpha = 1;
};
