// The six ready-made loadouts are the classes of before (round 148), part by part; and how loadouts compare and copy.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Config } from '../../client/src/core/config.js';
import { BODIES, LOADOUTS, PERKS, bodyOf, copyLoadout, loadoutById, sameLoadout } from '../../client/src/core/loadouts.js';
import { CLASS_LEVELS } from '../../shared/progress.js';

/** Config.CLASSES as it was at 9c765cc: health, speed, frags, guns, perk. */
const CLASSES = {
  soldier:  ['A320 Striker',  'Rifleman',    100, 0.95, 2, 'm4a1', 'usp',    'Sleight of hand', 'Reloads 25% faster.'],
  sniper:   ['A350 Marksman', 'Sniper',      95,  0.91, 2, 'awp',  'glock',  'Steady aim',      'Faster aiming, less scope sway, longer breath hold.'],
  scout:    ['A220 Recon',    'Rusher',      90,  1.01, 2, 'mp5k', 'glock',  'Marathon',        'Faster sprint, longer slides, quicker weapon swaps.'],
  heavy:    ['A380 Heavy',    'Gunner',      130, 0.84, 2, 'm249', 'deagle', 'Flak jacket',     'Takes 50% less explosive damage.'],
  breacher: ['A330 Breacher', 'Entry',       110, 0.97, 3, 'm870', 'deagle', 'Danger close',    'Carries 3 frags with a larger blast radius.'],
  specops:  ['Beluga Ghost',  'Infiltrator', 100, 0.99, 2, 'aug',  'usp',    'Dead silence',    'Quiet footsteps that bots cannot hear.']
};

test('the ready-made loadouts are the six classes of before', () => {
  const now = Object.fromEntries(LOADOUTS.map((l) => [l.id,
    [l.name, l.role, bodyOf(l).hp, bodyOf(l).speed, l.frags, l.primary, l.secondary, PERKS[l.perk].name, PERKS[l.perk].desc]]));
  assert.deepEqual(now, CLASSES);
  assert.deepEqual(LOADOUTS.map((l) => l.id), Object.keys(CLASSES), 'in the same order');
  assert.deepEqual(Object.keys(CLASS_LEVELS).sort(), Object.keys(CLASSES).sort(), 'each opens at a level');
  assert.deepEqual(Config.MATCH.streaks, { uav: 3, afterburner: 5, bombcar: 7, airstrike: 9 });
  for (const l of LOADOUTS) assert.deepEqual(l.streaks, Object.keys(Config.MATCH.streaks), `${l.id}: every reward`);
});

test('every part of a loadout exists, and every perk and body is used', () => {
  for (const l of LOADOUTS) assert.ok(Config.WEAPONS[l.primary].slot === 1 && Config.WEAPONS[l.secondary].slot === 2, l.id);
  assert.deepEqual(new Set(LOADOUTS.map((l) => l.perk)), new Set(Object.keys(PERKS)));
  assert.deepEqual(new Set(LOADOUTS.map((l) => l.body)), new Set(Object.keys(BODIES)));
  assert.equal(loadoutById('nobody'), LOADOUTS[0]);
});

test('an edited loadout is another one, whatever its id; a copy is its own', () => {
  const own = LOADOUTS[0], copy = copyLoadout(own);
  assert.ok(sameLoadout(own, copy));
  assert.ok(sameLoadout(own, { ...copy, streaks: [...copy.streaks].reverse() }), 'the order of the rewards says nothing');
  const edits = { name: 'Mine', primary: 'awp', secondary: 'glock', frags: 3, perk: 'flak', body: 'heavy', streaks: ['uav', 'bombcar', 'airstrike'] };
  for (const [part, value] of Object.entries(edits)) assert.ok(!sameLoadout(own, { ...copy, [part]: value }), part);
  assert.ok(!sameLoadout(own, null) && !sameLoadout(null, null));
  copy.streaks.pop();
  assert.equal(own.streaks.length, 4);
});
