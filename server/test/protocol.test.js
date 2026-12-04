// Unit tests for the shared protocol (validation of untrusted messages).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ROOM_CODE_ALPHABET, cleanName, isGameMessage, normalizeRoomCode, randomRoomCode, sanitizeGameMessage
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
    crouch: 1, dead: 'yes', inMatch: true, kills: 3.6, deaths: -4, extra: '<script>', __proto__: { admin: true }
  });
  assert.deepEqual(m, {
    type: 'state', name: 'Bob', team: 'A', weaponId: '', x: 500, y: 0, z: -3, yaw: 0, pitch: 2,
    crouch: true, dead: false, inMatch: true, kills: 4, deaths: 0
  });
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
