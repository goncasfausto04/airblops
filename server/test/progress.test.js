// Progress: the shared rules (XP, levels, limits) and the /account/progress route.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import {
  BONUS_CREDITS, LEVELS, applyReport, bonusLevels, cleanReport, emptyProgress, levelOf, nextBonus, rewardFor, xpForNext, xpToReach
} from '../../shared/progress.js';
import { loadConfig } from '../src/config.js';
import { checkReal, createProgress } from '../src/progress.js';
import { createAirblopsServer } from '../src/server.js';
import { createLocalStore } from '../src/store/local.js';

let n = 0;
const report = (over = {}) => ({ id: `report-${++n}`, mode: 'ffa', seconds: 360, result: 'loss', real: false, rounds: 0, guns: {}, ...over });
const pays = (over) => rewardFor(cleanReport(report(over))).xp;

test('levels: the curve of todo.md', () => {
  assert.equal(levelOf(0), 1);
  assert.equal(levelOf(899), 1);
  assert.equal(levelOf(900), 2);
  assert.equal(xpToReach(10), 11_700);
  assert.equal(xpToReach(LEVELS), 161_700);
  assert.equal(levelOf(10_000_000), LEVELS);
  for (let l = 1; l < LEVELS; l++) assert.equal(xpToReach(l + 1) - xpToReach(l), xpForNext(l));
});

test('every fifth level pays more, once', () => {
  assert.deepEqual([nextBonus(1), nextBonus(4), nextBonus(5), nextBonus(49), nextBonus(50)], [5, 5, 10, 50, 0]);
  assert.deepEqual([bonusLevels(1, 4), bonusLevels(4, 5), bonusLevels(5, 6), bonusLevels(1, 50)], [0, 1, 0, 10]);
  // One bot kill, just under a level: the kill's credits, 100 for the level, and the bonus only at a fifth one
  const up = (level) => applyReport({ ...emptyProgress(), xp: xpToReach(level) - 1 }, cleanReport(report({ guns: { m4a1: [0, 0, 1, 0, 0, 0] } }))).progress.credits;
  assert.equal(up(5) - up(4), BONUS_CREDITS);
  assert.equal(up(6), up(4));
  assert.equal(BONUS_CREDITS, 500);
});

test('what a match pays', () => {
  assert.equal(pays({ guns: { m4a1: [3, 1, 4, 2, 0, 0] } }), 300 + 25 + 100 + 10 + 50);
  assert.equal(pays({ real: true, result: 'win', guns: { m4a1: [10, 0, 0, 0, 0, 0] } }), 1000 + 200 + 300);
  assert.equal(pays({ result: 'win' }), 125);
  assert.equal(pays({ result: 'left', guns: { awp: [0, 0, 2, 0, 0, 0] } }), 50, 'leaving keeps the kills only');
  assert.equal(pays({ result: 'win', seconds: 30 }), 0, 'joining for the last seconds pays no finish');
  assert.equal(pays({ mode: 'ar', real: true, result: 'win', rounds: 10, guns: { awp: [10, 2, 0, 0, 0, 0] } }), 750 + 300, 'arena kills pay through rounds');
  assert.equal(pays({ mode: 'ar', real: true, result: 'win', rounds: 1 }), 75, 'no win bonus when the opponent leaves early');
  assert.equal(pays({ mode: 'zm', result: 'loss', rounds: 3, guns: { mp5k: [0, 0, 0, 0, 40, 9] } }), 400 + 300);
});

test('gun game pays like free-for-all, over its own longer match', () => {
  for (const over of [
    { real: true, result: 'win', guns: { m4a1: [2, 1, 0, 0, 0, 0], m9: [1, 0, 3, 0, 0, 0] } },
    { result: 'loss', guns: { awp: [0, 0, 2, 2, 0, 0] } },
    { result: 'left', guns: { usp: [0, 0, 2, 0, 0, 0] } },
    { result: 'win', seconds: 30 }
  ]) assert.deepEqual(rewardFor(cleanReport(report({ ...over, mode: 'gg' }))), rewardFor(cleanReport(report(over))));
  const long = cleanReport(report({ mode: 'gg', seconds: 9999, rounds: 5, guns: { m4a1: [500, 0, 0, 0, 9, 9] } }));
  assert.deepEqual([long.seconds, long.rounds, long.guns.m4a1], [540, 0, [60, 0, 0, 0, 0, 0]]);
});

