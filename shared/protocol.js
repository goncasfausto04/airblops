/**
 * Airblops multiplayer protocol — shared by the client (Vercel) and the server (Render).
 *
 * Transport: JSON text frames over a WebSocket at `<server>/ws`.
 *
 * Status (HTTP GET, JSON)
 *   GET /status            { ok, protocol, accounts: 'ok' | 'unavailable', rooms, players }
 *                          what the page polls to wake a sleeping server. Same answer
 *                          as /health, which stays for Render's health check only:
 *                          EasyPrivacy (on by default in uBlock Origin) blocks
 *                          `||onrender.com/health`, so the page must never call it.
 *
 * Accounts (HTTP, JSON bodies; see server/src/http.js)
 *   POST /account/signup   { username, password }               -> 201 { token, username, admin }
 *                          open to anyone; only the number per address is limited
 *   POST /account/login    { username, password }               -> 200 { token, username, admin }
 *   POST /account/session  { token }                            -> 200 { username, admin } | 401
 *                          admin: the account may open the admin panel (a flag set by hand
 *                          in the database; older servers leave it out, which means no)
 *   POST /account/progress { token, report? } -> 200 { progress, paid }: XP, level, credits and kills
 *                          per gun; the report's shape and what it pays are in shared/progress.js
 *   POST /account/records  { token } -> 200 { me, zombies: [...], players: [...] }
 *                          the player's own records and the two leaderboards (best
 *                          zombies runs; kills and K/D against real players)
 *   POST /account/run      { token } -> 200 { ticket }: a zombies run begins; the ticket is the
 *                          server's signed note of when
 *   POST /account/zombies  { token, round, score, kills, ticket } -> 200 { best, improved }
 *                          a finished zombies run; the server keeps each account's best
 *                          (highest round, then most points). 422 when too little time has
 *                          passed for that round (server/src/stats.js)
 *   POST /account/servers  { token } -> 200 { servers: [SERVER_INFO] }
 *                          the open game servers (the server browser; logged in only)
 *   Errors answer { error, message } with 400 (invalid input), 401 (wrong
 *   credentials / session), 409 (username taken), 429 (too many wrong guesses
 *   or new accounts from this address), 403 (page origin not allowed) or 503 (account
 *   database unavailable). The token is a signed session (30 days) that the
 *   client keeps in browser storage and sends with every join.
 *
 * Game servers ("rooms" in the code): created by a player, listed in the server
 * browser, open while at least one player is in them. Each has a name, a mode
 * ('ffa' free-for-all, 'gg' gun game, 'zm' zombies or 'ar' arena 1v1) and, for the first
 * two, how many slots the bots fill and how good they are. Its id is a 4-character code.
 *   SERVER_INFO  { id, name, mode, map, players, skill, owner, count, max }
 *                map: one its mode can be played on (mapsFor),
 *                players: slots filled with bots (free-for-all), count: people in it now
 *
 * Control messages
 *   client -> server  { type: 'join', v: PROTOCOL_VERSION, token, room?: 'ABCD', create?: SERVER_SPEC }
 *                     joins server `room`; if it doesn't exist (any more) and `create` is
 *                     given, opens a new server with that spec (keeping `room` as its id
 *                     when it is free: a reconnect after the last player dropped out
 *                     brings the same server back). SERVER_SPEC { name, mode, players, skill },
 *                     cleaned by cleanServerSpec(). The player's name comes from the account.
 *                     { type: 'leave' }
 *   server -> client  { type: 'welcome', id, room, server: SERVER_INFO, peers: [{ id, name }] }
 *                     { type: 'peer-join', id, name }
 *                     { type: 'peer-leave', id }
 *                     { type: 'error', code, message }        code: one of ERROR
 *
 * Game messages (client -> server -> the other clients in the room). A message
 * with a `to` field (a peer id) is delivered to that player only.
 *   state     ~20 Hz snapshot of the sender's player (position, aim, stance, footstep counter mod 256, lean -1..1, mode
 *             'mp' | 'gg' | 'zm' | 'ar', downed flag, health, kills, deaths, points), the gun held and its
 *             look (skin, attachments, Mk II), and the account's level. In gun game also `gg`: which match
 *             (n, its number on this server; at, when it began; o, its list of guns), where the sender is on the list
 *             (p, k: place from 0, kills there) and, once it is decided, who won (w: ids, several for a
 *             draw, 'bot-<id>' for a bot; t: on time). See client/src/match/gungame.js
 *   shoot     one shot: muzzle and end point (tracer), sound kind, suppressed flag
 *             (kind 'knife': a shuriken; 'slash': a knife's stab, from the eye to its reach: glass breaks along it)
 *   hit       damage dealt to one player (`to`)
 *   killfeed  kill notification. The victim sends it; `killerId` is set when the
 *             killer was another real player, and only then does the server count
 *             the kill and the death in both accounts' records (bots never count).
 *             Without a hit of theirs just before, the server takes the id out
 *   zstate    co-op zombies: ~10 Hz snapshot of the horde from the room's zombies
 *             host (round, zombies still to come, ZSTATE_STRIDE numbers per zombie)
 *   zevent    co-op zombies events: round changes, deaths, power-ups, doors, the
 *             loot crate, hits on zombies (to the host), zombie hits on players and
 *             revives (to that player), a teammate paying to bring a dead player back
 *             (`buyback`, kind 'pay' to that player, who answers 'ok' or 'late': already back,
 *             so the payer gets the points back), guns dropped and picked up (`gundrop` with
 *             the gun's rounds, reserve and look; `guntake` asks the host for one; the host's
 *             `guntaken` says who got it, or by '' to one who asked too late); see ZEVENTS
 *   bstate    multiplayer bots: ~12 Hz snapshot from the room's bot host (one player
 *             in the match runs every bot; the others mirror them): the match clock,
 *             BSTATE_STRIDE numbers per bot, the bots' shots since the last snapshot
 *             (BSHOT_STRIDE numbers each) and, now and then, the roster (names, guns; places in gun game)
 *   bevent    multiplayer bot events (see BEVENTS): a bot hit a player (`hit`, to
 *             that player), a player hit a bot (`dmg`, to the host), a bot died
 *             (`die`, with the killer's id), a bot killed a player (`killed`, to the
 *             host, which counts it, with the weapon), the host stops hosting (`bye`)
 *   nade      grenades and the airstrike (see NADE_EVENTS): a throw (everyone flies
 *             the grenade), where a sticky charge stuck and on whom (`stick`), its explosion (the thrower decides where and whom it
 *             hurts), an airstrike flyover. `kind`: frag, flash (hurts nobody; each client works
 *             out its own blinding) or air (a bomb with no throw)
 *   car       a bomb car (free-for-all; see CAR_EVENTS): where its driver has it, 20 times a
 *             second (the first one puts it on the others' screens, so a late joiner gets it too),
 *             shot down, or gone. A `hit` on it has a `to`: its driver, who keeps its health.
 *             Its blast is a `nade` boom and `hit`s, like the airstrike's bombs
 *   aevent    arena 1v1 (see AEVENTS; the lower peer id of the two runs the rounds):
 *             `ready` (waiting for a round: n, a, b say where our match stands), `round`
 *             (number n, the gun both get, the receiver's side, the score), `down` (the
 *             sender died in round n), `end` (round n's winner, '' for nobody, and the
 *             score). a is the sender's rounds won, b the receiver's
 *
 * The server never trusts the shape of a game message: sanitizeGameMessage()
 * rebuilds it field by field (types checked, numbers clamped, strings cut and
 * stripped of control characters) and the server stamps `from` with the sender's
 * id. The client runs the same function on what it receives, so both sides agree
 * on exactly what a valid message is.
 *
 * Gameplay is client-authoritative (each player decides their own hits; the
 * zombies host runs the horde, the bot host runs the bots). The server refuses
 * what can't have happened (server/src/referee.js: a hit's weapon, damage and fire
 * rate, kills without a hit, zombies runs without the time for them), but it does
 * not simulate the match, so a clever cheat inside those limits still works.
 */

