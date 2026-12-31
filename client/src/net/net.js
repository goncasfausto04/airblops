/* ==========================================================================
 * Net — multiplayer: game servers on the Airblops server, and accounts
 * --------------------------------------------------------------------------
 * A logged-in player opens a game server (a name, free-for-all or zombies, the
 * bot settings) or joins one from the server browser (listServers). Everyone on
 * a server plays its mode. Singleplayer never touches Net's servers; builds
 * without a server (VITE_SERVER_URL unset, or ?server= in dev) are 'offline':
 * singleplayer only.
 *
 * The transport (transports/socket.js) reports back through `handlers`:
 *   onStatus(status, detail, code)   'idle' | 'connecting' | 'reconnecting' | 'online' | 'error'
 *   onServer(info)   the server's SERVER_INFO (shared/protocol.js) from the welcome
 *   onPeerJoin(id, name), onPeerLeave(id), onReset()   presence
 *   onMessage(from, msg)       validated game message from peer `from`
 *
 * Net keeps two views of the server's players:
 *   members  everyone present
 *   peers    3D avatars of members that are in a match (created on their first state);
 *            an avatar shows only to players in the same mode (free-for-all, zombies or arena)
 *
 * API
 *   init(scene, { onRoomChange, onHit, onKillfeed, onZombies, onBots, onNade, onCar, onArena, onPeerShot, onSessionExpired })
 *        onRoomChange()   anything about the server, its players or the connection changed
 *        onHit(dmg, peer, weaponName, head, blast)   blast: { x, y, z } for an explosion, else null
 *        onKillfeed(killer, victim, weaponName, head, killerId), onZombies(from, zstate | zevent)
 *        onBots(from, bstate | bevent)   multiplayer bots (bots/sync.js)
 *        onNade(from, nade, peer)        a grenade / airstrike from a player in our mode
 *        onCar(from, car, peer)          a bomb car's place, end or a hit on ours (match/bomb-car.js)
 *        onArena(from, aevent)           arena 1v1 rounds (match/arena.js)
 *        onPeerShot(peer, from, suppressed)   someone in our mode fired (the bot host lets its bots hear it)
 *        onSessionExpired()   the server refused our login
 *   Servers (logged in)
 *   listServers() -> Promise<[SERVER_INFO] | null>   null: couldn't fetch (or the login expired)
 *   createServer(spec), joinServer(id), leave()
 *   inServer()   joined or joining one;  server() -> SERVER_INFO | null (once welcomed)
 *   code() -> the server's id while on one, count() -> other players on it, status() -> { state, detail }
 *   mode() -> 'online' | 'offline' (usable before init)
 *   selfId() -> this client's peer id on the server (null when not on one)
 *   send(msg), update(dt), peers (Map id -> avatar)
 *   matchPeers() -> avatars of the players in a match of our mode (multiplayer or zombies)
 *   flushState()   send our state now (a match just ended: the others hide our avatar at once)
 *   Records (online and logged in; null otherwise)
 *   records() -> Promise<{ username, me, zombies, players } | null>   own records and leaderboards
 *   beginRun()     a zombies run begins: asks the server for the ticket the run is reported with (keeps
 *                  trying for some minutes: it may be asleep)
 *   reportZombies({ round, score, kills }) -> Promise<{ best, improved } | { refused } | null>
 *   progress(report?) -> Promise<{ ok, status, data }>   the account's progress; match/progress.js is what uses it
 *   buySkin(gun, skin) -> Promise<{ ok, status, data }>   the same, after buying a skin
 *   Accounts (online only; see account.js)
 *   wake() -> Promise<status>  start waking the server (idempotent; call it early)
 *   awake() -> has it answered?   wakeStarted() -> performance.now() of the first wake()
 *   accountsDown() -> the server answered that its account database is unavailable
 *   wakeProgress()             { attempts, unreachable } so far (see account.js)
 *   signup(fields, remember), login(fields, remember) -> Promise<result>
 *                              on success the session is kept and used for joins
 *   restore() -> username | null   take the session saved in this browser (no request)
 *   resume() -> Promise<'ok' | 'none' | 'expired'>   check it with the server
 *   logout(), username() -> name of the logged-in account | null
 *   admin() -> may open the admin panel: the logged-in account's flag (the server's word, from the database).
 *   openAll() -> every skin and attachment open: an admin account, no server, or the dev server (unless ?admin=0)
 *              The dev server (npm run dev) says yes to everyone, logged in or not; ?admin=0 there asks the account
 *   sessionChecked() -> the server has answered for the login (its admin flag is known)
 * ========================================================================== */
