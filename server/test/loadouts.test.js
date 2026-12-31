// The parts of a loadout, the default one, and how loadouts are cleaned, compared and copied.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Config } from '../../client/src/core/config.js';
import {
  BODIES, DEFAULT_LOADOUT, NAME_MAX, PERKS, PRIMARIES, REWARDS_PICKED, SECONDARIES, STREAKS, bodyOf, cleanLoadout, cleanName, copyLoadout, countOf, sameLoadout
} from '../../client/src/core/loadouts.js';

test('the default loadout is the A320 Striker, and is made of parts that exist', () => {
  assert.deepEqual(DEFAULT_LOADOUT, { id: 'default', name: 'A320 Striker', primary: 'm4a1', secondary: 'usp', lethal: 'frag', tactical: 'flash', perk: 'sleight', body: 'regular', streaks: ['uav', 'afterburner', 'bombcar'] });
  assert.deepEqual([bodyOf(DEFAULT_LOADOUT).hp, bodyOf(DEFAULT_LOADOUT).speed, countOf(DEFAULT_LOADOUT, 'frag'), countOf(DEFAULT_LOADOUT, 'flash')], [100, 0.95, 2, 1]);
  assert.deepEqual(cleanLoadout(DEFAULT_LOADOUT, 'default'), DEFAULT_LOADOUT);
  assert.equal(DEFAULT_LOADOUT.streaks.length, REWARDS_PICKED);
});

test('the guns fit their slots, and every reward has its kills', () => {
  for (const id of PRIMARIES) assert.equal(Config.WEAPONS[id].slot, 1, id);
  for (const id of SECONDARIES) assert.equal(Config.WEAPONS[id].slot, 2, id);
  assert.deepEqual(Config.MATCH.streaks, { uav: 3, afterburner: 5, bombcar: 7, airstrike: 9 });
  assert.deepEqual([...STREAKS], Object.keys(Config.MATCH.streaks));
});

test('no body is better than another: more health is always less speed', () => {
  const all = Object.values(BODIES).sort((a, b) => a.hp - b.hp);
  for (let i = 1; i < all.length; i++) assert.ok(all[i].hp > all[i - 1].hp && all[i].speed < all[i - 1].speed, all[i].name);
});

test('only Danger close carries a third frag', () => {
  for (const perk of Object.keys(PERKS)) {
    const l = { ...DEFAULT_LOADOUT, perk }, more = perk === 'danger' ? 1 : 0;
    assert.deepEqual(['frag', 'sticky', 'flash', 'stun'].map((g) => countOf(l, g)), [2 + more, 1 + more, 1, 1], perk);
  }
});

test('a saved loadout is made safe: what is not a part any more becomes the default\'s', () => {
  const mine = { name: 'Mine', primary: 'awp', secondary: 'glock', lethal: 'sticky', tactical: 'stun', perk: 'flak', body: 'heavy', streaks: ['airstrike', 'uav', 'bombcar'] };
  assert.deepEqual(cleanLoadout({ ...mine, id: 'x', extra: 1 }, 'own-1'), { ...mine, id: 'own-1', streaks: ['uav', 'bombcar', 'airstrike'] });
  assert.deepEqual(cleanLoadout({ primary: 'usp', secondary: 'awp', lethal: 'flash', tactical: 'frag', perk: 'toString', body: 7, streaks: 'uav' }, 'own-2'), { ...DEFAULT_LOADOUT, id: 'own-2', name: 'Loadout' });
  for (const streaks of [['uav'], ['uav', 'uav', 'uav'], [...STREAKS], ['uav', 'bombcar', 'nuke']]) assert.deepEqual(cleanLoadout({ ...mine, streaks }, 'a').streaks, DEFAULT_LOADOUT.streaks);
  for (const nothing of [null, undefined, 3, 'text', []]) assert.equal(cleanLoadout(nothing, 'a'), null);
});

test('names: one line, trimmed, at most NAME_MAX characters', () => {
  assert.equal(cleanName('  Night \n\t shift\u0000 '), 'Night shift');
  assert.equal(cleanName('x'.repeat(99)).length, NAME_MAX);
  for (const empty of ['', '   ', '\u200b', null, 5, {}]) assert.equal(cleanName(empty), '');
});

test('an edited loadout is another one, whatever its id; a copy is its own', () => {
  const own = DEFAULT_LOADOUT, copy = copyLoadout(own);
  assert.ok(sameLoadout(own, copy));
  assert.ok(sameLoadout(own, { ...copy, streaks: [...copy.streaks].reverse() }), 'the order of the rewards says nothing');
  const edits = { name: 'Mine', primary: 'awp', secondary: 'glock', lethal: 'sticky', tactical: 'stun', perk: 'flak', body: 'heavy', streaks: ['uav', 'bombcar', 'airstrike'] };
  for (const [part, value] of Object.entries(edits)) assert.ok(!sameLoadout(own, { ...copy, [part]: value }), part);
  assert.ok(!sameLoadout(own, null) && !sameLoadout(null, null));
  copy.streaks.pop();
  assert.equal(own.streaks.length, 3);
});