/** v25: the Five-seveN (gun id 'fiveseven', a longer gun game list) and its shot sound.
 * v25 also: gun game's list (`gg.o`) is a base-36 digit per gun, up to MAX_PLACE of them.
 * v25 also: the G3 (gun id 'g3', shot sound 'battle').
 * v25 also: the UMP45 (gun id 'ump45', shot sound 'ump').
 * v25 also: the PP-Bizon (gun id and shot sound 'bizon').
 * v25 also: the SCAR-H (gun id and shot sound 'scar').
 * v25 also: the Kar98k (gun id 'kar98k', shot sound 'boltrifle').
 * v25 also: the flash grenade (`kind` 'flash' in `nade`).
 * v25 also: the stun grenade (`kind` 'stun' in `nade`).
 * v25 also: the sticky charge (`kind` 'sticky' and the event 'stick' in `nade`).
 * v25 also: the SPAS-12 (gun id 'spas12', shot sound 'autoshotgun').
 * v25 also: the Negev (gun id and shot sound 'negev').
 * v24: `mk2` in `state` (the gun in hand is overhauled: the others see its engraving).
 * v23: the bomb car (`car`); gun game (the 'gg' mode, `gg` in `state`, places in the bots' roster, the weapon in `killed`).
 * v22: zombies in the Oriente station.
 * v21: the Oriente station, for free-for-all servers.
 * v20: `/account/run` and the ticket a zombies run is reported with; the server refuses impossible hits.
 * v19: guns dropped and picked up in co-op zombies (`gundrop`, `guntake`, `guntaken`).
 * v18: `buyback` in co-op zombies.
 * v16: the optional foregrip in player state.
 * v15: the Glock 17 and its shot sound, optional USP suppressor.
 * v14: the AUG (gun id 'aug') and its `bullpup` shot sound. v13: the `slash` shot kind (a knife broke glass: the others break it too, nothing else). v12: gun ids: the M4A1-S gone (merged into the M4A1), the USP-S's id 'usps' now 'usp'. v11: the gun's look (skin, sight, muzzle, mag) and the account's level in `state`. v10: arena 1v1 (the 'ar' mode, `aevent`, health in `state`). v9: the Zephyr (a zombies crate weapon) and its `ion` shot sound. v8: zombies servers keep their map. */
