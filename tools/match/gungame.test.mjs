/**
 * Unit tests of gun game's rules (client/src/match/gungame-rules.js); no browser.
 *
 *   node --test match/gungame.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  GUNGAME, START, advance, compareStandings, demote, gunAt, hasWon, killsFor, makeOrder, validOrder, packOrder, unpackOrder } from '../../client/src/match/gungame-rules.js';
import { MAX_PLACE, sanitizeGameMessage } from '../../shared/protocol.js';

const LAST = GUNGAME.count - 1, WIN = GUNGAME.killsToWin;
const climb = (kills, from = START) => { let gg = from; for (let i = 0; i < kills; i++) gg = advance(gg); return gg; };

test('the list has nine different guns and the knife last, and changes between matches', () => {
  const seen = new Set(), drawn = new Set();
  for (let run = 0; run < 200; run++) {
    const order = makeOrder();
    assert.equal(order.length, GUNGAME.count);
    assert.equal(order[LAST], 'm9');
    assert.equal(new Set(order).size, 10);
    assert.ok(order.slice(0, LAST).every((gun) => GUNGAME.guns.includes(gun)));
    order.slice(0, LAST).forEach((gun) => drawn.add(gun));
    assert.ok(validOrder(order));
    seen.add(order.join());
  }
  assert.ok(seen.size > 150);
  assert.equal(drawn.size, GUNGAME.guns.length, 'every gun comes up in some match');
  assert.ok(!GUNGAME.guns.includes('zephyr') && !GUNGAME.guns.includes('shuriken'));
  assert.equal(gunAt(makeOrder(), GUNGAME.count), null);
});

test('a list from outside is checked', () => {
  const order = makeOrder();
  for (const bad of [null, 'm4a1', [], order.slice(1), [...order].reverse(), ['zephyr', ...order.slice(1)], [order[1], ...order.slice(1)], [...order, 'm9']]) {
    assert.equal(validOrder(bad), false);
  }
});

test('two kills a gun, one with the knife', () => {
  assert.deepEqual(climb(1), { place: 0, kills: 1 });
  assert.deepEqual(climb(2), { place: 1, kills: 0 });
  assert.equal(WIN, 19);
  assert.deepEqual(climb(WIN - 1), { place: LAST, kills: 0 });
  assert.ok(!hasWon(climb(WIN - 1)));
  assert.ok(hasWon(climb(WIN)));
  assert.deepEqual([killsFor(0), killsFor(LAST - 1), killsFor(LAST)], [2, 2, 1]);
  assert.deepEqual(climb(WIN + 6), climb(WIN), 'nothing past the end');
});

test('every place fits in a message, and the whole list arrives', () => {
  assert.ok(LAST <= MAX_PLACE);
  const order = makeOrder(), gg = { n: 1, at: 1, o: packOrder(order), p: LAST, k: 0 };
  const got = sanitizeGameMessage({ type: 'state', mode: 'gg', gg }).gg;
  assert.deepEqual([unpackOrder(got.o), got.p], [order, LAST]);
});

test('being knifed: back one gun with no kills on it', () => {
  assert.deepEqual(demote({ place: 4, kills: 1 }), { place: 3, kills: 0 });
  assert.deepEqual(demote({ place: LAST, kills: 0 }), { place: LAST - 1, kills: 0 });
  assert.deepEqual(demote({ place: 0, kills: 1 }), { place: 0, kills: 0 }, 'the first gun: only its kills');
  assert.ok(hasWon(demote(climb(WIN))), 'a match that is won stays won');
  assert.deepEqual(START, { place: 0, kills: 0 });
});

test('who is ahead: place, kills on the gun, most kills, fewest deaths', () => {
  const s = (place, on, kills, deaths) => ({ gg: { place, kills: on }, kills, deaths });
  const sorted = [s(3, 1, 9, 2), s(4, 0, 8, 9), s(3, 1, 9, 1), s(3, 0, 20, 0), s(3, 1, 10, 5)].sort(compareStandings);
  assert.deepEqual(sorted, [s(4, 0, 8, 9), s(3, 1, 10, 5), s(3, 1, 9, 1), s(3, 1, 9, 2), s(3, 0, 20, 0)]);
  assert.equal(compareStandings(s(2, 1, 5, 3), s(2, 1, 5, 3)), 0, 'a real tie');
});
