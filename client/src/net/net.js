/* ==========================================================================
 * Net — "squadron rooms": play with other people in a 4-character room
 * --------------------------------------------------------------------------
 * Two transports implement the same small interface:
 *   transports/socket.js   online, through the Airblops server (VITE_SERVER_URL)
 *   transports/local.js    tabs of the same browser (no server configured)
 *
 * Transport interface
 *   kind                 'online' | 'local'
 *   join(code, name, password)   enter a room (leaves the current one)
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
 *   peers    3D avatars of members that are in a match (created on their first state)
 *
 * API
 *   init(scene, { onRoomChange, onHit, onKillfeed })
 *   join(code) -> normalised code | null, host() -> new code, leave()
 *   code(), count(), status() -> { state, detail }, mode() -> 'online' | 'local'
 *   send(msg), update(dt), peers (Map id -> avatar)
 *   checkPassword(password) -> Promise<'ok' | 'wrong' | 'blocked' | 'forbidden' | 'unreachable'>
 *                              asks the server; on 'ok' the password is remembered
 *                              and sent with every join (see password.js)
 *   savedPassword()            the password remembered in this browser, or ''
 * ========================================================================== */
import * as THREE from 'three';
import { ERROR, MSG, normalizeRoomCode, randomRoomCode } from '@shared/protocol.js';
import { Effects } from '../effects/effects.js';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { forgetPassword, rememberPassword, savedPassword, verifyPassword } from './password.js';
import { animateRemotePlayer, applyState, createRemotePlayer, removeRemotePlayer } from './remote-players.js';
import { httpUrl, serverUrl } from './server-url.js';
import { createLocalTransport } from './transports/local.js';
import { createSocketTransport } from './transports/socket.js';

/** Seconds between state snapshots we send (20 Hz). */
const SYNC_INTERVAL = 0.05;
/** Avatars that sent nothing for this long are removed (their owner closed the tab mid-match). */
const AVATAR_TIMEOUT = 6;

let transport = null;
let baseUrl = '';
let password = '';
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
    if (code === ERROR.BAD_PASSWORD) forgetPassword();   // changed on the server: ask again on the next visit
    status = { state, detail };
    changed();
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
        if (!members.has(from)) { members.set(from, msg.name); changed(); }
        break;
      }
      case MSG.SHOOT: {
        const a = new THREE.Vector3(msg.fx, msg.fy, msg.fz), b = new THREE.Vector3(msg.tx, msg.ty, msg.tz);
        Effects.tracer(a, b, 0x86efac);
        if (!msg.sup) Effects.muzzle(a, 0.9, true);
        Sfx.play('shot', { kind: msg.kind, suppressed: msg.sup, pos: a, volume: 0.9 });
        break;
      }
      case MSG.HIT: {
        const p = peers.get(from);
        if (p && msg.to === transport.selfId()) callbacks.onHit?.(msg.dmg, p, msg.weaponName, msg.head);
        break;
      }
      case MSG.KILLFEED:
        callbacks.onKillfeed?.(msg.killer, msg.victim, msg.weaponName, msg.isHeadshot);
        break;
    }
  }
};

/** Pick the transport and start waking the server (free Render instances sleep when idle). */
function init(scene, cbs) {
  hostScene = scene;
  callbacks = cbs;
  baseUrl = serverUrl();
  transport = baseUrl ? createSocketTransport(baseUrl, handlers) : createLocalTransport(handlers);
  if (baseUrl) fetch(httpUrl(baseUrl) + '/health', { mode: 'cors', cache: 'no-store' }).catch(() => {});
}

/** Check the game password with the server. Only meaningful online (mode() === 'online'). */
async function checkPassword(candidate) {
  const result = await verifyPassword(httpUrl(baseUrl), candidate);
  if (result === 'ok') { password = candidate; rememberPassword(candidate); }
  else if (result === 'wrong') forgetPassword();
  return result;
}

/** Join a room. Returns the normalised code, or null if `code` is not a valid room code. */
function join(code) {
  const c = normalizeRoomCode(code);
  if (!c) return null;
  if (roomCode) leave();
  roomCode = c;
  transport.join(c, Config.profile.name, password);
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

/** Per frame while a match runs: send our snapshot and animate the avatars. */
function update(dt) {
  if (!roomCode) return;
  const player = S.player;
  const now = U.now();
  if (now - lastSync > SYNC_INTERVAL) {
    lastSync = now;
    const slot = player.slots[1];
    send({
      type: MSG.STATE, name: player.name, team: player.team, weaponId: slot ? slot.id : 'm4a1',
      x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: player.pitch,
      crouch: !!player.crouching, dead: player.dead, inMatch: S.game.phase === 'playing' || S.game.phase === 'ending',
      kills: player.kills, deaths: player.deaths
    });
  }
  peers.forEach((p, id) => {
    if (now - p.lastSeen > AVATAR_TIMEOUT) { removeAvatar(id); return; }
    animateRemotePlayer(p, dt);
  });
}

export const Net = {
  init, join, host, leave, send, update, peers, checkPassword, savedPassword,
  code: () => roomCode,
  count: () => members.size,
  status: () => status,
  mode: () => transport.kind
};
