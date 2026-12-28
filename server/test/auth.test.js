// Unit tests for the security helpers, sessions, password hashing and account rules.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccounts } from '../src/accounts.js';
import { clientAddress, createLimiter } from '../src/auth.js';
import { loadConfig } from '../src/config.js';
import { hashPassword, verifyPassword } from '../src/passwords.js';
import { createSessions } from '../src/sessions.js';
import { createLocalStore } from '../src/store/local.js';

test('the session key comes from SESSION_SECRET or the database, and is random without either', () => {
  const key = (env) => loadConfig(env).sessionSecret;
  assert.equal(key({ SESSION_SECRET: 'mine', DATABASE_URL: 'postgres://a' }), 'mine');
  assert.equal(key({ DATABASE_URL: 'postgres://a' }), key({ DATABASE_URL: 'postgres://a' }), 'the same after a restart');
  assert.notEqual(key({ DATABASE_URL: 'postgres://a' }), key({ DATABASE_URL: 'postgres://b' }));
  assert.notEqual(key({}), key({}), 'never a fixed key that anyone could work out');
});

test('wrong guesses are limited per address and the block ends with the window', () => {
  let t = 0;
  const limiter = createLimiter({ max: 3, windowMs: 1000 }, () => t);
  for (let i = 0; i < 3; i++) { assert.equal(limiter.blocked('office'), false); limiter.count('office'); }
  assert.equal(limiter.blocked('office'), true);
  assert.equal(limiter.blocked('home'), false, 'other addresses are unaffected');
  t = 1000;
  assert.equal(limiter.blocked('office'), false);
});

test('client address comes from Cloudflare, whatever the visitor writes in X-Forwarded-For', () => {
  const from = (forwarded) => clientAddress({ headers: { 'cf-connecting-ip': '198.51.100.4', 'x-forwarded-for': forwarded }, socket: { remoteAddress: '10.0.0.1' } });
  assert.equal(from('203.0.113.7, 198.51.100.4'), '198.51.100.4');
  assert.equal(from('203.0.113.8, 198.51.100.4'), '198.51.100.4');
});

test('without Cloudflare the client address is the X-Forwarded-For entry, or the socket', () => {
  assert.equal(clientAddress({ headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }, socket: { remoteAddress: '10.0.0.1' } }), '203.0.113.7');
  assert.equal(clientAddress({ headers: {}, socket: { remoteAddress: '127.0.0.1' } }), '127.0.0.1');
});

test('passwords are hashed with a random salt and verified', async () => {
  const a = await hashPassword('hunter22'), b = await hashPassword('hunter22');
  assert.match(a, /^scrypt\$16384\$8\$1\$[\w-]+\$[\w-]+$/);
  assert.notEqual(a, b);
  assert.equal(await verifyPassword('hunter22', a), true);
  assert.equal(await verifyPassword('hunter23', a), false);
  assert.equal(await verifyPassword('hunter22', 'garbage'), false);
});

test('sessions are signed, carry the username and expire', () => {
  let t = 1_000_000;
  const sessions = createSessions('secret', { ttlSeconds: 60, now: () => t });
  const token = sessions.issue({ id: 7, username: 'Ace' });
  assert.deepEqual(sessions.verify(token), { id: '7', username: 'Ace', expiresAt: 1060 });
  const [payload, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ i: '7', u: 'Boss', e: 9e9 })).toString('base64url');
  assert.equal(sessions.verify(`${forged}.${sig}`), null, 'payload changes break the signature');
  assert.equal(createSessions('other').verify(token), null, 'another secret rejects it');
  assert.equal(sessions.verify(payload), null);
  assert.equal(sessions.verify(42), null);
  t += 61_000;
  assert.equal(sessions.verify(token), null, 'expired');
});

test('account rules: unique names ignoring case, unavailable store answers 503', async () => {
  const sessions = createSessions('s');
  const limiter = createLimiter({ max: 99, windowMs: 1000 });
  const limits = { loginLimiter: limiter, signupLimiter: limiter };
  const accounts = createAccounts({ store: createLocalStore(), sessions, ...limits });
  const ok = await accounts.signup({ username: ' Ace ', password: 'secret1' }, 'a');
  assert.equal(ok.status, 201);
  assert.equal(ok.body.username, 'Ace');
  assert.equal((await accounts.signup({ username: 'ACE', password: 'secret1' }, 'a')).status, 409);
  assert.equal((await accounts.login({ username: 'ace', password: 'secret1' }, 'a')).body.username, 'Ace');

  const broken = { find: async () => { throw new Error('paused'); }, create: async () => { throw new Error('paused'); }, touch: async () => {} };
  const down = createAccounts({ store: broken, sessions, ...limits });
  assert.equal((await down.signup({ username: 'Bob', password: 'secret1' }, 'a')).status, 503);
  assert.equal((await down.login({ username: 'Bob', password: 'secret1' }, 'a')).status, 503);
  const kept = await down.session({ token: ok.body.token });
  assert.equal(kept.status, 200, 'sessions work without the database');
  assert.equal(kept.body.admin, false, 'with no admin flag while it is down');
});

test('/health reports a database that does not answer as unavailable', async () => {
  const { createHttpHandler } = await import('../src/http.js');
  const http = await import('node:http');
  const store = { ping: () => new Promise(() => {}) };   // never answers
  const handler = createHttpHandler({ rooms: { stats: () => ({ rooms: 0, players: 0 }) }, accounts: {}, store, originAllowed: () => true });
  const server = http.createServer(handler);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/health`);
    assert.equal((await res.json()).accounts, 'unavailable');
  } finally {
    server.close();
  }
});
