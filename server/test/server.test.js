// End-to-end tests: a real server on a random port and real WebSocket clients.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { PROTOCOL_VERSION, STATUS_PATH } from '../../shared/protocol.js';
import { loadConfig } from '../src/config.js';
import { createAirblopsServer } from '../src/server.js';
import { createLocalStore } from '../src/store/local.js';

const ORIGIN = 'https://airblops.example';
let server, port;
let skew = 0;   // the server's clock runs this far ahead (ms)

const testConfig = (overrides = {}) => ({
  ...loadConfig({}),
  host: '127.0.0.1',
  signupLimit: { max: 1000, windowMs: 60_000 },   // every test signs up from this one address
  allowedOrigins: [ORIGIN, 'https://airblops-*.vercel.app'],
  maxPlayersPerRoom: 3,
  ...overrides
});

before(async () => {
  // "Boss" and the "chief…" accounts are admins: in a real store the flag is set by hand (the database's admin column)
  const store = createLocalStore(), find = store.find;
  store.find = async (key) => { const a = await find(key); return a && { ...a, admin: key === 'boss' || key.startsWith('chief') }; };
  server = createAirblopsServer(testConfig(), { store, now: () => Date.now() + skew });
  port = await server.listen(0);
});
after(() => server.close());

const post = (path, body, { origin = ORIGIN, toPort = port, raw = false } = {}) =>
  fetch(`http://127.0.0.1:${toPort}${path}`, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: raw ? body : JSON.stringify(body)
  });
const signup = (username, password = 'secret1', opts) => post('/account/signup', { username, password }, opts);
const login = (username, password, opts) => post('/account/login', { username, password }, opts);

let accountCount = 0;
/** Create a fresh account and return its session token. */
async function newAccount(prefix = 'user') {
  const res = await signup(`${prefix}${++accountCount}`);
  assert.equal(res.status, 201);
  return (await res.json()).token;
}

/** Connect a client that queues every message it receives. */
function connect(origin = ORIGIN, toPort = port) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${toPort}/ws`, { headers: { Origin: origin } });
    ws.inbox = [];
    ws.waiters = [];
    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      const waiter = ws.waiters.find((w) => w.match(msg));
      if (waiter) { ws.waiters.splice(ws.waiters.indexOf(waiter), 1); waiter.resolve(msg); } else ws.inbox.push(msg);
    });
    ws.on('open', () => resolve(ws));
    ws.on('unexpected-response', (req, res) => reject(new Error(`HTTP ${res.statusCode}`)));
    ws.on('error', reject);
  });
}

/** Resolve with the first message (already queued or future) matching `match`. */
function next(ws, match, timeout = 2000) {
  const i = ws.inbox.findIndex(match);
  if (i >= 0) return Promise.resolve(ws.inbox.splice(i, 1)[0]);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out waiting for a message')), timeout);
    ws.waiters.push({ match, resolve: (msg) => { clearTimeout(timer); resolve(msg); } });
  });
}

const send = (ws, msg) => ws.send(JSON.stringify(msg));
/** Join server `room`, opening it (as a free-for-all server) if it isn't open: what a client's reconnect sends. */
const join = (ws, room, token, create = { name: 'Test server', mode: 'ffa' }) => send(ws, { type: 'join', v: PROTOCOL_VERSION, room, token, create });
const closed = (ws) => new Promise((resolve) => { if (ws.readyState === WebSocket.CLOSED) resolve(); else ws.once('close', resolve); });
const ofType = (type) => (m) => m.type === type;
const settle = () => new Promise((r) => setTimeout(r, 150));

async function joined(room, prefix) {
  const ws = await connect();
  ws.token = await newAccount(prefix);
  join(ws, room, ws.token);
  ws.welcome = await next(ws, ofType('welcome'));
  return ws;
}
/** Say (as a client does 20 times a second) that these players are in a match; resolves once the server has heard. */
async function playing(...players) {
  for (const ws of players) send(ws, { type: 'state', inMatch: true, mode: 'mp', x: 0, y: 0, z: 0, hp: 100 });
  await settle();
}
const hit = (from, to, over = {}) => send(from, { type: 'hit', to: to.welcome.id, dmg: 30, weaponName: 'M4A1', head: false, ...over });
const records = async (token) => (await post('/account/records', { token })).json();

test('GET /status and /health report status with CORS', async () => {
  // The page polls STATUS_PATH; /health is blocked on onrender.com by EasyPrivacy (uBlock Origin).
  assert.notEqual(STATUS_PATH, '/health');
  for (const path of [STATUS_PATH, '/health']) {
    const res = await fetch(`http://127.0.0.1:${port}${path}`);
    assert.equal(res.status, 200, path);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.protocol, PROTOCOL_VERSION);
    assert.equal(body.accounts, 'ok');
  }
});

