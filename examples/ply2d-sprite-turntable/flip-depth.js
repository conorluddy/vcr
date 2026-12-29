import { createVolume } from "ply2d";

/** Undoes the 0.1.1 import fault: rebuilds a volume with its depth axis reversed, keeping colour, material and glow. */
export function flipDepth(volume) {
  const { w, l, h, occ, rgb, mat, emi } = volume;
  const builder = createVolume(w, l, h, { name: volume.name });
  for (let z = 0; z < h; z++) for (let y = 0; y < l; y++) for (let x = 0; x < w; x++) {
    const i = (z * l + y) * w + x;
    if (occ[i]) builder.set(x, l - 1 - y, z, [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]], mat[i], emi[i] !== 0);
  }
  return builder.build({ normals: true });
}
