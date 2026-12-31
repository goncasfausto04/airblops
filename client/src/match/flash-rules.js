/**
 * The flash grenade: the numbers and the pure rules (no game state, so tools/match/flash.test.mjs can run them alone).
 *
 * How long someone is blinded depends on how far they are from the burst and how much they were looking at it.
 * Whether anything stands in between is match.js's to check. It never hurts anyone.
 *
 * API
 *   FLASH                        how many are carried, fuse (s), distances (m), the longest blinding (s), how far bots hear it (m)
 *   strength(dist, facing)       0..1: facing is the cosine between where they look and the burst (1 straight at it, -1 behind)
 *   whiteness(left)              0..1: how white the screen is with `left` seconds to go (full, then clearing)
 */
export const FLASH = Object.freeze({
  carried: 1, fuse: 1.5,
  full: 5, reach: 22,        // full strength up to the first, nothing past the second
  behind: 0.25,              // what is left of it with your back turned
  time: 3.2, clears: 1.6,    // the longest it lasts, and the part of it the sight takes to come back
  least: 0.08,               // weaker than this is nothing at all
  noise: 30
});

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function strength(dist, facing) {
  const near = clamp01((FLASH.reach - dist) / (FLASH.reach - FLASH.full));
  const seen = FLASH.behind + (1 - FLASH.behind) * clamp01((facing + 0.2) / 0.7);   // on the screen (within 60°): all of it
  const s = near * seen;
  return s < FLASH.least ? 0 : s;
}

export function whiteness(left) {
  const k = clamp01(left / FLASH.clears);
  return k * k * (3 - 2 * k);
}
