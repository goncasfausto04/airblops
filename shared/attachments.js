/**
 * Weapon attachments: what each one is, the guns it fits and what it does to a gun's numbers. Every one is open
 * to everyone from the start. Pure data and functions, shared like skins.js; which ones are on a gun is the
 * browser's business (client/src/match/armoury.js). How they look is client/src/weapons/attachments.js.
 *
 *   ATTACHMENTS                       { [id]: { slot, name, note? } } (note: what its numbers don't say; the menus work
 *                                     out the rest for each gun, client/src/app/gun-stats.js)
 *   SIGHTS                            names of every sight, the guns' own ones included (iron, scope)
 *   FITS                              { [gun]: { sight: [own, ...others], muzzle, mag, grip? } }: muzzle true when the
 *                                     muzzle devices fit, mag the rounds of
 *                                     an extended magazine (0: none fits), grip true for the vertical foregrip
 *   SLOTS                             ['sight', 'muzzle', 'mag', 'grip']
 *   choices(gun, slot)                what can go in a slot of that gun: [null (its own part), ...ids]
 *   fits(gun, slot, id)               can it go there? (null, its own part, always can)
 *   cleanPicks(gun, picks)            { sight, muzzle, mag, grip } with only what fits (null: its own)
 *   applyAttachments(def, picks)      a copy of Config.WEAPONS[gun] changed by the picks (or def itself if none)
 *
 * Each attachment changes the gun enough to feel it, for better and for worse, so they give a choice rather than a
 * better gun (server/test/attachments.test.js: every one moves the menus' bars both ways, on every gun it fits).
 * None raises a gun's damage or its rate of fire: the server drops hits over server/src/hit-limits.js. A gun's
 * own sight is iron sights (the AWP's is its scope, the Kar98k's a 4x ACOG) and its numbers are tuned with it: putting it back
 * changes nothing. Iron sights are an attachment only on those two. The AWP's every
 * sight but the scope makes it aim like a rifle (no scope view, no breath hold: `unscoped` below).
 */
export const SLOTS = Object.freeze(['sight', 'muzzle', 'mag', 'grip']);

export const ATTACHMENTS = Object.freeze({
  flashhider: { slot: 'muzzle', name: 'Flash hider', note: 'Hardly any flash in your view.' },
  reddot: { slot: 'sight', name: 'Red dot' },
  iron: { slot: 'sight', name: 'Iron sights', note: 'Sees the whole field.' },
  suppressor: { slot: 'muzzle', name: 'Suppressor', note: 'Quiet, no flash, off the minimap.' },
  foregrip: { slot: 'grip', name: 'Vertical foregrip' },
  extmag: { slot: 'mag', name: 'Extended magazine' },
  holo: { slot: 'sight', name: 'Holographic sight' },
  compensator: { slot: 'muzzle', name: 'Compensator', note: 'A bigger flash.' },
  acog: { slot: 'sight', name: 'ACOG', note: 'You aim through the sight itself, with everything around it in view.' }
});

/** The muzzle slot's devices, in the order they are listed. */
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
  reddot: { adsTime: 0.8, spreadHip: 1.2 },
  reddotPistol: { adsTime: 1.15, spreadAds: 0.6, recoilKick: 0.88 },
  holo: { adsTime: 1.1, spreadAds: 0.6, recoilKick: 0.9, adsFov: 0.9 },
  acog: { adsTime: 1.35, spreadAds: 0.5, moveMult: 0.97, '=adsFov': 22.5 },
  iron: { adsTime: 0.9, moveMult: 1.02 },
  // the AWP without its scope (then its sight's own): no scope view or breath hold, but about as slow to aim and as
  // wild from the hip as with it (sniperHip), so it never becomes a one-shot rifle
  unscoped: { adsTime: 1.1, moveMult: 1.04, '=adsFov': 58, '=spreadAds': 0.0015, '=isSniper': false, '=sniperHip': true },
  // the Kar98k without its ACOG: a rifle's field of view, aim and speed to aim again (then its sight's own)
  noAcog: { adsTime: 0.83, '=adsFov': 54, '=spreadAds': 0.0012 },
  suppressor: { rangeStart: 0.8, rangeEnd: 0.8, damageMin: 0.88, recoilKick: 0.92, adsTime: 1.08, '=suppressed': true },
  foregrip: { recoilKick: 0.75, spreadHip: 0.88, moveMult: 0.97 },
  extmag: { reloadTime: 1.25, reloadEmptyTime: 1.25, adsTime: 1.06, moveMult: 0.97 },
  flashhider: { spreadHip: 0.8, recoilSide: 0.7, adsTime: 1.05 },
  compensator: { recoilKick: 0.7, recoilSide: 0.6, adsTime: 1.12, spreadHip: 1.1 }
};

/** A shotgun's spread is its pattern, which decides how far one blast kills: no part tightens it more than this. */
const PATTERN = 0.88;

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

export function cleanPicks(gun, picks) {
  const out = { sight: null, muzzle: null, mag: null, grip: null };
  if (!picks || typeof picks !== 'object') return out;
  for (const slot of SLOTS) {
    const id = Object.hasOwn(picks, slot) ? picks[slot] : null;
    if (typeof id === 'string' && fits(gun, slot, id)) out[slot] = id;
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
      else if (typeof out[k] === 'number') out[k] *= def.pellets && k.startsWith('spread') ? Math.max(v, PATTERN) : v;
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
