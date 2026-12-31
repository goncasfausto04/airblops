/**
 * The player's loadouts: the default one, which everyone starts with and can change, up to MAX_OWN more, and which is picked.
 *
 * Kept in this browser, per account (a guest has a set of their own), like the skins and attachments on the guns.
 * The rules of a loadout are in core/loadouts.js. Nothing here equips one: in a match that is Player.chooseLoadout's.
 *
 * API (a loadout given out is a copy; change one only through edit)
 *   list()            the default, then the player's own
 *   current()         the one picked (the default when it is gone)
 *   isOwn(id)         one of the player's own: it can be deleted (the default can't, but it can be reset)
 *   isChanged()       the default isn't as it came any more
 *   reset()           the default as it came
 *   full()            no room for another
 *   pick(id)
 *   add()             a new one, a copy of the one picked, and picks it; null when full
 *   edit(id, change)  change: some of its parts; what isn't valid is ignored
 *   remove(id)        the default is picked if it was that one
 */
import { DEFAULT_LOADOUT, MAX_OWN, cleanLoadout, cleanName, copyLoadout, sameLoadout } from '../core/loadouts.js';
import { Net } from '../net/net.js';

const KEY = 'airblops.loadouts';   // { [account, '' for a guest]: { on: id, own: [loadout], base: the default, once changed } }
let memory = {};                   // (the storage may be blocked: then they last until the page closes)

const account = () => (Net.username() || '').toLowerCase();
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

function load() {
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (isObject(v)) return v; } catch { /* blocked or broken */ }
  return memory;
}

/** This account's set, made safe. Read again every time: another tab may have changed it. */
function mine() {
  const all = load(), saved = Object.hasOwn(all, account()) && isObject(all[account()]) ? all[account()] : {}, own = [];
  for (const l of Array.isArray(saved.own) ? saved.own : []) {
    const id = l?.id;
    if (own.length < MAX_OWN && typeof id === 'string' && /^own-[1-9]$/.test(id) && !own.some((o) => o.id === id)) own.push(cleanLoadout(l, id));
  }
  return { on: own.some((l) => l.id === saved.on) ? saved.on : DEFAULT_LOADOUT.id, own, base: cleanLoadout(saved.base, DEFAULT_LOADOUT.id) ?? copyLoadout(DEFAULT_LOADOUT) };
}

function save({ on, own, base }) {
  // (a default as it came isn't kept: it follows DEFAULT_LOADOUT)
  memory = { ...load(), [account()]: { on, own, ...(sameLoadout(base, DEFAULT_LOADOUT) ? {} : { base }) } };
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* blocked */ }
}

const all = ({ base, own }) => [base, ...own];
const list = () => all(mine());
const isOwn = (id) => mine().own.some((l) => l.id === id);
const full = () => mine().own.length >= MAX_OWN;

function current() {
  const set = mine();
  return all(set).find((l) => l.id === set.on);
}

function pick(id) {
  const set = mine();
  if (all(set).some((l) => l.id === id)) save({ ...set, on: id });
}

function add() {
  const set = mine();
  if (set.own.length >= MAX_OWN) return null;
  let n = 1;
  while (set.own.some((l) => l.id === `own-${n}`)) n++;
  const made = { ...current(), id: `own-${n}`, name: `Loadout ${n}` };
  save({ ...set, on: made.id, own: [...set.own, made] });
  return made;
}

function edit(id, change) {
  const set = mine();
  const edited = (l) => {
    if (l.id !== id) return l;
    const next = cleanLoadout({ ...l, ...change }, id);
    next.name = cleanName(change.name) || l.name;
    for (const k of ['primary', 'secondary', 'lethal', 'tactical', 'perk', 'body']) if (k in change && next[k] !== change[k]) next[k] = l[k];
    if (change.streaks && !(change.streaks.length === next.streaks.length && next.streaks.every((s) => change.streaks.includes(s)))) next.streaks = l.streaks;
    return next;
  };
  save({ ...set, base: edited(set.base), own: set.own.map(edited) });
}

function remove(id) {
  const set = mine();
  save({ ...set, on: set.on === id ? DEFAULT_LOADOUT.id : set.on, own: set.own.filter((l) => l.id !== id) });
}

const isChanged = () => !sameLoadout(mine().base, DEFAULT_LOADOUT);
const reset = () => save({ ...mine(), base: copyLoadout(DEFAULT_LOADOUT) });

export const Loadouts = { list, current, isOwn, isChanged, full, pick, add, edit, remove, reset };
