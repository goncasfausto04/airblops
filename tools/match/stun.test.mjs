/**
 * Unit tests of the stun grenade's rules (client/src/match/stun-rules.js); no browser.
 *
 *   node --test match/stun.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STUN, daze, slowed, stunSeconds } from '../../client/src/match/stun-rules.js';

test('distance: the longest up close, less further away, nothing out of reach', () => {
  assert.equal(stunSeconds(0), STUN.time);
  assert.equal(stunSeconds(STUN.full), STUN.time);
  assert.ok(stunSeconds(6) < stunSeconds(4) && stunSeconds(6) > 0);
  assert.equal(stunSeconds(STUN.reach), 0);
  assert.equal(stunSeconds(50), 0);
});

test('at the edge it is a real stun or nothing', () => {
  for (let d = 0; d < 12; d += 0.05) { const s = stunSeconds(d); assert.ok(s === 0 || s >= STUN.least); }
});

test('it wears off gradually and ends at nothing', () => {
  assert.equal(daze(STUN.time), 1);
  assert.equal(daze(0), 0);
  for (let t = 0; t < STUN.time; t += 0.1) assert.ok(daze(t + 0.1) >= daze(t));
});

test('speeds: untouched when fine, never stopped when dazed', () => {
  assert.equal(slowed(0, STUN.move), 1);
  assert.ok(Math.abs(slowed(1, STUN.move) - STUN.move) < 1e-9);
  assert.ok(STUN.move > 0 && STUN.turn > 0);
});
