/**
 * The Armoury's rules: which skin each of your guns wears, and buying one.
 *
 * Skins are bought with credits, for one gun at a time (shared/skins.js; the server decides a purchase and keeps
 * what is owned). Which one is on a gun is this browser's business: it is kept per account in local storage. It
 * shows on that gun whenever it is in your own hands, also one picked up from a wall in zombies or dealt in the
 * arena; what others carry keeps its own finish.
 *
 * API
 *   look(gun)            { skin } for Weapons.build and Characters.create, or null for the gun's own finish
 *   equipped(gun)        the skin on it, or null
 *   state(gun, skin)     'equipped' | 'owned' | 'locked' (level too low) | 'poor' (not enough credits) | 'buy' |
 *                        'guest' (no account) | 'unknown' (the server hasn't told this browser the credits yet)
 *   equip(gun, skin)     put an owned skin on (null: take it off); false when it isn't owned
 *   buy(gun, skin)       -> Promise<{ ok, message }>; a bought skin goes straight on the gun
 */
import { levelOf } from '@shared/progress.js';
import { SKINS, SKIN_GUNS, ownsSkin } from '@shared/skins.js';
import { Net } from '../net/net.js';
import { Progress } from './progress.js';

const KEY = 'airblops.armoury';   // { [account]: { [gun]: skin } }
let saved = null;

function all() {
  if (!saved) {
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* blocked or broken */ }
    if (!saved || typeof saved !== 'object') saved = {};
  }
  return saved;
}
const account = () => (Net.username() || '').toLowerCase();
/** A build without a server has no accounts and no credits: every skin is open there, as the classes are. */
const free = () => Net.mode() === 'offline';

function owns(gun, skin) {
  if (free()) return true;
  const p = Progress.current();
  return !!p && ownsSkin(p, gun, skin);
}

function equipped(gun) {
  const skin = all()[account()]?.[gun];
  return SKIN_GUNS.includes(gun) && typeof skin === 'string' && Object.hasOwn(SKINS, skin) && owns(gun, skin) ? skin : null;
}

function look(gun) {
  const skin = equipped(gun);
  return skin ? { skin } : null;
}

function state(gun, skin) {
  if (equipped(gun) === skin) return 'equipped';
  if (owns(gun, skin)) return 'owned';
  if (!Net.username()) return 'guest';
  const p = Progress.current();
  if (!p) return 'unknown';
  if (levelOf(p.xp) < SKINS[skin].level) return 'locked';
  return p.credits < SKINS[skin].price ? 'poor' : 'buy';
}

function equip(gun, skin) {
  if (skin && !owns(gun, skin)) return false;
  const mine = (all()[account()] ??= {});
  if (skin) mine[gun] = skin; else delete mine[gun];
  try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* blocked: lasts until the page closes */ }
  return true;
}

async function buy(gun, skin) {
  const user = account(), r = await Progress.buy(gun, skin);
  if (r.ok && user === account()) equip(gun, skin);
  return r;
}

export const Armoury = { look, equipped, state, equip, buy };
