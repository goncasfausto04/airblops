/**
 * The sticky charge: its numbers (no game state, so a test can read them alone).
 *
 * The lethal grenade one can take instead of the frags, in free-for-all only. It flies like a grenade but holds on to
 * the first thing it touches, a wall, a ceiling, a window or a person, and goes off STICKY.fuse later. One instead of
 * two, and a smaller blast than a frag's, but whoever carries it takes all of it.
 *
 *   carried, radius      how many a life, and its blast (m); [without, with] the Danger close perk
 *   damage               at its centre (players take 0.72 of it, like any blast: server/src/hit-limits.js)
 *   gravity              of its flight (m/s²)
 *   fuse, flight         s from touching something to the blast; and the longest it flies without touching anything
 */
export const STICKY = Object.freeze({
  name: 'Sticky charge',
  carried: Object.freeze([1, 2]), radius: Object.freeze([5, 6]),
  damage: 200, gravity: 14, fuse: 1.5, flight: 4
});

/** Seconds to the next beep with `left` to go: slow at first, then faster and faster. */
export const beepGap = (left) => Math.max(0.07, left * 0.24);
