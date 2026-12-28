/**
 * Player records: kills and deaths against real players (multiplayer), the
 * best zombies run of every account, and the two leaderboards.
 *
 *   createStats({ store, sessions, referee, now })
 *     .pvpKill(killer, victim)                    killer / victim: connection records { key, name }
 *     .records({ token })                         -> { status, body: { me, zombies, players } }
 *     .startRun({ token })                        -> { status, body: { ticket } }   a zombies run begins now
 *     .zombies({ token, round, score, kills, ticket })   -> { status, body: { best, improved } }
 *     .settled()                                  a promise: the kills so far are in the store (progress.js reads them)
 *
 * Kills only arrive here from a victim's own killfeed naming another player of
 * the same room whose hit the server had just relayed (connection.js, referee.js),
 * so bots never count, in either direction. A
 * victim is counted at most once per DEATH_GAP_MS (respawning takes longer), so
 * a client spamming killfeeds cannot pile up records. A zombies run is accepted
 * at most once per RUN_GAP_MS per account, and only if its round could be reached
 * (runs.js; otherwise 422) in the time that is known to have passed: since the
 * account's ticket was given out (or its last run, if later), or since the game in
 * its room began, whichever is longer (somebody who joins late has the room's). Store failures are logged; records()
 * and zombies() answer 503, and a lost kill never disturbs the match.
 */
import { log } from './log.js';
import { judgeRun } from './runs.js';

const DEATH_GAP_MS = 2000;
const RUN_GAP_MS = 5000;
/** The longest a run's ticket counts for (a paused game can stay open for days). */
const RUN_MAX_MS = 12 * 3600_000;
const LEADERBOARD_SIZE = 10;
/** Largest values a zombies run may claim. */
const RUN_LIMITS = { round: 9999, score: 99_999_999, kills: 999_999 };

const reply = (status, error, message) => ({ status, body: { error, message } });
const SESSION = reply(401, 'session', 'Your login has expired. Log in again.');
const UNAVAILABLE = reply(503, 'database', 'The records database is not responding. Try again in a minute.');

/** Account key of a session (usernames are unique ignoring case). */
export const accountKey = (username) => String(username).toLowerCase();

/** A zombies run as integers within RUN_LIMITS, or null if it is not one. */
function cleanRun(input) {
  const out = {};
  for (const [field, max] of Object.entries(RUN_LIMITS)) {
    const v = input?.[field];
    if (!Number.isInteger(v) || v < 0 || v > max) return null;
    out[field] = v;
  }
  return out.round >= 1 ? out : null;
}

export function createStats({ store, sessions, referee = null, now: clock = Date.now }) {
  const lastDeath = new Map();   // victim key -> time of the last counted death
  const lastRun = new Map();     // account key -> time of the last accepted run

  const saving = new Set();      // kills on their way to the store

  /** Forget old throttle entries so the maps cannot grow without bound. */
  function prune(map, gap) {
    if (map.size < 500) return;
    const now = clock();
    for (const [k, t] of map) if (now - t > gap) map.delete(k);
  }

  function pvpKill(killer, victim) {
    if (!killer?.key || !victim?.key || killer.key === victim.key) return;
    const now = clock();
    if (now - (lastDeath.get(victim.key) ?? 0) < DEATH_GAP_MS) return;
    lastDeath.set(victim.key, now);
    prune(lastDeath, DEATH_GAP_MS);
    const saved = store.recordKill(killer.key, victim.key)
      .then(() => log.info('pvp-kill', { killer: killer.name, victim: victim.name }))
      .catch((err) => log.error('store-error', { op: 'pvp-kill', message: err.message }))
      .finally(() => saving.delete(saved));
    saving.add(saved);
  }

  async function records(input) {
    const s = sessions.verify(input?.token);
    if (!s) return SESSION;
    try {
      const key = accountKey(s.username);
      const [me, boards] = await Promise.all([store.records(key), store.leaderboards(LEADERBOARD_SIZE)]);
      return { status: 200, body: { username: s.username, me, ...boards } };
    } catch (err) {
      log.error('store-error', { op: 'records', message: err.message });
      return UNAVAILABLE;
    }
  }

  const settled = () => Promise.all(saving);

  async function startRun(input) {
    const s = sessions.verify(input?.token);
    return s ? { status: 200, body: { ticket: sessions.issueRun(accountKey(s.username)) } } : SESSION;
  }

  /** The seconds this account can have been playing the run it reports, and the most players in it. */
  function runEvidence(key, ticket, now) {
    const start = sessions.runStart(ticket, key), room = referee?.run(key);
    const alone = start === null ? 0 : now - Math.max(start, lastRun.get(key) ?? 0);
    return { seconds: Math.min(RUN_MAX_MS / 1000, Math.max(alone / 1000, room?.seconds ?? 0)), players: room?.players ?? 1 };
  }

  async function zombies(input) {
    const s = sessions.verify(input?.token);
    if (!s) return SESSION;
    const claimed = cleanRun(input);
    if (!claimed) return reply(400, 'run', 'That is not a valid zombies run.');
    const key = accountKey(s.username), now = clock();
    if (now - (lastRun.get(key) ?? 0) < RUN_GAP_MS) return reply(429, 'too-soon', 'One run at a time.');
    const evidence = runEvidence(key, input.ticket, now), run = judgeRun(claimed, evidence);
    if (!run) {
      log.warn('zombies-refused', { username: s.username, ...claimed, seconds: Math.round(evidence.seconds) });
      return reply(422, 'run-time', 'This run was not saved: the server did not see enough time pass for it.');
    }
    lastRun.set(key, now);
    prune(lastRun, RUN_MAX_MS);
    try {
      const result = await store.recordZombies(key, run);
      log.info('zombies-run', { username: s.username, ...run, improved: result.improved });
      return { status: 200, body: result };
    } catch (err) {
      log.error('store-error', { op: 'zombies', message: err.message });
      return UNAVAILABLE;
    }
  }

  return { pvpKill, records, startRun, zombies, settled };
}
