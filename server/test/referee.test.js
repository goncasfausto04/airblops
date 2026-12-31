// The referee (hits, kills, who met whom) and the check on zombies runs, on a clock of their own.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Config } from '../../client/src/core/config.js';
import { HIT_LIMITS, MAX_HIT } from '../src/hit-limits.js';
import { createReferee } from '../src/referee.js';
import { judgeRun, minRunSeconds } from '../src/runs.js';
import { createSessions } from '../src/sessions.js';
import { createStats } from '../src/stats.js';
import { createLocalStore } from '../src/store/local.js';

/** A room with players a, b, … and a clock moved by hand. */
function scene(mode = 'ffa', names = ['a', 'b']) {
  const clock = { t: 1_000_000 }, referee = createReferee({ now: () => clock.t });
  const room = { mode, members: new Map() };
  const own = { ffa: 'mp', gg: 'gg', ar: 'ar', zm: 'zm' }[mode];
  const people = Object.fromEntries(names.map((id) => [id, { id, key: `key-${id}`, name: id, room }]));
  Object.values(people).forEach((p) => room.members.set(p.id, p));
  const state = (p, over = {}) => referee.state(p, { inMatch: true, mode: own, dead: false, x: 0, y: 0, z: 0, ...over });
  Object.values(people).forEach((p) => state(p));
  const hit = (from, to, over = {}) => referee.hit(from, { type: 'hit', to: to.id, dmg: 25, weaponName: 'M4A1', head: false, ...over });
  return { ...people, room, referee, clock, state, hit };
}

test('every gun of the game has its limits, and they match', () => {
  for (const w of Object.values(Config.WEAPONS)) {
    if (w.id === 'm9') continue;
    const limit = HIT_LIMITS[w.name], most = w.damage * (w.pellets ?? 1);
    assert.ok(limit, `${w.name} is missing in hit-limits.js`);
    assert.equal(limit.body, Math.min(MAX_HIT, most), `${w.name}: damage`);
    assert.ok(limit.head >= Math.min(MAX_HIT, Math.round(most * (w.headMult ?? 1))), `${w.name}: headshot`);
    assert.equal(limit.every, w.fireRate, `${w.name}: fire rate`);
  }
  const knife = Config.WEAPONS.m9;
  assert.deepEqual([HIT_LIMITS.Knife.body, HIT_LIMITS['Knife (backstab)'].body, HIT_LIMITS.Knife.every], [knife.heavyDamage, knife.backstabDamage, knife.fireRate]);
});

test('hits: only between two players of the same match, with a real weapon of that mode', () => {
  const s = scene();
  assert.equal(s.hit(s.a, s.b).dmg, 25);
  assert.equal(s.hit(s.a, s.a), null, 'oneself');
  assert.equal(s.hit(s.a, { id: 'gone' }), null, 'nobody');
  assert.equal(s.hit(s.a, s.b, { weaponName: 'Death ray' }), null);
  assert.equal(s.hit(s.a, s.b, { weaponName: 'constructor' }), null);
  assert.equal(s.hit(s.a, s.b, { blast: true }), null, 'a rifle does not explode');
  assert.ok(s.hit(s.a, s.b, { weaponName: 'Shuriken', dmg: 300 }));
  s.state(s.b, { inMatch: false });
  assert.equal(s.hit(s.a, s.b), null, 'one of them is in the menu');
  const zm = scene('zm'), ar = scene('ar');
  assert.equal(zm.hit(zm.a, zm.b), null, 'teammates');
  assert.ok(ar.hit(ar.a, ar.b));
  assert.equal(ar.hit(ar.a, ar.b, { weaponName: 'Shuriken' }), null, 'free-for-all only');
});

