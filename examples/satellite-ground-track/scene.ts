import land from 'world-atlas/land-110m.json' with { type: 'json' };
import elements from './elements.json' with { type: 'json' };
import { DURATION, HEIGHT, MAP, MS_PER_SECOND, toPixel, WIDTH } from './map.js';
import { epochMs, groundPoint, groundTrack, loadTle, splitAtAntimeridian } from './track.js';

/** Set by capture.ts to draw the wrong input: a track that is not broken at 180 degrees. */
const host = window as unknown as { __unsplit?: boolean };
const canvas = document.querySelector('canvas')!;
const ctx = canvas.getContext('2d')!;
const satellites = elements.map((e) => ({ ...e, satrec: loadTle(e.line1, e.line2) }));

// TopoJSON arcs are delta-encoded integers; in the land file every arc is a coastline.
const { scale, translate } = land.transform as { scale: [number, number]; translate: [number, number] };
const coast = (land.arcs as [number, number][][]).map((arc) => {
  let x = 0;
  let y = 0;
  return arc.map(([dx, dy]): [number, number] => {
    x += dx;
    y += dy;
    return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
  });
});

function path(points: readonly (readonly [number, number])[]): void {
  points.forEach(([lon, lat], i) => (i === 0 ? ctx.moveTo(...toPixel(lon, lat)) : ctx.lineTo(...toPixel(lon, lat))));
}

function seek(seconds: number): void {
  const elapsed = Math.round(seconds * MS_PER_SECOND);
  ctx.fillStyle = '#0a1020';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = '#111b33';
  ctx.fillRect(MAP.x, MAP.y, MAP.w, MAP.h);
  ctx.beginPath();
  for (let lon = -150; lon <= 150; lon += 30) path([[lon, -90], [lon, 90]]);
  for (let lat = -60; lat <= 60; lat += 30) path([[-180, lat], [180, lat]]);
  ctx.strokeStyle = '#22304f';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  for (const arc of coast) {
    // Some coastline arcs also cross 180 degrees: lift the pen there.
    arc.forEach(([lon, lat], i) => (i === 0 || Math.abs(lon - arc[i - 1]![0]) > 180 ? ctx.moveTo(...toPixel(lon, lat)) : ctx.lineTo(...toPixel(lon, lat))));
  }
  ctx.strokeStyle = '#7f8fb0';
  ctx.stroke();

  satellites.forEach((s, i) => {
    const now = epochMs(s.satrec) + elapsed;
    const track = groundTrack(s.satrec, now - s.trailMinutes * 60_000, now);
    ctx.beginPath();
    for (const piece of host.__unsplit ? [track] : splitAtAntimeridian(track)) path(piece.map((p) => [p.lon, p.lat]));
    ctx.strokeStyle = s.colour;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.font = '600 18px sans-serif';
    ctx.fillStyle = s.colour;
    ctx.fillText(s.name, 20 + i * 200, 46);
  });
  // Dots last, so none is hidden by another satellite's track.
  for (const s of satellites) {
    const p = groundPoint(s.satrec, epochMs(s.satrec) + elapsed);
    ctx.beginPath();
    ctx.arc(...toPixel(p.lon, p.lat), 9, 0, 2 * Math.PI);
    ctx.fillStyle = s.colour;
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`each satellite at its own epoch + ${(elapsed / 3_600_000).toFixed(1)} h`, 900, 46);
}
seek(0);
Object.assign(window, { __scene: { duration: DURATION, seek } });
