// Unit tests for the shared protocol (validation of untrusted messages).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BSHOT_STRIDE, BSTATE_STRIDE, MAX_BOT_SHOTS, MAX_SYNCED_BOTS, MAX_SYNCED_ZOMBIES, ROOM_CODE_ALPHABET, ZSTATE_STRIDE,
  ARENA_MAP, CAR_HP, MAX_PLACE, cleanName, cleanServerSpec, isGameMessage, normalizeRoomCode, randomRoomCode, sanitizeGameMessage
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
    crouch: 1, prone: true, step: 777, lean: 7, dead: 'yes', inMatch: true, kills: 3.6, deaths: -4, extra: '<script>', __proto__: { admin: true },
    mode: 'battle-royale', score: 1e12, skin: 'GOLD!', sight: 'reddot', grip: 'foregrip', mk2: 'yes', lvl: 250
  });
  assert.deepEqual(m, {
    type: 'state', name: 'Bob', team: 'A', weaponId: '', skin: '', sight: 'reddot', muzzle: '', mag: '', grip: 'foregrip', mk2: false, lvl: 99, x: 500, y: 0, z: -3, yaw: 0, pitch: 2,
    crouch: true, prone: true, step: 255, lean: 1, dead: false, inMatch: true, mode: 'mp', down: false, hp: 0, kills: 4, deaths: 0, score: 99999999
  });
  assert.equal(sanitizeGameMessage({ type: 'state', mode: 'zm', down: true }).mode, 'zm');
  assert.equal(sanitizeGameMessage({ type: 'state', mode: 'zm', mk2: true }).mk2, true);
  assert.equal(sanitizeGameMessage({ type: 'state', lean: -0.4 }).lean, -0.4);
  const duel = sanitizeGameMessage({ type: 'state', mode: 'ar', hp: 63.2 });
  assert.deepEqual([duel.mode, duel.hp], ['ar', 63]);
});

test('gun game: the match, the place and the winners in a state; only in that mode', () => {
  const at = 1_790_000_000_000, gg = { n: 3, at, o: '482013765', p: 99, k: 1.2, w: ['p_1', 'bot-4', '<x>'], t: 1, more: 1 };
  assert.deepEqual(sanitizeGameMessage({ type: 'state', mode: 'gg', gg }).gg, { n: 3, at, o: '482013765', p: MAX_PLACE, k: 1, w: ['p_1', 'bot-4'], t: true });
  assert.deepEqual(sanitizeGameMessage({ type: 'state', mode: 'gg', gg: { n: -1, at: 'x', o: '<b>' } }).gg, { n: 0, at: 0, o: '', p: 0, k: 0 });
  assert.equal(sanitizeGameMessage({ type: 'state', mode: 'gg' }).mode, 'gg');
  assert.equal('gg' in sanitizeGameMessage({ type: 'state', mode: 'gg', gg: 'x' }), false);
  assert.equal('gg' in sanitizeGameMessage({ type: 'state', mode: 'mp', gg }), false);
  const roster = (r) => sanitizeGameMessage({ type: 'bstate', t: 1, b: [], s: [], r }).r;
  assert.deepEqual(roster([[4, 'Bot', 'awp', 1, 2, 99, 1], [5, 'Bot', 'awp', 1, 2]]), [[4, 'Bot', 'awp', 1, 2, MAX_PLACE, 1], [5, 'Bot', 'awp', 1, 2]]);
  assert.equal(sanitizeGameMessage({ type: 'bevent', ev: 'killed', id: 4, weaponName: 'Knife', to: 'p_1' }).weaponName, 'Knife');
  const s = cleanServerSpec({ mode: 'gg', map: 'oriente', players: 6 }, 'Ana');
  assert.deepEqual([s.mode, s.map, s.players], ['gg', 'oriente', 6]);
  assert.equal(cleanServerSpec({ mode: 'gg', map: ARENA_MAP }).map, 'ponte');
});

test('arena servers are always two people in the office', () => {
  const s = cleanServerSpec({ mode: 'ar', map: 'ponte', players: 8 }, 'Ana');
  assert.deepEqual([s.mode, s.map, s.players], ['ar', ARENA_MAP, 2]);
  assert.equal(cleanServerSpec({ mode: 'ffa', map: ARENA_MAP }).map, 'ponte', 'the office is for the arena only');
  assert.equal(cleanServerSpec({ mode: 'ffa', map: 'oriente' }).map, 'oriente');
  assert.equal(cleanServerSpec({ mode: 'zm', map: 'oriente' }).map, 'oriente');
  assert.equal(cleanServerSpec({ mode: 'zm', map: 'escritorio' }).map, 'ponte', 'no zombies in the office');
});

