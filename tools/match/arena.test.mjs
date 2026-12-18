/**
 * Unit tests of the arena's rules (client/src/match/arena-rules.js); no browser.
 *
 *   node --test match/arena.test.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARENA, makeBag, roundWinner } from '../../client/src/match/arena-rules.js';

test('every gun comes once before any comes back, and never twice in a row', () => {
  for (let run = 0; run < 200; run++) {
    const draw = makeBag(), guns = Array.from({ length: ARENA.guns.length * 3 }, draw);
    const n = ARENA.guns.length;
    for (let k = 0; k < 3; k++) assert.equal(new Set(guns.slice(k * n, k * n + n)).size, n);
    guns.forEach((g, i) => assert.notEqual(g, guns[i + 1]));
  }
});

test('who takes the round', () => {
  const base = { meDown: false, foeDown: false, meHp: 100, foeHp: 100, timeUp: false };
  const won = (o) => roundWinner({ ...base, ...o });
  assert.equal(won({}), null);
  assert.equal(won({ foeHp: 3 }), null, 'health only counts when the time is up');
  assert.equal(won({ foeDown: true }), 'me');
  assert.equal(won({ meDown: true }), 'foe');
  assert.equal(won({ meDown: true, foeDown: true }), 'draw');
  assert.equal(won({ timeUp: true }), 'draw');
  assert.equal(won({ timeUp: true, foeHp: 60 }), 'me');
  assert.equal(won({ timeUp: true, meHp: 12, foeHp: 60 }), 'foe');
  assert.equal(won({ timeUp: true, meHp: 59.6, foeHp: 60 }), 'draw', 'the same number on both screens');
});
