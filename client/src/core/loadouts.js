/* --------------------------------------------------------------------------
 * Loadouts — what a player takes into free-for-all, each part on its own
 * --------------------------------------------------------------------------
 * A loadout: { id, name, primary, secondary, perk, body, streaks }
 *   primary, secondary   ids of Config.WEAPONS (PRIMARIES, SECONDARIES)
 *   perk                 an id of PERKS
 *   body                 an id of BODIES: health and speed, always together
 *   streaks              REWARDS_PICKED of STREAKS, the killstreak rewards it can earn (Config.MATCH.streaks says at how many kills)
 * Its frags aren't a choice: fragsOf(loadout), more with Danger close. Every part is open to everyone, whatever their level.
 *
 * Pure data and functions (the server's tests load this file in Node). What a perk does is where it happens:
 * ask Player.hasPerk(id), never which loadout it is. The perks of zombies are others (P.perks).
 * The player's own loadouts, and which one is picked, are kept by match/my-loadouts.js.
 *
 * API: DEFAULT_LOADOUT (what everyone's first loadout is until they change it), PRIMARIES, SECONDARIES, PERKS,
 *      PERK_NUMBERS, perkNumber(perk, what), BODIES, STREAKS, MAX_OWN, REWARDS_PICKED, NAME_MAX, bodyOf(loadout), fragsOf(loadout), copyLoadout(loadout), sameLoadout(a, b),
 *      cleanName(text), cleanLoadout(input, id)
 * ------------------------------------------------------------------------ */

export const PERKS = Object.freeze({
  sleight:  { name: 'Sleight of hand', desc: 'Reloads 25% faster.' },
  steady:   { name: 'Steady aim',      desc: 'Faster aiming, less scope sway, longer breath hold.' },
  marathon: { name: 'Marathon',        desc: 'Faster sprint, longer slides, quicker weapon swaps.' },
  flak:     { name: 'Flak jacket',     desc: 'Takes 50% less explosive damage.' },
  danger:   { name: 'Danger close',    desc: 'Carries 3 frags with a larger blast radius.' },
  silence:  { name: 'Dead silence',    desc: 'Quiet footsteps that bots cannot hear.' }
});

/** What the perks change: the number without the perk, and with it. The game and the Edit loadout screen both read these. */
export const PERK_NUMBERS = Object.freeze({
  reload:      { perk: 'sleight',  without: 1,    with: 0.75 },   // × the reload's time
  aim:         { perk: 'steady',   without: 1,    with: 1.3 },    // × the speed of aiming
  sway:        { perk: 'steady',   without: 1,    with: 0.5 },    // × the scope's sway
  breath:      { perk: 'steady',   without: 4,    with: 6 },      // s of holding it
  bolt:        { perk: 'steady',   without: 1,    with: 0.88 },   // s to work a sniper's bolt
  draw:        { perk: 'marathon', without: 0.38, with: 0.24 },   // s to take out a gun
  slide:       { perk: 'marathon', without: 0.75, with: 0.95 },   // s of a slide (its faster sprint: Config.PHYS.marathonMult)
  blast:       { perk: 'flak',     without: 1,    with: 0.5 },    // × the damage of explosions
  frags:       { perk: 'danger',   without: 2,    with: 3 },
  blastRadius: { perk: 'danger',   without: 7,    with: 8.5 },    // m, a frag's
  steps:       { perk: 'silence',  without: 1,    with: 0.42 }    // × the footsteps' volume
});
export const perkNumber = (perk, what) => (PERK_NUMBERS[what].perk === perk ? PERK_NUMBERS[what].with : PERK_NUMBERS[what].without);

/** Body types: health, and a multiplier on every speed. More of one is always less of the other. */
export const BODIES = Object.freeze({
  light:   { name: 'Light',   hp: 90,  speed: 1.01 },
  regular: { name: 'Regular', hp: 100, speed: 0.95 },
  sturdy:  { name: 'Sturdy',  hp: 110, speed: 0.91 },
  heavy:   { name: 'Heavy',   hp: 130, speed: 0.84 }
});

export const PRIMARIES = Object.freeze(['m4a1', 'aug', 'mp5k', 'm249', 'awp', 'm870']);
export const SECONDARIES = Object.freeze(['usp', 'glock', 'deagle']);
export const STREAKS = Object.freeze(['uav', 'afterburner', 'bombcar', 'airstrike']);

/** How many loadouts of their own a player can save, the rewards each has, and its longest name. */
export const MAX_OWN = 5, REWARDS_PICKED = 3, NAME_MAX = 18;

export const DEFAULT_LOADOUT = Object.freeze({
  id: 'default', name: 'A320 Striker', primary: 'm4a1', secondary: 'usp', perk: 'sleight', body: 'regular',
  streaks: Object.freeze(['uav', 'afterburner', 'bombcar'])
});

export const bodyOf = (loadout) => BODIES[loadout.body];
export const fragsOf = (loadout) => perkNumber(loadout.perk, 'frags');

/** A copy of its own: editing the original doesn't touch it. */
export const copyLoadout = (l) => ({ ...l, streaks: [...l.streaks] });

/** The same in every part, whatever order the rewards are in. The id alone says nothing: a loadout can be edited. */
export const sameLoadout = (a, b) => !!a && !!b && ['id', 'name', 'primary', 'secondary', 'perk', 'body'].every((k) => a[k] === b[k])
  && a.streaks.length === b.streaks.length && a.streaks.every((s) => b.streaks.includes(s));

/** A name as it is kept: one line, no control characters, not too long. '' when nothing is left. */
export const cleanName = (text) => (typeof text === 'string' ? Array.from(text.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim()).slice(0, NAME_MAX).join('').trim() : '');

/** A saved loadout made safe: a part that isn't one any more becomes the default's. null when it isn't a loadout at all. */
export function cleanLoadout(input, id) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const d = DEFAULT_LOADOUT, pick = (v, all, fallback) => (all.includes(v) ? v : fallback);
  const rewards = Array.isArray(input.streaks) ? STREAKS.filter((s) => input.streaks.includes(s)) : [];
  return {
    id, name: cleanName(input.name) || 'Loadout',
    primary: pick(input.primary, PRIMARIES, d.primary), secondary: pick(input.secondary, SECONDARIES, d.secondary),
    perk: pick(input.perk, Object.keys(PERKS), d.perk), body: pick(input.body, Object.keys(BODIES), d.body),
    streaks: rewards.length === REWARDS_PICKED ? rewards : [...d.streaks]
  };
}
