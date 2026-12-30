/**
 * The player's progress: XP, level, credits and kills per gun.
 *
 * During a match this counts what the player does (a tally); when the match
 * ends the tally becomes a report, which the server pays (shared/progress.js
 * has the rules, server/src/progress.js the checks). Reports wait in this
 * browser until the server has answered, so a match played offline, or while
 * the server was asleep, is paid later; an id on each stops it being paid twice.
 *
 * Only logged-in players earn. A match where admin tools were used (P.cheated)
 * pays nothing, and the cheat's shuriken isn't counted.
 *
 * API
 *   begin(mode)              a match starts (S.game.mode: 'FFA' | 'GG' | 'ZM' | 'AR')
 *   tick(dt)                 every frame it is being played
 *   kill(gun, head, kind)    gun: a Config.WEAPONS id or a killfeed name; kind: 'real' | 'bot' | 'zombie'
 *   round()                  arena: round won; zombies: round survived
 *   end(result)              'win' | 'loss' | 'draw' | 'left'; does nothing without an open tally
 *   last()                   the match that just ended, for the results screen:
 *                            { state: 'guest' | 'cheated' | 'sending' | 'waiting' | 'saved', paid, known } | null
 *                            (known: paid's levels are the account's real ones), and when known, opened
 *                            ([gun, attachment]) and skins ([gun, skin] opened by kills; [gun, 'gold'],
 *                            ['all', 'diamond'] earned)
 *   current()                { xp, level, credits, guns, skins } with the waiting reports counted in; null when
 *                            logged out, or when the server hasn't told this browser yet
 *   level()                  the account's level (1 for guests)
 *   shownLevel()             the level shown beside your name: 0 without an account or before the server answers
 *   refresh()                send what is waiting, or just read the account's progress
 *   unlocked(classId), classFor(classId)   classFor: the same class, or the first one if it is locked
 *   buy(gun, skin)           -> Promise<{ ok, message }>: buy a weapon skin (shared/skins.js) with the account's credits.
 *                            The waiting reports are sent first: the credits shown count them, the server's don't
 *   gunName(id)
 *   onChange(fn)             called when current() or last() may have changed
 */
import { attachmentsOpened } from '@shared/attachments.js';
import { applyReport, classUnlocked, cleanReport, emptyProgress, gunKills, levelOf } from '@shared/progress.js';
import { SKIN_GUNS, hasDiamond, hasGold, skinsOpened } from '@shared/skins.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { Net } from '../net/net.js';

const SAVED_KEY = 'airblops.progress';    // { [account]: { xp, credits, guns, skins } }, the server's last word
const QUEUE_KEY = 'airblops.reports';     // [{ user, report, at }], not answered yet
/** Reports older than this are given up (the server remembers paid ids for longer: PAYMENT_DAYS). */
const KEEP_MS = 60 * 86_400_000;
const RETRY_MS = 45_000, RETRY_MAX_MS = 600_000;
const MODES = { FFA: 'ffa', GG: 'gg', AR: 'ar', ZM: 'zm' };
const EXTRA_GUNS = { frag: 'Frag grenade', bombcar: 'Bomb car', airstrike: 'A400M airstrike' };
const COLUMN = { real: 0, bot: 2, zombie: 4 };   // in a report's row of a gun: kills here, headshots in the next

const idByName = new Map([
  ...Object.values(Config.WEAPONS).map((w) => [w.name, w.id]),
  ...Object.entries(EXTRA_GUNS).map(([id, name]) => [name, id]),
  ['Knife', 'm9'], ['Knife (backstab)', 'm9']
]);

let tally = null;      // { user, seconds, real, rounds, guns, mode }
let ended = null;      // last()
let listener = null;
let sending = null;    // the round of sending under way (a promise)
let busy = false, again = false, retry = 0, retryMs = RETRY_MS;

// ---------------------------------------------------------------- storage (kept in memory too: it may be blocked)
const memory = {};
function load(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); if (v && typeof v === 'object') return v; } catch { /* blocked or broken */ }
  return memory[key] ?? fallback;
}
function store(key, value) {
  memory[key] = value;
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* blocked: lasts until the page closes */ }
}
const account = () => (Net.username() || '').toLowerCase();
function queue() {
  const q = load(QUEUE_KEY, []);
  return Array.isArray(q) ? q.filter((e) => e && e.report && Date.now() - e.at < KEEP_MS) : [];
}
/** Read again before every write: another tab may have added or sent some. */
const drop = (id) => store(QUEUE_KEY, queue().filter((e) => e.report.id !== id));

// ---------------------------------------------------------------- the match being played
function begin(mode) {
  ended = null;
  tally = Net.username() ? { user: account(), mode: MODES[mode], seconds: 0, real: false, rounds: 0, guns: {} } : null;
}

function tick(dt) {
  if (!tally) return;
  tally.seconds += dt;
  if (!tally.real && Net.matchPeers().length) tally.real = true;
}

function kill(gun, head, kind) {
  if (!tally) return;
  const id = idByName.get(gun) ?? gun;
  if (!id) return;
  const row = (tally.guns[id] ??= [0, 0, 0, 0, 0, 0]);
  row[COLUMN[kind]]++;
  if (head && id !== 'm9') row[COLUMN[kind] + 1]++;   // (a backstab counts as a headshot in the match only)
}

function round() { if (tally) tally.rounds++; }

const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');

