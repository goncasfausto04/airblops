// The skins and attachments everyone has: every loadout gun takes a skin, and saved picks keep only what fits the gun.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PRIMARIES, SECONDARIES } from '../../client/src/core/loadouts.js';
import { FITS, SLOTS, choices, cleanPicks } from '../../shared/attachments.js';
import { SKINS, SKIN_GUNS } from '../../shared/skins.js';

const PLAIN = { sight: null, muzzle: null, mag: null, grip: null };

test('every loadout gun and the knife take a skin, once each', () => {
  assert.deepEqual([...SKIN_GUNS].sort(), [...PRIMARIES, ...SECONDARIES, 'm9'].sort());
  for (const s of Object.values(SKINS)) assert.deepEqual(Object.keys(s), ['name', 'desc']);   // no price, no kills to earn it
});

test('every part a gun offers can go on it', () => {
  for (const gun of Object.keys(FITS)) for (const slot of SLOTS) for (const id of choices(gun, slot)) {
    assert.deepEqual(cleanPicks(gun, { [slot]: id }), { ...PLAIN, [slot]: id }, `${gun} ${slot} ${id}`);
  }
});

test('saved picks lose what does not fit', () => {
  assert.deepEqual(cleanPicks('awp', { sight: 'iron', grip: 'foregrip', muzzle: 'gold' }), { ...PLAIN, sight: 'iron' });
  assert.deepEqual(cleanPicks('m9', { sight: 'reddot' }), PLAIN);
  for (const bad of [null, undefined, 'reddot', 7, { sight: {} }, { sight: 'constructor' }]) assert.deepEqual(cleanPicks('m4a1', bad), PLAIN);
});
