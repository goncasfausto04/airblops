// End-to-end tests: a real server on a random port and real WebSocket clients.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { PROTOCOL_VERSION } from '../../shared/protocol.js';
import { loadConfig } from '../src/config.js';
import { createAirblopsServer } from '../src/server.js';

const ORIGIN = 'https://airblops.example';
let server, port;

before(async () => {
  const config = {
    ...loadConfig({}),
    host: '127.0.0.1',
    allowedOrigins: [ORIGIN, 'https://airblops-*.vercel.app'],
    maxPlayersPerRoom: 3
  };
  server = createAirblopsServer(config);
  port = await server.listen(0);
});
after(() => server.close());

/** Connect a client that queues every message it receives. */
function connect(origin = ORIGIN) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, { headers: { Origin: origin } });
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
const join = (ws, room, name) => send(ws, { type: 'join', v: PROTOCOL_VERSION, room, name });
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
