/**
 * Unit tests of the flash grenade's rules (client/src/match/flash-rules.js); no browser.
 *
 *   node --test match/flash.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLASH, strength, whiteness } from '../../client/src/match/flash-rules.js';

test('distance: all of it up close, less further away, nothing out of reach', () => {
  assert.equal(strength(0, 1), 1);
  assert.equal(strength(FLASH.full, 1), 1);
  for (let d = FLASH.full; d < FLASH.reach - 2; d++) assert.ok(strength(d + 1, 1) < strength(d, 1));
  assert.equal(strength(FLASH.reach, 1), 0);
  assert.equal(strength(200, 1), 0);
});

test('looking away: less, never more, and a back turned far away is safe', () => {
  assert.equal(strength(3, 0.5), 1);
  assert.equal(strength(3, -1), FLASH.behind);
  for (let f = -1; f < 1; f += 0.1) assert.ok(strength(8, f + 0.1) >= strength(8, f));
  assert.equal(strength(18, -1), 0);
});

test('the screen: white, then clear, and never brighter again', () => {
  assert.equal(whiteness(FLASH.time), 1);
  assert.equal(whiteness(0), 0);
  assert.equal(whiteness(-1), 0);
  for (let t = 0; t < FLASH.time; t += 0.1) assert.ok(whiteness(t + 0.1) >= whiteness(t));
});
