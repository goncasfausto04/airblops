/* ==========================================================================
 * Net — "squadron rooms": play with other people in a 4-character room
 * --------------------------------------------------------------------------
 * Two transports implement the same small interface:
 *   transports/socket.js   online, through the Airblops server (VITE_SERVER_URL)
 *   transports/local.js    tabs of the same browser (no server configured)
 *
 * Transport interface
 *   kind                 'online' | 'local'
 *   join(code, name, token)   enter a room (leaves the current one); token = login session
 *   leave()
 *   send(msg)            game message (shared/protocol.js); msg.to = one peer only
 *   selfId()             this client's peer id (null while not connected)
 * and it reports back through the handlers given at creation:
 *   onStatus(status, detail, code)   'idle' | 'connecting' | 'reconnecting' | 'online' | 'error'
 *                              (code: the server's ERROR code, for 'error')
 *   onPeerJoin(id, name), onPeerLeave(id), onReset()   presence
 *   onMessage(from, msg)       validated game message from peer `from`
 *
 * Net keeps two views of the room:
 *   members  everyone present (drives the lobby text and how many bots to spawn)
 *   peers    3D avatars of members that are in a match (created on their first state);
 *            an avatar shows only to players in the same mode (multiplayer or zombies)
 *
 * API
 *   init(scene, { onRoomChange, onHit, onKillfeed, onZombies, onBots, onNade, onPeerShot, onSessionExpired })
 *        onHit(dmg, peer, weaponName, head, blast)   blast: { x, y, z } for an explosion, else null
 *        onKillfeed(killer, victim, weaponName, head, killerId), onZombies(from, zstate | zevent)
 *        onBots(from, bstate | bevent)   multiplayer bots (bots/sync.js)
 *        onNade(from, nade, peer)        a grenade / airstrike from a player in our mode
 *        onPeerShot(peer, from, suppressed)   someone in our mode fired (the bot host lets its bots hear it)
 *   join(code) -> normalised code | null, host() -> new code, leave()
 *   code(), count(), status() -> { state, detail }, mode() -> 'online' | 'local' (usable before init)
 *   selfId() -> this client's peer id in the room (null when not in one)
 *   send(msg), update(dt), peers (Map id -> avatar)
 *   matchPeers() -> avatars of the players in a match of our mode (multiplayer or zombies)
 *   flushState()   send our state now (a match just ended: the others hide our avatar at once)
 *   Records (online and logged in; null otherwise)
 *   records() -> Promise<{ username, me, zombies, players } | null>   own records and leaderboards
 *   reportZombies({ round, score, kills }) -> Promise<{ best, improved } | null>
 *   Accounts (online only; see account.js)
 *   wake() -> Promise<status>  start waking the server (idempotent; call it early)
 *   wakeProgress()             { attempts, unreachable } so far (see account.js)
 *   signup(fields, remember), login(fields, remember) -> Promise<result>
 *                              on success the session is kept and used for joins
 *   resume() -> Promise<'ok' | 'none' | 'expired'>   continue a saved session
 *   logout(), username() -> name of the logged-in account | null
 * ========================================================================== */
import * as THREE from 'three';
import { ERROR, MSG, normalizeRoomCode, randomRoomCode } from '@shared/protocol.js';
import { Effects } from '../effects/effects.js';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import * as Account from './account.js';
import { animateRemotePlayer, applyState, createRemotePlayer, removeRemotePlayer } from './remote-players.js';
import { httpUrl, serverUrl } from './server-url.js';
import { createLocalTransport } from './transports/local.js';
import { createSocketTransport } from './transports/socket.js';

/** Seconds between state snapshots we send (20 Hz). */
const SYNC_INTERVAL = 0.05;
/** Avatars that sent nothing for this long are removed (their owner closed the tab mid-match). */
const AVATAR_TIMEOUT = 6;

