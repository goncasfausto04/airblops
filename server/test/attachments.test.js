// The skins and attachments everyone has: every loadout gun takes a skin, saved picks keep only what fits the gun, and
// every attachment is worth a choice (it changes the gun for better and for worse, and the menus' bars show it).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changes, gunBars } from '../../client/src/app/gun-stats.js';
import { Config } from '../../client/src/core/config.js';
import { PRIMARIES, SECONDARIES } from '../../client/src/core/loadouts.js';
import { FITS, SLOTS, applyAttachments, choices, cleanPicks } from '../../shared/attachments.js';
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

/** Every part on every gun it fits, one at a time: fn(the gun as it came, with the part, a name for messages). */
function everyPart(fn) {
  for (const gun of Object.keys(FITS)) for (const slot of SLOTS) for (const id of choices(gun, slot)) {
    if (id) fn(Config.WEAPONS[gun], applyAttachments(Config.WEAPONS[gun], { [slot]: id }), `${gun} ${id}`);
  }
}

test('every attachment makes its gun better at something and worse at something, and a bar shows it', () => {
  everyPart((plain, built, name) => {
    const list = changes(built, plain), a = gunBars(plain), b = gunBars(built);
    assert.ok(list.some((c) => c.up) && list.some((c) => !c.up), `${name}: ${list.map((c) => c.text).join(', ') || 'nothing changes'}`);
    const most = Math.max(...Object.keys(a).map((k) => Math.abs(b[k] - a[k])));
    assert.ok(most >= 4, `${name}: its biggest change is ${most} points`);
  });
});

test('no attachment raises damage or rate of fire (the server drops hits over the gun\'s own)', () => {
  everyPart((plain, built, name) => {
    for (const k of ['damage', 'damageMin', 'headMult', 'pellets']) assert.ok(!(built[k] > plain[k]), `${name} ${k}`);
    assert.ok(built.fireRate >= plain.fireRate, `${name} fireRate`);
  });
});

test('a gun as it came has nothing to show against itself, and full bars stay in range', () => {
  for (const gun of Object.keys(FITS)) {
    const w = Config.WEAPONS[gun];
    assert.deepEqual(changes(w, w), [], gun);
    for (const [k, v] of Object.entries(gunBars(w))) assert.ok(v >= 2 && v <= 100, `${gun} ${k} ${v}`);
  }
});