test('sign up needs only a valid username and a password', async () => {
  let res = await signup('a', 'secret1');
  assert.equal((await res.json()).error, 'username');
  res = await signup('bad name!', 'secret1');
  assert.equal(res.status, 400);
  res = await signup('Maverick', '123');
  assert.equal((await res.json()).error, 'password');

  res = await signup('Maverick', 'secret1');
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.username, 'Maverick');
  assert.match(body.token, /^[\w-]+\.[\w-]+$/);

  res = await signup('maverick', 'other12');
  assert.equal(res.status, 409, 'usernames are unique ignoring case');
});

test('log in with the right password (username in any case), refuse a wrong one', async () => {
  assert.equal((await signup('Goose', 'pass-word')).status, 201);
  let res = await login('GOOSE', 'pass-word');
  assert.equal(res.status, 200);
  const { token, username } = await res.json();
  assert.equal(username, 'Goose', 'keeps the spelling chosen at sign-up');

  res = await post('/account/session', { token });
  assert.deepEqual(await res.json(), { username: 'Goose', admin: false });
  assert.equal((await post('/account/session', { token: token + 'x' })).status, 401);
  assert.equal((await post('/account/session', {})).status, 401);

  assert.equal((await login('Goose', 'Pass-word')).status, 401);
  assert.equal((await login('Nobody', 'pass-word')).status, 401);
  assert.equal((await login('Goose', 42)).status, 401);
});

test('the admin flag comes from the account store, at login and with the session', async () => {
  const created = await (await signup('Boss', 'pass-word')).json();
  assert.equal(created.admin, false, 'sign-up never finds the flag: it is set by hand afterwards');
  const res = await login('boss', 'pass-word');
  const { token, admin } = await res.json();
  assert.equal(admin, true);
  assert.deepEqual(await (await post('/account/session', { token })).json(), { username: 'Boss', admin: true });
  const other = await (await login('Goose', 'pass-word')).json();
  assert.equal(other.admin, false);
});