export const PROTOCOL_VERSION = 25;

/** WebSocket endpoint path on the server. */
export const WS_PATH = '/ws';
/** Status endpoint the page polls to wake the server (never /health: ad blockers block it on onrender.com). */
export const STATUS_PATH = '/status';
/** HTTP endpoints for accounts (POST, JSON bodies). */
export const ACCOUNT_PATHS = Object.freeze({
  signup: '/account/signup', login: '/account/login', session: '/account/session',
  records: '/account/records', run: '/account/run', zombies: '/account/zombies', servers: '/account/servers',
  progress: '/account/progress', skin: '/account/skin'
});

/** Usernames: 3-16 letters, digits, _ or - (they are also the in-game callsign). */
const USERNAME_PATTERN = /^[A-Za-z0-9_-]{3,16}$/;
const PASSWORD_MIN_LENGTH = 6;
/** Longest password (account or team) the server will look at. */
export const PASSWORD_MAX_LENGTH = 128;

const ROOM_CODE_LENGTH = 4;
/** Room codes avoid look-alike characters (no I, O, 0, 1). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_PLAYERS_PER_ROOM = 8;
/** Largest accepted frame in bytes (real messages are ~300 bytes). */
export const MAX_MESSAGE_BYTES = 2048;
const NAME_MAX_LENGTH = 16;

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
  KILLFEED: 'killfeed',
  ZSTATE: 'zstate',
  ZEVENT: 'zevent',
  BSTATE: 'bstate',
  BEVENT: 'bevent',
  NADE: 'nade',
  CAR: 'car',
  AEVENT: 'aevent'
});

