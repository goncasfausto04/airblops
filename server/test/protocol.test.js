// Unit tests for the shared protocol (validation of untrusted messages).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_SYNCED_ZOMBIES, ROOM_CODE_ALPHABET, ZSTATE_STRIDE, cleanName, isGameMessage, normalizeRoomCode, randomRoomCode, sanitizeGameMessage
} from '../../shared/protocol.js';

test('room codes are normalised and length-checked', () => {
  assert.equal(normalizeRoomCode(' ab-3x '), 'AB3X');
  assert.equal(normalizeRoomCode('abc'), null);
  assert.equal(normalizeRoomCode('abcde'), null);
  assert.equal(normalizeRoomCode(undefined), null);
  const code = randomRoomCode();
  assert.equal(code.length, 4);
  assert.ok([...code].every((c) => ROOM_CODE_ALPHABET.includes(c)));
});

test('names are trimmed, cut and stripped of control characters', () => {
  assert.equal(cleanName('  Ace\u0000\u001b[31m  '), 'Ace[31m');
  assert.equal(cleanName('x'.repeat(40)).length, 16);
  assert.equal(cleanName(''), 'Player');
  assert.equal(cleanName({ evil: true }), 'Player');
});

test('state messages keep only known fields with clamped values', () => {
  const m = sanitizeGameMessage({
    type: 'state', name: 'Bob', team: 'Z', x: 1e9, y: NaN, z: -3, yaw: 'left', pitch: 9,
    crouch: 1, lean: 7, dead: 'yes', inMatch: true, kills: 3.6, deaths: -4, extra: '<script>', __proto__: { admin: true },
    mode: 'battle-royale', score: 1e12
  });
  assert.deepEqual(m, {
    type: 'state', name: 'Bob', team: 'A', weaponId: '', x: 500, y: 0, z: -3, yaw: 0, pitch: 2,
    crouch: true, lean: 1, dead: false, inMatch: true, mode: 'mp', down: false, kills: 4, deaths: 0, score: 99999999
  });
  assert.equal(sanitizeGameMessage({ type: 'state', mode: 'zm', down: true }).mode, 'zm');
  assert.equal(sanitizeGameMessage({ type: 'state', lean: -0.4 }).lean, -0.4);
});

test('killfeeds carry the killer id only when it is a valid peer id', () => {
  assert.equal(sanitizeGameMessage({ type: 'killfeed', killer: 'A', victim: 'B', killerId: 'abc123' }).killerId, 'abc123');
  assert.equal('killerId' in sanitizeGameMessage({ type: 'killfeed', killer: 'A', victim: 'B', killerId: '<x>' }), false);
  assert.equal('killerId' in sanitizeGameMessage({ type: 'killfeed', killer: 'A', victim: 'B' }), false);
});

test('zombies snapshots are cut to whole zombies and clamped', () => {
  const z = sanitizeGameMessage({ type: 'zstate', round: 5, left: 12, z: [1, 2, 3, 4, 5, 6, 7, 8, 9, 'x', 1e9] });
  assert.deepEqual(z, { type: 'zstate', round: 5, left: 12, z: [1, 2, 3, 4, 5, 6, 7] });
  const big = sanitizeGameMessage({ type: 'zstate', round: 1, left: 0, z: new Array(ZSTATE_STRIDE * 100).fill(1) });
  assert.equal(big.z.length, ZSTATE_STRIDE * MAX_SYNCED_ZOMBIES);
  assert.deepEqual(sanitizeGameMessage({ type: 'zstate', z: 'nope' }).z, []);
});

test('zombies events need a known name; kind is a short word, to a peer id', () => {
  assert.equal(sanitizeGameMessage({ type: 'zevent', ev: 'explode' }), null);
  const e = sanitizeGameMessage({ type: 'zevent', ev: 'hit', id: 7, n: 55.4, kind: 'head', to: 'host_1', by: 'x y' });
  assert.deepEqual(e, { type: 'zevent', ev: 'hit', n: 55, id: 7, by: '', x: 0, z: 0, kind: 'head', to: 'host_1' });
  assert.equal(sanitizeGameMessage({ type: 'zevent', ev: 'pick', kind: 'Max Ammo!' }).kind, '');
  assert.equal('to' in sanitizeGameMessage({ type: 'zevent', ev: 'round', n: 2 }), false);
});

test('hit messages need a valid target id and clamp damage', () => {
  assert.equal(sanitizeGameMessage({ type: 'hit', dmg: 30 }), null);
  assert.equal(sanitizeGameMessage({ type: 'hit', to: 'bad id!', dmg: 30 }), null);
  assert.deepEqual(sanitizeGameMessage({ type: 'hit', to: 'abc_123', dmg: 1e6, head: true }),
    { type: 'hit', to: 'abc_123', dmg: 300, weaponName: 'Rifle', head: true });
});

test('shoot messages only allow known sound kinds', () => {
  assert.equal(sanitizeGameMessage({ type: 'shoot', kind: 'nuke' }).kind, 'rifle');
  assert.equal(sanitizeGameMessage({ type: 'shoot', kind: 'sniper' }).kind, 'sniper');
});

test('unknown types and non-objects are rejected', () => {
  assert.equal(isGameMessage('join'), false);
  assert.equal(isGameMessage('constructor'), false);
  assert.equal(sanitizeGameMessage({ type: 'constructor' }), null);
  assert.equal(sanitizeGameMessage({ type: 'toString' }), null);
  assert.equal(sanitizeGameMessage(null), null);
  assert.equal(sanitizeGameMessage('state'), null);
});
