// Progress: the shared rules (XP, levels, limits) and the /account/progress route.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import {
  CLASS_LEVELS, LEVELS, applyReport, classUnlocked, cleanReport, emptyProgress, levelOf, rewardFor, xpForNext, xpToReach
} from '../../shared/progress.js';
import { loadConfig } from '../src/config.js';
import { createProgress } from '../src/progress.js';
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

test('classes open at their level; an unknown one never does', () => {
  assert.deepEqual(Object.keys(CLASS_LEVELS).filter((id) => classUnlocked(id, 1)), ['soldier', 'scout']);
  assert.ok(!classUnlocked('heavy', 9) && classUnlocked('heavy', 10));
  assert.ok(!classUnlocked('nobody', 50));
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
const post = async (path, body) => {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};
before(async () => {
  server = createAirblopsServer({ ...loadConfig({}), host: '127.0.0.1' }, { store: createLocalStore() });
  port = await server.listen(0);
  token = (await post('/account/signup', { username: 'Climber', password: 'secret1' })).body.token;
});
after(() => server.close());

test('route: starts empty, pays a report once, reads it back', async () => {
  const fresh = await post('/account/progress', { token });
  assert.deepEqual(fresh, { status: 200, body: { progress: { xp: 0, level: 1, credits: 0, guns: {}, skins: {} }, paid: null } });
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

test('a database that fails answers 503, a deleted account 401', async () => {
  const failing = (err) => createProgress({ store: { pay: async () => { throw err; } }, sessions: { verify: () => ({ username: 'x' }) } });
  assert.equal((await failing(new Error('down')).progress({ report: report() })).status, 503);
  assert.equal((await failing(Object.assign(new Error('fk'), { code: '23503' })).progress({ report: report() })).status, 401);
});