/** Co-op zombies: numbers per zombie in a zstate message (id, x, y, z, yaw, hp, flags), and the most zombies one carries. */
export const ZSTATE_STRIDE = 7;
export const MAX_SYNCED_ZOMBIES = 24;
/** Co-op zombies event names (zevent.ev). */
export const ZEVENTS = Object.freeze(['start', 'round', 'die', 'drop', 'pick', 'over', 'door', 'box', 'boxmove', 'hit', 'hurt', 'revive', 'buyback', 'gundrop', 'guntake', 'guntaken']);

/**
 * Multiplayer bots. Per bot in a bstate: id, x, y, z (cm), yaw, pitch (milliradians), hp,
 * flags (BOT_FLAGS), kills, deaths. Per shot: bot id, end point x, y, z (cm), flags (SHOT_FLAGS).
 * A roster entry: [id, name, weapon id, skin index, skin tone], and in gun game its place (from 0) and kills there.
 */
export const BSTATE_STRIDE = 10;
export const BSHOT_STRIDE = 5;
export const MAX_SYNCED_BOTS = 8;
export const MAX_BOT_SHOTS = 16;
/** Gun game: the last place a message can carry (the list, client/src/match/gungame-rules.js, must stay shorter). */
export const MAX_PLACE = 31;
export const BOT_FLAGS = Object.freeze({ dead: 1, crouch: 2, sideLeft: 4, styleShift: 3 });   // death style 0..2 in bits 3-4
export const SHOT_FLAGS = Object.freeze({ wall: 1, body: 2, head: 4 });
export const BEVENTS = Object.freeze(['hit', 'dmg', 'die', 'killed', 'bye']);
/** Grenades and the airstrike: thrown (flies on every screen), exploded, airstrike flyover. */
export const NADE_EVENTS = Object.freeze(['throw', 'stick', 'boom', 'jet']);
const NADE_KINDS = Object.freeze(['frag', 'sticky', 'flash', 'stun', 'air']);
/** The bomb car: driving, shot down (a harmless pop), gone without one (it blew up, or its driver died or left), hit. */
export const CAR_EVENTS = Object.freeze(['move', 'pop', 'gone', 'hit']);
/** Its health, and so the most that one hit on it takes. */
export const CAR_HP = 100;

/** Arena 1v1: ready for a match, a round begins, a player died, a round is over. */
export const AEVENTS = Object.freeze(['ready', 'round', 'down', 'end']);

export const ERROR = Object.freeze({
  BAD_MESSAGE: 'bad-message',
  BAD_VERSION: 'bad-version',
  BAD_SESSION: 'bad-session',
  BAD_ROOM: 'bad-room',
  NO_SERVER: 'no-server',
  ROOM_FULL: 'room-full',
  SERVER_FULL: 'server-full',
  NOT_IN_ROOM: 'not-in-room'
});

/** Sound profiles a `shoot` message may ask for (Config.WEAPONS[*].audio). */
const SHOT_SOUNDS = Object.freeze(['rifle', 'bullpup', 'battle', 'scar', 'smg', 'ump', 'bizon', 'lmg', 'negev', 'sniper', 'boltrifle', 'shotgun', 'autoshotgun', 'magnum', 'pistol', 'glock', 'fiveseven', 'knife', 'ion', 'slash']);

// ---------------------------------------------------------------------------
// Room codes and names
// ---------------------------------------------------------------------------

/** Problem with a username, as a sentence for the player, or null if it is fine. */
export function usernameProblem(username) {
  if (typeof username !== 'string' || !username.trim()) return 'Choose a username.';
  return USERNAME_PATTERN.test(username.trim()) ? null : 'Usernames are 3-16 letters, digits, _ or -.';
}