test('gun game: any gun on the list at any moment, and nothing the mode does not have', () => {
  const s = scene('gg');
  for (const name of ['M4A1', 'USP', 'Glock 17', 'Five-seveN', 'AWP', 'M870']) assert.ok(s.hit(s.a, s.b, { weaponName: name }), `${name}, one right after the other`);
  assert.equal(s.hit(s.a, s.b, { weaponName: 'Knife (backstab)', dmg: 200 }).dmg, 200);
  for (const name of ['Shuriken', 'Zephyr']) assert.equal(s.hit(s.a, s.b, { weaponName: name }), null, name);
  for (const name of ['Frag grenade', 'A400M airstrike', 'Bomb car']) assert.equal(s.hit(s.a, s.b, { weaponName: name, blast: true }), null, name);
  s.state(s.b, { mode: 'mp' });
  assert.equal(s.hit(s.a, s.b), null, 'somebody whose client plays another mode');
  const ar = scene('ar');
  assert.ok(ar.hit(ar.a, ar.b, { weaponName: 'Frag grenade', blast: true }), 'the arena keeps what it had');
});

test('hits: damage is cut to the weapon, headshots only when it says so', () => {
  const s = scene();
  assert.equal(s.hit(s.a, s.b, { dmg: 300 }).dmg, 30);
  assert.equal(s.hit(s.a, s.b, { dmg: 300, head: true }).dmg, 54);
  assert.equal(s.hit(s.a, s.b, { dmg: 216, weaponName: 'M870' }).dmg, 216, 'all nine pellets');
  assert.equal(s.hit(s.a, s.b, { dmg: 300, weaponName: 'Frag grenade', blast: true }).dmg, 116);
  assert.equal(s.hit(s.a, s.b, { dmg: 300, weaponName: 'Sticky charge', blast: true }).dmg, 144);
  const car = { dmg: 300, weaponName: 'Bomb car', blast: true };
  assert.equal(s.hit(s.a, s.b, car).dmg, 145);
  assert.equal(s.hit(s.a, s.b, { ...car, blast: false }), null, 'it only explodes');
  s.hit(s.a, s.b, car);
  assert.equal(s.hit(s.a, s.b, car), null, 'nobody has three at once');
  const ar = scene('ar');
  assert.equal(ar.hit(ar.a, ar.b, car), null, 'free-for-all only');
});

test('hits: honest fire gets through at full rate and after a network stall, a faster gun does not', () => {
  const s = scene(), gun = Config.WEAPONS.mp5k;
  const fire = (seconds, every) => {
    let shots = 0, passed = 0;
    for (let t = 0; t < seconds; t += every) { s.clock.t += every * 1000; shots++; if (s.hit(s.a, s.b, { weaponName: gun.name, dmg: 20 })) passed++; }
    return [shots, passed];
  };
  let [shots, passed] = fire(20, gun.fireRate * 0.86);
  assert.equal(passed, shots, 'twenty seconds under Overdrive');
  s.clock.t += 5000;
  [shots, passed] = [15, Array.from({ length: 15 }, () => s.hit(s.a, s.b, { weaponName: gun.name })).filter(Boolean).length];
  assert.equal(passed, shots, 'a second of fire arriving at once');
  s.clock.t += 5000;
  [shots, passed] = fire(20, gun.fireRate / 5);
  assert.ok(passed < shots * 0.35, `five times the rate: ${passed} of ${shots}`);
});

test('hits: the dead stop shooting, their grenades still land; knives need to be close', () => {
  const s = scene();
  s.state(s.a, { dead: true });
  s.clock.t += 500;
  assert.ok(s.hit(s.a, s.b), 'a bullet on its way');
  s.clock.t += 1500;
  s.state(s.a, { dead: true });
  assert.equal(s.hit(s.a, s.b), null);
  assert.ok(s.hit(s.a, s.b, { weaponName: 'Frag grenade', blast: true }));
  s.state(s.a);
  assert.ok(s.hit(s.a, s.b), 'respawned');
  assert.ok(s.hit(s.a, s.b, { weaponName: 'Knife', dmg: 55 }));
  s.state(s.b, { x: 30 });
  assert.equal(s.hit(s.a, s.b, { weaponName: 'Knife (backstab)', dmg: 200 }), null);
});

