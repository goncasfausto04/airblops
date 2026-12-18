/**
 * Player progress: XP, credits and kills per gun, paid from match reports, and the skins bought with the credits.
 *
 *   createProgress({ store, sessions, now })
 *     .progress({ token, report? })  -> { status, body: { progress, paid, duplicate } }
 *     .skin({ token, gun, skin })    -> { status, body: { progress, bought } }
 *
 * Without a `report` it only reads. With one, the rules of shared/progress.js
 * decide what it pays (the client never sends an amount), and a report id is
 * paid once per account: sending it again (the answer got lost) answers
 * `duplicate: true` with nothing paid.
 *
 * The limits on a report depend on how long the match says it took, so that time
 * has to have passed: every account has a clock that each report moves forward
 * by its match time. It may be at most AHEAD_MS in front of the real time, and
 * starts at most BACKLOG_MS behind it, so matches played offline can be sent
 * together later. A report beyond that answers 429 and can be sent again later.
 * 400: not a report (the client drops it). 401, 503: as in stats.js.
 *
 * Buying a skin (rules and prices: shared/skins.js) takes the credits and adds the
 * skin in one step of the store. One that is already owned answers 200 with
 * `bought: false` and costs nothing, so a purchase whose answer got lost can be
 * sent again. 409 ('level' or 'credits') carries the progress it was judged by.
 */
import { applyReport, cleanReport, levelOf } from '../../shared/progress.js';
import { SKINS, buySkin, skinKills } from '../../shared/skins.js';
import { log } from './log.js';
import { accountKey } from './stats.js';

const BACKLOG_MS = 3 * 3600_000;
const AHEAD_MS = 10 * 60_000;
/** The least time a report counts as: each one may hold a few kills however short it was. */
const MIN_MATCH_MS = 20_000;

const reply = (status, error, message) => ({ status, body: { error, message } });
const SESSION = reply(401, 'session', 'Your login has expired. Log in again.');
const UNAVAILABLE = reply(503, 'database', 'The records database is not responding. Try again in a minute.');
const TOO_SOON = reply(429, 'too-soon', 'More matches than there was time for. Try again later.');
const FOREIGN_KEY = '23503';   // Postgres: the account is gone

const publicProgress = ({ xp, credits, guns, skins }) => ({ xp, level: levelOf(xp), credits, guns, skins });

const refusal = (error, gun, skin) => (error === 'kills' ? `${SKINS[skin].name} opens after ${skinKills(gun, skin)} kills with that gun.` : `${SKINS[skin].name} costs ${SKINS[skin].price} credits.`);

function storeError(err, op) {
  if (err.code === FOREIGN_KEY) return SESSION;
  log.error('store-error', { op, message: err.message });
  return UNAVAILABLE;
}

export function createProgress({ store, sessions, now = Date.now }) {
  async function progress(input) {
    const s = sessions.verify(input?.token);
    if (!s) return SESSION;
    const key = accountKey(s.username);
    const report = input.report === undefined ? null : cleanReport(input.report);
    if (input.report !== undefined && !report) return reply(400, 'report', 'That is not a valid match report.');
    try {
      if (!report) return { status: 200, body: { progress: publicProgress(await store.progress(key)), paid: null } };
      let paid = null;
      const result = await store.pay(key, report.id, (row) => {
        const time = now();
        const clock = Math.max(row.clock, time - BACKLOG_MS) + Math.max(MIN_MATCH_MS, report.seconds * 1000);
        if (clock > time + AHEAD_MS) return null;
        const applied = applyReport(row, report);
        paid = applied.paid;
        return { ...applied.progress, clock };
      });
      if (!result) {
        log.warn('progress-too-soon', { username: s.username, mode: report.mode, seconds: report.seconds });
        return TOO_SOON;
      }
      if (!result.duplicate) log.info('progress', { username: s.username, mode: report.mode, xp: paid.xp, credits: paid.credits, level: paid.to });
      return { status: 200, body: { progress: publicProgress(result.progress), paid: result.duplicate ? null : paid, duplicate: result.duplicate } };
    } catch (err) { return storeError(err, 'progress'); }
  }

  async function skin(input) {
    const s = sessions.verify(input?.token);
    if (!s) return SESSION;
    const { gun, skin: id } = input;
    try {
      let outcome = null;
      const row = await store.change(accountKey(s.username), (before) => {
        outcome = buySkin(before, gun, id);
        return outcome.bought ? outcome.progress : null;
      });
      if (outcome.error === 'unknown') return reply(400, 'skin', 'There is no such skin for that gun.');
      const progress = publicProgress(row);
      if (outcome.error) return { status: 409, body: { error: outcome.error, message: refusal(outcome.error, gun, id), progress } };
      if (outcome.bought) log.info('skin', { username: s.username, gun, skin: id, price: SKINS[id].price, credits: row.credits });
      return { status: 200, body: { progress, bought: outcome.bought } };
    } catch (err) { return storeError(err, 'skin'); }
  }
  return { progress, skin };
}
