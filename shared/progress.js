/**
 * Progress rules: XP, levels, credits and kills per gun. Pure data and functions, shared so that the server decides what a
 * match pays and the client can show the same numbers before it has answered.
 *
 *   LEVELS, XP                      top level; the XP table ([real players, bots])
 *   xpForNext(level) xpToReach(level) levelOf(xp)
 *   BONUS_CREDITS                   the extra credits of every fifth level (a level opens nothing: it only pays)
 *   bonusLevels(from, to)           how many of those there are on the way; nextBonus(level): the next one, or 0
 *   emptyProgress()                 { xp, credits, guns: { [gun]: [kills, heads, zombieKills, zombieHeads] },
 *                                     skins: { [gun]: [skin, ...] } } (the bought skins: skins.js)
 *   RENAMED migrateProgress(p)      old gun ids -> new; progress saved under the old ones, moved to the new
 *   renameGuns(map, merge, keep)    any { [gun]: value } moved the same way (the browser's skin and attachment picks)
 *   gunKills(progress, gun)         the kills that count for a gun's attachments (and later its gold): every
 *                                     kill with it, bots' too, and one for every ten zombies
 *   gunHeads(progress, gun)         the headshots that count for its gold, by the same rule
 *   cleanReport(input)              a match report made safe, or null if it isn't one
 *   rewardFor(report)               { xp, lines: [{ label, count, xp }] } of a clean report
 *   applyReport(progress, report)   { progress, paid: { xp, credits, lines, from, to } }
 *
 * Match report (client -> server, one per match):
 *   { id, mode: 'ffa' | 'gg' | 'ar' | 'zm', seconds, result: 'win' | 'loss' | 'draw' | 'left',
 *     real (was another real player in the match?), rounds (arena: won; zombies: survived),
 *     guns: { [gun]: [realKills, realHeads, botKills, botHeads, zombieKills, zombieHeads] } }
 *
 * The counts come from the player's own browser, so nothing here can prove a
 * kill happened. cleanReport() cuts them to what a very good player could do in
 * that time, and server/src/progress.js checks that the time itself passed and
 * pays kills of real players only up to the ones the server counted.
 * Counts over a limit are cut, not refused: an honest lucky match still pays.
 */
export const LEVELS = 50;

/** XP for each thing: [against real players, against bots]. Zombies pay the same for everyone. */
export const XP = Object.freeze({
  kill: [100, 25], headshot: [25, 5], finished: [200, 50], won: [300, 75],
  arenaRound: [75, 20], arenaWon: [300, 75],
  zombie: 10, zombieRound: 100
});
const XP_PER_CREDIT = 10;
/** Credits a level pays, and what every BONUS_EVERY-th one pays on top. */
const CREDITS_PER_LEVEL = 100, BONUS_EVERY = 5;
export const BONUS_CREDITS = 500;

/** Everything that can be credited with a kill: the guns and knife (ids of Config.WEAPONS), frags, the bomb car, the airstrike. */
export const GUNS = Object.freeze(['m4a1', 'aug', 'g3', 'scar', 'mp5k', 'ump45', 'bizon', 'm249', 'negev', 'awp', 'kar98k', 'm870', 'spas12', 'deagle', 'usp', 'glock', 'fiveseven', 'zephyr', 'm9', 'frag', 'sticky', 'bombcar', 'airstrike']);

/**
 * Old gun ids and the one each now counts as (round 82): the M4A1-S merged into the M4A1, the USP-S became the
 * USP. Progress saved, and reports sent, before that are read through it.
 */
export const RENAMED = Object.freeze({ m4a1s: 'm4a1', usps: 'usp' });

