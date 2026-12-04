// End-to-end tests: a real server on a random port and real WebSocket clients.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { PROTOCOL_VERSION } from '../../shared/protocol.js';
import { loadConfig } from '../src/config.js';
import { createAirblopsServer } from '../src/server.js';

const ORIGIN = 'https://airblops.example';
const PASSWORD = 'hangar-door';
let server, port;

const testConfig = (overrides = {}) => ({
  ...loadConfig({ GAME_PASSWORD: PASSWORD }),
  host: '127.0.0.1',
  allowedOrigins: [ORIGIN, 'https://airblops-*.vercel.app'],
  maxPlayersPerRoom: 3,
  ...overrides
});

before(async () => {
  server = createAirblopsServer(testConfig());
  port = await server.listen(0);
});
after(() => server.close());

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
const join = (ws, room, name, password = PASSWORD) => send(ws, { type: 'join', v: PROTOCOL_VERSION, room, name, password });
const closed = (ws) => new Promise((resolve) => { if (ws.readyState === WebSocket.CLOSED) resolve(); else ws.once('close', resolve); });
const auth = (password, { origin = ORIGIN, toPort = port } = {}) =>
  fetch(`http://127.0.0.1:${toPort}/auth`, { method: 'POST', body: password, headers: { Origin: origin } });
const ofType = (type) => (m) => m.type === type;
const settle = () => new Promise((r) => setTimeout(r, 150));

async function joined(room, name) {
  const ws = await connect();
  join(ws, room, name);
  ws.welcome = await next(ws, ofType('welcome'));
  return ws;
}

test('GET /health reports status with CORS', async () => {
  const res = await fetch(`http://127.0.0.1:${port}/health`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.protocol, PROTOCOL_VERSION);
});

test('POST /auth accepts the game password (trimmed) and refuses anything else', async () => {
  const ok = await auth(PASSWORD);
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('access-control-allow-origin'), '*');
  assert.equal((await auth(`  ${PASSWORD}\n`)).status, 204);
  assert.equal((await auth('wrong')).status, 401);
  assert.equal((await auth('')).status, 401);
  assert.equal((await auth('x'.repeat(5000))).status, 413);
  assert.equal((await auth(PASSWORD, { origin: 'https://evil.example' })).status, 403);
});

test('joins need the game password, and a wrong one closes the socket', async () => {
  const wrong = await connect();
  join(wrong, 'PASS', 'x', 'nope');
  assert.equal((await next(wrong, ofType('error'))).code, 'bad-password');
  await closed(wrong);

  const missing = await connect();
  send(missing, { type: 'join', v: PROTOCOL_VERSION, room: 'PASS', name: 'x' });
  assert.equal((await next(missing, ofType('error'))).code, 'bad-password');
  await closed(missing);

  const right = await joined('PASS', 'ok');
  assert.equal(right.welcome.room, 'PASS');
  right.close();
});

test('too many wrong passwords block the address, even for the right one, until the window ends', async () => {
  const strict = createAirblopsServer(testConfig({ passwordAttempts: { maxFailures: 2, windowMs: 60_000 } }));
  const strictPort = await strict.listen(0);
  try {
    assert.equal((await auth('guess1', { toPort: strictPort })).status, 401);
    assert.equal((await auth('guess2', { toPort: strictPort })).status, 401);
    assert.equal((await auth(PASSWORD, { toPort: strictPort })).status, 429);
    const ws = await connect(ORIGIN, strictPort);
    join(ws, 'LOCK', 'x');
    assert.equal((await next(ws, ofType('error'))).code, 'too-many-attempts');
    await closed(ws);
  } finally {
    await strict.close();
  }
});

test('the server refuses to start without GAME_PASSWORD', () => {
  const entry = fileURLToPath(new URL('../src/index.js', import.meta.url));
  const env = { ...process.env, PORT: '0' };
  delete env.GAME_PASSWORD;
  delete env.NODE_TEST_CONTEXT;   // let the child log, so we can check why it stopped
  const run = spawnSync(process.execPath, [entry], { env, timeout: 10_000, encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /GAME_PASSWORD is not set/);
});

test('origins outside the allow-list are refused; wildcard previews are accepted', async () => {
  await assert.rejects(connect('https://evil.example'), /HTTP 403/);
  await assert.rejects(connect('https://airblops-x.vercel.app.evil.example'), /HTTP 403/);
  const preview = await connect('https://airblops-git-feature-team.vercel.app');
  preview.close();
});

test('join, relay, unicast hits and leave', async () => {
  const a = await joined('abcd', 'Alice');
  assert.equal(a.welcome.room, 'ABCD');
  assert.deepEqual(a.welcome.peers, []);

  const b = await joined('ABCD', 'Bob');
  assert.deepEqual(b.welcome.peers, [{ id: a.welcome.id, name: 'Alice' }]);
  assert.deepEqual(await next(a, ofType('peer-join')), { type: 'peer-join', id: b.welcome.id, name: 'Bob' });

  const c = await joined('ABCD', 'Cy');

  // state: relayed to the others, rebuilt by the validator and stamped with the sender id
  send(a, { type: 'state', name: 'Alice', x: 1, y: 2, z: 3, hacked: true });
  const sb = await next(b, ofType('state'));
  assert.equal(sb.from, a.welcome.id);
  assert.equal(sb.x, 1);
  assert.equal('hacked' in sb, false);
  await next(c, ofType('state'));
  await settle();
  assert.equal(a.inbox.some(ofType('state')), false, 'the sender does not get its own state back');

  // hit: delivered to the target only
  send(a, { type: 'hit', to: b.welcome.id, dmg: 40, weaponName: 'M4A1', head: false });
  const hb = await next(b, ofType('hit'));
  assert.equal(hb.dmg, 40);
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
  const members = [await joined('FULL', 'p1'), await joined('FULL', 'p2'), await joined('FULL', 'p3')];
  const late = await connect();
  join(late, 'FULL', 'p4');
  assert.equal((await next(late, ofType('error'))).code, 'room-full');

  const old = await connect();
  send(old, { type: 'join', v: PROTOCOL_VERSION + 1, room: 'ABCD', name: 'x' });
  assert.equal((await next(old, ofType('error'))).code, 'bad-version');

  const bad = await connect();
  join(bad, 'AB', 'x');
  assert.equal((await next(bad, ofType('error'))).code, 'bad-room');
  send(bad, { type: 'state', x: 1 });
  assert.equal((await next(bad, ofType('error'))).code, 'not-in-room');
  bad.send('not json');
  assert.equal((await next(bad, ofType('error'))).code, 'bad-message');

  [...members, late, old, bad].forEach((ws) => ws.close());
});

test('rooms disappear when empty', async () => {
  await settle();
  const res = await fetch(`http://127.0.0.1:${port}/health`);
  const body = await res.json();
  assert.equal(body.rooms, 0);
  assert.equal(body.players, 0);
});