test('kills: only after a recent hit, and each death uses its hits up', () => {
  const s = scene('ffa', ['a', 'b', 'c']), says = (victim, id) => s.referee.kill(victim, { killerId: id });
  assert.equal(says(s.b, 'a'), null, 'never hit');
  s.hit(s.a, s.b);
  assert.equal(says(s.a, 'b'), null, 'the other way round');
  assert.equal(says(s.b, 'c'), null, 'somebody else');
  assert.equal(says(s.b, 'a'), s.a);
  assert.equal(says(s.b, 'a'), null, 'twice');
  s.hit(s.a, s.b);
  s.clock.t += 6000;
  assert.equal(says(s.b, 'a'), null, 'too long ago');
});

test('a match against real players is one the server saw, used up by one report', () => {
  const s = scene();
  const left = (key) => { let n = 0; while (n < 20 && s.referee.metPlayer(key)) n++; return n; };
  assert.equal(left('stranger'), 1, 'not seen since the server started: maybe before');
  assert.equal(left('stranger'), 0);
  s.state(s.a);
  assert.equal(left('key-a'), 2, 'this match, and one from before the server started');
  s.state(s.a);
  assert.equal(left('key-a'), 0, 'the same match does not count twice');
  s.state(s.a, { inMatch: false });
  s.clock.t += 30_000;
  s.state(s.a);
  assert.equal(left('key-a'), 1, 'the next one does');
});

test('runs: the time a round needs, and what a horde can give', () => {
  assert.ok(minRunSeconds(10) > 240 && minRunSeconds(10) < 480, `round 10: ${minRunSeconds(10)}`);
  assert.equal(judgeRun({ round: 30, score: 1, kills: 1 }, { seconds: 600 }), null);
  const honest = { round: 12, score: 14_000, kills: 165 };
  assert.deepEqual(judgeRun(honest, { seconds: 1500 }), honest);
  const cut = judgeRun({ round: 2, score: 99_999_999, kills: 999_999 }, { seconds: 60 });
  assert.ok(cut.kills < 30 && cut.score < 20_000, JSON.stringify(cut));
  // only kills pay: 118 zombies by round 10, at 340 each at the most, and the Kabooms
  assert.equal(judgeRun({ round: 10, score: 99_999_999, kills: 118 }, { seconds: 1500 }).score, 118 * 340 + 10 * 3200);
});

test('runs: alone by the ticket, in a room also by the time its game has lasted', async () => {
  const s = scene('zm', ['a', 'b']), now = () => s.clock.t;
  const sessions = createSessions('test', { now });
  const stats = createStats({ store: createLocalStore(), sessions, referee: s.referee, now });
  const login = (name) => sessions.issue({ id: 1, username: name });
  const report = async (name, round, ticket) => (await stats.zombies({ token: login(name), round, score: 500, kills: 5, ticket })).status;
  const start = async (name) => (await stats.startRun({ token: login(name) })).body.ticket;

  const solo = await start('Solo');
  assert.equal(sessions.verify(solo), null, 'a ticket is not a login');
  assert.equal(sessions.runStart(login('Solo'), 'solo'), null, 'nor the other way round');
  s.clock.t += minRunSeconds(15) * 1000;
  assert.equal(await report('Solo', 15, solo), 200);
  s.clock.t += 10_000;
  assert.equal(await report('Solo', 15, solo), 422, 'time already used by the last run');

  // key-a has been in the room's game all along; its ticket is new, as after coming back to it
  s.referee.horde(s.a, { round: 14 });
  s.state(s.a);
  assert.equal(await report('key-a', 15, await start('key-a')), 200, 'somebody who joined late has the round of the room');
  s.referee.horde(s.a, { round: 0 });   // a new game
  s.state(s.a); s.clock.t += 6000;
  assert.equal(await report('key-a', 15, null), 422);
});