/** Per mode: longest match in seconds, kills per minute on top of `burst`, most kills in one match. */
const LIMITS = {
  ffa: { seconds: 420, burst: 5, perMinute: 30, kills: 40 },
  gg: { seconds: 540, burst: 5, perMinute: 30, kills: 60 },   // (19 win it, but knifed players climb again)
  ar: { seconds: 3600, burst: 2, perMinute: 12, kills: 40 },
  zm: { seconds: 10_800, burst: 30, perMinute: 120, kills: 20_000 }
};
/** A free-for-all or gun game match pays its finish only if played at least this long (joining for the last seconds doesn't). */
const FINISH_SECONDS = 60;
/** Arena: most rounds one player can win, the shortest a round can be, and the wins that make a match worth its bonus. */
const ARENA = { rounds: 10, roundSeconds: 4, wonRounds: 5 };
/** Zombies: the shortest a round can be, its break included. */
const ZOMBIE_ROUND_SECONDS = 12;

export const REPORT_ID = /^[A-Za-z0-9-]{8,40}$/;
const RESULTS = ['win', 'loss', 'draw', 'left'];

// ---------------------------------------------------------------- levels
/** XP from `level` to the next one. */
export const xpForNext = (level) => 800 + 100 * level;
/** Total XP at which `level` starts. */
export const xpToReach = (level) => 800 * (level - 1) + 50 * (level - 1) * level;

export function levelOf(xp) {
  let level = 1;
  while (level < LEVELS && xp >= xpToReach(level + 1)) level++;
  return level;
}

export const bonusLevels = (from, to) => Math.floor(to / BONUS_EVERY) - Math.floor(from / BONUS_EVERY);
export function nextBonus(level) {
  const next = (Math.floor(level / BONUS_EVERY) + 1) * BONUS_EVERY;
  return next <= LEVELS ? next : 0;
}

export const emptyProgress = () => ({ xp: 0, credits: 0, guns: {}, skins: {} });

const addRows = (a, b) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (Number(a[i]) || 0) + (Number(b[i]) || 0));

/**
 * A copy of `{ [gun]: value }` with the old ids (RENAMED) moved to the new ones; where both are there,
 * `merge(newOne, oldOne)` gives the value (by default the new id's wins). `keep(value)` drops what isn't one.
 */
export function renameGuns(map, merge = (a) => a, keep = () => true) {
  const out = {};
  for (const [gun, value] of Object.entries(map ?? {})) {
    if (!keep(value)) continue;
    const id = Object.hasOwn(RENAMED, gun) ? RENAMED[gun] : gun;
    if (!Object.hasOwn(out, id)) out[id] = value;
    else out[id] = id === gun ? merge(value, out[id]) : merge(out[id], value);
  }
  return out;
}
const renamedGuns = (guns) => renameGuns(guns, addRows, Array.isArray);

/**
 * Progress saved under the old gun ids (RENAMED), as it is now: the kills of both guns added together, a skin
 * bought on either owned on the new one (gold and diamond follow from the counts). Anything else is kept as it
 * was; progress with nothing to move comes back as it was, so it can run on every read.
 */
export function migrateProgress(progress) {
  const guns = progress?.guns ?? {}, skins = progress?.skins ?? {};
  if (!Object.keys(RENAMED).some((old) => Object.hasOwn(guns, old) || Object.hasOwn(skins, old))) return progress;
  const skinsNow = renameGuns(skins, (a, b) => [...new Set([...a, ...b])], Array.isArray);
  return { ...progress, guns: renamedGuns(guns), skins: skinsNow };
}

export function gunKills(progress, gun) {
  const row = progress?.guns && Object.hasOwn(progress.guns, gun) ? progress.guns[gun] : null;
  return Array.isArray(row) ? (row[0] || 0) + Math.floor((row[2] || 0) / 10) : 0;
}

/** The headshots that count for a gun's gold: the same rule, one for every ten zombie headshots. */
export function gunHeads(progress, gun) {
  const row = progress?.guns && Object.hasOwn(progress.guns, gun) ? progress.guns[gun] : null;
  return Array.isArray(row) ? (row[1] || 0) + Math.floor((row[3] || 0) / 10) : 0;
}

// ---------------------------------------------------------------- match reports
const count = (v, max) => (Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), max) : 0);