test('counts are cut to what the time allows, and kept in their mode', () => {
  const ffa = cleanReport(report({ seconds: 60, guns: { m4a1: [9999, 9999, 0, 0, 500, 500], awp: [50, 0, 0, 0, 0, 0] } }));
  assert.deepEqual(ffa.guns, { m4a1: [35, 35, 0, 0, 0, 0] });
  assert.equal(cleanReport(report({ seconds: 1e9, guns: { m4a1: [1e9, 0, 0, 0, 0, 0] } })).guns.m4a1[0], 40);
  const zm = cleanReport(report({ mode: 'zm', seconds: 120, rounds: 500, guns: { m4a1: [10, 10, 10, 10, 999, 3] } }));
  assert.deepEqual([zm.guns.m4a1, zm.rounds], [[0, 0, 0, 0, 270, 3], 12]);
  assert.equal(cleanReport(report({ mode: 'ar', seconds: 3600, rounds: 99 })).rounds, 10);
  assert.deepEqual(cleanReport(report({ guns: { shuriken: [5, 0, 0, 0, 0, 0], __proto__: [1], m9: 'x' } })).guns, {});
  assert.deepEqual(cleanReport(report({ guns: { m9: [-5, 2, 1.9, NaN, 0, 0] } })).guns, { m9: [0, 0, 1, 0, 0, 0] });
});

test('the bomb car pays like the airstrike, in free-for-all', () => {
  const pay = (id) => rewardFor(cleanReport(report({ result: 'left', guns: { [id]: [3, 1, 0, 0, 0, 0] } })));
  assert.deepEqual(cleanReport(report({ guns: { bombcar: [3, 1, 0, 0, 0, 0] } })).guns, { bombcar: [3, 1, 0, 0, 0, 0] });
  assert.deepEqual(pay('bombcar'), pay('airstrike'));
});

test('what is not a report', () => {
  for (const bad of [null, 'x', {}, report({ id: 'short' }), report({ id: 'a'.repeat(50) }), report({ mode: 'toString' }), report({ result: 'won' }),
    report({ guns: null }), report({ seconds: '60' }), report({ seconds: -1 })]) assert.equal(cleanReport(bad), null);
});

test('credits: one per 10 XP and 100 per level; guns add up, zombies apart', () => {
  const start = { ...emptyProgress(), xp: 895, credits: 3, guns: { m4a1: [1, 1, 1, 1] } };
  const r = cleanReport(report({ result: 'left', guns: { m4a1: [1, 1, 2, 0, 0, 0] } }));
  const { progress, paid } = applyReport(start, r);
  assert.equal(progress.xp, 895 + 175);
  assert.deepEqual([paid.from, paid.to, paid.credits], [1, 2, 107 - 89 + 100]);
  assert.equal(progress.credits, 3 + paid.credits);
  assert.deepEqual(progress.guns.m4a1, [4, 2, 1, 1]);
  assert.deepEqual(start.guns.m4a1, [1, 1, 1, 1], 'the old progress is left alone');
});

// ---------------------------------------------------------------- the server
let server, port, token;
const store = createLocalStore();
const post = async (path, body) => {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};
before(async () => {
  server = createAirblopsServer({ ...loadConfig({}), host: '127.0.0.1' }, { store });
  port = await server.listen(0);
  token = (await post('/account/signup', { username: 'Climber', password: 'secret1' })).body.token;
});
after(() => server.close());

test('route: starts empty, pays a report once, reads it back', async () => {
  const fresh = await post('/account/progress', { token });
  assert.deepEqual(fresh, { status: 200, body: { progress: { xp: 0, level: 1, credits: 0, guns: {}, skins: {} }, paid: null } });
  for (let i = 0; i < 10; i++) await store.recordKill('climber', 'someone');   // (what the server counted while they played)
  const r = report({ real: true, result: 'win', guns: { m4a1: [10, 0, 0, 0, 0, 0] }, xp: 1e9 });
  const first = await post('/account/progress', { token, report: r });
  assert.equal(first.status, 200);
  assert.deepEqual([first.body.paid.xp, first.body.paid.to, first.body.progress.level], [1500, 2, 2]);
  assert.equal(first.body.progress.credits, 250);
  const again = await post('/account/progress', { token, report: r });
  assert.deepEqual([again.status, again.body.duplicate, again.body.paid, again.body.progress.xp], [200, true, null, 1500]);
  assert.deepEqual((await post('/account/progress', { token })).body.progress, first.body.progress);
});