/** Problem with a new account password, or null if it is fine. */
export function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) return `Passwords need at least ${PASSWORD_MIN_LENGTH} characters.`;
  return password.length > PASSWORD_MAX_LENGTH ? `Passwords can have at most ${PASSWORD_MAX_LENGTH} characters.` : null;
}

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

/** Game server modes: free-for-all, zombies, arena 1v1 and gun game. */
export const SERVER_MODES = Object.freeze(['ffa', 'zm', 'ar', 'gg']);
export const SERVER_NAME_MAX_LENGTH = 24;
/** Maps a free-for-all or gun game server can run, in menu order: the bridge, the airport and the Oriente station. */
export const SERVER_MAPS = Object.freeze(['ponte', 'aeroporto', 'oriente']);
/** Those zombies can be played on too (each needs its places: client/src/zombies/places/). */
export const ZOMBIES_MAPS = Object.freeze(['ponte', 'aeroporto', 'oriente']);
/** Arena 1v1 is always played in the office, by exactly two people (no bots on a server). */
export const ARENA_MAP = 'escritorio';
export const ARENA_PLAYERS = 2;
/** The maps `mode` can be played on. */
export const mapsFor = (mode) => (mode === 'ar' ? [ARENA_MAP] : mode === 'zm' ? ZOMBIES_MAPS : SERVER_MAPS);
/** `map` if `mode` can be played on it, else that mode's first map. */
export const mapIn = (mode, map) => (mapsFor(mode).includes(map) ? map : mapsFor(mode)[0]);
/** Free-for-all slots the bots fill (people included), and their skill range. */
const SERVER_SLOTS = { min: 2, max: MAX_PLAYERS_PER_ROOM, fallback: 6 };
const BOT_SKILL = { min: 0.5, max: 1.5, fallback: 1 };

/** A game server's settings as sent in a join, cleaned; the name falls back to "<owner>'s server". */
export function cleanServerSpec(spec, owner = 'Player') {
  const s = spec && typeof spec === 'object' ? spec : {};
  const name = text(s.name, SERVER_NAME_MAX_LENGTH * 2).trim().replace(/\s+/g, ' ').slice(0, SERVER_NAME_MAX_LENGTH);
  const mode = SERVER_MODES.includes(s.mode) ? s.mode : 'ffa', arena = mode === 'ar';
  return {
    name: name || `${owner}'s server`.slice(0, SERVER_NAME_MAX_LENGTH),
    mode,
    map: mapIn(mode, s.map),
    players: arena ? ARENA_PLAYERS : Number.isFinite(s.players) ? int(s.players, SERVER_SLOTS.min, SERVER_SLOTS.max) : SERVER_SLOTS.fallback,
    skill: Number.isFinite(s.skill) ? Math.round(num(s.skill, BOT_SKILL.min, BOT_SKILL.max) * 100) / 100 : BOT_SKILL.fallback
  };
}

/** Player callsign: printable characters only, trimmed, at most NAME_MAX_LENGTH. */
export function cleanName(name, fallback = 'Player') {
  const n = text(name, NAME_MAX_LENGTH * 2).trim().slice(0, NAME_MAX_LENGTH);
  return n || fallback;
}

// ---------------------------------------------------------------------------
// Field validators
// ---------------------------------------------------------------------------

const COORD_LIMIT = 500;   // metres; the arena is 72 x 52 m

function num(v, min, max, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}
const int = (v, min, max) => Math.round(num(v, min, max, 0));
const coord = (v) => num(v, -COORD_LIMIT, COORD_LIMIT);
const flag = (v) => v === true || v === 1;
/** A flat array of integers cut to at most `max` whole records of `stride` numbers. */
function intRecords(v, stride, max) {
  const a = Array.isArray(v) ? v.slice(0, stride * max) : [];
  a.length -= a.length % stride;
  return a.map((x) => int(x, -999999, 999999));
}

// Control characters (C0, DEL, C1) are removed from every string.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/g;
function text(v, max, fallback = '') {
  return typeof v === 'string' ? v.replace(CONTROL_CHARS, '').slice(0, max) : fallback;
}

