/* --------------------------------------------------------------------------
 * Loadouts — what a player takes into free-for-all, each part on its own
 * --------------------------------------------------------------------------
 * A loadout: { id, name, role, primary, secondary, frags, perk, body, streaks }
 *   primary, secondary   ids of Config.WEAPONS          perk   an id of PERKS
 *   frags                how many it carries            body   an id of BODIES: health and speed, always together
 *   streaks              the killstreak rewards it can earn (ids of Config.MATCH.streaks, which says at how many kills)
 *
 * Pure data and functions (the server's tests load this file in Node). What a perk does is where it happens:
 * ask Player.hasPerk(id), never which loadout it is. The perks of zombies are others (P.perks).
 *
 * API: LOADOUTS (the six ready-made ones, the classes of old), PERKS, BODIES, loadoutById(id), bodyOf(loadout),
 *      copyLoadout(loadout), sameLoadout(a, b)
 * ------------------------------------------------------------------------ */

export const PERKS = Object.freeze({
  sleight:  { name: 'Sleight of hand', desc: 'Reloads 25% faster.' },
  steady:   { name: 'Steady aim',      desc: 'Faster aiming, less scope sway, longer breath hold.' },
  marathon: { name: 'Marathon',        desc: 'Faster sprint, longer slides, quicker weapon swaps.' },
  flak:     { name: 'Flak jacket',     desc: 'Takes 50% less explosive damage.' },
  danger:   { name: 'Danger close',    desc: 'Carries 3 frags with a larger blast radius.' },   // (the third frag is the loadout's own `frags`)
  silence:  { name: 'Dead silence',    desc: 'Quiet footsteps that bots cannot hear.' }
});

/** Body types: health, and a multiplier on every speed. */
export const BODIES = Object.freeze({
  light:   { hp: 90,  speed: 1.01 },
  lean:    { hp: 95,  speed: 0.91 },
  agile:   { hp: 100, speed: 0.99 },
  regular: { hp: 100, speed: 0.95 },
  sturdy:  { hp: 110, speed: 0.97 },
  heavy:   { hp: 130, speed: 0.84 }
});

const ALL = ['uav', 'afterburner', 'bombcar', 'airstrike'];

export const LOADOUTS = Object.freeze([
  { id: 'soldier',  name: 'A320 Striker',  role: 'Rifleman',    primary: 'm4a1', secondary: 'usp',    frags: 2, perk: 'sleight',  body: 'regular', streaks: ALL },
  { id: 'sniper',   name: 'A350 Marksman', role: 'Sniper',      primary: 'awp',  secondary: 'glock',  frags: 2, perk: 'steady',   body: 'lean',    streaks: ALL },
  { id: 'scout',    name: 'A220 Recon',    role: 'Rusher',      primary: 'mp5k', secondary: 'glock',  frags: 2, perk: 'marathon', body: 'light',   streaks: ALL },
  { id: 'heavy',    name: 'A380 Heavy',    role: 'Gunner',      primary: 'm249', secondary: 'deagle', frags: 2, perk: 'flak',     body: 'heavy',   streaks: ALL },
  { id: 'breacher', name: 'A330 Breacher', role: 'Entry',       primary: 'm870', secondary: 'deagle', frags: 3, perk: 'danger',   body: 'sturdy',  streaks: ALL },
  { id: 'specops',  name: 'Beluga Ghost',  role: 'Infiltrator', primary: 'aug',  secondary: 'usp',    frags: 2, perk: 'silence',  body: 'agile',   streaks: ALL }
]);

export const loadoutById = (id) => LOADOUTS.find((l) => l.id === id) || LOADOUTS[0];
export const bodyOf = (loadout) => BODIES[loadout.body];

/** A copy of its own: editing the original doesn't touch it. */
export const copyLoadout = (l) => ({ ...l, streaks: [...l.streaks] });

/** The same in every part, whatever order the rewards are in. The id alone says nothing: a loadout can be edited. */
export const sameLoadout = (a, b) => !!a && !!b && ['id', 'name', 'primary', 'secondary', 'frags', 'perk', 'body'].every((k) => a[k] === b[k])
  && a.streaks.length === b.streaks.length && a.streaks.every((s) => b.streaks.includes(s));
