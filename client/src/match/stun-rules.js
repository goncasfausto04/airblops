/**
 * The stun grenade: the numbers and the pure rules (no game state, so tools/match/stun.test.mjs can run them alone).
 *
 * It hurts nobody and takes nobody's sight: whoever is caught walks and turns slowly and sways for a few seconds.
 * Looking away doesn't help (that is the flash grenade's), but it reaches much less far.
 * Whether anything stands in between is match.js's to check.
 *
 * API
 *   STUN                         how many are carried, fuse (s), distances (m), the longest it lasts (s), what is left of legs and hands
 *   stunSeconds(dist)            how long someone that far from the burst is dazed (0: out of reach)
 *   daze(left)                   0..1: how dazed someone is with `left` seconds to go (full, then wearing off)
 *   slowed(amount, least)        what is left of a speed: 1 when fine, `least` when fully dazed
 */
export const STUN = Object.freeze({
  carried: 1, fuse: 1.5,
  full: 3, reach: 9,         // full strength up to the first, nothing past the second
  time: 4, clears: 1.8,      // the longest it lasts, and the part of it that wears off gradually
  least: 0.6,                // shorter than this is nothing at all
  move: 0.4, turn: 0.45,     // legs and hands, fully dazed
  noSprint: 0.25,            // more dazed than this: no sprint, slide or jump
  botAim: 0.25, botHold: 0.9,   // a dazed bot's accuracy, and how long it stops shooting for (s)
  noise: 30                  // how far bots hear it (m)
});

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function stunSeconds(dist) {
  const s = STUN.time * clamp01((STUN.reach - dist) / (STUN.reach - STUN.full));
  return s < STUN.least ? 0 : s;
}

export function daze(left) {
  const k = clamp01(left / STUN.clears);
  return k * k * (3 - 2 * k);
}

export const slowed = (amount, least) => 1 - (1 - least) * amount;