export function cleanReport(input) {
  if (!input || typeof input !== 'object' || typeof input.id !== 'string' || !REPORT_ID.test(input.id)) return null;
  if (typeof input.mode !== 'string' || !Object.hasOwn(LIMITS, input.mode) || !RESULTS.includes(input.result)) return null;
  if (!input.guns || typeof input.guns !== 'object' || !Number.isFinite(input.seconds) || input.seconds < 0) return null;
  const { mode } = input, limit = LIMITS[mode];
  const seconds = count(input.seconds, limit.seconds);

  let left = Math.min(limit.kills, limit.burst + Math.floor(seconds * limit.perMinute / 60));
  const guns = {}, sent = renamedGuns(input.guns);   // a report waiting since before a rename
  for (const gun of GUNS) {
    const n = Object.hasOwn(sent, gun) ? sent[gun] : null;
    if (!Array.isArray(n)) continue;
    const take = (i, allowed) => {
      const kills = allowed ? count(n[i], left) : 0;
      left -= kills;
      return [kills, count(n[i + 1], kills)];
    };
    const row = [...take(0, mode !== 'zm'), ...take(2, mode !== 'zm'), ...take(4, mode === 'zm')];
    if (row.some(Boolean)) guns[gun] = row;
  }

  const rounds = mode === 'ar' ? count(input.rounds, Math.min(ARENA.rounds, Math.floor(seconds / ARENA.roundSeconds)))
    : mode === 'zm' ? count(input.rounds, 2 + Math.floor(seconds / ZOMBIE_ROUND_SECONDS)) : 0;
  return { id: input.id, mode, seconds, result: input.result, real: input.real === true, rounds, guns };
}

export function rewardFor(report) {
  const { mode, result, real, rounds, seconds } = report;
  const sum = [0, 0, 0, 0, 0, 0];
  for (const row of Object.values(report.guns)) row.forEach((n, i) => { sum[i] += n; });
  const lines = [];
  const add = (label, n, xp) => { if (n > 0) lines.push({ label, count: n, xp: n * xp }); };
  const column = real ? 0 : 1;
  if (mode === 'ffa' || mode === 'gg') {   // (gun game pays the same)
    add('Player kills', sum[0], XP.kill[0]);
    add('Bot kills', sum[2], XP.kill[1]);
    if (sum[1] + sum[3] > 0) lines.push({ label: 'Headshots', count: sum[1] + sum[3], xp: sum[1] * XP.headshot[0] + sum[3] * XP.headshot[1] });
    const finished = result !== 'left' && seconds >= FINISH_SECONDS;
    add('Match finished', finished ? 1 : 0, XP.finished[column]);
    add('Match won', finished && result === 'win' ? 1 : 0, XP.won[column]);
  } else if (mode === 'ar') {
    add('Rounds won', rounds, XP.arenaRound[column]);
    add('Match won', result === 'win' && rounds >= ARENA.wonRounds ? 1 : 0, XP.arenaWon[column]);
  } else {
    add('Zombies killed', sum[4], XP.zombie);
    add('Rounds survived', rounds, XP.zombieRound);
  }
  return { xp: lines.reduce((t, l) => t + l.xp, 0), lines };
}

/** Pay a clean report into `progress` (which is left alone; a new one is returned). */
export function applyReport(progress, report) {
  const { xp: earned, lines } = rewardFor(report);
  const xp = progress.xp + earned;
  const from = levelOf(progress.xp), to = levelOf(xp);
  const credits = Math.floor(xp / XP_PER_CREDIT) - Math.floor(progress.xp / XP_PER_CREDIT)
    + CREDITS_PER_LEVEL * (to - from) + BONUS_CREDITS * bonusLevels(from, to);
  const guns = { ...progress.guns };
  for (const [gun, n] of Object.entries(report.guns)) {
    const old = guns[gun] ?? [0, 0, 0, 0];
    guns[gun] = [old[0] + n[0] + n[2], old[1] + n[1] + n[3], old[2] + n[4], old[3] + n[5]];
  }
  return { progress: { ...progress, xp, credits: progress.credits + credits, guns }, paid: { xp: earned, credits, lines, from, to } };
}
