/**
 * What one hit on another player can be, by the weapon's name in the `hit` message: the numbers of
 * client/src/core/config.js (WEAPONS) and match/match.js (blasts), which the server can't import (a change in client/
 * alone doesn't redeploy it). server/test/referee.test.js fails when a gun there and its row here differ.
 *
 *   HIT_LIMITS[name] = { body, head, every }   most damage of one hit (a shotgun's pellets arrive as one), the same
 *                      for a headshot, seconds between shots. Also: melee (only from close by), blast, burst (hits that
 *                      may come together, where that isn't about fire rate), modes (the only room modes it exists in)
 *   MAX_HIT            the protocol's own limit for a hit (sanitizeGameMessage)
 */
export const MAX_HIT = 300;

const gun = (damage, headMult, every, pellets = 1) => ({
  body: Math.min(MAX_HIT, damage * pellets), head: Math.min(MAX_HIT, Math.ceil(damage * pellets * headMult)), every
});

export const HIT_LIMITS = Object.freeze({
  'M4A1': gun(30, 1.8, 0.082),
  'AUG': gun(31, 1.8, 0.088),
  'SCAR-H': gun(34, 1.8, 0.108),
  'G3': gun(42, 1.8, 0.12),
  'MP5K': gun(25, 1.6, 0.066),
  'UMP45': gun(34, 1.5, 0.105),
  'PP-Bizon': gun(26, 1.6, 0.084),
  'M249': gun(28, 1.6, 0.074),
  'Negev': gun(24, 1.6, 0.063),
  'AWP': gun(115, 2.5, 1.25),
  'Kar98k': gun(130, 2, 1.1),
  'M870': gun(24, 1.35, 0.82, 9),
  'SPAS-12': gun(19, 1.3, 0.3, 8),
  'Desert Eagle': gun(56, 2.2, 0.30),
  'USP': gun(34, 2.1, 0.14),
  'Glock 17': gun(26, 2, 0.11),
  'Five-seveN': gun(28, 2, 0.125),
  'Zephyr': { ...gun(800, 1.5, 0.22), modes: ['ffa'] },        // only from the admin panel's gun spawner
  'Shuriken': { ...gun(999, 1, 0.26), modes: ['ffa'] },
  'Knife': { body: 100, head: 100, every: 0.42, melee: true },
  'Knife (backstab)': { body: 200, head: 200, every: 0.42, melee: true },
  'Frag grenade': { body: 116, head: 116, every: 2, burst: 6, blast: true, modes: ['ffa', 'ar'] },       // 160 x 0.72 at its centre
  'Sticky charge': { body: 144, head: 144, every: 2, burst: 4, blast: true, modes: ['ffa'] },   // 200 x 0.72, all of it on whoever wears it
  'Bomb car': { body: 145, head: 145, every: 5, burst: 2, blast: true, modes: ['ffa'] },   // 200 x 0.72; one blast each
  'A400M airstrike': { body: 173, head: 173, every: 3, burst: 8, blast: true, modes: ['ffa', 'ar'] }     // 240 x 0.72; six bombs in a second
});