/** Peer ids are short URL-safe tokens issued by the server. */
const isPeerId = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(v);
/** A short lower-case word (zombies event kinds, weapon ids, power-up names). */
const word = (v) => (typeof v === 'string' && /^[a-z0-9]{1,16}$/.test(v) ? v : '');

/**
 * What a sticky charge holds on to, in a `nade` `stick`: the way out of the surface (n), and on a person or a car
 * (`on`: a peer id, or a bot's number; never `to`, which would keep the message from everyone else) which of its
 * hitboxes, and where on it (o); n is then as that hitbox sees it.
 */
const stuck = (m) => ({
  nx: num(m.nx, -1, 1), ny: num(m.ny, -1, 1), nz: num(m.nz, -1, 1),
  ...((m.what === 'bot' ? Number.isInteger(m.on) : ['peer', 'car'].includes(m.what) && isPeerId(m.on)) ? {
    what: m.what, on: m.what === 'bot' ? int(m.on, 0, 9999) : m.on, part: int(m.part, 0, 31),
    ox: num(m.ox, -3, 3), oy: num(m.oy, -3, 3), oz: num(m.oz, -3, 3)
  } : {})
});

/** Gun game in a `state` (see the top): `o` is the list, a base-36 digit per gun; more winners than people and bots there can't be. */
const gunList = (v) => (typeof v === 'string' && v.length <= MAX_PLACE && /^[a-z0-9]+$/.test(v) ? v : '');
const gunGame = (g) => ({
  n: int(g.n, 0, 9999), at: int(g.at, 0, 1e13), o: gunList(g.o), p: int(g.p, 0, MAX_PLACE), k: int(g.k, 0, 9),
  ...(Array.isArray(g.w) && g.w.length ? { w: g.w.slice(0, MAX_PLAYERS_PER_ROOM + MAX_SYNCED_BOTS).filter(isPeerId), t: flag(g.t) } : {})
});

// ---------------------------------------------------------------------------
// Game messages
// ---------------------------------------------------------------------------

