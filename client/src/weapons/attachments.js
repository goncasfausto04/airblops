/**
 * Attachments on the guns: where each gun's sight and suppressor go, how high every sight puts the eye,
 * and a gun's numbers with its attachments on. What they are, what fits and what they do to the numbers
 * is shared/attachments.js; which ones are on your guns is match/armoury.js.
 *
 * A gun's look is { skin, sight, muzzle, mag, grip } (any of them missing: its own part or finish). The model
 * builders take it, so do the caches (lookKey).
 *
 * API
 *   sightOf(gun, look)              the sight on it: look.sight when it fits, else the gun's own
 *   sightY(gun, sight)              its optical centre above the bore (aiming lines up through it)
 *   mountSight(K, parent, gun, sight)  builds the sight on the gun's mount (no-op for iron sights and the scope)
 *   muzzleOf(gun, look)             the muzzle device the look puts on it ('flashhider' | 'suppressor' | 'compensator' | null)
 *   addMuzzle(K, R, gun, info, id)  builds it over the muzzle and moves info's muzzle to its end, its flash
 *                                   changed (none through a suppressor)
 *   mountForegrip(K, R, y, z)      fits a vertical handle below the handguard
 *   extended(gun, look)             does the look put an extended magazine in it?
 *   hasAttachments(look)            any attachment in the look?
 *   lookKey(look)                   a cache key for a look ('' for a plain gun)
 *   stats(gun, look)                Config.WEAPONS[gun] with the attachments applied (the same object when none)
 */
import { FITS, applyAttachments, fits } from '@shared/attachments.js';
import { Config } from '../core/config.js';
import { M } from './kit.js';
import { acog, holoSight, miniDot, redDot } from './optics.js';

/**
 * Per gun: the sight's mount (z of its middle, top of the rail it sits on; `slide`: on a pistol's slide,
 * where railTop is the slide's top; `at`: heights kept from when that sight was the gun's own, so it looks
 * as it did) and the suppressor's (z where its back end sits, the bore's height, radius, length; the flash
 * hider and compensator go over the same spot, a little slimmer). The gun's own sight keeps the height in
 * Config.WEAPONS; `iron` is the AWP's and the Kar98k's iron sights' (an attachment there), `ironZ` the eye's distance through them.
 */
const MOUNTS = {
  m4a1: { sight: { z: -0.03, railTop: 0.0375, at: { holo: 0.0705 } }, sup: { z: -0.47, y: 0, r: 0.0178, len: 0.179 } },
  aug: { sight: { z: -0.03, railTop: 0.0375 }, sup: { z: -0.382, y: 0, r: 0.0178, len: 0.179 } },
  scar: { sight: { z: -0.03, railTop: 0.0375 }, sup: { z: -0.485, y: 0, r: 0.0185, len: 0.182 } },
  g3: { sight: { z: -0.035, railTop: 0.0405 }, sup: { z: -0.535, y: 0.002, r: 0.0185, len: 0.185 } },
  mp5k: { sight: { z: -0.02, railTop: 0.0405, at: { reddot: 0.07 } }, sup: { z: -0.295, y: 0.002, r: 0.0168, len: 0.15 } },
  ump45: { sight: { z: -0.03, railTop: 0.0385 }, sup: { z: -0.292, y: 0, r: 0.0188, len: 0.165 } },
  bizon: { sight: { z: -0.01, railTop: 0.0405 }, sup: { z: -0.322, y: 0.002, r: 0.0168, len: 0.16 } },
  m249: { sight: { z: -0.045, railTop: 0.0655, at: { holo: 0.0935 } }, sup: { z: -0.6, y: 0.004, r: 0.0195, len: 0.17 } },
  negev: { sight: { z: -0.05, railTop: 0.0635 }, sup: { z: -0.61, y: 0.004, r: 0.019, len: 0.175 } },
  awp: { sight: { z: -0.055, railTop: 0.0255 }, iron: 0.038, ironZ: -0.12, sup: { z: -0.655, y: 0, r: 0.019, len: 0.17 } },
  kar98k: { sight: { z: -0.2015, railTop: 0.0265 }, iron: 0.0335, ironZ: -0.13, sup: { z: -0.756, y: 0, r: 0.0172, len: 0.17 } },
  m870: { sight: { z: -0.03, railTop: 0.0345 }, sup: { z: -0.585, y: 0.007, r: 0.0172, len: 0.16 } },
  spas12: { sight: { z: -0.03, railTop: 0.0345 }, sup: { z: -0.604, y: 0.007, r: 0.0172, len: 0.16 } },
  deagle: { sight: { z: 0.052, railTop: 0.031, slide: true }, sup: { z: -0.172, y: 0.0085, r: 0.0175, len: 0.13 } },
  usp: { sight: { z: 0.046, railTop: 0.027, slide: true }, sup: { z: -0.125, y: 0.007, r: 0.0162, len: 0.172 } },
  glock: { sight: { z: 0.046, railTop: 0.022, slide: true }, sup: { z: -0.122, y: 0.009, r: 0.015, len: 0.13 } },
  fiveseven: { sight: { z: 0.047, railTop: 0.0245, slide: true }, sup: { z: -0.132, y: 0.008, r: 0.0152, len: 0.14 } }
};
/** Optical centre above the rail (or the slide, for the pistols' small dot) of each sight that can be put on. */
const RISE = { reddot: 0.0325, holo: 0.033, acog: 0.04, dotPistol: 0.0215 };