let transport = null;
const baseUrl = serverUrl();
let session = null;          // { token, username } while logged in
let waking = null;
let hostScene = null;
let callbacks = {};
let roomCode = null;
let status = { state: 'idle', detail: '' };
let lastSync = 0;
const members = new Map();   // id -> name
const peers = new Map();     // id -> avatar (remote-players.js)

const changed = () => callbacks.onRoomChange?.();

function removeAvatar(id) {
  const p = peers.get(id);
  if (!p) return;
  removeRemotePlayer(hostScene, p);
  peers.delete(id);
}

const handlers = {
  onStatus(state, detail = '', code = null) {
    status = { state, detail };
    changed();
    if (code === ERROR.BAD_SESSION) { session = null; Account.clearSession(); callbacks.onSessionExpired?.(); }
  },
  onPeerJoin(id, name) { members.set(id, name); changed(); },
  onPeerLeave(id) { members.delete(id); removeAvatar(id); changed(); },
  onReset() { members.clear(); [...peers.keys()].forEach(removeAvatar); changed(); },
  onMessage(from, msg) {
    switch (msg.type) {
      case MSG.STATE: {
        let p = peers.get(from);
        if (!p) { p = createRemotePlayer(hostScene, from, msg); peers.set(from, p); }
        applyState(p, msg);
        p.group.visible = msg.inMatch && sameMode(p);
        if (!members.has(from)) { members.set(from, msg.name); changed(); }
        break;
      }
      case MSG.SHOOT: {
        const a = new THREE.Vector3(msg.fx, msg.fy, msg.fz), b = new THREE.Vector3(msg.tx, msg.ty, msg.tz);
        const p = peers.get(from);
        if (p && p.inMatch && sameMode(p)) callbacks.onPeerShot?.(p, a, msg.sup);
        if (msg.kind === 'knife') { remoteStar(a, b); break; }   // a shuriken (the "ninja" cheat)
        Effects.shatterAlong(a, b);
        Effects.tracer(a, b, 0x86efac);
        if (!msg.sup) Effects.muzzle(a, 0.9, true);
        Sfx.play('shot', { kind: msg.kind, suppressed: msg.sup, pos: a, volume: 0.9 });
        break;
      }
      case MSG.HIT: {
        const p = peers.get(from);
        if (p && msg.to === transport.selfId()) callbacks.onHit?.(msg.dmg, p, msg.weaponName, msg.head, msg.blast ? { x: msg.x, y: msg.y, z: msg.z } : null);
        break;
      }
      case MSG.KILLFEED:
        callbacks.onKillfeed?.(msg.killer, msg.victim, msg.weaponName, msg.isHeadshot, msg.killerId || null);
        break;
      case MSG.ZSTATE:
      case MSG.ZEVENT:
        callbacks.onZombies?.(from, msg);
        break;
      case MSG.BSTATE:
      case MSG.BEVENT:
        callbacks.onBots?.(from, msg);
        break;
      case MSG.NADE: {
        const p = peers.get(from);
        if (p && p.inMatch && sameMode(p)) callbacks.onNade?.(from, msg, p);
        break;
      }
    }
  }
};

/** Is this avatar's owner playing the same mode as we are (multiplayer or zombies)? */
const sameMode = (p) => (p.mode === 'zm') === (S.game.mode === 'ZM');

/** Another player's shuriken: fly it from a to b (its aim point), breaking glass on the way. */
function remoteStar(a, b) {
  const total = a.distanceTo(b);
  let flown = 0;
  Effects.shuriken(a, b.clone().sub(a).normalize().multiplyScalar(Config.WEAPONS.shuriken.speed), (p0, p1) => {
    Effects.shatterAlong(p0, p1);
    flown += p0.distanceTo(p1);
    return flown >= total ? { point: b } : null;
  });
  Sfx.play('shuriken', { pos: a });
}

