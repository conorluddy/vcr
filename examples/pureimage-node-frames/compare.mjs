// Pixel comparison and exact-geometry helpers.
export const premultiply = (data) => {
  const out = new Float64Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    for (let k = 0; k < 3; k++) out[i + k] = (data[i + k] * alpha) / 255;
    out[i + 3] = alpha;
  }
  return out;
};

/** "same" within 3; "edge" if every channel is within 8 of what the reference has within one pixel; "near" if at most 0.1 % of pixels fail that; otherwise "wrong". */
export function compare(actualBytes, referenceBytes, width) {
  const actual = premultiply(actualBytes);
  const reference = premultiply(referenceBytes);
  const height = actual.length / 4 / width;
  let max = 0;
  let outside = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let bad = false;
    for (let k = 0; k < 4; k++) {
      const value = actual[(y * width + x) * 4 + k];
      const difference = Math.abs(value - reference[(y * width + x) * 4 + k]);
      max = Math.max(max, difference);
      if (difference <= 8 || bad) continue;
      let low = 255;
      let high = 0;
      for (let j = Math.max(0, y - 1); j <= Math.min(height - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(width - 1, x + 1); i++) {
        const near = reference[(j * width + i) * 4 + k];
        low = Math.min(low, near);
        high = Math.max(high, near);
      }
      bad = value < low - 8 || value > high + 8;
    }
    if (bad) outside++;
  }
  const verdict = max <= 3 ? "same" : outside === 0 ? "edge" : outside <= (width * height) / 1000 ? "near" : "wrong";
  return { verdict, max_difference: Math.round(max), pixels_outside: outside };
}

/** Covered area in pixels: the sum of alpha. */
export const area = (data) => { let sum = 0; for (let i = 3; i < data.length; i += 4) sum += data[i]; return sum / 255; };

/** Leftmost and rightmost column with any ink. */
export function inkColumns(data, width) {
  let left = Infinity;
  let right = -1;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) { const x = ((i - 3) / 4) % width; left = Math.min(left, x); right = Math.max(right, x); }
  return { left, right };
}
