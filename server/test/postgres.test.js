// PostgreSQL account store. Needs a database: TEST_DATABASE_URL=postgres://... npm test
// Without it the store tests are skipped (the TLS helpers are always tested).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import pg from 'pg';
import { createPostgresStore, sslOptions, withoutSslParams } from '../src/store/postgres.js';

test('TLS: verified with a CA, encrypted without one, plain for local hosts', () => {
  const supa = 'postgresql://postgres.abc:pw@aws-0-eu-central-1.pooler.supabase.com:5432/postgres';
  assert.deepEqual(sslOptions(supa), { rejectUnauthorized: false });
  assert.deepEqual(sslOptions(supa, 'PEM'), { ca: 'PEM', rejectUnauthorized: true });
  assert.equal(sslOptions('postgres://u:p@localhost:5432/db'), false);
  assert.equal(sslOptions(supa + '?sslmode=disable'), false);
  assert.equal(withoutSslParams(supa + '?sslmode=require&application_name=x'), supa + '?application_name=x');
});

const url = process.env.TEST_DATABASE_URL;
test('accounts are created, found, unique and touched', { skip: !url && 'set TEST_DATABASE_URL to run' }, async () => {
  const store = createPostgresStore(url);
  try {
    await store.init();
    await store.init();   // idempotent
    const key = `test_${Date.now()}`;
    const a = await store.create({ username: key.toUpperCase(), key, passwordHash: 'scrypt$x' });
    assert.equal(a.username, key.toUpperCase());
    assert.equal(await store.create({ username: key, key, passwordHash: 'h' }), null, 'taken');
    const found = await store.find(key);
    assert.deepEqual(found, { id: a.id, username: key.toUpperCase(), passwordHash: 'scrypt$x', admin: false });
    assert.equal(await store.find('nobody_' + key), null);
    await store.touch(a.id);
    await store.ping();
  } finally {
    await store.close();
  }
});

test('records: kills and deaths, best zombies runs, leaderboards', { skip: !url && 'set TEST_DATABASE_URL to run' }, async () => {
  const store = createPostgresStore(url);
  try {
    await store.init();
    const k = `rec_${Date.now()}`, a = `${k}_a`, b = `${k}_b`;
    await store.create({ username: a.toUpperCase(), key: a, passwordHash: 'h' });
    await store.create({ username: b, key: b, passwordHash: 'h' });
    assert.deepEqual(await store.records(a), { kills: 0, deaths: 0, zombies: { round: 0, score: 0, kills: 0, games: 0 } });
    await store.recordKill(a, b);
    await store.recordKill(a, b);
    await store.recordKill(b, a);
    const ra = await store.records(a);
    assert.deepEqual([ra.kills, ra.deaths], [2, 1]);
    // best run: higher round wins, then more points; worse runs only count as games
    assert.deepEqual(await store.recordZombies(a, { round: 4, score: 2000, kills: 30 }), { best: { round: 4, score: 2000, kills: 30 }, improved: true });
    assert.deepEqual(await store.recordZombies(a, { round: 3, score: 9000, kills: 90 }), { best: { round: 4, score: 2000, kills: 30 }, improved: false });
    assert.deepEqual(await store.recordZombies(a, { round: 4, score: 2500, kills: 33 }), { best: { round: 4, score: 2500, kills: 33 }, improved: true });
    assert.deepEqual(await store.recordZombies(b, { round: 6, score: 100, kills: 50 }), { best: { round: 6, score: 100, kills: 50 }, improved: true });
    assert.equal((await store.records(a)).zombies.games, 3);
    const boards = await store.leaderboards(50);
    const za = boards.zombies.find((z) => z.username === a.toUpperCase()), zb = boards.zombies.find((z) => z.username === b);
    assert.deepEqual(za, { username: a.toUpperCase(), round: 4, score: 2500, kills: 33 });
    assert.ok(boards.zombies.indexOf(zb) < boards.zombies.indexOf(za), 'round 6 ranks above round 4');
    assert.deepEqual(boards.players.find((p) => p.username === a.toUpperCase()), { username: a.toUpperCase(), kills: 2, deaths: 1 });
    // an admin (the column is set by hand) leaves both boards; its own records stay
    const db = new pg.Client({ connectionString: url });
    await db.connect();
    try { await db.query('update airblops_accounts set admin = true where username_key = $1', [b]); } finally { await db.end(); }
    const hidden = await store.leaderboards(50);
    assert.equal(hidden.zombies.some((z) => z.username === b), false);
    assert.equal(hidden.players.some((p) => p.username === b), false);
    assert.ok(hidden.players.some((p) => p.username === a.toUpperCase()));
    assert.equal((await store.records(b)).zombies.round, 6);
  } finally {
    await store.close();
  }
});
