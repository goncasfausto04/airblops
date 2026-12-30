/**
 * The Armoury's rules: which skin each of your guns wears, buying one, and the attachments on each gun.
 *
 * Skins are bought with credits, for one gun at a time, once there are enough kills with that gun; gold and
 * diamond are earned by kills and headshots, never bought (shared/skins.js; the server decides a purchase and
 * keeps what is owned). Which one is on a gun is this browser's business: it is kept per account in local storage. It
 * shows on that gun whenever it is in your own hands, also one picked up from a wall in zombies or dealt in the
 * arena; other players see it (and the attachments) through `state` (net.js sends what look() gives).
 *
 * Attachments (shared/attachments.js) are never bought: each opens on a gun after enough kills with that gun
 * (gunKills, from the progress the server keeps), and which ones are on a gun is kept in local storage too. They count only in free-for-all (player.js asks for them there); a guest
 * has none, and a build without a server has every one open.
 *
 * API
 *   look(gun, withParts) { skin, sight, muzzle, mag, grip } for Weapons.build and Characters.create, or null for the gun
 *                        as it came; the attachments only when withParts (free-for-all, the Armoury's own view)
 *   picks(gun)           { sight, muzzle, mag, grip }: what is on it that fits and is open (null: its own part)
 *   kills(gun)           the kills that count for its attachments (Infinity in a build without a server; null for
 *                        a guest or while the server hasn't answered)
 *   partState(gun, slot, id)  'on' | 'open' | 'locked' (too few kills with it) | 'guest' | 'unknown' (no count yet)
 *   attach(gun, slot, id)     put an open attachment on (null: the gun's own part); false when it can't go there
 *   equipped(gun)        the skin on it, or null
 *   state(gun, skin)     'equipped' | 'owned' | 'locked' (too few kills with the gun) | 'poor' (not enough credits) |
 *                        'buy' | 'earn' (gold or diamond, not earned yet) | 'guest' (no account) | 'unknown' (the
 *                        server hasn't told this browser the credits yet)
 *   mastery(gun)         { gold: goldProgress, golds, of } (diamond: golds of `of` guns), or null (guest, no counts, open build)
 *   gunLock(gun)         null when one of the player's open classes carries it, else { cls, level } (the Armoury's lock)
 *   equip(gun, skin)     put an owned skin on (null: take it off); false when it isn't owned
 *   buy(gun, skin)       -> Promise<{ ok, message }>; a bought skin goes straight on the gun
 */
import { ATTACHMENTS, cleanPicks, fits } from '@shared/attachments.js';
import { CLASS_LEVELS, RENAMED, gunKills, renameGuns } from '@shared/progress.js';
import { DIAMOND_GOLDS, SKINS, SKIN_GUNS, goldCount, goldProgress, ownsSkin, skinKills } from '@shared/skins.js';
import { Config } from '../core/config.js';
import { Net } from '../net/net.js';
import { Progress } from './progress.js';

const KEY = 'airblops.armoury';          // { [account]: { [gun]: skin } }
const PARTS_KEY = 'airblops.attachments'; // { [account]: { [gun]: { sight, muzzle, mag, grip } } }
const stores = {};

/**
 * Picks saved under an old gun id (RENAMED in shared/progress.js) move to the new one: where both guns had
 * one, the new gun's skin wins, and its attachments slot by slot (the old gun's fill only its empty slots).
 */
const MERGE = { [KEY]: (a) => a, [PARTS_KEY]: (a, b) => ({ ...b, ...a }) };
function renamed(key, v) {
  const old = Object.keys(RENAMED);
  if (!Object.values(v).some((m) => m && typeof m === 'object' && old.some((g) => Object.hasOwn(m, g)))) return false;
  for (const [user, m] of Object.entries(v)) if (m && typeof m === 'object') v[user] = renameGuns(m, MERGE[key]);
  return true;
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
const all = () => load(KEY);
const account = () => (Net.username() || '').toLowerCase();
/** A build without a server has no accounts and no credits: every skin is open there, as the classes are (and on the dev server). */
const free = () => Net.openAll();

function owns(gun, skin) {
  if (free()) return true;
  const p = Progress.current();
  return !!p && ownsSkin(p, gun, skin);
}

function equipped(gun) {
  const skin = all()[account()]?.[gun];
  return SKIN_GUNS.includes(gun) && typeof skin === 'string' && Object.hasOwn(SKINS, skin) && owns(gun, skin) ? skin : null;
}

function kills(gun) {
  if (free()) return Infinity;
  if (!Net.username()) return null;
  const p = Progress.current();
  return p ? gunKills(p, gun) : null;
}

function picks(gun) {
  const n = kills(gun);
  return cleanPicks(gun, n == null ? null : load(PARTS_KEY)[account()]?.[gun], n ?? 0);
}

function look(gun, withParts = false) {
  const skin = equipped(gun);
  const p = withParts ? picks(gun) : null;
  if (!skin && !(p && (p.sight || p.muzzle || p.mag || p.grip))) return null;
  return p ? { skin, ...p } : { skin };
}

function partState(gun, slot, id) {
  if (picks(gun)[slot] === id) return 'on';
  if (id === null) return 'open';
  if (!Net.username() && !free()) return 'guest';
  const n = kills(gun);
  if (n == null) return 'unknown';
  return n >= ATTACHMENTS[id].kills ? 'open' : 'locked';
}

function attach(gun, slot, id) {
  if (!fits(gun, slot, id) || (id !== null && partState(gun, slot, id) !== 'open')) return false;
  const mine = ((load(PARTS_KEY)[account()] ??= {})[gun] ??= {});
  if (id) mine[slot] = id; else delete mine[slot];
  store(PARTS_KEY);
  return true;
}

function state(gun, skin) {
  if (equipped(gun) === skin) return 'equipped';
  if (owns(gun, skin)) return 'owned';
  if (!Net.username()) return 'guest';
  const p = Progress.current();
  if (!p) return 'unknown';
  if (SKINS[skin].earned) return 'earn';
  if (gunKills(p, gun) < skinKills(gun, skin)) return 'locked';
  return p.credits < SKINS[skin].price ? 'poor' : 'buy';
}

/** How far the account is towards gold on a gun, and towards diamond (gold on any eight class guns); null without counts. */
function mastery(gun) {
  const p = !free() && Net.username() ? Progress.current() : null;
  if (!p) return null;
  return { gold: goldProgress(p, gun), golds: Math.min(goldCount(p), DIAMOND_GOLDS), of: DIAMOND_GOLDS };
}

/** null when the gun is in a class open to this player (the knife always is), else { cls, level }: the first class with it. */
function gunLock(gun) {
  if (gun === 'm9') return null;
  const classes = Config.LOADOUTS.filter((c) => c.primary === gun || c.secondary === gun);
  if (!classes.length || classes.some((c) => Progress.unlocked(c.id))) return null;
  const cls = classes.reduce((a, b) => (CLASS_LEVELS[b.id] < CLASS_LEVELS[a.id] ? b : a));
  return { cls, level: CLASS_LEVELS[cls.id] };
}

function equip(gun, skin) {
  if (skin && !owns(gun, skin)) return false;
  const mine = (all()[account()] ??= {});
  if (skin) mine[gun] = skin; else delete mine[gun];
  store(KEY);
  return true;
}

async function buy(gun, skin) {
  const user = account(), r = await Progress.buy(gun, skin);
  if (r.ok && user === account()) equip(gun, skin);
  return r;
}

export const Armoury = { look, equipped, state, equip, buy, picks, kills, partState, attach, mastery, gunLock };