const GAME_MESSAGES = {
  [MSG.STATE]: (m) => ({
    name: cleanName(m.name),
    team: m.team === 'B' ? 'B' : 'A',
    weaponId: text(m.weaponId, 16),
    // how that gun looks (ids of shared/skins.js and attachments.js; '' for its own) and the account's level (0: none)
    skin: word(m.skin), sight: word(m.sight), muzzle: word(m.muzzle), mag: word(m.mag), grip: word(m.grip), mk2: flag(m.mk2), lvl: int(m.lvl, 0, 99),
    x: coord(m.x), y: coord(m.y), z: coord(m.z),
    yaw: num(m.yaw, -1e6, 1e6), pitch: num(m.pitch, -2, 2),
    crouch: flag(m.crouch), prone: flag(m.prone), step: int(m.step, 0, 255), lean: num(m.lean, -1, 1), dead: flag(m.dead), inMatch: flag(m.inMatch),
    mode: ['zm', 'ar', 'gg'].includes(m.mode) ? m.mode : 'mp', down: flag(m.down), hp: int(m.hp, 0, 999),
    kills: int(m.kills, 0, 99999), deaths: int(m.deaths, 0, 9999), score: int(m.score, 0, 99999999),
    ...(m.mode === 'gg' && m.gg && typeof m.gg === 'object' ? { gg: gunGame(m.gg) } : {})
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
    head: flag(m.head),
    // an explosion: where it went off (damage direction; the victim's flak jacket applies)
    ...(flag(m.blast) ? { blast: true, x: coord(m.x), y: coord(m.y), z: coord(m.z) } : {})
  } : null),
  [MSG.KILLFEED]: (m) => ({
    killer: cleanName(m.killer, '?'),
    victim: cleanName(m.victim, '?'),
    weaponName: text(m.weaponName, 24) || '?',
    isHeadshot: flag(m.isHeadshot),
    ...(isPeerId(m.killerId) ? { killerId: m.killerId } : {})
  }),
  [MSG.ZSTATE]: (m) => ({ round: int(m.round, 0, 9999), left: int(m.left, 0, 9999), z: intRecords(m.z, ZSTATE_STRIDE, MAX_SYNCED_ZOMBIES) }),
  [MSG.ZEVENT]: (m) => (ZEVENTS.includes(m.ev) ? {
    ev: m.ev,
    n: int(m.n, -9999999, 9999999),
    id: int(m.id, 0, 9999999),
    by: isPeerId(m.by) ? m.by : '',
    x: coord(m.x), z: coord(m.z),
    kind: word(m.kind),
    ...(m.ev === 'gundrop' ? { y: coord(m.y), yaw: num(m.yaw, -1e6, 1e6), mag: int(m.mag, 0, 999), res: int(m.res, 0, 9999), up: flag(m.up), skin: word(m.skin) } : {}),
    ...(isPeerId(m.to) ? { to: m.to } : {})
  } : null),
  [MSG.BSTATE]: (m) => ({
    t: int(m.t, 0, 99999),
    b: intRecords(m.b, BSTATE_STRIDE, MAX_SYNCED_BOTS),
    s: intRecords(m.s, BSHOT_STRIDE, MAX_BOT_SHOTS),
    ...(Array.isArray(m.r) ? {
      r: m.r.slice(0, MAX_SYNCED_BOTS).filter(Array.isArray)
        .map((e) => [int(e[0], 0, 9999), cleanName(e[1], 'Bot'), word(e[2]) || 'm4a1', int(e[3], 0, 9), int(e[4], 0, 9),
          ...(e.length > 5 ? [int(e[5], 0, MAX_PLACE), int(e[6], 0, 9)] : [])])
    } : {})
  }),
  [MSG.BEVENT]: (m) => (BEVENTS.includes(m.ev) ? {
    ev: m.ev,
    id: int(m.id, 0, 9999),
    n: int(m.n, 0, 9999),
    kind: word(m.kind),
    weaponName: text(m.weaponName, 24),
    by: isPeerId(m.by) ? m.by : '',
    x: coord(m.x), y: coord(m.y), z: coord(m.z),
    ...(isPeerId(m.to) ? { to: m.to } : {})
  } : null),
  [MSG.NADE]: (m) => (NADE_EVENTS.includes(m.ev) ? {
    ev: m.ev,
    id: int(m.id, 0, 9999999),
    x: coord(m.x), y: coord(m.y), z: coord(m.z),
    vx: num(m.vx, -80, 80), vy: num(m.vy, -80, 80), vz: num(m.vz, -80, 80),
    fuse: num(m.fuse, 0, 5),
    r: num(m.r, 0, 12, 7),
    kind: NADE_KINDS.includes(m.kind) ? m.kind : 'frag',
    ...(m.ev === 'stick' ? stuck(m) : {})
  } : null),
  [MSG.CAR]: (m) => {
    if (!CAR_EVENTS.includes(m.ev)) return null;
    const id = int(m.id, 0, 9999999);
    if (m.ev === 'hit') return isPeerId(m.to) ? { ev: 'hit', id, dmg: int(m.dmg, 1, CAR_HP), to: m.to } : null;
    return {
      ev: m.ev, id,
      x: coord(m.x), y: coord(m.y), z: coord(m.z),
      yaw: num(m.yaw, -10, 10), v: num(m.v, -12, 12), st: num(m.st, -1, 1)
    };
  },
  [MSG.AEVENT]: (m) => (AEVENTS.includes(m.ev) ? {
    ev: m.ev,
    n: int(m.n, 0, 999),
    a: int(m.a, 0, 99), b: int(m.b, 0, 99),
    side: int(m.side, 0, 1),
    gun: word(m.gun),
    win: isPeerId(m.win) ? m.win : '',
    ...(isPeerId(m.to) ? { to: m.to } : {})
  } : null)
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