import * as THREE from 'three';
import { ERROR, MSG } from '@shared/protocol.js';
import { Effects } from '../effects/effects.js';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Armoury } from '../match/armoury.js';
import { GunGame } from '../match/gungame.js';
import { Progress } from '../match/progress.js';
import { World } from '../world/index.js';
import * as Account from './account.js';
import { animateRemotePlayer, applyState, createRemotePlayer, removeRemotePlayer } from './remote-players.js';
import { httpUrl, serverUrl } from './server-url.js';
import { createSocketTransport } from './transports/socket.js';

/** Seconds between state snapshots we send (20 Hz). */
const SYNC_INTERVAL = 0.05;
/** Avatars that sent nothing for this long are removed (their owner closed the tab mid-match). */
const AVATAR_TIMEOUT = 6;

let transport = null;
const baseUrl = serverUrl();
/** Testing on the dev server: always an admin, with every skin and attachment open (?admin=0 turns both off).
 * Production builds drop this: DEV is false there. */
const LOCAL_ADMIN = import.meta.env.DEV && new URLSearchParams(location.search).get('admin') !== '0';
let session = null;          // { token, username, admin } while logged in (admin from the server, never saved)
let waking = null, awakeStatus = null, wakeStart = 0;
let hostScene = null;
let callbacks = {};
let target = null;           // the server we joined or asked to open (while on one)
let serverInfo = null;       // its SERVER_INFO once welcomed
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
    if (state === 'error') { target = null; serverInfo = null; changed(); }
    if (code === ERROR.BAD_SESSION) expire();
  },
  onServer(info) { serverInfo = info; changed(); },
  onPeerJoin(id, name) { members.set(id, name); changed(); },
  onPeerLeave(id) { members.delete(id); removeAvatar(id); changed(); },
  onReset() { members.clear(); [...peers.keys()].forEach(removeAvatar); changed(); },
  onMessage(from, msg) {
    switch (msg.type) {
      case MSG.STATE: {
        let p = peers.get(from);
        if (!p) { p = createRemotePlayer(hostScene, from, msg); peers.set(from, p); }
        applyState(p, msg);
        if (msg.gg) GunGame.onState(p, msg.gg);
        p.group.visible = msg.inMatch && sameMode(p);
        if (!members.has(from)) { members.set(from, msg.name); changed(); }
        break;
      }
      case MSG.SHOOT: {
        const a = new THREE.Vector3(msg.fx, msg.fy, msg.fz), b = new THREE.Vector3(msg.tx, msg.ty, msg.tz);
        const p = peers.get(from);
        if (msg.kind === 'slash') {   // a knife swing carries no hit result
          Effects.shatterAlong(a, b);
          if (p) p.swingT = 0;
          if (p?.inMatch && sameMode(p) && a.distanceTo(S.three.camera.position) < 4) Sfx.play('knife_slash', { pos: a });
          break;
        }
        if (p && p.inMatch && sameMode(p)) callbacks.onPeerShot?.(p, a, msg.sup);
        if (msg.kind === 'knife') { remoteStar(a, b); break; }   // a shuriken (the "ninja" cheat)
        if (p && !msg.sup) p.lastFireT = U.now();   // shows on the minimap (ui/map.js)
        Effects.shatterAlong(a, b);
        if (msg.kind === 'ion') {                 // a Zephyr bolt (zombies): no brass, no bullet hole
          Effects.ionBolt(a, b);
          Effects.ionFlash(a);
          Sfx.play('shot', { ...World.shotSpace(a, S.three.camera.position), kind: 'ion', pos: a, volume: 0.9 });
          break;
        }
        remoteImpact(a, b);
        if (p?.inMatch && sameMode(p)) Sfx.passBy(a, b, S.three.camera.position);
        Effects.tracer(a, b, 0x86efac);
        if (!msg.sup) Effects.muzzle(a, 0.9, true);
        Sfx.play('shot', { ...World.shotSpace(a, S.three.camera.position), kind: msg.kind, suppressed: msg.sup, pos: a, volume: 0.9 });
        break;
      }
      case MSG.HIT: {
        const p = peers.get(from);
        if (p && S.game.mode === 'GG' && !sameMode(p)) break;   // (from the match before)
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
      case MSG.AEVENT:
        callbacks.onArena?.(from, msg);
        break;
      case MSG.NADE: {
        const p = peers.get(from);
        if (p && p.inMatch && sameMode(p)) callbacks.onNade?.(from, msg, p);
        break;
      }
      case MSG.CAR: {
        const p = peers.get(from);
        if (p && p.inMatch && sameMode(p)) callbacks.onCar?.(from, msg, p);
        break;
      }
    }
  }
};