test('route: refuses a bad login and a bad report', async () => {
  assert.equal((await post('/account/progress', { token: 'bad' })).status, 401);
  assert.equal((await post('/account/progress', { token, report: { id: 'x' } })).status, 400);
  assert.equal((await post('/account/progress', { token, report: null })).status, 400);
});

test('matches need the time they say they took', async () => {
  let time = 1_000_000_000_000;
  const store = createLocalStore();
  const { progress } = createProgress({ store, sessions: { verify: () => ({ username: 'Fast' }) }, now: () => time });
  const send = async (r) => (await progress({ token: 't', report: r })).status;
  let paid = 0;
  while (paid < 1000 && await send(report({ seconds: 600 })) === 200) paid++;   // (a free-for-all counts as 420 s at most)
  assert.equal(paid, Math.floor((3 * 3600 + 600) / 420), 'three hours of backlog and ten minutes of slack');
  const late = report({ seconds: 420 });
  assert.equal(await send(late), 429);
  time += 420_000;
  assert.equal(await send(late), 200, 'the same report is paid once its time has passed');
  let empty = 0;
  while (empty < 1000 && await send(report({ seconds: 0 })) === 200) empty++;
  assert.ok(empty < 25, `reports with no time still use some (${empty})`);
});

test('kills of real players pay once each, and only as many as the server counted', async () => {
  const store = createLocalStore();
  let met = 0;
  const { progress } = createProgress({ store, sessions: { verify: () => ({ username: 'Boaster' }) }, metPlayer: () => met-- > 0 });
  const pay = async (over) => (await progress({ token: 't', report: report({ real: true, ...over }) })).body.paid.xp;
  const guns = { m4a1: [6, 6, 1, 0, 0, 0], usp: [4, 0, 0, 0, 0, 0] };
  assert.equal(await pay({ guns }), 11 * 25 + 6 * 5 + 50, 'nobody was there: all bots, and a match against bots');
  for (let i = 0; i < 7; i++) await store.recordKill('boaster', 'someone');
  assert.equal(await pay({ guns }), 7 * 100 + 4 * 25 + 6 * 25 + 200, 'seven counted: seven real, the rest bots');
  assert.equal(await pay({ guns }), 11 * 25 + 6 * 5 + 50, 'the same seven are not paid again');
  met = 1;
  assert.equal(await pay({}), 200, 'no kill, but the server saw them play with somebody');
  assert.equal(await pay({}), 50, 'once');
  assert.deepEqual((await store.progress('boaster')).guns, { m4a1: [21, 18, 0, 0], usp: [12, 0, 0, 0] }, 'kills on the guns count either way');
});

test('progress from before kills were claimed starts from what is counted now', async () => {
  const store = createLocalStore();
  await store.change('veteran', () => ({ xp: 900, credits: 90, guns: {}, skins: {}, clock: 0 }));
  for (let i = 0; i < 20; i++) await store.recordKill('veteran', 'someone');
  const { progress } = createProgress({ store, sessions: { verify: () => ({ username: 'veteran' }) } });
  const pay = async () => (await progress({ token: 't', report: report({ result: 'left', guns: { awp: [3, 0, 0, 0, 0, 0] } }) })).body.paid.xp;
  assert.equal(await pay(), 300, 'a report that was waiting is still paid in full');
  assert.equal(await pay(), 75, 'the old kills are not there to be claimed again');
});

test('checkReal leaves the counts whole', () => {
  const clean = cleanReport(report({ real: true, guns: { awp: [5, 5, 2, 1, 0, 0] } }));
  const { used, report: r } = checkReal(clean, 3, () => false);
  assert.deepEqual([used, r.guns.awp, r.real], [3, [3, 3, 4, 3, 0, 0], true]);
  assert.deepEqual(clean.guns.awp, [5, 5, 2, 1, 0, 0], 'the report itself is left alone');
});

test('a database that fails answers 503, a deleted account 401', async () => {
  const failing = (err) => createProgress({ store: { pay: async () => { throw err; } }, sessions: { verify: () => ({ username: 'x' }) } });
  assert.equal((await failing(new Error('down')).progress({ report: report() })).status, 503);
  assert.equal((await failing(Object.assign(new Error('fk'), { code: '23503' })).progress({ report: report() })).status, 401);
});
