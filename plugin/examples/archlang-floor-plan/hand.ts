// Both states of plan.arch, worked out by hand from its text. Millimetres, y down.
// Outer walls are 200 thick and centred on the 9000 x 6000 outline, partitions 100 thick.
export type Rect = [x0: number, y0: number, x1: number, y1: number];
export type Dim = [axis: "x" | "y", from: number, to: number];
export type Door = { gap: Rect; width: number; tip: Rect };
export type State = { split: number; solids: Rect[]; doors: Record<string, Door>; windows: Record<string, Rect>; clear: Record<string, Rect>; dims: Dim[] };

const ring: Rect[] = [[-100, -100, 9100, 100], [-100, 5900, 9100, 6100], [-100, -100, 100, 6100], [8900, -100, 9100, 6100]];
const entry: Door = { gap: [1050, 5900, 1950, 6100], width: 900, tip: [100, 100, 5350, 5900] };
// The 9200 and 6200 totals, the opening chains and the room depths that SPLIT must not touch.
const still: Dim[] = [
  ["x", -100, 1050], ["x", 1050, 1950], ["x", 1950, 9100], ["x", -100, 9100], ["x", -100, 9100],
  ["y", -100, 2000], ["y", 2000, 4000], ["y", 4000, 6100], ["y", -100, 6100], ["y", -100, 6100],
  ["y", -100, 4500], ["y", 4500, 5100], ["y", 5100, 6100],
  ["y", 0, 3600], ["y", 0, 3600], ["y", 3600, 6000], ["y", 3600, 6000], ["y", -100, 100],
];

export const A: State = {
  split: 5400,
  solids: [...ring, [5350, 100, 5450, 5900], [5450, 3550, 8900, 3650]],
  doors: {
    entry,
    bed_door: { gap: [5350, 2500, 5450, 3300], width: 800, tip: [5450, 100, 8900, 3550] },
    bath_door: { gap: [5350, 4400, 5450, 5200], width: 800, tip: [5450, 3650, 8900, 5900] },
  },
  windows: { win_w: [-100, 2000, 100, 4000], win_n: [6450, -100, 7950, 100], win_e: [8900, 4500, 9100, 5100] },
  clear: { Living: [100, 100, 5350, 5900], Bedroom: [5450, 100, 8900, 3550], Bath: [5450, 3650, 8900, 5900] },
  dims: [...still, ["x", -100, 6450], ["x", 6450, 7950], ["x", 7950, 9100], ["x", 0, 5400], ["x", 0, 5400], ["x", 5400, 9000], ["x", 5400, 9000], ["x", 5350, 5450]],
};

export const B: State = {
  split: 4600,
  solids: [...ring, [4550, 100, 4650, 5900], [4650, 3550, 8900, 3650]],
  doors: {
    entry: { ...entry, tip: [100, 100, 4550, 5900] },
    bed_door: { gap: [4550, 2500, 4650, 3300], width: 800, tip: [4650, 100, 8900, 3550] },
    bath_door: { gap: [4550, 4400, 4650, 5200], width: 800, tip: [4650, 3650, 8900, 5900] },
  },
  windows: { win_w: [-100, 2000, 100, 4000], win_n: [6050, -100, 7550, 100], win_e: [8900, 4500, 9100, 5100] },
  clear: { Living: [100, 100, 4550, 5900], Bedroom: [4650, 100, 8900, 3550], Bath: [4650, 3650, 8900, 5900] },
  dims: [...still, ["x", -100, 6050], ["x", 6050, 7550], ["x", 7550, 9100], ["x", 0, 4600], ["x", 0, 4600], ["x", 4600, 9000], ["x", 4600, 9000], ["x", 4550, 4650]],
};

// Walls for the positions in between, for the slide.
export const wallsAt = (split: number): { solids: Rect[]; openings: Rect[] } => {
  const middle = split + (9000 - split) / 2;
  return {
    solids: [...ring, [split - 50, 100, split + 50, 5900], [split + 50, 3550, 8900, 3650]],
    openings: [entry.gap, [split - 50, 2500, split + 50, 3300], [split - 50, 4400, split + 50, 5200], [-100, 2000, 100, 4000], [middle - 750, -100, middle + 750, 100], [8900, 4500, 9100, 5100]],
  };
};