export function sightOf(gun, look) {
  const own = FITS[gun]?.sight[0] ?? 'iron';
  const s = look?.sight;
  return s && s !== own && Object.hasOwn(FITS, gun) && fits(gun, 'sight', s) ? s : own;
}

export function sightY(gun, sight) {
  const m = MOUNTS[gun];
  if (!m || sight === FITS[gun]?.sight[0]) return Config.WEAPONS[gun].sightY;
  if (sight === 'iron') return m.iron;
  if (m.sight.at?.[sight]) return m.sight.at[sight];
  return +(m.sight.railTop + (m.sight.slide ? RISE.dotPistol : RISE[sight])).toFixed(4);
}

export function mountSight(K, parent, gun, sight) {
  const m = MOUNTS[gun]?.sight;
  if (!m) return;
  const sy = sightY(gun, sight);
  if (m.slide) { if (sight === 'reddot') miniDot(K, parent, sy, m.z, m.railTop); return; }
  if (sight === 'reddot') redDot(K, parent, sy, m.z, m.railTop);
  else if (sight === 'holo') holoSight(K, parent, sy, m.z, m.railTop);
  else if (sight === 'acog') acog(K, parent, sy, m.z, m.railTop);
}

export function mountForegrip(K, R, y, z) {
  const p = K.group(R, 'foregrip');
  p.userData.plain = true;
  K.box(p, 0.026, 0.014, 0.052, M.steelDark, 0, y - 0.004, z, 0.003);
  K.lathe(p, 'rail_grip', [[0, 0], [0.016, 0], [0.016, 0.005], [0.014, 0.012], [0.0136, 0.022],
    [0.0146, 0.034], [0.0138, 0.046], [0.0148, 0.058], [0.014, 0.07], [0.0172, 0.082],
    [0.0176, 0.094], [0.014, 0.098], [0, 0.098]], M.polymer, 0, y - 0.009, z, 20).rotation.x = -Math.PI / 2;
}

export const muzzleOf = (gun, look) => (look?.muzzle && fits(gun, 'muzzle', look.muzzle) && MOUNTS[gun]?.sup ? look.muzzle : null);
export const extended = (gun, look) => look?.mag === 'extmag' && !!FITS[gun]?.mag;
export const hasAttachments = (look) => !!(look && (look.sight || look.muzzle || look.mag || look.grip));

/**
 * A muzzle device over the gun's own (which stays inside it); none takes a skin.
 * Suppressor: a can with a stepped back end, a ring of wrench flats near the back, a bevelled front.
 * Flash hider: a slimmer tube split into four prongs at the front. Compensator: a squared block with
 * three ports on top and two down each side, the gas thrown up and out against the kick.
 */
