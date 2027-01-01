/**
 * The Armoury's rules: which skin each of your guns wears and the attachments on it. Everything is open to everyone,
 * guests too, and free.
 *
 * What is on a gun is this browser's business: it is kept per account in local storage ('' for a guest). A skin
 * shows on that gun whenever it is in your own hands, also one picked up from a wall in zombies or dealt in the
 * arena; other players see it (and the attachments) through `state` (net.js sends what look() gives).
 * Attachments (shared/attachments.js) count only in free-for-all (player.js asks for them there).
 *
 * API
 *   look(gun, withParts) { skin, sight, muzzle, mag, grip } for Weapons.build and Characters.create, or null for the gun
 *                        as it came; the attachments only when withParts (free-for-all, the Armoury's own view)
 *   equipped(gun)        the skin on it, or null
 *   equip(gun, skin)     put a skin on (null: take it off); false when it isn't one, or the gun takes none
 *   picks(gun)           { sight, muzzle, mag, grip }: what is on it that fits (null: its own part)
 *   attach(gun, slot, id)     put an attachment on (null: the gun's own part); false when it can't go there
 */
import { cleanPicks, fits } from '@shared/attachments.js';
import { SKINS, SKIN_GUNS } from '@shared/skins.js';
import { Net } from '../net/net.js';

const KEY = 'airblops.armoury';          // { [account]: { [gun]: skin } }
const PARTS_KEY = 'airblops.attachments'; // { [account]: { [gun]: { sight, muzzle, mag, grip } } }
const stores = {};

/** Guns that had another id once: old id -> today's. */
const RENAMED = { m4a1s: 'm4a1', usps: 'usp' };

/**
 * Picks saved under an old gun id move to the new one: where both guns had one, the new gun's skin wins, and its
 * attachments slot by slot (the old gun's fill only its empty slots).
 */
const MERGE = { [KEY]: (now) => now, [PARTS_KEY]: (now, old) => ({ ...old, ...now }) };
function renamed(key, all) {
  let moved = false;
  for (const mine of Object.values(all)) {
    if (!mine || typeof mine !== 'object') continue;
    for (const [old, gun] of Object.entries(RENAMED)) {
      if (!Object.hasOwn(mine, old)) continue;
      mine[gun] = Object.hasOwn(mine, gun) ? MERGE[key](mine[gun], mine[old]) : mine[old];
      delete mine[old];
      moved = true;
    }
  }
  return moved;
}

function load(key) {
  if (!stores[key]) {
    let v = null;
    try { v = JSON.parse(localStorage.getItem(key)); } catch { /* blocked or broken */ }
    stores[key] = v && typeof v === 'object' ? v : {};
    if (renamed(key, stores[key])) store(key);
  }
  return stores[key];
}
function store(key) {
  try { localStorage.setItem(key, JSON.stringify(stores[key])); } catch { /* blocked: lasts until the page closes */ }
}
const account = () => (Net.username() || '').toLowerCase();
const isSkin = (gun, skin) => SKIN_GUNS.includes(gun) && typeof skin === 'string' && Object.hasOwn(SKINS, skin);

function equipped(gun) {
  const skin = load(KEY)[account()]?.[gun];
  return isSkin(gun, skin) ? skin : null;
}

function equip(gun, skin) {
  if (skin && !isSkin(gun, skin)) return false;
  const mine = (load(KEY)[account()] ??= {});
  if (skin) mine[gun] = skin; else delete mine[gun];
  store(KEY);
  return true;
}

const picks = (gun) => cleanPicks(gun, load(PARTS_KEY)[account()]?.[gun]);

function attach(gun, slot, id) {
  if (!fits(gun, slot, id)) return false;
  const mine = ((load(PARTS_KEY)[account()] ??= {})[gun] ??= {});
  if (id) mine[slot] = id; else delete mine[slot];
  store(PARTS_KEY);
  return true;
}

function look(gun, withParts = false) {
  const skin = equipped(gun);
  const p = withParts ? picks(gun) : null;
  if (!skin && !(p && (p.sight || p.muzzle || p.mag || p.grip))) return null;
  return p ? { skin, ...p } : { skin };
}

export const Armoury = { look, equipped, equip, picks, attach };