test('arena events need a known name and keep only valid fields', () => {
  assert.equal(sanitizeGameMessage({ type: 'aevent', ev: 'cheat' }), null);
  assert.deepEqual(
    sanitizeGameMessage({ type: 'aevent', ev: 'round', n: 3, a: 1, b: -4, side: 7, gun: 'awp', win: '<x>', to: 'p_1', more: 1 }),
    { type: 'aevent', ev: 'round', n: 3, a: 1, b: 0, side: 1, gun: 'awp', win: '', to: 'p_1' }
  );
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
  const pay = sanitizeGameMessage({ type: 'zevent', ev: 'buyback', kind: 'pay', to: 'peer_2' });
  assert.deepEqual([pay.ev, pay.kind, pay.to], ['buyback', 'pay', 'peer_2']);
});

test('a dropped gun carries its rounds, overhaul and skin, clamped; other events do not', () => {
  const g = sanitizeGameMessage({ type: 'zevent', ev: 'gundrop', id: 9, kind: 'm4a1', x: 1, y: 3.5, z: -2, yaw: 1.5, mag: 12, res: 1e9, up: true, skin: 'Gold!' });
  assert.deepEqual(g, { type: 'zevent', ev: 'gundrop', n: 0, id: 9, by: '', x: 1, z: -2, kind: 'm4a1', y: 3.5, yaw: 1.5, mag: 12, res: 9999, up: true, skin: '' });
  assert.equal('mag' in sanitizeGameMessage({ type: 'zevent', ev: 'guntake', id: 9, mag: 5 }), false);
  assert.equal(sanitizeGameMessage({ type: 'zevent', ev: 'guntaken', id: 9, by: 'peer_2' }).by, 'peer_2');
});

test('hit messages need a valid target id and clamp damage', () => {
  assert.equal(sanitizeGameMessage({ type: 'hit', dmg: 30 }), null);
  assert.equal(sanitizeGameMessage({ type: 'hit', to: 'bad id!', dmg: 30 }), null);
  assert.deepEqual(sanitizeGameMessage({ type: 'hit', to: 'abc_123', dmg: 1e6, head: true }),
    { type: 'hit', to: 'abc_123', dmg: 300, weaponName: 'Rifle', head: true });
});

test('explosion hits carry the blast position only when flagged', () => {
  const blast = sanitizeGameMessage({ type: 'hit', to: 'abc', dmg: 90, weaponName: 'Frag grenade', blast: true, x: 3, y: 1e9, z: 'x' });
  assert.deepEqual(blast, { type: 'hit', to: 'abc', dmg: 90, weaponName: 'Frag grenade', head: false, blast: true, x: 3, y: 500, z: 0 });
  assert.equal('x' in sanitizeGameMessage({ type: 'hit', to: 'abc', dmg: 90, x: 3 }), false);
});

test('a sticky charge says what it holds on to, and never hides that from the others', () => {
  const at = { type: 'nade', ev: 'stick', id: 4, kind: 'sticky', x: 1, y: 2, z: 3, nx: 0, ny: 9, nz: 0 };
  const wall = sanitizeGameMessage(at);
  assert.deepEqual([wall.kind, wall.ny, 'on' in wall, 'to' in wall], ['sticky', 1, false, false]);
  const worn = sanitizeGameMessage({ ...at, what: 'peer', on: 'peer_2', to: 'peer_2', part: 99, ox: 0.1, oy: -50, oz: 'x' });
  assert.deepEqual([worn.what, worn.on, worn.part, worn.ox, worn.oy, worn.oz, 'to' in worn], ['peer', 'peer_2', 31, 0.1, -3, 0, false]);
  assert.equal(sanitizeGameMessage({ ...at, what: 'bot', on: 2, part: 1 }).on, 2);
  assert.equal('on' in sanitizeGameMessage({ ...at, what: 'peer', on: 'not an id!' }), false);
  assert.equal('nx' in sanitizeGameMessage({ ...at, ev: 'boom' }), false);
});

