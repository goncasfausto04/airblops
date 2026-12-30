/* ==========================================================================
 * BotSync — one set of bots for everyone in a multiplayer room
 * --------------------------------------------------------------------------
 * In a free-for-all room, one player (the bot host) runs every bot: its bots
 * hunt all the real players in the match, not only the host. The host sends a
 * `bstate` about 12 times a second (each bot's position, aim, health, stance,
 * kills and deaths, the shots its bots fired, and now and then the roster:
 * names, guns, looks); everyone else mirrors those bots (Bots.addMirror /
 * setMirrorState / showShot) and never runs their AI.
 *
 * Hits and kills (bevent):
 *   a mirror's player hits a bot      -> `dmg` to the host, which applies it; if the
 *                                        bot dies, `die` names the killer's peer id
 *                                        and that player counts the kill
 *   a host bot hits another player    -> `hit` to that player (their own damage)
 *   a bot kills a non-host player     -> the victim sends `killed` to the host,
 *                                        which adds the kill to that bot (and moves it up in gun game)
 *   the host leaves the match          -> `bye`; the next host takes over at once
 *
 * Host choice works like zombies: a player starting a match while others are
 * in it waits WAIT_TIME for a bstate before running bots itself; if the host
 * goes quiet for HOST_TIMEOUT (or leaves), the player with the lowest id among
 * the rest adopts the bots where they stand; if two players host at once, the
 * lower id keeps the bots and the other drops its own and mirrors. The host keeps
 * the match at its "players" setting: a bot leaves when a person joins and comes
 * back when they go (at least one bot while alone, none needed with company).
 *
 * Gun game: the roster also carries each bot's place on the list, sent as soon as a place or a gun
 * changes; a mirror changes its gun in place. Messages from people in another match (the one before) are ignored.
 *
 * Solo (no room, or nobody else in a match) the player is simply the host and
 * sends nothing.
 *
 * API (used by Match, Player and Main)
 *   start(ctx), stop(), update(dt, ctx), onNet(from, msg), role()
 *   hit(bot, dmg, dir, zone, weaponName, fromPos) -> killed? (known at once only on the host)
 *   hitPeer(peer, dmg, bot, weaponName, fromPos, head)   a host bot shot another player
 *   onShot(bot, end, flags)                              a host bot fired (sent to the mirrors)
 *   botKill(bot, weaponName)                             a bot killed the local player
 *   peerShot(peer, suppressed)                           another player fired (host bots hear it)
 * ========================================================================== */
import * as THREE from 'three';
import { BOT_FLAGS, BSHOT_STRIDE, BSTATE_STRIDE, MAX_BOT_SHOTS, MAX_SYNCED_BOTS, MSG } from '@shared/protocol.js';
import { S } from '../core/state.js';
import { Net } from '../net/net.js';
import { GunGame } from '../match/gungame.js';
import { Match } from '../match/match.js';
import { Bots } from './bots.js';

const SEND_INTERVAL = 1 / 12;
const ROSTER_INTERVAL = 1;
const BALANCE_INTERVAL = 1;
const WAIT_TIME = 1.5;
const HOST_TIMEOUT = 3;

const G = S.game;
const B = {
  role: 'off',            // 'off' | 'wait' (looking for a host) | 'host' | 'mirror'
  host: null, heard: 0, waitT: 0,
  sendT: 0, rosterT: 0, rosterDirty: true, balanceT: 0, peerCount: 0, places: '',
  shots: []
};
const _v = new THREE.Vector3(), _end = new THREE.Vector3();

const now = () => performance.now() / 1000;
const me = () => Net.selfId() || '';
const cm = (v) => Math.round(v * 100);
const mrad = (a) => Math.round(Math.atan2(Math.sin(a), Math.cos(a)) * 1000);
const send = (ev, fields) => Net.send({ type: MSG.BEVENT, ev, ...fields });
const isHost = () => B.role === 'host';