/** Pick the transport. */
function init(scene, cbs) {
  hostScene = scene;
  callbacks = cbs;
  transport = baseUrl ? createSocketTransport(baseUrl, handlers) : createLocalTransport(handlers);
}

// ---- Accounts (online only) ----
const http = () => httpUrl(baseUrl);
/** Start waking the server: free Render instances sleep when idle and take ~1 min to start. */
const wake = () => (waking ??= Account.wakeServer(http()));

async function enter(promise, remember) {
  const result = await promise;
  if (result.ok) { session = { token: result.token, username: result.username }; Account.saveSession(session, remember); }
  return result;
}
const signup = (fields, remember) => enter(Account.signup(http(), fields), remember);
const login = (fields, remember) => enter(Account.login(http(), fields), remember);

/** Continue the session saved in this browser, if the server still accepts it. */
async function resume() {
  const saved = Account.savedSession();
  if (!saved) return 'none';
  const check = await Account.checkSession(http(), saved.token);
  if (check === 'expired') { Account.clearSession(); return 'expired'; }
  session = saved;   // 'ok', or the check could not run: the server verifies the token again on join
  return 'ok';
}

function logout() {
  leave();
  session = null;
  Account.clearSession();
}

/** Join a room. Returns the normalised code, or null if `code` is not a valid room code. */
function join(code) {
  const c = normalizeRoomCode(code);
  if (!c) return null;
  if (roomCode) leave();
  roomCode = c;
  transport.join(c, Config.profile.name, session ? session.token : '');
  changed();
  return c;
}

/** Create a room with a fresh random code. */
const host = () => join(randomRoomCode());

function leave() {
  if (!roomCode) return;
  transport.leave();
  roomCode = null;
  changed();
}

function send(msg) {
  if (roomCode) transport.send(msg);
}

/** Our state snapshot (position, aim, stance, mode, score). */
function sendState() {
  const player = S.player, slot = player.slots[1];
  send({
    type: MSG.STATE, name: player.name, team: player.team, weaponId: slot ? slot.id : 'm4a1',
    x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: player.pitch,
    crouch: !!player.crouching, lean: Math.round((player.leanAmt || 0) * 100) / 100, dead: player.dead, inMatch: S.game.phase === 'playing' || S.game.phase === 'ending',
    mode: S.game.mode === 'ZM' ? 'zm' : 'mp', down: !!player.down,
    kills: player.kills, deaths: player.deaths, score: Math.max(0, Math.round(player.score))
  });
}

/** Per frame while a match runs: send our snapshot and animate the avatars. */
function update(dt) {
  if (!roomCode) return;
  const now = U.now();
  if (now - lastSync > SYNC_INTERVAL) {
    lastSync = now;
    sendState();
  }
  peers.forEach((p, id) => {
    if (now - p.lastSeen > AVATAR_TIMEOUT) { removeAvatar(id); return; }
    p.group.visible = p.inMatch && sameMode(p);
    animateRemotePlayer(p, dt);
  });
}

// ---- Records (online, logged in) ----
const records = () => (session && baseUrl ? Account.records(http(), session.token) : Promise.resolve(null));
const reportZombies = (run) => (session && baseUrl ? Account.reportZombies(http(), session.token, run) : Promise.resolve(null));

/** Avatars of the players in a match of our mode. */
const matchPeers = () => [...peers.values()].filter((p) => p.inMatch && sameMode(p));
/** Send our state right away (a match just ended or we left it). */
function flushState() { if (roomCode) { lastSync = U.now(); sendState(); } }

export const Net = {
  init, join, host, leave, send, update, peers, matchPeers, flushState, wake, wakeProgress: Account.wakeProgress, signup, login, resume, logout,
  username: () => (session ? session.username : null),
  selfId: () => (roomCode && transport ? transport.selfId() : null),
  records, reportZombies,
  code: () => roomCode,
  count: () => members.size,
  status: () => status,
  mode: () => (baseUrl ? 'online' : 'local')
};