test('account routes check the origin, the JSON and the size', async () => {
  assert.equal((await login('Goose', 'pass-word', { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/account/login', 'not json', { raw: true })).status, 400);
  assert.equal((await post('/account/login', JSON.stringify({ username: 'x'.repeat(6000) }), { raw: true })).status, 413);
  const pre = await fetch(`http://127.0.0.1:${port}/account/login`, { method: 'OPTIONS' });
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get('access-control-allow-headers'), /Content-Type/);
});

test('joins need a valid session, and the name comes from the account', async () => {
  const bad = await connect();
  join(bad, 'PASS', 'forged.token');
  assert.equal((await next(bad, ofType('error'))).code, 'bad-session');
  await closed(bad);

  const missing = await connect();
  send(missing, { type: 'join', v: PROTOCOL_VERSION, room: 'PASS', name: 'Iceman' });
  assert.equal((await next(missing, ofType('error'))).code, 'bad-session');
  await closed(missing);

  const res = await login('Goose', 'pass-word');
  const a = await connect();
  join(a, 'NAME', (await res.json()).token);
  await next(a, ofType('welcome'));
  const b = await joined('NAME', 'wing');
  assert.deepEqual(b.welcome.peers.map((p) => p.name), ['Goose']);

  // a client cannot pose as someone else in its state messages
  send(a, { type: 'state', name: 'Iceman', x: 1 });
  assert.equal((await next(b, ofType('state'))).name, 'Goose');
  a.close(); b.close();
});

test('too many wrong logins block the address, even for the right password', async () => {
  const strict = createAirblopsServer(testConfig({ loginLimit: { max: 2, windowMs: 60_000 } }), { store: createLocalStore() });
  const strictPort = await strict.listen(0);
  try {
    assert.equal((await signup('Viper', 'secret1', { toPort: strictPort })).status, 201);
    assert.equal((await login('Viper', 'guess1', { toPort: strictPort })).status, 401);
    assert.equal((await login('Viper', 'guess2', { toPort: strictPort })).status, 401);
    assert.equal((await login('Viper', 'secret1', { toPort: strictPort })).status, 429);
  } finally {
    await strict.close();
  }
});

test('new accounts are limited per address, also when they arrive at once; logging in still works', async () => {
  const strict = createAirblopsServer(testConfig({ signupLimit: { max: 2, windowMs: 60_000 } }), { store: createLocalStore() });
  const toPort = await strict.listen(0);
  try {
    assert.equal((await signup('x', 'secret1', { toPort })).status, 400, 'a form mistake does not count');
    const burst = await Promise.all(['Viper', 'Jester', 'Merlin', 'Sundown'].map((name) => signup(name, 'secret1', { toPort })));
    assert.deepEqual(burst.map((r) => r.status).sort(), [201, 201, 429, 429]);
    const made = (await burst.find((r) => r.status === 201).json()).username;
    assert.equal((await (burst.find((r) => r.status === 429)).json()).error, 'too-many-signups');
    assert.equal((await login(made, 'secret1', { toPort })).status, 200);
  } finally {
    await strict.close();
  }
});

/** Run the real entry point with `env` and return the result (it should refuse to start). */
function runEntry(env) {
  const entry = fileURLToPath(new URL('../src/index.js', import.meta.url));
  const full = { ...process.env, PORT: '0', ...env };
  Object.keys(full).forEach((k) => { if (full[k] === undefined) delete full[k]; });
  delete full.NODE_TEST_CONTEXT;   // let the child log, so we can check why it stopped
  return spawnSync(process.execPath, [entry], { env: full, timeout: 10_000, encoding: 'utf8' });
}

test('on Render the server refuses to start without DATABASE_URL', () => {
  const run = runEntry({ RENDER: 'true', DATABASE_URL: undefined });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /DATABASE_URL is not set/);
});

test('origins outside the allow-list are refused; wildcard previews are accepted', async () => {
  await assert.rejects(connect('https://evil.example'), /HTTP 403/);
  await assert.rejects(connect('https://airblops-x.vercel.app.evil.example'), /HTTP 403/);
  const preview = await connect('https://airblops-git-feature-team.vercel.app');
  preview.close();
});

test('join, relay, unicast hits and leave', async () => {
  const a = await joined('abcd', 'alice');
  assert.equal(a.welcome.room, 'ABCD');
  assert.deepEqual(a.welcome.peers, []);

  const b = await joined('ABCD', 'bob');
  assert.deepEqual(b.welcome.peers.map((p) => p.id), [a.welcome.id]);
  assert.equal((await next(a, ofType('peer-join'))).id, b.welcome.id);

  const c = await joined('ABCD', 'cy');

  // state: relayed to the others, rebuilt by the validator and stamped with the sender id
  send(a, { type: 'state', x: 1, y: 2, z: 3, hacked: true });
  const sb = await next(b, ofType('state'));
  assert.equal(sb.from, a.welcome.id);
  assert.equal(sb.x, 1);
  assert.equal('hacked' in sb, false);
  await next(c, ofType('state'));
  await settle();
  assert.equal(a.inbox.some(ofType('state')), false, 'the sender does not get its own state back');

  // hit: delivered to the target only
  await playing(a, b);
  hit(a, b, { dmg: 290 });
  const hb = await next(b, ofType('hit'));
  assert.equal(hb.dmg, 30, 'cut to what the gun can do');
  assert.equal(hb.from, a.welcome.id);
  await settle();
  assert.equal(c.inbox.some(ofType('hit')), false, 'bystanders do not receive hits');

  // explicit leave and closed sockets both announce peer-leave
  send(b, { type: 'leave' });
  assert.equal((await next(a, ofType('peer-leave'))).id, b.welcome.id);
  c.close();
  assert.equal((await next(a, ofType('peer-leave'))).id, c.welcome.id);
  a.close(); b.close();
});

test('full rooms, bad versions, bad codes and messages outside a room are refused', async () => {
  const members = [await joined('FULL', 'pl'), await joined('FULL', 'pl'), await joined('FULL', 'pl')];
  const token = await newAccount('late');
  const late = await connect();
  join(late, 'FULL', token);
  assert.equal((await next(late, ofType('error'))).code, 'room-full');

  const old = await connect();
  send(old, { type: 'join', v: PROTOCOL_VERSION - 1, room: 'ABCD', token });
  assert.equal((await next(old, ofType('error'))).code, 'bad-version');

  const bad = await connect();
  join(bad, 'AB', token);
  assert.equal((await next(bad, ofType('error'))).code, 'bad-room');
  send(bad, { type: 'state', x: 1 });
  assert.equal((await next(bad, ofType('error'))).code, 'not-in-room');
  bad.send('not json');
  assert.equal((await next(bad, ofType('error'))).code, 'bad-message');

  [...members, late, old, bad].forEach((ws) => ws.close());
});

test('kills between real players count in both records; bots and spoofs do not', async () => {
  const a = await joined('KILL', 'ace'), b = await joined('KILL', 'bea');
  const c = await joined('KCOT', 'cid');   // another room
  await playing(a, b, c);
  // b says a killed it, but a never hit it: shown without the id, and counted for nobody
  send(b, { type: 'killfeed', killer: 'ace', victim: 'bea', weaponName: 'M4A1', killerId: a.welcome.id });
  assert.equal('killerId' in await next(a, ofType('killfeed')), false);
  // b was killed by a (a's hit, then b's own killfeed naming a's id): one kill for a, one death for b
  hit(a, b);
  await next(b, ofType('hit'));
  send(b, { type: 'killfeed', killer: 'ace', victim: 'bea', weaponName: 'M4A1', killerId: a.welcome.id });
  assert.equal((await next(a, ofType('killfeed'))).killerId, a.welcome.id);
  // a killed by a bot (no killerId), a "killing" itself, a killer from another room: nothing counts
  send(a, { type: 'killfeed', killer: 'A350_Ghost', victim: 'ace', weaponName: 'AWP' });
  send(a, { type: 'killfeed', killer: 'ace', victim: 'ace', weaponName: 'Frag', killerId: a.welcome.id });
  send(a, { type: 'killfeed', killer: 'cid', victim: 'ace', weaponName: 'Frag', killerId: c.welcome.id });
  // a second death of b right away is throttled (respawning takes longer), even with another hit
  hit(a, b);
  await next(b, ofType('hit'));
  send(b, { type: 'killfeed', killer: 'ace', victim: 'bea', weaponName: 'M4A1', killerId: a.welcome.id });
  await settle();
  const ra = await records(a.token), rb = await records(b.token), rc = await records(c.token);
  assert.deepEqual([ra.me.kills, ra.me.deaths], [1, 0]);
  assert.deepEqual([rb.me.kills, rb.me.deaths], [0, 1]);
  assert.deepEqual([rc.me.kills, rc.me.deaths], [0, 0]);
  assert.ok(ra.players.some((p) => p.username === ra.username && p.kills === 1 && p.deaths === 0), 'on the leaderboard');
  [a, b, c].forEach((ws) => ws.close());
});

test('admins stay off the leaderboards; their own records still count, and so do kills on them', async () => {
  const boss = await joined('ADMN', 'chief'), pal = await joined('ADMN', 'pal');
  await playing(boss, pal);
  hit(boss, pal); hit(pal, boss);
  await Promise.all([next(boss, ofType('hit')), next(pal, ofType('hit'))]);
  // pal kills the admin (the admin's own killfeed), then the admin kills pal (pal's killfeed)
  send(boss, { type: 'killfeed', killer: 'pal', victim: 'chief', weaponName: 'M4A1', killerId: pal.welcome.id });
  send(pal, { type: 'killfeed', killer: 'chief', victim: 'pal', weaponName: 'AWP', killerId: boss.welcome.id });
  await settle();
  const { ticket } = await (await post('/account/run', { token: boss.token })).json();
  skew += 6 * 3600_000;
  assert.equal((await post('/account/zombies', { token: boss.token, round: 99, score: 999_999, kills: 900, ticket })).status, 200);
  const rb = await records(boss.token), rp = await records(pal.token);
  assert.deepEqual([rb.me.kills, rb.me.deaths, rb.me.zombies.round], [1, 1, 99], 'the admin sees its own records');
  assert.deepEqual([rp.me.kills, rp.me.deaths], [1, 1], 'a kill on an admin counts for the killer');
  for (const r of [rb, rp]) {
    assert.equal(r.players.some((p) => p.username === rb.username), false, 'no admin on the players board');
    assert.equal(r.zombies.some((z) => z.round === 99), false, 'no admin run on the zombies board');
  }
  assert.ok(rb.players.some((p) => p.username === rp.username), 'the other player is on it');
  [boss, pal].forEach((ws) => ws.close());
});

test('zombies events with a target go to that player only', async () => {
  const host = await joined('ZOMB', 'host'), p1 = await joined('ZOMB', 'pa'), p2 = await joined('ZOMB', 'pb');
  send(p1, { type: 'zevent', ev: 'hit', id: 3, n: 40, kind: 'head', to: host.welcome.id });
  const hit = await next(host, ofType('zevent'));
  assert.deepEqual([hit.ev, hit.id, hit.n, hit.kind, hit.from], ['hit', 3, 40, 'head', p1.welcome.id]);
  send(host, { type: 'zstate', round: 2, left: 5, z: [1, 10, 0, 20, 0, 150, 0] });
  assert.equal((await next(p1, ofType('zstate'))).round, 2);
  assert.equal((await next(p2, ofType('zstate'))).left, 5);
  await settle();
  assert.equal(p2.inbox.some(ofType('zevent')), false, 'a targeted event reaches nobody else');
  [host, p1, p2].forEach((ws) => ws.close());
});

test('bot snapshots reach everyone; bot hits and grenades relay as sent', async () => {
  const host = await joined('BOTS', 'host'), p1 = await joined('BOTS', 'pa'), p2 = await joined('BOTS', 'pb');
  send(host, { type: 'bstate', t: 4500, b: [1, 100, 0, -200, 0, 0, 100, 0, 0, 0], s: [], r: [[1, 'A350_Ghost', 'm4a1', 1, 0]] });
  const snap = await next(p1, ofType('bstate'));
  assert.deepEqual([snap.t, snap.b[0], snap.r[0][1], snap.from], [4500, 1, 'A350_Ghost', host.welcome.id]);
  assert.equal((await next(p2, ofType('bstate'))).t, 4500);
  send(p1, { type: 'bevent', ev: 'dmg', id: 1, n: 40, kind: 'head', weaponName: 'M4A1', to: host.welcome.id, x: 0, y: 0, z: 0 });
  const dmg = await next(host, ofType('bevent'));
  assert.deepEqual([dmg.ev, dmg.id, dmg.n, dmg.from], ['dmg', 1, 40, p1.welcome.id]);
  send(p2, { type: 'nade', ev: 'throw', id: 5, x: 1, y: 1, z: 1, vx: 0, vy: 5, vz: -10, fuse: 2.1 });
  assert.equal((await next(host, ofType('nade'))).ev, 'throw');
  await settle();
  assert.equal(p2.inbox.some(ofType('bevent')), false, 'a targeted bot event reaches nobody else');
  [host, p1, p2].forEach((ws) => ws.close());
});

test('a bomb car is seen by the whole server, a hit on it only by its driver, and only in free-for-all', async () => {
  const driver = await joined('CARS', 'dri'), p1 = await joined('CARS', 'pa'), p2 = await joined('CARS', 'pb');
  send(driver, { type: 'car', ev: 'move', id: 3, x: 1, y: 0, z: -2, yaw: 0.5, v: 6, st: 1 });
  for (const ws of [p1, p2]) assert.deepEqual({ ...await next(ws, ofType('car')) }, { type: 'car', ev: 'move', id: 3, x: 1, y: 0, z: -2, yaw: 0.5, v: 6, st: 1, from: driver.welcome.id });
  send(p1, { type: 'car', ev: 'hit', id: 3, dmg: 30, to: driver.welcome.id });
  assert.equal((await next(driver, ofType('car'))).dmg, 30);
  await settle();
  assert.equal(p2.inbox.some(ofType('car')), false, 'a hit reaches nobody else');
  [driver, p1, p2].forEach((ws) => ws.close());

  const zombies = { name: 'Night', mode: 'zm' }, z1 = await connect(), z2 = await connect();
  for (const [ws, name] of [[z1, 'za'], [z2, 'zb']]) { join(ws, 'NCAR', await newAccount(name), zombies); await next(ws, ofType('welcome')); }
  send(z1, { type: 'car', ev: 'move', id: 1, x: 0, y: 0, z: 0 });
  await settle();
  assert.equal(z2.inbox.some(ofType('car')), false, 'not in zombies');
  [z1, z2].forEach((ws) => ws.close());
});

test('zombies runs keep the best per account and feed the leaderboard', async () => {
  const t1 = await newAccount('zed'), t2 = await newAccount('zoe');
  const run = (token, body) => post('/account/zombies', { token, ...body });
  assert.equal((await run('nope', { round: 3, score: 900, kills: 20 })).status, 401);
  assert.equal((await run(t1, { round: 0, score: 900, kills: 20 })).status, 400);
  assert.equal((await run(t1, { round: 2.5, score: 900, kills: 20 })).status, 400);
  assert.equal((await post('/account/run', { token: 'nope' })).status, 401);
  const start = async (token) => (await (await post('/account/run', { token })).json()).ticket;
  const k1 = await start(t1), k2 = await start(t2);
  assert.equal((await run(t1, { round: 5, score: 3200, kills: 41, ticket: k1 })).status, 422, 'no time for five rounds yet');
  skew += 600_000;
  assert.equal((await run(t1, { round: 5, score: 3200, kills: 41 })).status, 422, 'no ticket');
  assert.equal((await run(t1, { round: 5, score: 3200, kills: 41, ticket: k2 })).status, 422, "somebody else's ticket");
  let res = await run(t1, { round: 5, score: 3200, kills: 41, ticket: k1 });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { best: { round: 5, score: 3200, kills: 41 }, improved: true });
  assert.equal((await run(t1, { round: 9, score: 1, kills: 1 })).status, 429, 'one run at a time');
  res = await run(t2, { round: 7, score: 5100, kills: 70, ticket: k2 });
  assert.equal((await res.json()).improved, true);
  const r = await records(t1);
  assert.deepEqual(r.me.zombies, { round: 5, score: 3200, kills: 41, games: 1 });
  const top = r.zombies.map((z) => z.round);
  assert.deepEqual(top, [...top].sort((x, y) => y - x), 'best rounds first');
  assert.ok(r.zombies.some((z) => z.round === 7 && z.score === 5100));
  assert.equal((await post('/account/records', { token: 'bad' })).status, 401);
});

test('a gun game server: created, listed, and its states and hits relayed', async () => {
  const a = await connect(), b = await connect(), token = await newAccount('gunb');
  send(a, { type: 'join', v: PROTOCOL_VERSION, token: await newAccount('guna'), create: { name: 'Knife last', mode: 'gg', map: 'aeroporto', players: 5 } });
  const { server, id } = await next(a, ofType('welcome'));
  assert.deepEqual([server.mode, server.map, server.players], ['gg', 'aeroporto', 5]);
  send(b, { type: 'join', v: PROTOCOL_VERSION, token, room: server.id });
  const me = await next(b, ofType('welcome'));
  const gg = { n: 1, at: 5, o: '012345678', p: 2, k: 1 };
  for (const ws of [a, b]) send(ws, { type: 'state', mode: 'gg', inMatch: true, gg });
  assert.deepEqual((await next(b, ofType('state'))).gg, gg);
  await next(a, ofType('state'));
  send(b, { type: 'hit', to: id, dmg: 25, weaponName: 'Frag grenade', blast: true });
  send(b, { type: 'hit', to: id, dmg: 25, weaponName: 'M4A1' });
  const got = await next(a, ofType('hit'));
  assert.deepEqual([got.from, got.weaponName], [me.id, 'M4A1'], 'no grenades in this mode');
  a.close(); b.close();
});

test('an arena server takes two people, then says it is full', async () => {
  const opened = async (ws, prefix, extra) => { send(ws, { type: 'join', v: PROTOCOL_VERSION, token: await newAccount(prefix), ...extra }); };
  const a = await connect(), b = await connect(), c = await connect();
  await opened(a, 'duela', { create: { name: 'Duel', mode: 'ar' } });
  const { server, id } = await next(a, ofType('welcome'));
  assert.deepEqual([server.mode, server.map, server.players, server.max], ['ar', 'escritorio', 2, 2]);
  await opened(b, 'duelb', { room: server.id });
  await next(b, ofType('welcome'));
  await opened(c, 'duelc', { room: server.id });
  assert.equal((await next(c, ofType('error'))).code, 'room-full');
  send(b, { type: 'aevent', ev: 'ready', n: 0, to: id });
  assert.equal((await next(a, ofType('aevent'))).ev, 'ready');
  // The same account again (its old connection died without closing): it takes its own place, nobody else's
  const back = await connect(), token = await newAccount('dueld');
  b.close(); await settle();
  const d = await connect();
  send(d, { type: 'join', v: PROTOCOL_VERSION, token, room: server.id });
  const old = await next(d, ofType('welcome'));
  send(back, { type: 'join', v: PROTOCOL_VERSION, token, room: server.id });
  const again = await next(back, ofType('welcome'));
  assert.notEqual(again.id, old.id);
  assert.deepEqual(again.peers.map((p) => p.id), [id], 'the old connection is gone');
  assert.equal((await next(d, ofType('error'))).code, 'room-full', 'and knows it, so it does not come back');
  a.close(); back.close(); c.close(); d.close();
  await settle();
});

test('servers are opened with a spec, listed for logged-in players, joined by id and closed when empty', async () => {
  const token = await newAccount('owner');
  const list = async (t) => post('/account/servers', { token: t });
  assert.equal((await list('forged.token')).status, 401, 'the server browser needs an account');

  // Opening one: the spec is cleaned (name trimmed and cut, unknown mode -> ffa, slots and skill clamped)
  const a = await connect();
  send(a, { type: 'join', v: PROTOCOL_VERSION, token, create: { name: '  Lisbon   night shift and a very long name  ', mode: 'zm', map: 'aeroporto', players: 40, skill: 9 } });
  const welcome = await next(a, ofType('welcome'));
  const id = welcome.room;
  assert.match(id, /^[A-Z2-9]{4}$/);
  assert.deepEqual(
    { ...welcome.server, owner: undefined },
    { id, name: 'Lisbon night shift and a', mode: 'zm', map: 'aeroporto', players: 8, skill: 1.5, owner: undefined, count: 1, max: 3 }
  );
  assert.match(welcome.server.owner, /^owner\d+$/);

  const b = await connect();
  send(b, { type: 'join', v: PROTOCOL_VERSION, token: await newAccount('guest'), create: { mode: 'nope', map: 'aeroporto' } });
  const other = (await next(b, ofType('welcome'))).server;
  assert.equal(other.mode, 'ffa');
  assert.equal(other.map, 'aeroporto', 'servers keep their map');
  assert.match(other.name, /^guest\d+'s server$/, 'a server without a name is named after its owner');

  const servers = (await (await list(token)).json()).servers;
  assert.deepEqual(servers.map((s) => s.id).sort(), [id, other.id].sort());
  assert.equal(servers.find((s) => s.id === id).count, 1);

  // Joining by id, without a spec; an unknown id without a spec is refused
  const c = await connect();
  send(c, { type: 'join', v: PROTOCOL_VERSION, token: await newAccount('join'), room: id });
  const cw = await next(c, ofType('welcome'));
  assert.equal(cw.server.count, 2);
  assert.deepEqual(cw.peers.map((p) => p.id), [welcome.id]);
  const lost = await connect();
  send(lost, { type: 'join', v: PROTOCOL_VERSION, token, room: 'ZZZZ' });
  assert.equal((await next(lost, ofType('error'))).code, 'no-server');

  // The last player out closes it; a reconnect with its spec brings it back under the same id
  a.close(); c.close(); b.close();
  await settle();
  assert.deepEqual((await (await list(token)).json()).servers, []);
  join(lost, id, token, { name: 'Back again', mode: 'zm' });
  const again = await next(lost, ofType('welcome'));
  assert.equal(again.room, id);
  assert.equal(again.server.name, 'Back again');
  lost.close();
});

test('rooms disappear when empty', async () => {
  await settle();
  const res = await fetch(`http://127.0.0.1:${port}/health`);
  const body = await res.json();
  assert.equal(body.rooms, 0);
  assert.equal(body.players, 0);
});
