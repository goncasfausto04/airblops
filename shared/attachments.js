/**
 * Weapon attachments: what each one is, how many kills with a gun open it on that gun, the guns it fits
 * and what it does to a gun's numbers. Pure data and functions, shared like skins.js; attachments are
 * never bought, so the server has nothing to decide (the kills it keeps per gun are all: gunKills in
 * progress.js), and which ones are on a gun is the browser's business (client/src/match/armoury.js).
 * How they look is client/src/weapons/attachments.js.
 *
 *   ATTACHMENTS                       { [id]: { slot, name, kills, up, down, pistol? } }, in the order they open
 *                                     (pistol: { up, down } said instead on a pistol)
 *   SIGHTS                            names of every sight, the guns' own ones included (iron, scope)
 *   FITS                              { [gun]: { sight: [own, ...others], muzzle, mag, grip? } }: muzzle true when the
 *                                     muzzle devices fit, mag the rounds of
 *                                     an extended magazine (0: none fits), grip true for the vertical foregrip
 *   SLOTS                             ['sight', 'muzzle', 'mag', 'grip']
 *   attachmentsOpened(gun, from, to)  ids of the attachments that fit the gun and open between from (not
 *                                     included) and to kills with it
 *   choices(gun, slot)                what can go in a slot of that gun: [null (its own part), ...ids]
 *   fits(gun, slot, id)               can it go there? (null, its own part, always can)
 *   unlocked(id, kills)               open after that many kills with the gun? (null always is)
 *   cleanPicks(gun, picks, kills)     { sight, muzzle, mag, grip } with only what fits and is open (null: its own)
 *   applyAttachments(def, picks)      a copy of Config.WEAPONS[gun] changed by the picks (or def itself if none)
 *
 * Each attachment has a downside (the flash hider's is only the slot it takes), so using a gun more gives a
 * choice rather than a better gun. A gun's
 * own sight is iron sights (the AWP's is its scope, the Kar98k's a 4x ACOG) and its numbers are tuned with it: putting it back
 * changes nothing, and it is never locked. Iron sights are an attachment only on those two. The AWP's every
 * sight but the scope makes it aim like a rifle (no scope view, no breath hold: `unscoped` below).
 */
export const SLOTS = Object.freeze(['sight', 'muzzle', 'mag', 'grip']);

export const ATTACHMENTS = Object.freeze({
  flashhider: { slot: 'muzzle', name: 'Flash hider', kills: 5, up: 'Hardly any flash in your view.', down: 'Takes the muzzle: no suppressor or compensator.' },
  reddot: { slot: 'sight', name: 'Red dot', kills: 10, up: 'Aims faster.', down: 'No zoom.', pistol: { up: 'Steadier aim.', down: 'Aims slower.' } },
  iron: { slot: 'sight', name: 'Iron sights', kills: 15, up: 'Sees the whole field.', down: 'No zoom.' },
  suppressor: { slot: 'muzzle', name: 'Suppressor', kills: 25, up: 'Quiet, no flash, off the minimap.', down: 'Less range.' },
  foregrip: { slot: 'grip', name: 'Vertical foregrip', kills: 30, up: 'Less vertical recoil.', down: 'Slightly slower movement.' },
  extmag: { slot: 'mag', name: 'Extended magazine', kills: 40, up: 'More rounds.', down: 'Slower reload.' },
  holo: { slot: 'sight', name: 'Holographic sight', kills: 60, up: 'Steadier aim, a little zoom.', down: 'Aims a little slower.' },
  compensator: { slot: 'muzzle', name: 'Compensator', kills: 80, up: 'Much less recoil.', down: 'Aims a little slower, and a bigger flash.' },
  acog: { slot: 'sight', name: 'ACOG', kills: 110, up: 'Real zoom.', down: 'Aims slower.' }
});

/** The muzzle slot's devices, in the order they open. */
const MUZZLES = ['flashhider', 'suppressor', 'compensator'];

/** Every sight's name, the guns' own ones too. */
export const SIGHTS = Object.freeze({ iron: 'Iron sights', scope: 'Sniper scope', reddot: 'Red dot', holo: 'Holographic sight', acog: 'ACOG' });

export const FITS = Object.freeze({
  m4a1: { grip: true, sight: ['iron', 'reddot', 'holo', 'acog'], muzzle: true, mag: 45 },
  aug: { sight: ['iron', 'reddot', 'holo', 'acog'], muzzle: true, mag: 42 },
  scar: { grip: true, sight: ['iron', 'reddot', 'holo', 'acog'], muzzle: true, mag: 30 },
  g3: { sight: ['iron', 'reddot', 'holo', 'acog'], muzzle: true, mag: 30 },
  mp5k: { sight: ['iron', 'reddot', 'holo', 'acog'], muzzle: true, mag: 45 },
  ump45: { sight: ['iron', 'reddot', 'holo', 'acog'], muzzle: true, mag: 40 },
  bizon: { sight: ['iron', 'reddot', 'holo', 'acog'], muzzle: true, mag: 0 },
  m249: { grip: true, sight: ['iron', 'reddot', 'holo', 'acog'], muzzle: true, mag: 0 },
  negev: { grip: true, sight: ['iron', 'reddot', 'holo', 'acog'], muzzle: true, mag: 0 },
  awp: { sight: ['scope', 'iron', 'reddot', 'holo', 'acog'], muzzle: true, mag: 8 },
  kar98k: { sight: ['acog', 'iron', 'reddot', 'holo'], muzzle: true, mag: 0 },
  m870: { sight: ['iron', 'reddot', 'holo', 'acog'], muzzle: true, mag: 0 },
  spas12: { sight: ['iron', 'reddot', 'holo', 'acog'], muzzle: true, mag: 0 },
  deagle: { sight: ['iron', 'reddot'], muzzle: true, mag: 10 },
  usp: { sight: ['iron', 'reddot'], muzzle: true, mag: 18 },
  glock: { sight: ['iron', 'reddot'], muzzle: true, mag: 33 },
  fiveseven: { sight: ['iron', 'reddot'], muzzle: true, mag: 30 }
});