test('bot snapshots are cut to whole bots and shots; the roster is cleaned', () => {
  const m = sanitizeGameMessage({
    type: 'bstate', t: 1e9, b: [1, 100, 0, -200, 3141, 0, 87, 2, 4, 1, 99], s: [1, 5, 6, 7, 2, 'x'],
    r: [[1, 'Beluga\u0007XL', 'awp', 2, 1], 'junk', [2, '', 'Rocket!', 99, 0]]
  });
  assert.deepEqual(m, {
    type: 'bstate', t: 99999, b: [1, 100, 0, -200, 3141, 0, 87, 2, 4, 1], s: [1, 5, 6, 7, 2],
    r: [[1, 'BelugaXL', 'awp', 2, 1], [2, 'Bot', 'm4a1', 9, 0]]
  });
  const big = sanitizeGameMessage({ type: 'bstate', b: new Array(BSTATE_STRIDE * 50).fill(1), s: new Array(BSHOT_STRIDE * 50).fill(1) });
  assert.equal(big.b.length, BSTATE_STRIDE * MAX_SYNCED_BOTS);
  assert.equal(big.s.length, BSHOT_STRIDE * MAX_BOT_SHOTS);
  assert.equal('r' in big, false);
});

test('bot events need a known name and a peer id target', () => {
  assert.equal(sanitizeGameMessage({ type: 'bevent', ev: 'nuke' }), null);
  const e = sanitizeGameMessage({ type: 'bevent', ev: 'dmg', id: 3, n: 1e6, kind: 'head', weaponName: 'M4A1', to: 'host_1', x: 1, y: 2, z: 3 });
  assert.deepEqual(e, { type: 'bevent', ev: 'dmg', id: 3, n: 9999, kind: 'head', weaponName: 'M4A1', by: '', x: 1, y: 2, z: 3, to: 'host_1' });
  assert.equal(sanitizeGameMessage({ type: 'bevent', ev: 'die', id: 2, by: 'not an id!' }).by, '');
  assert.equal('to' in sanitizeGameMessage({ type: 'bevent', ev: 'bye' }), false);
});

test('grenade messages: known events, clamped velocity, fuse and radius', () => {
  assert.equal(sanitizeGameMessage({ type: 'nade', ev: 'mortar' }), null);
  const t = sanitizeGameMessage({ type: 'nade', ev: 'throw', id: 12, x: 1, y: 2, z: 3, vx: 900, vy: -900, vz: 4, fuse: 60 });
  assert.deepEqual(t, { type: 'nade', ev: 'throw', id: 12, x: 1, y: 2, z: 3, vx: 80, vy: -80, vz: 4, fuse: 5, r: 7, kind: 'frag' });
  const b = sanitizeGameMessage({ type: 'nade', ev: 'boom', id: 0, r: 99, kind: 'air' });
  assert.equal(b.r, 12);
  assert.equal(b.kind, 'air');
  assert.equal(sanitizeGameMessage({ type: 'nade', ev: 'boom', kind: 'nuke' }).kind, 'frag');
  for (const ev of ['throw', 'boom']) assert.equal(sanitizeGameMessage({ type: 'nade', ev, kind: 'stun' }).kind, 'stun');
  for (const ev of ['throw', 'boom']) assert.equal(sanitizeGameMessage({ type: 'nade', ev, kind: 'flash' }).kind, 'flash');
});

test('bomb car messages: where it is, how it ended, and a hit only for its driver', () => {
  const at = { x: 1, y: 2, z: 3, yaw: 1.5 };
  assert.deepEqual(sanitizeGameMessage({ type: 'car', ev: 'move', id: 7, ...at, v: 90, st: -4, to: 'abc', junk: 1 }), { type: 'car', ev: 'move', id: 7, ...at, v: 12, st: -1 });
  assert.deepEqual(sanitizeGameMessage({ type: 'car', ev: 'pop', id: -5, x: 1e9, y: 'x', z: NaN }), { type: 'car', ev: 'pop', id: 0, x: 500, y: 0, z: 0, yaw: 0, v: 0, st: 0 });
  assert.equal(sanitizeGameMessage({ type: 'car', ev: 'gone', id: 7, ...at }).ev, 'gone');
  assert.equal(sanitizeGameMessage({ type: 'car', ev: 'fly', id: 7, ...at }), null);
  assert.deepEqual(sanitizeGameMessage({ type: 'car', ev: 'hit', id: 7, dmg: 5000, to: 'abc', x: 1 }), { type: 'car', ev: 'hit', id: 7, dmg: CAR_HP, to: 'abc' });
  assert.equal(sanitizeGameMessage({ type: 'car', ev: 'hit', id: 7, dmg: -5, to: 'abc' }).dmg, 1);
  assert.equal(sanitizeGameMessage({ type: 'car', ev: 'hit', id: 7, dmg: 50 }), null, 'a hit on nobody');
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