/** How many bots the host keeps: the "players" setting minus the people in the match. */
function wanted() {
  const humans = 1 + Net.matchPeers().length;
  return Math.max(humans > 1 ? 0 : 1, Math.min(MAX_SYNCED_BOTS, G.players - humans));
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
/** A free-for-all match starts: wait for a host if others are already playing, else host. */
function start(ctx) {
  Bots.clear();
  Bots.setSkill(G.botSkill);
  Object.assign(B, { host: null, heard: now(), sendT: 0, rosterT: 0, rosterDirty: true, balanceT: 0, peerCount: 0 });
  B.shots.length = 0;
  if (Net.matchPeers().length) { B.role = 'wait'; B.waitT = WAIT_TIME; }
  else becomeHost(true, ctx);
}

/** The match is over for us (results or back to the menu): hand the bots over. */
function stop() {
  if (isHost() && Net.matchPeers().length) send('bye', {});
  B.role = 'off'; B.host = null;
  B.shots.length = 0;
}

function becomeHost(fresh, ctx) {
  B.role = 'host'; B.host = null;
  B.rosterDirty = true; B.balanceT = BALANCE_INTERVAL; B.sendT = 0;
  if (fresh) Bots.spawn(S.three.scene, wanted(), ctx, G.botSkill);
  else Bots.adopt();
}

/** The host went quiet or left: the lowest id among the rest takes over. */
function migrate(ctx) {
  const ids = Net.matchPeers().map((p) => p.id).filter((id) => id !== B.host).sort();
  const self = me();
  if (!self || !ids.length || self < ids[0]) { becomeHost(false, ctx); return; }
  B.host = ids[0];
  B.heard = now();   // give them time to start sending
}

// ---------------------------------------------------------------------------
// Per frame
// ---------------------------------------------------------------------------
function update(dt, ctx) {
  switch (B.role) {
    case 'wait':
      if ((B.waitT -= dt) <= 0) becomeHost(true, ctx);
      break;
    case 'mirror': {
      Bots.updateMirror(dt, ctx.cameraPos);
      const h = Net.peers.get(B.host);
      if (!h || !h.inMatch || now() - B.heard > HOST_TIMEOUT) migrate(ctx);
      break;
    }
    case 'host':
      if (!S.admin.freeze) Bots.update(dt, ctx);   // the admin panel's freeze: the bots stand still
      balance(dt, ctx);
      broadcast(dt);
      break;
  }
}

/** Keep the match at the host's player count, one bot at a time. */
function balance(dt, ctx) {
  if ((B.balanceT -= dt) > 0) return;
  B.balanceT = BALANCE_INTERVAL;
  const want = wanted(), list = Bots.list;
  if (list.length < want) { Bots.add(S.three.scene, ctx); B.rosterDirty = true; }
  else if (list.length > want) {
    // a dead bot leaves first (nobody sees it go), else the one with the fewest kills
    const out = list.find((b) => b.dead) || list.reduce((m, b) => (b.kills < m.kills ? b : m), list[0]);
    Bots.remove(out);
    B.rosterDirty = true;
  }
}

/** Send the snapshot (only when someone else is in the match). */
function broadcast(dt) {
  const peers = Net.matchPeers().length;
  if (peers !== B.peerCount) { B.peerCount = peers; B.rosterDirty = true; }   // a newcomer needs the roster now
  if (!peers) { B.shots.length = 0; return; }
  B.rosterT -= dt;
  if ((B.sendT -= dt) > 0) return;
  B.sendT = SEND_INTERVAL;
  const bots = Bots.list.slice(0, MAX_SYNCED_BOTS), b = [];
  for (const o of bots) {
    const flags = (o.dead ? BOT_FLAGS.dead : 0) | (o.crouch > 0.5 ? BOT_FLAGS.crouch : 0) |
      (o.side < 0 ? BOT_FLAGS.sideLeft : 0) | ((o.deathStyle & 3) << BOT_FLAGS.styleShift);
    b.push(o.id, cm(o.pos.x), cm(o.pos.y), cm(o.pos.z), mrad(o.yaw), Math.round(o.pitch * 1000),
      Math.max(0, Math.round(o.hp)), flags, o.kills, o.deaths);
  }
  if (G.mode === 'GG') {   // a bot moved on the list, or has another gun: the others need to know now
    const places = bots.map((o) => `${o.id} ${o.gg?.place} ${o.gg?.kills} ${o.nextWeapon || o.weaponId}`).join();
    if (places !== B.places) { B.places = places; B.rosterDirty = true; }
  }
  const msg = { type: MSG.BSTATE, t: Math.round(Math.max(0, G.timeLeft) * 10), b, s: B.shots.splice(0, MAX_BOT_SHOTS * BSHOT_STRIDE) };
  B.shots.length = 0;
  if (B.rosterDirty || B.rosterT <= 0) {
    msg.r = bots.map((o) => (G.mode === 'GG' ? [...Bots.rosterEntry(o), o.gg?.place ?? 0, o.gg?.kills ?? 0] : Bots.rosterEntry(o)));
    B.rosterDirty = false; B.rosterT = ROSTER_INTERVAL;
  }
  Net.send(msg);
}

// ---------------------------------------------------------------------------
// Hooks for the match (host side)
// ---------------------------------------------------------------------------
/** A host bot fired: queue it for the mirrors. */
function onShot(bot, end, flags) {
  if (!isHost() || !B.peerCount || B.shots.length >= MAX_BOT_SHOTS * BSHOT_STRIDE) return;
  B.shots.push(bot.id, cm(end.x), cm(end.y), cm(end.z), flags);
}

/** A host bot hit another real player: that player applies the damage. */
function hitPeer(peer, dmg, bot, weaponName, fromPos, head) {
  send('hit', { to: peer.id, id: bot.id, n: Math.max(1, Math.round(dmg)), kind: head ? 'head' : 'body', weaponName, x: fromPos.x, y: fromPos.y, z: fromPos.z });
}

/** Another player fired: the host's bots hear it like the local player's shots. */
function peerShot(peer, suppressed) {
  if (isHost()) Bots.hearNoise(peer.pos, suppressed ? 9 : 42);
}

// ---------------------------------------------------------------------------
// The local player against bots (every client)
// ---------------------------------------------------------------------------
/**
 * The local player hit a bot. On the host (or solo) the damage applies here and
 * the return value says whether it killed; a mirror sends it to the host and
 * learns about a kill from the host's `die` (Match.onPlayerKill then).
 */
function hit(bot, dmg, dir, zone, weaponName, fromPos) {
  if (B.role !== 'mirror') return Bots.damage(bot, dmg, S.player, dir, zone);
  if (bot.dead || !B.host) return false;
  bot.flinch = Math.min(1, bot.flinch + 0.55);
  const from = fromPos || S.player.pos;
  send('dmg', { to: B.host, id: bot.id, n: Math.max(1, Math.min(9999, Math.round(dmg))), kind: zone === 'head' ? 'head' : 'body', weaponName, x: from.x, y: from.y, z: from.z });
  return false;
}

/** A bot killed the local player: the bot's kill count (and its place in gun game) lives on the host. */
function botKill(bot, weaponName) {
  bot.kills++; bot.score += 100;   // a mirror shows it at once; the host's next snapshot confirms it
  if (B.role === 'mirror' && B.host) send('killed', { to: B.host, id: bot.id, weaponName });
}

// ---------------------------------------------------------------------------
// Network
// ---------------------------------------------------------------------------
function onNet(from, msg) {
  if (B.role === 'off') return;
  if (G.mode === 'GG' && !Net.matchPeers().some((p) => p.id === from)) return;   // (another match's bots)
  if (msg.type === MSG.BSTATE) { onState(from, msg); return; }
  const bot = Bots.byId(msg.id);
  switch (msg.ev) {
    case 'hit':       // a host bot hit us
      if (B.role === 'mirror' && from === B.host) {
        Match.damagePlayer(msg.n, bot || { name: 'Bot' }, msg.weaponName || 'Rifle', _v.set(msg.x, msg.y, msg.z), msg.kind === 'head');
      }
      break;
    case 'dmg': {     // another player hit one of our bots
      if (!isHost() || !bot || bot.dead) break;
      const attacker = Net.peers.get(from) || null;
      const dir = _v.set(bot.pos.x - msg.x, 0, bot.pos.z - msg.z);
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
      if (Bots.damage(bot, msg.n, attacker, dir.normalize(), msg.kind === 'head' ? 'head' : 'body')) {
        GunGame.kill(attacker, bot, msg.weaponName);   // (a knife sends our bot back; the killer moves themself)
        send('die', { id: bot.id, by: from, kind: msg.kind, weaponName: msg.weaponName });
      }
      break;
    }
    case 'die':       // the host says a bot died; if we shot it, the kill is ours
      if (msg.by && msg.by === me() && G.phase === 'playing') Match.onPlayerKill(bot || { name: 'Bot' }, msg.weaponName || 'Rifle', msg.kind === 'head');
      break;
    case 'killed':    // one of our bots killed another player
      if (isHost() && bot) { GunGame.kill(bot, Net.peers.get(from), msg.weaponName); bot.kills++; bot.score += 100; }
      break;
    case 'bye':
      if (B.role === 'mirror' && from === B.host) migrate(null);
      break;
  }
}

function onState(from, msg) {
  if (B.role === 'host') {
    if (!(from < me())) return;            // two hosts: the lower id keeps the bots
    Bots.clear();
  } else if (B.role === 'mirror' && B.host && B.host !== from) {
    const h = Net.peers.get(B.host);
    if (h && h.inMatch && B.host < from && now() - B.heard < HOST_TIMEOUT) return;
  }
  if (B.role !== 'mirror') Bots.clear();   // from 'wait' or a dropped host: start from the roster
  B.role = 'mirror'; B.host = from; B.heard = now();
  if (msg.r) applyRoster(msg.r);
  const rec = msg.b;
  for (let i = 0; i + BSTATE_STRIDE <= rec.length; i += BSTATE_STRIDE) {
    const bot = Bots.byId(rec[i]);
    if (!bot || !bot.mirror) continue;
    const flags = rec[i + 7];
    Bots.setMirrorState(bot, {
      x: rec[i + 1] / 100, y: rec[i + 2] / 100, z: rec[i + 3] / 100, yaw: rec[i + 4] / 1000, pitch: rec[i + 5] / 1000,
      hp: rec[i + 6], dead: !!(flags & BOT_FLAGS.dead), crouch: !!(flags & BOT_FLAGS.crouch),
      side: flags & BOT_FLAGS.sideLeft ? -1 : 1, deathStyle: (flags >> BOT_FLAGS.styleShift) & 3,
      kills: rec[i + 8], deaths: rec[i + 9]
    });
  }
  const shots = msg.s, cam = S.three.camera.position;
  for (let i = 0; i + BSHOT_STRIDE <= shots.length; i += BSHOT_STRIDE) {
    const bot = Bots.byId(shots[i]);
    if (bot && bot.mirror && bot.net) Bots.showShot(bot, _end.set(shots[i + 1] / 100, shots[i + 2] / 100, shots[i + 3] / 100), shots[i + 4], cam);
  }
  // One clock for everyone in the match
  if (G.phase === 'playing' && Math.abs(G.timeLeft - msg.t / 10) > 0.5) G.timeLeft = msg.t / 10;
}

/** Make our mirrors match the host's roster (ids, names, guns, looks). */
function applyRoster(roster) {
  const keep = new Set();
  const gun = G.mode === 'GG';   // (guns change there: the same bot takes the new one)
  for (const [id, name, weaponId, skin, tone, place = 0, kills = 0] of roster) {
    let bot = Bots.byId(id);
    if (bot && (!bot.mirror || bot.name !== name || (!gun && bot.weaponId !== weaponId))) { Bots.remove(bot); bot = null; }
    if (!bot) bot = Bots.addMirror(S.three.scene, { id, name, weaponId, skin, tone });
    if (gun) { Bots.setWeapon(bot, weaponId); GunGame.setPlace(bot, place, kills); }
    keep.add(bot);
  }
  for (const bot of [...Bots.list]) if (!keep.has(bot)) Bots.remove(bot);
}

export const BotSync = { start, stop, update, onNet, hit, hitPeer, onShot, botKill, peerShot, role: () => B.role };
