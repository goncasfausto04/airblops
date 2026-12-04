// Unit tests for the game password check (server/src/auth.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clientAddress, createPasswordCheck } from '../src/auth.js';

test('right, wrong and malformed passwords', () => {
  const auth = createPasswordCheck('airbus', { maxFailures: 99, windowMs: 1000 });
  assert.equal(auth.check('airbus', 'a'), 'ok');
  assert.equal(auth.check(' airbus\n', 'a'), 'ok');
  assert.equal(auth.check('Airbus', 'a'), 'wrong');
  assert.equal(auth.check('', 'a'), 'wrong');
  assert.equal(auth.check(undefined, 'a'), 'wrong');
  assert.equal(auth.check({ toString: () => 'airbus' }, 'a'), 'wrong');
  assert.equal(auth.check('airbus'.padEnd(500, ' ') + 'x', 'a'), 'wrong');
});

test('wrong guesses are limited per address and the block ends with the window', () => {
  let t = 0;
  const auth = createPasswordCheck('airbus', { maxFailures: 3, windowMs: 1000 }, () => t);
  for (let i = 0; i < 3; i++) assert.equal(auth.check('guess', 'office'), 'wrong');
  assert.equal(auth.check('airbus', 'office'), 'blocked', 'blocked even with the right password');
  assert.equal(auth.check('airbus', 'home'), 'ok', 'other addresses are unaffected');
  t = 1000;
  assert.equal(auth.check('airbus', 'office'), 'ok');
});

test('client address comes from X-Forwarded-For when present', () => {
  assert.equal(clientAddress({ headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }, socket: { remoteAddress: '10.0.0.1' } }), '203.0.113.7');
  assert.equal(clientAddress({ headers: {}, socket: { remoteAddress: '127.0.0.1' } }), '127.0.0.1');
});
