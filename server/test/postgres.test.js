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

test('progress: paid once, added up, rolled back when refused', { skip: !url && 'set TEST_DATABASE_URL to run' }, async () => {
  const store = createPostgresStore(url);
  try {
    await store.init();
    const key = `pay_${Date.now()}`;
    await store.create({ username: key, key, passwordHash: 'h' });
    assert.deepEqual(await store.progress(key), { xp: 0, credits: 0, guns: {}, skins: {}, clock: 0, claimed: 0 });
    const add = (p) => ({ ...p, xp: p.xp + 100, credits: p.credits + 10, guns: { m4a1: [(p.guns.m4a1?.[0] ?? 0) + 1, 0, 0, 0] }, clock: 1_797_000_000_000 });
    assert.equal((await store.pay(key, 'report-1', add)).duplicate, false);
    const again = await store.pay(key, 'report-1', () => assert.fail('a paid report is not applied'));
    assert.deepEqual([again.duplicate, again.progress.xp], [true, 100]);
    assert.equal(await store.pay(key, 'report-2', () => null), null);
    assert.equal((await store.pay(key, 'report-2', add)).duplicate, false, 'a refused report can be paid later');
    await Promise.all(['report-3', 'report-4', 'report-5'].map((id) => store.pay(key, id, add)));
    assert.deepEqual(await store.progress(key), { xp: 500, credits: 50, guns: { m4a1: [5, 0, 0, 0] }, skins: {}, clock: 1_797_000_000_000, claimed: 0 });
    await store.recordKill(key, key);
    await store.pay(key, 'report-claim', (p, kills) => { assert.equal(kills, 1); return { ...p, claimed: kills }; });
    assert.equal((await store.progress(key)).claimed, 1);
    const buy = (p) => (p.credits < 30 ? null : { ...p, credits: p.credits - 30, skins: { awp: ['arctic'] } });
    const both = await Promise.all([store.change(key, buy), store.change(key, buy)]);
    assert.deepEqual(both.map((p) => p.credits), [20, 20], 'two changes at once: the second sees the first');
    await store.pay(key, 'report-6', add);
    assert.deepEqual((await store.progress(key)).skins, { awp: ['arctic'] }, 'a paid match keeps the skins');
    await assert.rejects(store.pay('nobody_' + key, 'report-1', add), { code: '23503' });
    assert.equal((await store.progress(key)).xp, 600, 'the pool still works');
  } finally {
    await store.close();
  }
});

test('progress: a row saved under old gun ids is read, and saved, under the new ones', { skip: !url && 'set TEST_DATABASE_URL to run' }, async () => {
  const store = createPostgresStore(url);
  const db = new pg.Client({ connectionString: url });
  try {
    await store.init();
    await db.connect();
    const key = `renamed_${Date.now()}`;
    await store.create({ username: key, key, passwordHash: 'h' });
    await db.query(`insert into airblops_progress (username_key, xp, credits, guns, skins) values ($1, 10, 1, $2, $3)`,
      [key, JSON.stringify({ m4a1: [3, 1, 0, 0], m4a1s: [2, 0, 10, 0], usps: [1, 0, 0, 0] }), JSON.stringify({ m4a1s: ['woodland'], usps: ['ramp'] })]);
    assert.deepEqual(await store.progress(key), { xp: 10, credits: 1, guns: { m4a1: [5, 1, 10, 0], usp: [1, 0, 0, 0] }, skins: { m4a1: ['woodland'], usp: ['ramp'] }, clock: 0, claimed: 0 });
    await store.change(key, (p) => ({ ...p, credits: p.credits + 1 }));
    const row = (await db.query('select guns, skins from airblops_progress where username_key = $1', [key])).rows[0];
    assert.deepEqual([row.guns, row.skins], [{ m4a1: [5, 1, 10, 0], usp: [1, 0, 0, 0] }, { m4a1: ['woodland'], usp: ['ramp'] }]);
  } finally {
    await db.end();
    await store.close();
  }
});
