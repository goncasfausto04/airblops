/* ==========================================================================
 * The numbers and pure rules of a bot that fights with the knife (no imports: node can test it).
 * How it moves and stabs is in bots.js; the damage and the reach are the player's own (Config.WEAPONS.m9).
 *
 *   KNIFE                      speeds (m/s), times (s) and distances (m)
 *   sameLevel(a, b)            whether two feet heights are close enough for a stab
 *   stabChance(o)              0..1, for { skill, speed, sliding, airborne, flinch } (speed: the target's)
 *   stabPause(skill, rnd)      seconds from one stab to the next (rnd 0..1)
 *   isBackstab(dx, dz, yaw)    a stab going (dx, dz), a unit direction, into someone facing yaw
 *   chase(c, target, dist, dt) keeps c = { of, best, t }; true once the target has not come any closer for a while
 * ========================================================================== */
export const KNIFE = {
  run: 6.3, circle: 3, cruise: 5, route: 4.4,   // (the player walks at 6 and sprints at 8.5)
  swing: 0.36, strike: 0.13,                    // the whole stab; when in it the blade lands (as the player's)
  close: 1.25,                                  // near enough: circle instead of running into them
  level: 1.8,                                   // more height than this between two people is another floor
  upperReach: 9,                                // on an upper level there are no paths: only straight at someone this near
  routeNear: 6,                                 // an elevated route passing this near someone upstairs is worth climbing
  giveUp: 4, skip: 6, skipLevel: 12             // a chase that gets nowhere, and how long that person is left alone
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const sameLevel = (a, b) => Math.abs(a - b) < KNIFE.level;

export function stabChance({ skill, speed = 0, sliding = false, airborne = false, flinch = 0 }) {
  let p = 0.7 * skill;
  if (speed > 6.5) p *= 0.7; else if (speed > 3) p *= 0.85;
  if (sliding) p *= 0.75;
  if (airborne) p *= 0.8;
  p *= Math.max(0.4, 1 - flinch * 0.6);
  return clamp(p, 0.12, 0.9);
}

export const stabPause = (skill, rnd) => Math.max(0.45, (0.65 + rnd * 0.4) / clamp(skill, 0.5, 1.6));

export const isBackstab = (dx, dz, yaw) => dx * -Math.sin(yaw) + dz * -Math.cos(yaw) > 0.45;

export function chase(c, target, dist, dt) {
  if (c.of !== target) { c.of = target; c.best = dist; c.t = 0; return false; }
  if (dist < c.best - 0.5) { c.best = dist; c.t = 0; return false; }
  c.t += dt;
  return c.t > KNIFE.giveUp;
}
