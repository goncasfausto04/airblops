// Skins: the shared rules of buying and the /account/skin route.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GUNS, applyReport, cleanReport, emptyProgress } from '../../shared/progress.js';
import { DIAMOND_GOLDS, MASTERY_GUNS, SKINS, SKIN_GUNS, buySkin, goldProgress, hasDiamond, ownsSkin, skinKills, skinsOpened } from '../../shared/skins.js';
import { loadConfig } from '../src/config.js';
import { createProgress } from '../src/progress.js';
import { createAirblopsServer } from '../src/server.js';
import { createLocalStore } from '../src/store/local.js';

/** A progress with `kills` kills (and `heads` headshots) with every gun. */
const at = (kills, credits, skins = {}, heads = 0) =>
  ({ ...emptyProgress(), credits, skins, guns: Object.fromEntries(SKIN_GUNS.map((g) => [g, [kills, heads, 0, 0]])) });

test('the shop: kills and prices of todo.md', () => {
  assert.deepEqual(Object.entries(SKINS).map(([id, s]) => [id, s.kills, s.price]),
    [['woodland', 10, 250], ['desert', 20, 250], ['arctic', 40, 400], ['ramp', 60, 600], ['azulejo', 90, 1000], ['titanium', 120, 1500],
      ['gold', 150, null], ['diamond', 0, null]]);
  // every loadout gun and the knife, once each (new guns join by themselves); never the crate's own or a grenade
  assert.equal(new Set(SKIN_GUNS).size, SKIN_GUNS.length);
  assert.deepEqual(SKIN_GUNS.filter((g) => !GUNS.includes(g)), []);
  assert.deepEqual(['m4a1', 'awp', 'fiveseven', 'm9'].filter((g) => !SKIN_GUNS.includes(g)), []);
  assert.deepEqual(['zephyr', 'frag', 'bombcar', 'airstrike'].filter((g) => SKIN_GUNS.includes(g)), []);
  assert.deepEqual(Object.keys(SKINS).filter((s) => !SKINS[s].earned).map((s) => skinKills('m9', s)), [4, 7, 14, 20, 30, 40]);
  assert.deepEqual(skinsOpened('awp', 15, 45), ['desert', 'arctic']);
  assert.deepEqual(skinsOpened('frag', 0, 999), []);
});

test('gold and diamond: earned by kills and headshots with each gun, never bought', () => {
  assert.ok(!ownsSkin(at(150, 0, {}, 29), 'awp', 'gold') && ownsSkin(at(150, 0, {}, 30), 'awp', 'gold'));
  // the knife: 50 kills, no headshots; ten zombies count as one kill, ten zombie headshots as one headshot
  assert.ok(ownsSkin({ ...emptyProgress(), guns: { m9: [50, 0, 0, 0] } }, 'm9', 'gold'));
  assert.deepEqual(goldProgress({ ...emptyProgress(), guns: { awp: [140, 25, 105, 59] } }, 'awp'),
    { kills: 150, heads: 30, needKills: 150, needHeads: 30, done: true });
  const golds = { ...emptyProgress(), guns: Object.fromEntries(MASTERY_GUNS.slice(0, DIAMOND_GOLDS + 1).map((g) => [g, [150, 30, 0, 0]])) };
  assert.ok(hasDiamond(golds) && ownsSkin(golds, 'm9', 'diamond'));
  const [one, two] = MASTERY_GUNS;
  golds.guns[one] = [150, 29, 0, 0];
  assert.ok(hasDiamond(golds), 'enough golds, whichever guns they are on');
  delete golds.guns[two];
  assert.ok(!hasDiamond(golds) && !ownsSkin(golds, 'm4a1', 'diamond'));
  assert.equal(buySkin(at(999, 99999, {}, 999), 'awp', 'gold').error, 'unknown');
  assert.equal(buySkin(at(999, 99999, {}, 999), 'awp', 'diamond').error, 'unknown');
});

test('buying: charged once, for one gun, and the old progress is left alone', () => {
  const start = at(40, 700);
  const a = buySkin(start, 'awp', 'arctic');
  assert.deepEqual([a.bought, a.progress.credits, a.progress.skins], [true, 300, { awp: ['arctic'] }]);
  assert.deepEqual([start.credits, start.skins], [700, {}]);
  assert.ok(ownsSkin(a.progress, 'awp', 'arctic') && !ownsSkin(a.progress, 'm4a1', 'arctic'));
  const again = buySkin(a.progress, 'awp', 'arctic');
  assert.deepEqual([again.bought, again.progress.credits], [false, 300]);
  assert.deepEqual(buySkin(a.progress, 'awp', 'desert').progress.skins, { awp: ['arctic', 'desert'] });
});

test('buying: refused', () => {
  assert.equal(buySkin(at(39, 9999), 'awp', 'arctic').error, 'kills');
  assert.equal(buySkin(at(40, 399), 'awp', 'arctic').error, 'credits');
  assert.equal(buySkin({ ...at(0, 9999), guns: { awp: [0, 0, 400, 0] } }, 'awp', 'arctic').bought, true);   // 400 zombies: 40 kills
  for (const [gun, skin] of [['zephyr', 'arctic'], ['shuriken', 'arctic'], ['awp', 'gold'], ['awp', 'toString'], ['__proto__', 'arctic'], [null, null], ['awp', ['arctic']]]) {
    assert.equal(buySkin(at(999, 9999), gun, skin).error, 'unknown');
  }
});

test('a paid match keeps the skins', () => {
  const report = cleanReport({ id: 'report-skins', mode: 'ffa', seconds: 360, result: 'win', real: true, rounds: 0, guns: {} });
  assert.deepEqual(applyReport(at(40, 0, { awp: ['arctic'] }), report).progress.skins, { awp: ['arctic'] });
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
    assert.deepEqual([poor.status, poor.body.error, poor.body.progress.credits], [409, 'kills', 0]);
    assert.match(poor.body.message, /4 kills/);
    await store.change('painter', (p) => ({ ...p, credits: 600, guns: { m9: [14, 0, 0, 0] } }));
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
