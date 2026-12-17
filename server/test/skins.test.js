// Skins: the shared rules of buying and the /account/skin route.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLASS_LEVELS, applyReport, cleanReport, emptyProgress, xpToReach } from '../../shared/progress.js';
import { SKINS, SKIN_GUNS, buySkin, ownsSkin } from '../../shared/skins.js';
import { loadConfig } from '../src/config.js';
import { createProgress } from '../src/progress.js';
import { createAirblopsServer } from '../src/server.js';
import { createLocalStore } from '../src/store/local.js';

const at = (level, credits, skins = {}) => ({ ...emptyProgress(), xp: xpToReach(level), credits, skins });

test('the shop: levels and prices of todo.md', () => {
  assert.deepEqual(Object.entries(SKINS).map(([id, s]) => [id, s.level, s.price]),
    [['woodland', 2, 250], ['desert', 2, 250], ['arctic', 5, 400], ['ramp', 10, 600], ['azulejo', 20, 1000], ['titanium', 30, 1500]]);
  assert.equal(SKIN_GUNS.length, Object.keys(CLASS_LEVELS).length + 3);
});

test('buying: charged once, for one gun, and the old progress is left alone', () => {
  const start = at(5, 700);
  const a = buySkin(start, 'awp', 'arctic');
  assert.deepEqual([a.bought, a.progress.credits, a.progress.skins], [true, 300, { awp: ['arctic'] }]);
  assert.deepEqual([start.credits, start.skins], [700, {}]);
  assert.ok(ownsSkin(a.progress, 'awp', 'arctic') && !ownsSkin(a.progress, 'm4a1', 'arctic'));
  const again = buySkin(a.progress, 'awp', 'arctic');
  assert.deepEqual([again.bought, again.progress.credits], [false, 300]);
  assert.deepEqual(buySkin(a.progress, 'awp', 'desert').progress.skins, { awp: ['arctic', 'desert'] });
});

test('buying: refused', () => {
  assert.equal(buySkin(at(4, 9999), 'awp', 'arctic').error, 'level');
  assert.equal(buySkin(at(5, 399), 'awp', 'arctic').error, 'credits');
  for (const [gun, skin] of [['zephyr', 'arctic'], ['shuriken', 'arctic'], ['awp', 'gold'], ['awp', 'toString'], ['__proto__', 'arctic'], [null, null], ['awp', ['arctic']]]) {
    assert.equal(buySkin(at(50, 9999), gun, skin).error, 'unknown');
  }
});

test('a paid match keeps the skins', () => {
  const report = cleanReport({ id: 'report-skins', mode: 'ffa', seconds: 360, result: 'win', real: true, rounds: 0, guns: {} });
  assert.deepEqual(applyReport(at(5, 0, { awp: ['arctic'] }), report).progress.skins, { awp: ['arctic'] });
});

test('route: buys once however often it is sent, and refuses the rest', async () => {
  const store = createLocalStore();
  const server = createAirblopsServer({ ...loadConfig({}), host: '127.0.0.1' }, { store });
  const port = await server.listen(0);
  const post = async (path, body) => {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  try {
    const { token } = (await post('/account/signup', { username: 'Painter', password: 'secret1' })).body;
    const buy = (gun, skin) => post('/account/skin', { token, gun, skin, price: 0 });
    const poor = await buy('m9', 'woodland');
    assert.deepEqual([poor.status, poor.body.error, poor.body.progress.credits], [409, 'level', 0]);
    await store.change('painter', (p) => ({ ...p, xp: xpToReach(5), credits: 600 }));
    const all = await Promise.all([1, 2, 3].map(() => buy('m9', 'arctic')));
    assert.deepEqual(all.map((r) => r.status), [200, 200, 200]);
    assert.equal(all.filter((r) => r.body.bought).length, 1);
    assert.deepEqual([all[2].body.progress.credits, all[2].body.progress.skins], [200, { m9: ['arctic'] }]);
    const short = await buy('m9', 'desert');
    assert.deepEqual([short.status, short.body.error, short.body.progress.credits], [409, 'credits', 200]);
    assert.deepEqual((await post('/account/progress', { token })).body.progress, short.body.progress);
    assert.equal((await buy('m9', 'gold')).status, 400);
    assert.equal((await post('/account/skin', { token: 'bad', gun: 'm9', skin: 'desert' })).status, 401);
  } finally { await server.close(); }
});

test('route: a database that fails answers 503, a deleted account 401', async () => {
  const failing = (err) => createProgress({ store: { change: async () => { throw err; } }, sessions: { verify: () => ({ username: 'x' }) } });
  assert.equal((await failing(new Error('down')).skin({ gun: 'm9', skin: 'desert' })).status, 503);
  assert.equal((await failing(Object.assign(new Error('fk'), { code: '23503' })).skin({ gun: 'm9', skin: 'desert' })).status, 401);
});

test('accounts saved before skins existed have none', async () => {
  const store = createLocalStore();
  await store.change('old', () => ({ xp: 5, credits: 5, guns: {}, clock: 0 }));
  assert.deepEqual((await store.progress('old')).skins, {});
});
