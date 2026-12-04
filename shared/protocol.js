/**
 * Airblops multiplayer protocol — shared by the client (Vercel) and the server (Render).
 *
 * Transport: JSON text frames over a WebSocket at `<server>/ws`.
 *
 * Game password
 *   Every player needs the password the server was started with (GAME_PASSWORD).
 *   The client checks it first with `POST <server>/auth` (body: the password as
 *   plain text; 204 = right, 401 = wrong, 429 = too many wrong guesses from this
 *   address, 403 = page origin not allowed) and then sends it with every join.
 *
 * Control messages
 *   client -> server  { type: 'join', v: PROTOCOL_VERSION, room: 'ABCD', name, password }
 *                     { type: 'leave' }
 *   server -> client  { type: 'welcome', id, room, peers: [{ id, name }] }
 *                     { type: 'peer-join', id, name }
 *                     { type: 'peer-leave', id }
 *                     { type: 'error', code, message }        code: one of ERROR
 *
 * Game messages (client -> server -> the other clients in the room)
 *   state     ~20 Hz snapshot of the sender's player (position, aim, stance, score)
 *   shoot     one shot: muzzle and end point (tracer), sound kind, suppressed flag
 *   hit       damage dealt to one player; `to` is the target's id and the server
 *             delivers it to that player only
 *   killfeed  kill notification
 *
 * The server never trusts the shape of a game message: sanitizeGameMessage()
 * rebuilds it field by field (types checked, numbers clamped, strings cut and
 * stripped of control characters) and the server stamps `from` with the sender's
 * id. The client runs the same function on what it receives, so both sides agree
 * on exactly what a valid message is.
 *
 * Gameplay is client-authoritative (each player decides their own hits), which is
 * fine for friendly matches between colleagues but not cheat-proof.
 */

export const PROTOCOL_VERSION = 2;

/** WebSocket endpoint path on the server. */
export const WS_PATH = '/ws';
/** HTTP endpoint that checks the game password (POST, plain-text body). */
export const AUTH_PATH = '/auth';
/** Longest password the server will compare. */
export const PASSWORD_MAX_LENGTH = 128;

export const ROOM_CODE_LENGTH = 4;
/** Room codes avoid look-alike characters (no I, O, 0, 1). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_PLAYERS_PER_ROOM = 8;
/** Largest accepted frame in bytes (real messages are ~300 bytes). */
export const MAX_MESSAGE_BYTES = 2048;
export const NAME_MAX_LENGTH = 16;

export const MSG = Object.freeze({
  JOIN: 'join',
  LEAVE: 'leave',
  WELCOME: 'welcome',
  PEER_JOIN: 'peer-join',
  PEER_LEAVE: 'peer-leave',
  ERROR: 'error',
  STATE: 'state',
  SHOOT: 'shoot',
  HIT: 'hit',
  KILLFEED: 'killfeed'
});

export const ERROR = Object.freeze({
  BAD_MESSAGE: 'bad-message',
  BAD_VERSION: 'bad-version',
  BAD_PASSWORD: 'bad-password',
  TOO_MANY_ATTEMPTS: 'too-many-attempts',
  BAD_ROOM: 'bad-room',
  ROOM_FULL: 'room-full',
  SERVER_FULL: 'server-full',
  NOT_IN_ROOM: 'not-in-room'
});

/** Sound profiles a `shoot` message may ask for (Config.WEAPONS[*].audio). */
export const SHOT_SOUNDS = Object.freeze(['rifle', 'smg', 'lmg', 'sniper', 'shotgun', 'magnum', 'pistol', 'knife']);

// ---------------------------------------------------------------------------
// Room codes and names
// ---------------------------------------------------------------------------

/** Upper-case and strip a user-typed code. Returns null unless it is exactly ROOM_CODE_LENGTH long. */
export function normalizeRoomCode(code) {
  const c = String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === ROOM_CODE_LENGTH ? c : null;
}

export function randomRoomCode(random = Math.random) {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_CODE_ALPHABET[Math.floor(random() * ROOM_CODE_ALPHABET.length)];
  return code;
}

/** Player callsign: printable characters only, trimmed, at most NAME_MAX_LENGTH. */
export function cleanName(name, fallback = 'Player') {
  const n = text(name, NAME_MAX_LENGTH * 2).trim().slice(0, NAME_MAX_LENGTH);
  return n || fallback;
}

// ---------------------------------------------------------------------------
// Field validators
// ---------------------------------------------------------------------------

const COORD_LIMIT = 500;   // metres; the arena is 60 x 42 m

function num(v, min, max, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}
const int = (v, min, max) => Math.round(num(v, min, max, 0));
const coord = (v) => num(v, -COORD_LIMIT, COORD_LIMIT);
const flag = (v) => v === true || v === 1;

// Control characters (C0, DEL, C1) are removed from every string.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/g;
function text(v, max, fallback = '') {
  return typeof v === 'string' ? v.replace(CONTROL_CHARS, '').slice(0, max) : fallback;
}

/** Peer ids are short URL-safe tokens issued by the server (or the local transport). */
export const isPeerId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(v);

// ---------------------------------------------------------------------------
// Game messages
// ---------------------------------------------------------------------------

const GAME_MESSAGES = {
  [MSG.STATE]: (m) => ({
    name: cleanName(m.name),
    team: m.team === 'B' ? 'B' : 'A',
    weaponId: text(m.weaponId, 16),
    x: coord(m.x), y: coord(m.y), z: coord(m.z),
    yaw: num(m.yaw, -1e6, 1e6), pitch: num(m.pitch, -2, 2),
    crouch: flag(m.crouch), dead: flag(m.dead), inMatch: flag(m.inMatch),
    kills: int(m.kills, 0, 9999), deaths: int(m.deaths, 0, 9999)
  }),
  [MSG.SHOOT]: (m) => ({
    fx: coord(m.fx), fy: coord(m.fy), fz: coord(m.fz),
    tx: coord(m.tx), ty: coord(m.ty), tz: coord(m.tz),
    kind: SHOT_SOUNDS.includes(m.kind) ? m.kind : 'rifle',
    sup: flag(m.sup)
  }),
  [MSG.HIT]: (m) => (isPeerId(m.to) ? {
    to: m.to,
    dmg: num(m.dmg, 1, 300, 25),
    weaponName: text(m.weaponName, 24) || 'Rifle',
    head: flag(m.head)
  } : null),
  [MSG.KILLFEED]: (m) => ({
    killer: cleanName(m.killer, '?'),
    victim: cleanName(m.victim, '?'),
    weaponName: text(m.weaponName, 24) || '?',
    isHeadshot: flag(m.isHeadshot)
  })
};

export const isGameMessage = (type) => typeof type === 'string' && Object.hasOwn(GAME_MESSAGES, type);

/**
 * Rebuild a game message from untrusted input.
 * Returns a new object containing only known, valid fields, or null if the
 * message is not a game message or is unusable (e.g. a hit without a target).
 */
export function sanitizeGameMessage(msg) {
  if (!msg || typeof msg !== 'object' || !isGameMessage(msg.type)) return null;
  const body = GAME_MESSAGES[msg.type](msg);
  return body ? { type: msg.type, ...body } : null;
}
