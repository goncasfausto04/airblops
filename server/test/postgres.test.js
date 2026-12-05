// PostgreSQL account store. Needs a database: TEST_DATABASE_URL=postgres://... npm test
// Without it the store tests are skipped (the TLS helpers are always tested).
import assert from 'node:assert/strict';
import { test } from 'node:test';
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
    assert.deepEqual(found, { id: a.id, username: key.toUpperCase(), passwordHash: 'scrypt$x' });
    assert.equal(await store.find('nobody_' + key), null);
    await store.touch(a.id);
    await store.ping();
  } finally {
    await store.close();
  }
});
