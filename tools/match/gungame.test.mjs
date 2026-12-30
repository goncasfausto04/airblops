/**
 * Unit tests of gun game's rules (client/src/match/gungame-rules.js); no browser.
 *
 *   node --test match/gungame.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  GUNGAME, START, advance, compareStandings, demote, gunAt, hasWon, killsFor, makeOrder, validOrder
} from '../../client/src/match/gungame-rules.js';

const climb = (kills, from = START) => { let gg = from; for (let i = 0; i < kills; i++) gg = advance(gg); return gg; };

test('the list has every gun once and the knife last, and changes between matches', () => {
  const seen = new Set();
  for (let run = 0; run < 200; run++) {
    const order = makeOrder();
    assert.equal(order.length, 10);
    assert.equal(order[9], 'm9');
    assert.deepEqual([...order].sort(), [...GUNGAME.guns, 'm9'].sort());
    assert.ok(validOrder(order));
    seen.add(order.join());
  }
  assert.ok(seen.size > 150);
  assert.ok(!GUNGAME.guns.includes('zephyr') && !GUNGAME.guns.includes('shuriken'));
  assert.equal(gunAt(makeOrder(), 10), null);
});

test('a list from outside is checked', () => {
  const order = makeOrder();
  for (const bad of [null, 'm4a1', [], order.slice(1), [...order].reverse(), ['zephyr', ...order.slice(1)], [order[1], ...order.slice(1)], [...order, 'm9']]) {
    assert.equal(validOrder(bad), false);
  }
});

test('two kills a gun, one with the knife: nineteen to win', () => {
  assert.deepEqual(climb(1), { place: 0, kills: 1 });
  assert.deepEqual(climb(2), { place: 1, kills: 0 });
  assert.deepEqual(climb(18), { place: 9, kills: 0 });
  assert.ok(!hasWon(climb(18)));
  assert.ok(hasWon(climb(19)));
  assert.equal(GUNGAME.killsToWin, 19);
  assert.deepEqual([killsFor(0), killsFor(8), killsFor(9)], [2, 2, 1]);
  assert.deepEqual(climb(25), climb(19), 'nothing past the end');
});

test('being knifed: back one gun with no kills on it', () => {
  assert.deepEqual(demote({ place: 4, kills: 1 }), { place: 3, kills: 0 });
  assert.deepEqual(demote({ place: 9, kills: 0 }), { place: 8, kills: 0 });
  assert.deepEqual(demote({ place: 0, kills: 1 }), { place: 0, kills: 0 }, 'the first gun: only its kills');
  assert.ok(hasWon(demote(climb(19))), 'a match that is won stays won');
  assert.deepEqual(START, { place: 0, kills: 0 });
});

test('who is ahead: place, kills on the gun, most kills, fewest deaths', () => {
  const s = (place, on, kills, deaths) => ({ gg: { place, kills: on }, kills, deaths });
  const sorted = [s(3, 1, 9, 2), s(4, 0, 8, 9), s(3, 1, 9, 1), s(3, 0, 20, 0), s(3, 1, 10, 5)].sort(compareStandings);
  assert.deepEqual(sorted, [s(4, 0, 8, 9), s(3, 1, 10, 5), s(3, 1, 9, 1), s(3, 1, 9, 2), s(3, 0, 20, 0)]);
  assert.equal(compareStandings(s(2, 1, 5, 3), s(2, 1, 5, 3)), 0, 'a real tie');
});