/** Our mode as the `state` message names it: 'mp' (free-for-all), 'gg', 'zm' or 'ar'. */
const modeKey = () => ({ ZM: 'zm', AR: 'ar', GG: 'gg' }[S.game.mode] || 'mp');
/** Is this avatar's owner playing the same mode as we are (in gun game: the same match, not the one before)? */
const sameMode = (p) => p.mode === modeKey() && (p.mode !== 'gg' || GunGame.sameMatch(p));

const _dir = new THREE.Vector3();
/** Another player's bullet: mark the wall it ended on (a hit on someone ends short of any wall). */
function remoteImpact(a, b) {
  const d = _dir.subVectors(b, a).length();
  if (d < 0.1) return;
  const hit = World.raycast(a, _dir.multiplyScalar(1 / d), d + 0.1, true);
  if (hit && hit.dist > d - 0.15) {
    Effects.impact(hit.point, hit.normal, hit.surface);
    if (S.three.camera.position.distanceTo(hit.point) < 10) Sfx.play('impact', { pos: hit.point, surface: hit.surface, ricochet: true });
  }
}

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

function init(scene, cbs) {
  hostScene = scene;
  callbacks = cbs;
  transport = baseUrl ? createSocketTransport(baseUrl, handlers) : null;
}

// ---- Accounts (online only) ----
const http = () => httpUrl(baseUrl);
/** Start waking the server: free Render instances sleep when idle and take ~1 min to start. */
function wake() {
  if (!waking) {
    wakeStart = performance.now();
    waking = Account.wakeServer(http()).then((s) => { awakeStatus = s; return s; });
  }
  return waking;
}

/** The server refused our login: forget it. */
function expire() {
  session = null;
  Account.clearSession();
  callbacks.onSessionExpired?.();
}

async function enter(promise, remember) {
  const result = await promise;
  if (result.ok) { session = { token: result.token, username: result.username, admin: result.admin }; Account.saveSession(session, remember); }
  return result;
}
const signup = (fields, remember) => enter(Account.signup(http(), fields), remember);
const login = (fields, remember) => enter(Account.login(http(), fields), remember);

/** Take the session saved in this browser at once (resume() checks it with the server later). */
function restore() {
  if (baseUrl) session = Account.savedSession();   // admin comes with resume()'s check
  return session ? session.username : null;
}

/** Check the saved session with the server; an expired one is dropped. */
async function resume() {
  const saved = session || Account.savedSession();
  if (!saved) return 'none';
  const check = await Account.checkSession(http(), saved.token);
  if (check.state === 'expired') { if (session && session.token === saved.token) session = null; Account.clearSession(); return 'expired'; }
  // 'ok', or the check could not run (the server verifies the token again on join; the admin flag stays unknown)
  session = { token: saved.token, username: saved.username, admin: check.state === 'ok' ? check.admin : undefined };
  return 'ok';
}

function logout() {
  leave();
  session = null;
  Account.clearSession();
}

// ---- Game servers (logged in) ----
/** The open game servers, or null if the list couldn't be fetched (an expired login also logs out). */
async function listServers() {
  if (!session || !baseUrl) return null;
  const token = session.token;
  const r = await Account.servers(http(), token);
  if (r.ok) return r.servers;
  if (r.expired && session && session.token === token) expire();
  return null;
}

function enterServer(t) {
  if (!transport || !session) return;
  leave();
  target = t;
  transport.join(t, session.token);
  changed();
}

/** Open a game server: spec { name, mode: 'ffa' | 'gg' | 'zm' | 'ar', map, players, skill } (the server cleans it). */
const createServer = (spec) => enterServer({ create: spec });
/** Join an open game server by id. */
const joinServer = (id) => enterServer({ room: id });

function leave() {
  if (!target) return;
  transport.leave();
  target = null;
  serverInfo = null;
  changed();
}

function send(msg) {
  if (target) transport.send(msg);
}