function end(result) {
  if (!tally) {
    if (!ended && result !== 'left' && Net.mode() === 'online' && !Net.username()) ended = { state: 'guest' };
    return;
  }
  const { user, ...played } = tally;
  tally = null;
  if (S.player.cheated) { ended = { state: 'cheated' }; return; }
  const report = cleanReport({ id: newId(), result, ...played });   // (cut here too: what is shown is what is paid)
  const before = current();
  const { paid, progress: after } = applyReport(before ?? emptyProgress(), report), known = !!before;
  // the attachments these kills opened, gun by gun ([gun, id]; only when the count before is known)
  const opened = known ? Object.keys(report.guns).flatMap((gun) =>
    attachmentsOpened(gun, gunKills(before, gun), gunKills(after, gun)).map((id) => [gun, id])) : [];
  // the skins they opened ([gun, skin]), and gold or diamond earned ([gun, 'gold'], ['all', 'diamond'])
  const skins = known ? [
    ...Object.keys(report.guns).flatMap((gun) => skinsOpened(gun, gunKills(before, gun), gunKills(after, gun)).map((s) => [gun, s])),
    ...SKIN_GUNS.filter((g) => hasGold(after, g) && !hasGold(before, g)).map((g) => [g, 'gold']),
    ...(hasDiamond(after) && !hasDiamond(before) ? [['all', 'diamond']] : [])
  ] : [];
  if (!paid.xp && !Object.keys(report.guns).length) { ended = { state: 'saved', paid, known }; return; }
  store(QUEUE_KEY, [...queue(), { user, report, at: Date.now() }]);
  ended = { state: 'sending', id: report.id, paid, known, opened, skins };
  changed();
  refresh();
}

// ---------------------------------------------------------------- the account
function current() {
  const user = account();
  const saved = user && load(SAVED_KEY, {})[user];
  if (!saved) return null;
  let p = { ...emptyProgress(), ...saved };
  for (const e of queue()) {
    const report = e.user === user && cleanReport(e.report);
    if (report) p = applyReport(p, report).progress;
  }
  return { ...p, level: levelOf(p.xp) };
}
const level = () => current()?.level ?? 1;
/** The level shown beside your name (scoreboards): 0 without an account or before the server has answered. */
const shownLevel = () => (Net.username() ? current()?.level ?? 0 : 0);

/** A build without a server has no accounts, so nothing to unlock classes with: they are all open. */
const unlocked = (classId) => Net.openAll() || classUnlocked(classId, level());
const classFor = (classId) => (unlocked(classId) ? classId : Config.LOADOUTS[0].id);
const gunName = (id) => Config.WEAPONS[id]?.name ?? EXTRA_GUNS[id] ?? id;

function changed() { listener?.(); }

/** Keep an answer of the server. */
function keep(user, { xp, credits, guns, skins }) {
  store(SAVED_KEY, { ...load(SAVED_KEY, {}), [user]: { xp, credits, guns: guns ?? {}, skins: skins ?? {} } });
}

const skipped = new Set();   // told to come back later, in this round of sending
const waiting = (user) => queue().find((e) => e.user === user && !skipped.has(e.report.id));

/** Send one waiting report (or only read). Returns 'next' | 'done' | 'retry' | 'stop'. */
async function exchange() {
  const user = account();
  if (!user) return 'stop';
  const entry = waiting(user);
  const r = await Net.progress(entry?.report);
  const mine = entry && ended?.id === entry.report.id ? ended : null;
  if (r.ok) {
    keep(user, r.data.progress);
    if (!entry) return 'done';
    drop(entry.report.id);
    if (mine) { mine.state = 'saved'; if (r.data.paid) { mine.paid = r.data.paid; mine.known = true; } }
    return waiting(user) ? 'next' : 'done';
  }
  if (entry && r.status === 400) { drop(entry.report.id); return 'next'; }   // it will never be accepted
  if (mine) mine.state = 'waiting';
  if (entry && r.status === 429) { skipped.add(entry.report.id); return 'next'; }   // later; the others may still fit
  return r.status === 0 || r.status >= 500 ? 'retry' : 'stop';
}

/** Resolves when this round of sending is over (one at a time; asked for during one, it is done again after it). */
function refresh() {
  if (Net.mode() !== 'online' || !Net.username()) return Promise.resolve();
  if (busy) again = true;
  else { busy = true; sending = send(); }
  return sending;
}

async function send() {
  clearTimeout(retry);
  skipped.clear();
  let state = 'next';
  while (state === 'next') { state = await exchange().catch(() => 'stop'); changed(); }
  busy = false;
  if (state === 'retry') { retry = setTimeout(refresh, retryMs); retryMs = Math.min(retryMs * 2, RETRY_MAX_MS); } else retryMs = RETRY_MS;
  if (again) { again = false; if (state !== 'retry') refresh(); }
}

let buying = false;
const NO_ANSWER = 'The game server isn\'t answering. Nothing was bought; try again in a minute.';

async function buy(gun, skin) {
  const user = account();
  if (!user || buying) return { ok: false, message: '' };
  buying = true;
  try {
    refresh();
    while (busy) await sending;
    busy = true;   // (no reading meanwhile: an answer from before the purchase could arrive after it)
    const r = await (sending = Net.buySkin(gun, skin));
    busy = false;
    if (r.data?.progress) keep(user, r.data.progress);
    if (r.ok) return { ok: true, message: '' };
    // (an older server doesn't know the shop yet: 404)
    return { ok: false, message: r.status === 401 ? 'Your login has expired. Log in again.' : r.data?.message || NO_ANSWER };
  } finally {
    buying = false;
    changed();
    if (again) { again = false; refresh(); }
  }
}

// Closing the page in the middle of a match keeps what was earned so far; it is sent next time
addEventListener('pagehide', () => end('left'));

export const Progress = {
  begin, tick, kill, round, end, last: () => ended, current, level, shownLevel, refresh, buy, unlocked, classFor, gunName,
  onChange(fn) { listener = fn; }
};