export function addMuzzle(K, R, gun, info, id) {
  if (id === 'suppressor') return addSuppressor(K, R, gun, info);
  const { z, y, r } = MOUNTS[gun].sup, rc = +(r * 0.85).toFixed(4);
  const len = +Math.max(0.05, z - info.muzzleZ + 0.008).toFixed(3);
  const p = K.group(R, id);
  p.userData.plain = true;
  if (id === 'flashhider') {
    K.lathe(p, `fh_${rc}_${len}`, [[0, 0], [rc * 0.8, 0], [rc, 0.006], [rc, len - 0.003], [rc * 0.92, len], [rc * 0.62, len], [rc * 0.62, len - 0.006], [0, len - 0.006]],
      M.steelDark, 0, y, z, 20);
    for (let i = 0; i < 4; i++) {   // a few boxes: kept in the world model too, or it reads as a plain tube
      const a = Math.PI / 4 + i * Math.PI / 2;
      K.box(p, 0.0026, 0.0012, len * 0.42, M.inset, Math.cos(a) * rc, y + Math.sin(a) * rc, z - len * 0.76, 0, 0, 0, a + Math.PI / 2);
    }
    return { ...info, muzzleZ: z - len - 0.001, muzzleY: y, flashScale: info.flashScale * 0.35 };
  }
  const L = len + 0.012;
  K.section(p, `comp_${rc}_${L}`, [[-rc, -rc, 0.004], [rc, -rc, 0.004], [rc, rc, 0.004], [-rc, rc, 0.004]], L, M.steelDark, { y, z: z - L / 2, edge: 0.0015 });
  {   // the ports, kept in the world model too
    for (let i = 0; i < 3; i++) K.box(p, rc * 1.2, 0.0014, 0.0055, M.inset, 0, y + rc, z - L * 0.4 - i * 0.011, 0);
    [-1, 1].forEach((s) => { for (let i = 0; i < 2; i++) K.box(p, 0.0014, rc * 1.3, 0.0055, M.inset, s * rc, y + rc * 0.1, z - L * 0.46 - i * 0.013, 0); });
  }
  return { ...info, muzzleZ: z - L - 0.001, muzzleY: y, flashScale: info.flashScale * 1.4 };
}

function addSuppressor(K, R, gun, info) {
  const { z, y, r, len } = MOUNTS[gun].sup;
  const p = K.group(R, 'suppressor');
  p.userData.plain = true;
  K.lathe(p, `sup_${r}_${len}`, [[0, 0], [r * 0.62, 0], [r * 0.86, 0.006], [r, 0.016], [r, len - 0.01], [r * 0.9, len - 0.002], [0.0062, len],
    [0.0062, len - 0.005], [0, len - 0.005]], M.steelDark, 0, y, z, 26);
  if (!K.lod) {
    K.cylZ(p, r + 0.0008, r + 0.0008, 0.016, M.cerakote, 0, y, z - 0.03, 26);
    for (let i = 0; i < 3; i++) K.cylZ(p, r + 0.0011, r + 0.0011, 0.0022, M.steelDark, 0, y, z - 0.024 - i * 0.006, 26);
  }
  return { ...info, muzzleZ: z - len - 0.001, muzzleY: y, flashScale: 0 };
}

export function lookKey(look) {
  if (!look) return '';
  return [look.skin, look.sight, look.muzzle, look.mag, look.grip, look.mk2 && 'mk2'].map((v) => v || '').join('|').replace(/\|+$/, '');
}

const statsCache = new Map();
export function stats(gun, look) {
  const def = Config.WEAPONS[gun];
  if (!hasAttachments(look)) return def;
  const key = `${gun}|${lookKey({ ...look, skin: null, mk2: false })}`;
  let out = statsCache.get(key);
  if (!out) {
    out = applyAttachments(def, look);
    if (out !== def) out.sightY = sightY(gun, sightOf(gun, look));
    // aiming through the irons brings the eye to them (ironZ); an optic keeps its own eye relief (adsZ)
    if (out !== def) out.ironZ = sightOf(gun, look) === 'iron' ? (def.ironZ ?? MOUNTS[gun]?.ironZ ?? null) : null;
    // the ACOG's eyepiece 15 cm from the eye at most, so its window is as wide on every gun
    if (out !== def && out.sight === 'acog') out.adsZ = Math.max(out.adsZ, -(0.198 + MOUNTS[gun].sight.z));
    statsCache.set(key, out);
  }
  return out;
}