/** What others see of us: the look of the weapon in `slot` and the level, read again every 2 s or when the weapon changes (not per snapshot). */
let shown = null;
function showing(slot) {
  const t = U.now(), id = slot ? slot.id : 'm4a1', mk2 = !!(slot?.look ? slot.look.mk2 : slot?.up);   // (as Player equips it)
  if (!shown || shown.id !== id || shown.mk2 !== mk2 || t - shown.at > 2) {
    const look = slot?.look || Armoury.look(id);
    shown = { id, mk2, at: t, skin: look?.skin || '', sight: look?.sight || '', muzzle: look?.muzzle || '', mag: look?.mag || '', grip: look?.grip || '',
      lvl: session ? Progress.current()?.level ?? 0 : 0 };
  }
  return shown;
}

/** Our state snapshot (position, aim, stance, mode, score, the weapon in hand and its look, the level). */
function sendState() {
  const player = S.player, { id: weaponId, skin, sight, muzzle, mag, grip, mk2, lvl } = showing(player.slots[player.activeSlot]);
  send({
    type: MSG.STATE, name: player.name, team: player.team, weaponId, skin, sight, muzzle, mag, grip, mk2, lvl,
    x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: player.pitch,
    crouch: !!player.crouching, prone: !!player.prone, step: player.stepCount & 255, lean: Math.round((player.leanAmt || 0) * 100) / 100, dead: player.dead, inMatch: S.game.phase === 'playing' || S.game.phase === 'ending',
    mode: modeKey(), down: !!player.down, hp: Math.max(0, Math.ceil(player.hp)),
    kills: player.kills, deaths: player.deaths, score: Math.max(0, Math.round(player.score)),
    ...(S.game.mode === 'GG' ? GunGame.stateFields() : {})
  });
}

/** Per frame while a match runs: send our snapshot and animate the avatars. */
function update(dt) {
  if (!target) return;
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
const RUN_TRIES = 8;
let runTicket = null, runCount = 0;
async function beginRun() {
  const mine = ++runCount;
  runTicket = null;
  for (let i = 0; i < RUN_TRIES && session && baseUrl; i++) {
    const r = await Account.startRun(http(), session.token);
    if (mine !== runCount) return;   // another run has begun
    if (r?.ticket) { runTicket = r.ticket; return; }
    await new Promise((resolve) => setTimeout(resolve, Math.min(60_000, 5000 * 2 ** i)));
    if (mine !== runCount) return;
  }
}
const reportZombies = (run) => (session && baseUrl ? Account.reportZombies(http(), session.token, { ...run, ticket: runTicket }) : Promise.resolve(null));

async function accountCall(call, ...args) {
  if (!session || !baseUrl) return { ok: false, status: 401, data: null };
  const { token } = session;
  const r = await call(http(), token, ...args);
  if (r.status === 401 && session && session.token === token) expire();
  return r;
}
const progress = (report) => accountCall(Account.progress, report);
const buySkin = (gun, skin) => accountCall(Account.buySkin, gun, skin);

/** Avatars of the players in a match of our mode. */
const matchPeers = () => [...peers.values()].filter((p) => p.inMatch && sameMode(p));
/** Send our state right away (a match just ended or we left it). */
function flushState() { if (target) { lastSync = U.now(); sendState(); } }

export const Net = {
  init, listServers, createServer, joinServer, leave, send, update, peers, matchPeers, flushState,
  wake, awake: () => !!awakeStatus, accountsDown: () => awakeStatus?.accounts === 'unavailable', wakeStarted: () => wakeStart, wakeProgress: Account.wakeProgress,
  signup, login, restore, resume, logout,
  username: () => (session ? session.username : null),
  admin: () => LOCAL_ADMIN || !!session?.admin,
  /** Every skin and attachment open: an admin account (the server's word), a build without a server,
   * or the dev server (unless ?admin=0). */
  openAll: () => LOCAL_ADMIN || !baseUrl || !!session?.admin,
  /** The server has answered for this login (so openAll() is final); false while a saved one waits for resume(). */
  sessionChecked: () => !!session && session.admin !== undefined,
  selfId: () => (target && transport ? transport.selfId() : null),
  records, beginRun, reportZombies, progress, buySkin,
  inServer: () => !!target,
  server: () => (target ? serverInfo : null),
  code: () => (target && serverInfo ? serverInfo.id : null),
  count: () => members.size,
  status: () => status,
  mode: () => (baseUrl ? 'online' : 'offline')
};