/**
 * What each one does to the numbers (core/config.js's weapon fields): × multiplies, = sets.
 * A pistol's red dot is a small one on the slide: clearer to aim with, slower to find.
 */
const EFFECTS = {
  reddot: { adsTime: 0.9 },
  reddotPistol: { adsTime: 1.1, spreadAds: 0.85 },
  holo: { adsTime: 1.05, spreadAds: 0.85, adsFov: 0.93 },
  acog: { adsTime: 1.35, '=adsFov': 22.5 },
  // the AWP without its scope (then its sight's own): no scope view or breath hold, but as slow to aim and as
  // wild from the hip as with it (sniperHip), so it never becomes a one-shot rifle
  unscoped: { '=adsFov': 58, '=spreadAds': 0.0015, '=isSniper': false, '=sniperHip': true },
  // the Kar98k without its ACOG: a rifle's field of view and speed to aim again (then its sight's own)
  noAcog: { adsTime: 0.75, '=adsFov': 54 },
  suppressor: { rangeStart: 0.8, rangeEnd: 0.8, damageMin: 0.9, '=suppressed': true },
  foregrip: { recoilKick: 0.85, moveMult: 0.97 },
  extmag: { reloadTime: 1.2, reloadEmptyTime: 1.2 },
  flashhider: {},
  compensator: { recoilKick: 0.78, recoilSide: 0.7, adsTime: 1.05 }
};

export function attachmentsOpened(gun, from, to) {
  return Object.keys(ATTACHMENTS).filter((id) => from < ATTACHMENTS[id].kills && ATTACHMENTS[id].kills <= to &&
    SLOTS.some((slot) => choices(gun, slot).includes(id)));
}

const fit = (gun) => (Object.hasOwn(FITS, gun) ? FITS[gun] : null);

export function choices(gun, slot) {
  const f = fit(gun);
  if (!f) return [null];
  if (slot === 'sight') return [null, ...f.sight.slice(1)];
  if (slot === 'muzzle') return f.muzzle ? [null, ...MUZZLES] : [null];
  if (slot === 'grip' && f.grip) return [null, 'foregrip'];
  if (slot === 'mag') return f.mag ? [null, 'extmag'] : [null];
  return [null];
}

export const fits = (gun, slot, id) => id === null || choices(gun, slot).includes(id);
export const unlocked = (id, kills) => id === null || (Object.hasOwn(ATTACHMENTS, id) && kills >= ATTACHMENTS[id].kills);

export function cleanPicks(gun, picks, kills) {
  const out = { sight: null, muzzle: null, mag: null, grip: null };
  if (!picks || typeof picks !== 'object') return out;
  for (const slot of SLOTS) {
    const id = Object.hasOwn(picks, slot) ? picks[slot] : null;
    if (typeof id === 'string' && fits(gun, slot, id) && unlocked(id, kills)) out[slot] = id;
  }
  return out;
}

export function applyAttachments(def, picks) {
  const f = fit(def.id);
  if (!f || !picks || !SLOTS.some((s) => picks[s] && fits(def.id, s, picks[s]))) return def;
  const out = { ...def };
  const apply = (fx) => {
    for (const [k, v] of Object.entries(fx)) {
      if (k[0] === '=') out[k.slice(1)] = v;
      else if (typeof out[k] === 'number') out[k] *= v;
    }
  };
  if (picks.sight && fits(def.id, 'sight', picks.sight)) {
    if (f.sight[0] === 'scope') apply(EFFECTS.unscoped);
    else if (f.sight[0] === 'acog') apply(EFFECTS.noAcog);
    const fx = EFFECTS[picks.sight === 'reddot' && def.pistol ? 'reddotPistol' : picks.sight];
    if (fx) apply(fx);
    out.sight = picks.sight;
  }
  if (picks.muzzle && fits(def.id, 'muzzle', picks.muzzle)) {
    apply(EFFECTS[picks.muzzle]);
    if (out.suppressed && def.suppressedDamage) [out.damage, out.damageMin] = def.suppressedDamage;   // (the Kar98k: a suppressed chest shot kills only up close)
  }
  if (picks.grip === 'foregrip' && f.grip) apply(EFFECTS.foregrip);
  if (picks.mag === 'extmag' && f.mag) { apply(EFFECTS.extmag); out.magSize = f.mag; }
  return out;
}
