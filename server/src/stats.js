/**
 * Player records: kills and deaths against real players (multiplayer), the
 * best zombies run of every account, and the two leaderboards.
 *
 *   createStats({ store, sessions })
 *     .pvpKill(killer, victim)                    killer / victim: connection records { key, name }
 *     .records({ token })                         -> { status, body: { me, zombies, players } }
 *     .zombies({ token, round, score, kills })    -> { status, body: { best, improved } }
 *
 * Kills only arrive here from a victim's own killfeed naming another player of
 * the same room (connection.js), so bots never count, in either direction. A
 * victim is counted at most once per DEATH_GAP_MS (respawning takes longer), so
 * a client spamming killfeeds cannot pile up records. A zombies run is accepted
 * at most once per RUN_GAP_MS per account. Store failures are logged; records()
 * and zombies() answer 503, and a lost kill never disturbs the match.
 */
import { log } from './log.js';

const DEATH_GAP_MS = 2000;
const RUN_GAP_MS = 5000;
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

export function createStats({ store, sessions }) {
  const lastDeath = new Map();   // victim key -> time of the last counted death
  const lastRun = new Map();     // account key -> time of the last accepted run

  /** Forget old throttle entries so the maps cannot grow without bound. */
  function prune(map, gap) {
    if (map.size < 500) return;
    const now = Date.now();
    for (const [k, t] of map) if (now - t > gap) map.delete(k);
  }

  function pvpKill(killer, victim) {
    if (!killer?.key || !victim?.key || killer.key === victim.key) return;
    const now = Date.now();
    if (now - (lastDeath.get(victim.key) ?? 0) < DEATH_GAP_MS) return;
    lastDeath.set(victim.key, now);
    prune(lastDeath, DEATH_GAP_MS);
    store.recordKill(killer.key, victim.key)
      .then(() => log.info('pvp-kill', { killer: killer.name, victim: victim.name }))
      .catch((err) => log.error('store-error', { op: 'pvp-kill', message: err.message }));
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

  async function zombies(input) {
    const s = sessions.verify(input?.token);
    if (!s) return SESSION;
    const run = cleanRun(input);
    if (!run) return reply(400, 'run', 'That is not a valid zombies run.');
    const key = accountKey(s.username), now = Date.now();
    if (now - (lastRun.get(key) ?? 0) < RUN_GAP_MS) return reply(429, 'too-soon', 'One run at a time.');
    lastRun.set(key, now);
    prune(lastRun, RUN_GAP_MS);
    try {
      const result = await store.recordZombies(key, run);
      log.info('zombies-run', { username: s.username, ...run, improved: result.improved });
      return { status: 200, body: result };
    } catch (err) {
      log.error('store-error', { op: 'zombies', message: err.message });
      return UNAVAILABLE;
    }
  }

  return { pvpKill, records, zombies };
}
