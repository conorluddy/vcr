// What the parameters should mean, written from the original sfxr formulas. Imports nothing from jsfxr.
const SUPER = 8;
const RATE = 44100;
export const SQUARE = 0, SAW = 1, SINE = 2, NOISE = 3;

const played = (period) => (SUPER * RATE) / Math.floor(period);
const stage = (p = 0) => Math.round(p * p * 100000);

export function expected(p, vol = 0.25) {
  const period = 100 / (p.p_base_freq ** 2 + 0.001);
  const [a, s, d] = [stage(p.p_env_attack), stage(p.p_env_sustain), stage(p.p_env_decay)];
  const amplitude = p.wave_type === SQUARE ? 0.5 : 1;
  const punch = p.p_env_punch ?? 0;
  const level = 2 * amplitude * (Math.exp(vol) - 1);
  const arp = p.p_arp_mod ? { at: (1 - p.p_arp_speed) ** 2 * 20000 + 32, hz: played(period * (1 - 0.9 * p.p_arp_mod ** 2)) } : null;
  const db = (x) => 20 * Math.log10(x);
  // Relative level of harmonics 2 and 3; null means the series has none. Saw with duty 0 is a symmetric triangle.
  const harmonics = p.wave_type === SQUARE ? [null, db(1 / 3)]
    : p.wave_type === SINE ? [null, null]
    : p.p_duty === 1 ? [db(1 / 2), db(1 / 3)] : [null, db(1 / 9)];
  return {
    nominalHz: (SUPER * RATE) / period, hz: played(period), arp, harmonics,
    samples: a + s + d, stages: { a, s, d }, level, punch, peak: level * (1 + 2 * punch),
    nullHz: 32 * played(period),
  };
}
