/* ==========================================================================
 * Zombies — co-op survival against rounds of zombies, on the bridge or at the airport (facade)
 * --------------------------------------------------------------------------
 * The usual shape of the genre, in an original setting, at night: every round
 * more zombies climb over the railings or barriers, stagger out of doors or
 * crawl up through holes in the road (each map's places are in places/).
 * Killing them earns points (most for a knife or a headshot, the same with
 * every gun; hits alone pay nothing); points buy guns off the wall racks, rolls of the loot crate,
 * perks, an overhaul of your gun at the bench, and clearing the debris that
 * closes the paid areas (the upper floors and the bus's upper deck on the
 * bridge; the jet bridge and the A350 at the airport). Zombies sometimes drop
 * power-ups for the whole team: Max Ammo, Insta-Kill, Kaboom, Double Points.
 * A player who goes down can be revived by a teammate before bleeding out;
 * after that they watch the others play (spectate.js), and a teammate can pay to bring them
 * back where they fell (bodies.js marks it);
 * alone, Second Wind gets you back up once. When nobody is left standing the
 * game is over, and the run is saved to the account's records.
 *
 * Co-op: everyone in the room who plays zombies shares one game. One of them,
 * the zombies host, simulates the horde and the rounds and sends `zstate` at
 * 10 Hz; the others mirror it. Hits on zombies go to the host (`zevent` hit),
 * which decides kills and tells everyone (`die`, with the killer's id for the
 * points). The host's zombies hurt other players with a targeted `hurt`. Doors,
 * crate rolls, power-up pickups and revives are events too. If the host stops
 * sending for ZM.hostTimeout seconds, the remaining player with the lowest id
 * takes the horde over where it stands; if two players host at once, the lower
 * id keeps it. A player joining mid-game waits briefly for the host, then gets
 * the round, the open doors, the crate's spot, and the power-ups and guns lying around.
 *
 * Players can drop their guns for each other (guns.js; the host says who gets one), and
 * choose which number key holds which weapon (the inventory).
 *
 * Points, perks and weapons are each player's own (points are shown to the
 * others through the `state` message's score).
 *
 * API
 *   init(scene), active()
 *   start(), leave(), update(dt)
 *   raycast(origin, dir, maxDist) -> { zombie, dist, zone, point } | null    gunfire
 *   damage(zombie, dmg, zone, gun) a hit by the local player ('head' | 'body' | 'limb' | 'knife' | 'blast');
 *                                 gun: what did it (a weapon id, 'frag', 'airstrike'), for the kills per gun
 *   meleeTarget(origin, fwd, range) -> zombie | null
 *   blast(pos, radius, damage, skip, gun)   the local player's explosion (skip: a zombie it leaves alone)
 *   hurt(amount, fromPos)         damage to the local player (downs instead of killing)
 *   interact()                    F: buy, open, take; true when F was a use (no melee)
 *   dropWeapon()                  put the gun in hand on the ground
 *   toggleInventory(), placeWeapon(n)   open or close it; with it open, the weapon in hand goes under number n
 *                                 (false: it is closed, so n is an ordinary weapon key)
 *   onNet(from, msg)              zstate / zevent from Net
 *   scoreboard(), results(), minimapDots()
 *   groundGuns()                  the dropped guns lying about (tests)
 *   screaming()                   how many sprinters are screaming now (tests)
 *   admin.points(n), perks(), killAll(), round(n), drop(kind), doors(), down()
 *                                 the admin panel (testing): each marks the run cheated, returns a note
 *   isHost()                      this client runs the horde
 *   showcase(poses | null)        menu art: draw posed zombies ([{ x, z, yaw, phase, speed, tier, attack }]),
 *                                 or hide them; does nothing while a game runs
 *   warm(until)                   get their models ready to be drawn, a little (World.warm); true once they are
 * ========================================================================== */
import * as THREE from 'three';
import { MSG } from '@shared/protocol.js';
import { Ambience } from '../audio/ambience.js';
import { Announcer } from '../audio/announcer.js';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { Input } from '../core/input.js';
import { Keybinds } from '../core/keybinds.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Effects } from '../effects/effects.js';
import { Match } from '../match/match.js';
import { Armoury } from '../match/armoury.js';
import { Progress } from '../match/progress.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { Viewmodel } from '../player/viewmodel.js';
import { UI } from '../ui/index.js';
import { World } from '../world/index.js';
import { Horde } from './horde.js';
import { draw, hideAll, initModels, modelsMade, modelsReady, newLook, raycastZombies, zombiesNear } from './model.js';
import { addDrop, clearDrops, drops, initDrops, removeDrop, updateDrops } from './powerups.js';
import { placesFor } from './places/index.js';
import { PERKS, POWERUPS, POWERUP_KINDS, SPAWN_JITTER, SPAWN_START, ZM, ammoPrice, killPoints, spawnDelay, zombiesInRound } from './rules.js';
import { hideBodies, initBodies, markBodies } from './bodies.js';
import { addGun, clearGuns, gunInView, guns, initGuns, removeGun, restingPlace, updateGuns } from './guns.js';
import { Spectate } from './spectate.js';
import * as St from './stations.js';

let P = null, scene = null, bodies = null;
const Z = {
  on: false, phase: 'idle',          // 'wait' (looking for a host) | 'break' | 'round' | 'over'
  round: 0, left: 0, toSpawn: 0, breakT: 0, spawnT: 0,
  host: null, waitT: 0, heardHost: 0, syncT: 0, synced: new Set(),
  dropSeq: 0, dropsThisRound: 0, picked: new Set(),
  instakillUntil: 0, doubleUntil: 0,
  points: 0, earned: 0, kills: 0, headshots: 0, downs: 0, revives: 0,
  down: null, out: false, revive: null, station: null, fallen: null, prompt: null,
  gun: null,                         // the dropped gun we look at
  taking: null,                      // { id, until }: one we asked the host for
  inv: null,                         // the inventory while open: { t, moved, held }
  crateRefunded: false, groanAt: 0, scrambleAt: 0, reported: false, best: null
};
const team = new Map();     // key ('self' | peer id) -> { key, pos, standing, name, peer }
const paid = new Map();     // peer id -> { ok }: teammates we paid to bring back, until they are up (or the points come back)
const INVENTORY_TIME = 5, INVENTORY_DONE = 1.2;   // seconds it stays open with nothing pressed, and after a move
const _fwd = new THREE.Vector3(), _a = new THREE.Vector3(), _v = new THREE.Vector3();

const now = U.now;
/** The current map's zombies places (start, racks, crate spots, doors…). */
const places = () => placesFor(World.mapId());
const isHost = () => Z.host === 'self';
const selfId = () => Net.selfId() || '';
const zmPeers = () => [...Net.peers.values()].filter((p) => p.inMatch && p.mode === 'zm');
const peerName = (id) => Net.peers.get(id)?.name || 'A teammate';
const solo = () => zmPeers().length === 0;
const send = (ev, o = {}) => Net.send({ type: MSG.ZEVENT, ev, ...o });
const standing = () => Z.on && !P.dead && !P.down && !Z.out && Z.phase !== 'over';
const clock = () => S.game.clock;   // match time (stops with a singleplayer pause); now() is for the network
const instakill = () => clock() < Z.instakillUntil;
const wname = (id) => Config.WEAPONS[id]?.name || id;

function init(s) {
  scene = s;
  bodies = initModels(s);
  initDrops(s);
  initBodies(s);
  initGuns(s);
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------
function start() {
  P = S.player;
  modelsReady().then(() => World.warm(bodies));   // (before the first of them walks in; the menu has done most of it already)
  St.buildStations(scene, World.mapId(), places());
  Object.assign(Z, {
    on: true, phase: 'wait', round: 0, left: 0, toSpawn: 0, breakT: 0, spawnT: 0,
    host: null, waitT: 1.2, heardHost: now(), syncT: 0,
    dropSeq: Math.floor(Math.random() * 9e6), dropsThisRound: 0, instakillUntil: 0, doubleUntil: 0,
    points: ZM.startPoints, earned: 0, kills: 0, headshots: 0, downs: 0, revives: 0,
    down: null, out: false, revive: null, station: null, fallen: null, gun: null, taking: null, inv: null, prompt: null,
    crateRefunded: false, groanAt: 0, scrambleAt: 0, reported: false, best: null
  });
  Z.synced.clear(); Z.picked.clear(); team.clear(); paid.clear();
  Horde.reset(); clearDrops(); clearGuns();
  St.resetStations(0);
  P.score = Z.points; P.kills = 0;
  const others = zmPeers();
  const start = places().start, sp = start[Math.min(others.length, start.length - 1)];
  Player.spawnAt({ x: sp.x, z: sp.z, yaw: 0 });
  P.grenades = ZM.grenades;
  Ambience.start();
  Net.beginRun();   // (the server notes when, to check the run at its end)
  if (!Net.code() || !others.length) becomeHost(true);
}

function leave() {
  if (!Z.on) return;
  if (Z.phase !== 'over' && (Z.round >= 2 || Z.kills > 0)) report();
  Z.on = false; Z.phase = 'idle'; Z.host = null;
  if (P.down) Player.setDowned(false);
  Spectate.stop();
  Horde.reset(); hideAll(); clearDrops(); clearGuns(); hideBodies();
  Z.inv = null; UI.inventory(null);
  St.setActive(false);
  Announcer.stop();
  Ambience.stop();
  updateScreams(0, true);
}

/** Take over the horde: a new game (fresh), or the game in progress when the host left. */
function becomeHost(fresh) {
  Z.host = 'self';
  Z.synced.clear();
  zmPeers().forEach((p) => Z.synced.add(p.id));    // they already share this game
  if (fresh || Z.phase === 'wait') {
    Object.assign(Z, { phase: 'break', breakT: ZM.firstBreak, round: 0, left: 0, toSpawn: 0 });
    UI.banner('Zombies', 'Hold out as long as you can. Points buy guns, perks and doors.');
    return;
  }
  Horde.adopt();
  Z.toSpawn = Math.max(0, Z.left - Horde.alive());
  if (Z.phase !== 'over') Z.phase = Z.left > 0 ? 'round' : 'break';
  if (Z.phase === 'break') Z.breakT = ZM.breakTime * 0.5;
  Z.spawnT = 1;
}

/** The host went quiet: the lowest id among the rest takes over. */
function migrate() {
  const me = selfId();
  const ids = zmPeers().map((p) => p.id).filter((id) => id !== Z.host).sort();
  if (!me || !ids.length || me < ids[0]) { becomeHost(false); return; }
  Z.host = ids[0];
  Z.heardHost = now();          // give them time to start sending
}

// ---------------------------------------------------------------------------
// Rounds (host) and their effects (everyone)
// ---------------------------------------------------------------------------
function startRound(n, players) {
  Object.assign(Z, { round: n, phase: 'round', toSpawn: zombiesInRound(n, players), spawnT: SPAWN_START, dropsThisRound: 0 });
  Z.left = Z.toSpawn;
  send('round', { n, kind: 'start' });
  roundStarted(n);
}

function endRound() {
  Z.phase = 'break'; Z.breakT = ZM.breakTime;
  send('round', { n: Z.round, kind: 'end' });
  roundEnded();
}

function roundStarted(n) {
  Sfx.play('round_start');
  UI.banner(`Round ${n}`, n === 1 ? places().intro : n % 5 === 0 ? 'They are getting faster' : '');
  if (n > 1 && standing()) P.grenades = Math.min(P.maxGrenades, P.grenades + 2);
  if (Z.out) respawn();
}

function roundEnded() {
  Sfx.play('round_end');
  if (!Z.out) Progress.round();   // (out and waiting for the next round: not survived)
  UI.banner(`Round ${Z.round} survived`, `Next round in ${ZM.breakTime} seconds`);
}

function gameOver(broadcast) {
  if (Z.phase === 'over') return;
  Z.phase = 'over';
  if (broadcast) send('over', { n: Z.round });
  Z.down = null; Z.revive = null;
  P.firing = false; P.ads = false;
  Sfx.play('game_over');
  report();
  const r = Math.max(1, Z.round);
  Match.finish({ headline: 'Game over', sub: `You survived ${r === 1 ? '1 round' : `${r} rounds`}`, win: false, delay: 4 });
}

/** Save the run to the account's records (online, logged in). */
function report() {
  if (Z.reported || Z.round < 1) return;
  Z.reported = true;
  if (P.cheated) return;   // admin tools (god mode, noclip) were used: the run doesn't count
  const run = { round: Math.max(1, Z.round), score: Math.min(Z.earned, 99_999_999), kills: Z.kills };
  Net.reportZombies(run).then((r) => {
    Z.best = r;
    if (r && S.game.phase === 'results') UI.resultsNote(recordNote(r));
  });
}

function recordNote(r) {
  if (r?.refused) return r.refused;
  if (!r || !r.best) return '';
  const b = r.best;
  return r.improved ? `New personal best: round ${b.round}, ${b.score.toLocaleString()} points` : `Your best: round ${b.round}, ${b.score.toLocaleString()} points`;
}

// ---------------------------------------------------------------------------
// Per frame
// ---------------------------------------------------------------------------
/** Everyone in this game, for the horde: stable objects so zombies can keep a target. */
function teamList() {
  let me = team.get('self');
  if (!me) { me = { key: 'self' }; team.set('self', me); }
  Object.assign(me, { pos: P.pos, prone: P.prone, standing: standing(), name: P.name, peer: null });
  const peers = zmPeers();
  for (const k of team.keys()) if (k !== 'self' && !peers.some((p) => p.id === k)) team.delete(k);
  peers.forEach((p) => {
    let t = team.get(p.id);
    if (!t) { t = { key: p.id }; team.set(p.id, t); }
    Object.assign(t, { pos: p.pos, prone: p.prone, standing: !p.dead && !p.down, name: p.name, peer: p });
  });
  return [...team.values()];
}

function update(dt) {
  if (!Z.on) return;
  const players = teamList();
  if (Z.phase === 'wait') { if ((Z.waitT -= dt) <= 0) becomeHost(true); }
  else if (Z.phase !== 'over') {
    if (isHost()) hostUpdate(dt, players);
    else {
      Horde.updateMirror(dt, groan);
      if (now() - Z.heardHost > ZM.hostTimeout) migrate();
    }
  }
  draw(Horde.list);
  updateScreams(dt, Z.phase === 'over');
  const seen = Spectate.target();   // (watching a teammate: their heartbeat, not ours)
  Ambience.update(dt, seen ? (seen.down ? 1 : 1 - seen.hp / ZM.playerHp) : P.down || P.dead ? 1 : 1 - P.hp / Math.max(1, P.maxHp));
  updateGuns(dt);
  updateInventory(dt);
  if (Z.phase === 'over') { hideBodies(); return; }
  updateLocal(dt, players);
  settlePaid(players);
  markBodies(players.filter((p) => canBuyBack(p)), S.three.camera.position);
  if (St.updateStations(dt) === 'crate-moved') UI.toast('The loot crate was airlifted somewhere else');
  if (St.crate.state === 'leaving' && St.crate.owner === 'self' && !Z.crateRefunded) {
    Z.crateRefunded = true;
    Z.points += ZM.boxPrice;
    UI.toast(`The crate is flying off: ${ZM.boxPrice} points back`);
  }
  const picked = updateDrops(dt, standing() ? P.pos : null);
  if (picked !== null) pick(picked, null, null);
  P.score = Z.points;
  hud(players);
}

function hostUpdate(dt, players) {
  if (S.admin.freeze) { share(dt, players); return; }   // the admin panel's freeze: no spawns, no moves, no clock
  if (Z.phase === 'break') {
    if ((Z.breakT -= dt) <= 0) startRound(Z.round + 1, players.length);
  } else if (Z.phase === 'round') {
    Z.spawnT -= dt;
    if (Z.toSpawn > 0 && Z.spawnT <= 0 && Horde.alive() < ZM.maxAlive) {
      Horde.spawn(Z.round, players);
      Z.toSpawn--;
      Z.spawnT = spawnDelay(Z.round) * U.rand(...SPAWN_JITTER);
    }
    if (Z.toSpawn === 0 && Horde.alive() === 0) endRound();
  }
  Horde.update(dt, { players, onAttack, onGroan: groan, onSwing });
  Z.left = Z.toSpawn + Horde.alive();
  // Nobody standing (a solo player getting up with Second Wind still counts)
  if (players.every((p) => !p.standing && !(p.key === 'self' && Z.down?.self))) { gameOver(true); return; }
  share(dt, players);
}

/** Host: the horde and the round for everyone else. A host that goes quiet loses the horde (ZM.hostTimeout). */
function share(dt, players) {
  syncNewcomers(players);
  if ((Z.syncT -= dt) <= 0 && Net.code()) {
    Z.syncT = ZM.syncInterval;
    Net.send({ type: MSG.ZSTATE, round: Z.round, left: Z.left, z: Horde.snapshot() });
  }
}

// One complete cry at a time, with a pause even when a whole crowd is running.
let caller = null, cryGap = 0;
function updateScreams(dt, silence = false) {
  if (silence) {
    caller?.voice.stop();
    caller = null;
    cryGap = 0;
    return;
  }
  const cam = S.three.camera.position;
  cryGap -= dt;
  let next = null, nearest = 45, scramble = null, closest = 18;
  for (const z of Horde.list) {
    if (z.dead) continue;
    const d = cam.distanceTo(z.pos);
    // Host and guests both animate the climb flag. Only sound its leading edge.
    if (z.anim.climb && !z.wasClimbing && d < closest) {
      scramble = z;
      closest = d;
    }
    z.wasClimbing = z.anim.climb;
    if (z.tier !== 1 && z.tier !== 2) continue;
    if (z.cryWait == null) z.cryWait = 0.4 + Math.random() * 2.2;
    if (z.anim.speed > 2.3 && (z.cryWait -= dt) <= 0 && d < nearest) {
      next = z;
      nearest = d;
    }
  }
  if (scramble && now() >= Z.scrambleAt) {
    const rising = isHost() ? scramble.state === 'rise' : !!(scramble.net?.flags & 16);
    Sfx.play(rising ? 'z_rise' : 'z_climb', { pos: scramble.pos });
    Z.scrambleAt = now() + 0.75;
  }
  if (!caller && next && cryGap <= 0) {
    const voice = Sfx.scream({ shrill: next.tier === 2 });
    if (voice) caller = { z: next, voice, elapsed: 0, duration: 1.2 + Math.random() * 1.2 };
  }
  if (!caller) return;
  const { z, voice, duration } = caller;
  caller.elapsed += dt;
  if (caller.elapsed >= duration || z.dead || !Horde.list.includes(z) || cam.distanceTo(z.pos) >= 45 ||
      (z.anim.speed <= 0.9 && z.anim.attack < 0)) {
    voice.stop();
    z.cryWait = 4 + Math.random() * 5;
    caller = null;
    cryGap = 2 + Math.random() * 2;
    return;
  }
  const k = Math.min(1, caller.elapsed / duration * 1.1);
  voice.set(_v.set(z.pos.x, z.pos.y + 1.5, z.pos.z), Math.sin(Math.PI * k) ** 2);
}

/** Host: bring players who just joined the game up to date. */
function syncNewcomers(players) {
  for (const id of Z.synced) if (!players.some((p) => p.key === id)) Z.synced.delete(id);
  for (const p of players) {
    if (p.key === 'self' || Z.synced.has(p.key)) continue;
    Z.synced.add(p.key);
    send('start', { to: p.key, n: Z.round, kind: Z.phase === 'round' ? 'round' : 'break' });
    send('boxmove', { to: p.key, n: St.crate.spot });
    St.openDoorIds().forEach((id) => send('door', { to: p.key, kind: id }));
    drops.forEach((d) => send('drop', { to: p.key, id: d.id, kind: d.kind, x: d.pos.x, z: d.pos.z, n: Math.round(d.pos.y * 100) }));
    guns.forEach((g) => sendGun(g, p.key));
  }
}

function onAttack(z, t) {
  Sfx.play('z_swipe', { pos: z.pos });
  if (t.key === 'self') hurt(ZM.attackDamage, z.pos);
  else send('hurt', { to: t.key, n: ZM.attackDamage, x: z.pos.x, z: z.pos.z });
}
function onSwing(z) { if (Math.random() < 0.6) Sfx.play('z_snarl', { pos: z.pos }); }

/**
 * Zombie moans, roughly one a second at most, only from zombies within earshot. A runner or sprinter
 * crying out doesn't moan (updateScreams); a bloater gurgles.
 */
function groan(z) {
  const t = now();
  if (caller?.z === z) return;
  if (t < Z.groanAt || S.three.camera.position.distanceTo(z.pos) > 30) return;
  Z.groanAt = t + 0.85 + Math.random() * 0.65;
  Sfx.play(z.tier === 3 ? 'z_gurgle' : 'z_groan', { pos: _v.set(z.pos.x, z.pos.y + 1.5, z.pos.z) });
}

/** Downed timers, reviving teammates, the use prompt. */
function updateLocal(dt, players) {
  if (Z.down) {
    Z.down.t -= dt;
    if (Z.down.t <= 0) { if (Z.down.self) standUp(null); else bleedOut(); }
  }
  let target = null;
  if (standing() && S.game.phase === 'playing' && !S.game.paused) {
    let bd = ZM.reviveRange;
    players.forEach((p) => {
      if (!p.peer || !p.peer.down || p.peer.dead) return;
      const d = p.pos.distanceTo(P.pos);
      if (d < bd) { bd = d; target = p; }
    });
  }
  const need = P.perks.has('wind') ? ZM.reviveTimeFast : ZM.reviveTime;
  if (target && Input.held('use')) {
    if (!Z.revive || Z.revive.id !== target.key) Z.revive = { id: target.key, t: 0 };
    Z.revive.t += dt;
    if (Z.revive.t >= need) {
      send('revive', { to: target.key });
      Z.revives++;
      Sfx.play('revive');
      UI.toast(`You revived ${target.name}`);
      Z.revive = null;
    }
  } else Z.revive = null;

  Z.station = null; Z.fallen = null; Z.gun = null;
  if (!standing()) Z.prompt = null;
  else if (target) Z.prompt = { use: true, text: `Hold ${useKey()} to revive ${target.name}`, progress: Z.revive ? Z.revive.t / need : 0 };
  else {
    _fwd.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    Z.station = St.nearestStation(S.three.camera.position, _fwd);
    const text = Z.station && stationText(Z.station);
    Z.prompt = text ? { use: text.startsWith(`${useKey()} · `), text, progress: null } : null;
    if (!Z.prompt) {
      Z.gun = gunInView(S.three.camera.position, S.three.camera.getWorldDirection(_v));
      if (Z.gun) Z.prompt = { use: true, text: gunText(Z.gun), progress: null };
    }
    if (!Z.prompt) {   // (a station you face comes first: a body beside it must not hide it)
      let bd = ZM.reviveRange;
      players.forEach((p) => { const d = canBuyBack(p) ? p.pos.distanceTo(P.pos) : 1e9; if (d < bd) { bd = d; Z.fallen = p; } });
      if (Z.fallen) Z.prompt = { use: true, text: `${useKey()} · Bring back ${Z.fallen.name} · ${ZM.buyBack}`, progress: null };
    }
  }
}

// ---------------------------------------------------------------------------
// The local player: hurt, down, revive, bleed out
// ---------------------------------------------------------------------------
function hurt(amount, from) {
  if (!standing() || S.game.phase !== 'playing' || P.god) return;
  P.hp = Math.max(0, P.hp - amount);
  P.lastDamageAt = clock();
  P.punchPitch += 0.03; P.punchYaw += (Math.random() - 0.5) * 0.05;
  let rel = 0;
  if (from) {
    const dx = from.x - P.pos.x, dz = from.z - P.pos.z;
    rel = Math.atan2(dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw), -dx * Math.sin(P.yaw) - dz * Math.cos(P.yaw));
  }
  UI.damage(rel, amount / 40);
  Sfx.play('hurt');
  if (P.hp <= 0) goDown();
}

function goDown() {
  Z.downs++;
  const hadWind = P.perks.has('wind');
  P.perks.clear();
  P.maxHp = ZM.playerHp;
  Player.setDowned(true);
  Sfx.play('down');
  if (solo()) {
    if (!hadWind) { gameOver(isHost()); return; }
    Z.down = { t: ZM.selfRevive, total: ZM.selfRevive, self: true };
  } else Z.down = { t: ZM.bleedOut, total: ZM.bleedOut, self: false };
}

function standUp(byName) {
  Z.down = null;
  Player.setDowned(false);
  P.hp = P.maxHp; P.lastDamageAt = clock();
  Sfx.play('revive');
  UI.banner(byName ? 'Revived' : 'Back on your feet', byName ? `${byName} got you up` : 'Second Wind is used up');
}

function bleedOut() {
  Z.down = null; Z.out = true;
  Player.setDowned(false);
  P.dead = true; P.hp = 0; P.firing = false; P.ads = false;
  Player.stopActions();
  Viewmodel.setVisible(false);
  UI.scope(false); UI.crosshair(false); UI.progress(null); UI.hint(null);
  UI.death({ killer: 'The horde', detail: 'You bled out. A teammate can pay to bring you back, or you return next round.' });
}

/** Back in the game after bleeding out, with a pistol: next to a teammate, or where we fell (a teammate paid). */
function respawn(whereFell = false) {
  Z.out = false;
  Player.setupZombies();
  if (whereFell) {
    Player.spawnAt({ x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw });
    Object.assign(P, { crouching: true, crouchAmt: 1 });   // gets up from the ground, if there is room to stand
    P.grenades = ZM.grenades; P.lastDamageAt = clock();
    UI.death(null);
    return;
  }
  const mate = teamList().find((p) => p.key !== 'self' && p.standing && p.pos.y < 0.5);
  const sp = (mate && World.nearestFreePoint(mate.pos.x + 1.2, mate.pos.z)) || places().start[0];
  Player.spawnAt({ x: sp.x, z: sp.z, yaw: P.yaw });
  P.grenades = ZM.grenades;
  UI.death(null);
}

// ---------------------------------------------------------------------------
// Buying back a teammate who bled out
// ---------------------------------------------------------------------------
const canBuyBack = (p) => !!p.peer?.dead && !paid.has(p.key);

function buyBack(p) {
  if (!canBuyBack(p) || !spend(ZM.buyBack)) return;
  paid.set(p.key, { ok: false });
  send('buyback', { to: p.key, kind: 'pay' });
}

function refund(id, why) {
  if (!paid.delete(id)) return;
  Z.points += ZM.buyBack;
  UI.toast(`${why}: ${ZM.buyBack} points back`);
}

/** Forget the ones who are up again; the points come back for one who left before answering. */
function settlePaid(players) {
  for (const [id, b] of paid) {
    const p = players.find((x) => x.key === id);
    if (b.ok ? !p?.peer.dead : !p) { if (b.ok) paid.delete(id); else refund(id, 'They left the game'); }
  }
}

function onBuyBack(from, kind) {
  if (kind === 'pay') {
    const ok = Z.out && Z.phase !== 'over';
    if (ok) {
      respawn(true);
      Sfx.play('revive');
      UI.banner('Back in the fight', `${peerName(from)} paid to bring you back`);
    }
    send('buyback', { to: from, kind: ok ? 'ok' : 'late' });
  } else if (kind === 'late') refund(from, `${peerName(from)} was already back`);
  else if (kind === 'ok' && paid.has(from)) {
    paid.get(from).ok = true;
    Sfx.play('revive');
    UI.toast(`${peerName(from)} is back`);
  }
}

// ---------------------------------------------------------------------------
// Dropping guns and picking them up. The zombies host decides who gets one, so two players
// pressing at once never both do.
// ---------------------------------------------------------------------------
const sendGun = (g, to) => send('gundrop', { id: g.id, kind: g.weapon, x: g.pos.x, y: g.pos.y, z: g.pos.z, yaw: g.yaw, mag: g.mag, res: g.reserve, up: g.up, skin: g.skin, ...(to ? { to } : {}) });

/** Put a gun (a slot of the inventory) on the ground, on every screen. */
function layDown(slot, at, yaw) {
  const id = 1 + Math.floor(Math.random() * 9_999_998);
  if (!addGun({ id, weapon: slot.id, ...at, yaw, mag: slot.mag, reserve: slot.reserve, up: slot.up, skin: Armoury.look(slot.id)?.skin || '' })) return;
  sendGun(guns[guns.length - 1]);
  Sfx.play('mag_in', { pos: _v.copy(at) });
}

function dropWeapon() {
  if (!standing() || S.game.phase !== 'playing') return;
  const slot = Player.dropWeapon();
  if (slot) layDown(slot, restingPlace(P.pos, P.yaw), P.yaw + Math.PI / 2 + U.rand(-0.4, 0.4));
}

const gunName = (g) => wname(g.weapon || g.id) + (g.up ? ' Mk II' : '');
function gunText(g) {
  const old = P.slots[Player.slotFor(g.weapon)], ammo = `${g.mag} / ${g.reserve}`;
  return old ? `${useKey()} · Swap your ${gunName(old)} for the ${gunName(g)} · ${ammo}` : `${useKey()} · Take the ${gunName(g)} · ${ammo}`;
}

function askForGun(g) {
  if (P.throwT > 0) return;
  if (isHost()) { handOver(g.id, selfId()); return; }
  if (!Z.host || (Z.taking && now() < Z.taking.until)) return;   // (one at a time; ask again if the host went quiet)
  Z.taking = { id: g.id, until: now() + 1.5 };
  send('guntake', { to: Z.host, id: g.id });
}

/** Host: the first to ask gets the gun; anyone after that is told it is gone. */
function handOver(id, who) {
  if (!guns.some((g) => g.id === id)) { if (who !== selfId()) send('guntaken', { to: who, id }); return; }
  send('guntaken', { id, by: who });
  gunTaken(id, who);
}

/** A gun left the ground: into our hands if it was ours to take. */
function gunTaken(id, who) {
  if (Z.taking?.id === id) Z.taking = null;
  const g = removeGun(id);
  if (!g || who !== selfId()) return;
  const slot = { id: g.weapon, mag: g.mag, size: Player.fullSize(g.weapon, g.up), reserve: g.reserve, up: g.up };
  const old = standing() ? Player.takeWeapon(slot) : slot;   // (we went down before the host answered: it stays there)
  if (old) layDown(old, { x: g.pos.x, y: g.pos.y, z: g.pos.z }, g.yaw);
}

// ---------------------------------------------------------------------------
// The inventory: which number key holds which weapon
// ---------------------------------------------------------------------------
function toggleInventory() {
  if (standing() && S.game.phase === 'playing') Z.inv = Z.inv ? null : { t: INVENTORY_TIME, moved: false, held: P.activeSlot };
}

/** A number key with the inventory open: the weapon in hand goes there. False when the key is an ordinary one. */
function placeWeapon(n) {
  if (!Z.inv || Z.inv.moved) return false;
  if (Player.placeWeapon(n)) { Z.inv.moved = true; Z.inv.t = INVENTORY_DONE; Sfx.play('switch'); }
  return true;
}

function updateInventory(dt) {
  if (Z.inv) {
    if (Z.inv.held !== P.activeSlot) { Z.inv.held = P.activeSlot; if (!Z.inv.moved) Z.inv.t = INVENTORY_TIME; }
    if (!standing() || (Z.inv.t -= dt) <= 0) Z.inv = null;
  }
  if (!Z.inv) { UI.inventory(null); return; }
  const rows = P.order.map((n, i) => {
    const s = P.slots[n], w = s && Config.WEAPONS[s.id];
    return { slot: n, key: Keybinds.name(`slot${i + 1}`), name: s ? gunName(s) : '', ammo: w && !w.isMelee && !w.thrown ? `${s.mag} / ${s.reserve}` : '', on: n === P.activeSlot };
  }).filter((r) => r.slot !== 4 || r.name);
  UI.inventory({ rows, note: Z.inv.moved ? 'Moved' : 'Press a number to put the weapon in your hand there' });
}

// ---------------------------------------------------------------------------
// Hitting zombies
// ---------------------------------------------------------------------------
const raycast = (o, d, maxDist) => (Z.on ? raycastZombies(Horde.list, o, d, maxDist) : null);

let last = null;   // a guest's last hit ({ gun, tier }), for a kill whose zombie is already gone

/** A hit by the local player. Returns true if it killed (known at once only on the host). */
function damage(z, dmg, zone, gun, from = P.pos) {
  if (!Z.on || !z || z.dead || !Z.host || Z.phase === 'over') return false;
  const head = zone === 'head';
  if (isHost()) {
    const killed = Horde.damage(z, instakill() ? z.hp + 1 : dmg, { from, zone });
    if (killed) zombieDied(z, 'self', zone, gun);
    else { UI.hitmarker(head, false); Sfx.play(head ? 'headshot' : 'hit'); }
    return killed;
  }
  Horde.react(z, dmg, { from, zone });
  z.lastGun = gun; last = { gun, tier: z.tier };   // the host only tells us that we killed it
  send('hit', { to: Z.host, id: z.id, n: Math.round(Math.min(dmg, 9e6)), kind: zone });
  UI.hitmarker(head, false); Sfx.play(head ? 'headshot' : 'hit');
  return false;
}

/** The closest zombie in a cone in front of the player, for the knife. */
function meleeTarget(origin, fwd, range) {
  if (!Z.on) return null;
  let best = null, bd = range;
  for (const z of Horde.list) {
    if (z.dead || !z.hb) continue;
    _v.copy(z.hb.body[1]).sub(origin);
    const d = _v.length();
    if (d >= bd || fwd.dot(_v.multiplyScalar(1 / d)) <= 0.5) continue;
    // the blade doesn't reach through a wall or a closed debris pile (its chest or its head must be clear)
    if (!World.lineClear(origin, z.hb.body[1]) && !World.lineClear(origin, z.hb.head)) continue;
    bd = d; best = z;
  }
  return best;
}

/** The local player's explosion (grenade, airstrike, a Zephyr bolt's burst: skip is the zombie it hit). */
function blast(pos, radius, dmg, skip = null, gun = 'frag') {
  if (!Z.on) return;
  const r = radius + 0.4;
  _a.copy(pos); _a.y += 0.35;
  zombiesNear(Horde.list, pos, r).forEach(({ zombie, dist }) => {
    if (zombie !== skip && World.lineClear(_a, zombie.hb.body[1])) damage(zombie, dmg * Math.pow(Math.max(0, 1 - dist / r), 0.6), 'blast', gun, pos);
  });
}

/** Host: a zombie died. Points for its killer, maybe a power-up, and tell everyone. A bloater bursts. */
function zombieDied(z, killer, zone, gun) {
  if (z.tier !== 3) Sfx.play('z_die', { pos: z.pos });
  maybeDrop(z);
  if (killer === 'self') credit(zone, gun, z.tier);
  send('die', { id: z.id, by: killer === 'self' ? selfId() : killer, kind: zone || 'body' });
  if (z.tier === 3) burst(z, killer, gun);
}

/**
 * A bloater died: it bursts (on every client: the host's zombieDied, the others' `die`). Gore, bile
 * and a sick cloud; this player is hurt if close with nothing solid between (each client its own);
 * on the host the zombies round it are hurt too, and those it kills count for the bloater's killer
 * (a bloater among them bursts in turn).
 */
function burst(z, killer, gun) {
  z.burst = true;
  const R = ZM.bloat.radius, at = new THREE.Vector3(z.pos.x, z.pos.y + 1.1, z.pos.z);
  const me = _v.set(P.pos.x, P.pos.y + (P.prone ? Config.PHYS.chestProne : 1), P.pos.z), d = at.distanceTo(me);
  Effects.bloaterBurst(at, Math.max(0, 1 - d / 12) * 0.6);
  Sfx.play('z_burst', { pos: at });
  if (d < R && standing() && World.lineClear(at, me)) hurt(Math.round(ZM.bloat.playerDamage * (1 - d / R)), at);
  if (!isHost()) return;
  zombiesNear(Horde.list, at, R).forEach(({ zombie, dist }) => {
    if (zombie === z || zombie.dead || !World.lineClear(at, zombie.hb.body[1])) return;
    if (Horde.damage(zombie, ZM.bloat.zombieDamage * (1 - dist / R), { from: at, zone: 'blast' })) zombieDied(zombie, killer, 'blast', gun);
  });
}

function credit(zone, gun, tier) {
  Progress.kill(gun, zone === 'head', 'zombie');
  Z.kills++; P.kills = Z.kills;
  if (zone === 'head') Z.headshots++;
  gain(killPoints(zone, tier === 3));
  UI.hitmarker(zone === 'head', true);
  Sfx.play('kill');
}

/** Earn points (doubled under Double Points); returns what was added. */
function gain(n) {
  const k = clock() < Z.doubleUntil ? 2 : 1;
  Z.points += n * k; Z.earned += n * k;
  UI.zombiesPoints(n * k);
  return n * k;
}

function spend(price) {
  if (Z.points < price) { Sfx.play('deny'); UI.toast(`Not enough points: ${price.toLocaleString()} needed`); return false; }
  Z.points -= price;
  Sfx.play('buy');
  return true;
}

// ---------------------------------------------------------------------------
// Power-ups
// ---------------------------------------------------------------------------
function maybeDrop(z) {
  if (Z.dropsThisRound >= ZM.maxDrops || Math.random() > ZM.dropChance) return;
  const b = World.bounds;
  if (z.pos.x < b.minX + 0.8 || z.pos.x > b.maxX - 0.8 || z.pos.z < b.minZ + 0.8 || z.pos.z > b.maxZ - 0.8 || z.anim.yOff < -0.5) return;   // still coming in / below the deck
  Z.dropsThisRound++;
  const kind = POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)];
  const id = Z.dropSeq = (Z.dropSeq + 1) % 9_999_999;
  const y = Math.max(0, z.pos.y);
  addDrop(id, kind, z.pos.x, z.pos.z, y);
  Sfx.play('pu_spawn', { pos: z.pos });
  send('drop', { id, kind, x: z.pos.x, z: z.pos.z, n: Math.round(y * 100) });
}

/** A power-up was picked up: by us (who = null, we tell the others) or by teammate `who`. */
function pick(id, kindHint, who) {
  if (Z.picked.has(id)) return;
  Z.picked.add(id);
  const d = removeDrop(id);
  const kind = d ? d.kind : kindHint;
  if (!POWERUPS[kind]) return;
  if (!who) send('pick', { id, kind });
  const t = clock();
  Sfx.play(`pu_${kind}`);
  Announcer.say(POWERUPS[kind].say, { delay: kind === 'kaboom' ? 0.6 : 0.25 });
  UI.banner(POWERUPS[kind].label, who ? `Picked up by ${who}` : '');
  if (kind === 'maxammo') Player.refillAmmo();
  else if (kind === 'instakill') Z.instakillUntil = t + ZM.powerTime;
  else if (kind === 'double') Z.doubleUntil = t + ZM.powerTime;
  else if (kind === 'kaboom') {
    UI.flash(0.85); Effects.addShake(0.7);
    if (isHost()) Horde.list.forEach((z) => { if (!z.dead) Horde.kill(z); });
    gain(ZM.kaboomBonus);
  }
}

// ---------------------------------------------------------------------------
// Stations: racks, perks, the crate, the bench, doors
// ---------------------------------------------------------------------------
const perkPrice = (id) => (id === 'wind' && !solo() ? PERKS.wind.coopPrice : PERKS[id].price);
const ownerName = (key) => (key === 'self' ? 'Your' : `${peerName(key)}'s`);

/** The use key's name: a station's text that starts with it is something to use (Z.prompt.use). */
const useKey = () => Keybinds.name('use');

function stationText(st) {
  switch (st.kind) {
    case 'rack': {
      const r = st.rack, slot = Player.findWeapon(r.id);
      if (!slot) return `${useKey()} · Buy ${wname(r.id)} · ${r.price}`;
      return Player.ammoFull(slot) ? `${wname(r.id)}: ammo full` : `${useKey()} · Ammo for ${wname(r.id)} · ${ammoPrice(r, slot.up)}`;
    }
    case 'perk': {
      const m = st.machine;
      return P.perks.has(m.id) ? `${m.perk.name}: you have it` : `${useKey()} · ${m.perk.name} · ${perkPrice(m.id)} — ${m.perk.desc}`;
    }
    case 'crate': {
      const c = St.crate;
      if (c.state === 'idle') return `${useKey()} · Loot crate: a random weapon · ${ZM.boxPrice}`;
      if (c.state === 'offer') return c.owner === 'self' ? `${useKey()} · Take the ${wname(c.weaponId)}` : `${ownerName(c.owner)} weapon`;
      return null;
    }
    case 'bench': {
      const b = St.bench;
      if (b.state === 'working') return 'Overhauling…';
      if (b.state === 'ready') return `${useKey()} · Take the ${wname(b.weaponId)} Mk II`;
      const slot = Player.currentSlot(), w = Player.currentWeapon();
      if (!slot || w.isMelee || w.thrown) return `Hold a gun to overhaul it · ${ZM.upgradePrice}`;
      if (slot.up) return `This ${w.name} is already overhauled`;
      return `${useKey()} · Overhaul the ${w.name}: double damage, bigger magazine · ${ZM.upgradePrice}`;
    }
    case 'door': return `${useKey()} · Clear the debris to ${st.door.name} · ${st.door.price}`;
    default: return null;
  }
}

/** F pressed: use the station in front of us. True when F is a use key here (a prompt that
 * asks for F: a purchase, or a downed teammate to revive), so it doesn't also stab. Prompts that
 * only inform ("ammo full", "you have it") leave F as the knife. */
function interact() {
  if (!standing() || S.game.phase !== 'playing' || !Z.prompt?.use) return false;
  if (Z.gun) { askForGun(Z.gun); return true; }
  if (Z.fallen) { buyBack(Z.fallen); return true; }
  const st = Z.station;
  if (!st) return true;   // the revive prompt: holding F is read in updateLocal
  if (st.kind === 'rack') buyRack(st.rack);
  else if (st.kind === 'perk') buyPerk(st.machine);
  else if (st.kind === 'crate') useCrate();
  else if (st.kind === 'bench') useBench();
  else if (st.kind === 'door') { if (!St.isDoorOpen(st.door.id) && spend(st.door.price)) openDoor(st.door.id, true); }
  return true;
}

function buyRack(r) {
  const slot = Player.findWeapon(r.id);
  if (slot) {
    if (Player.ammoFull(slot) || !spend(ammoPrice(r, slot.up))) return;
    Player.fillAmmo(slot);
    UI.toast(`Ammo for the ${wname(r.id)}`);
    return;
  }
  if (spend(r.price)) Player.giveWeapon(r.id, false);
}

function buyPerk(m) {
  if (P.perks.has(m.id) || !spend(perkPrice(m.id))) return;
  P.perks.add(m.id);
  if (m.id === 'armour') { P.maxHp = ZM.armourHp; P.hp = Math.min(P.maxHp, P.hp + ZM.armourHp - ZM.playerHp); }
  St.dispense(m);
  Sfx.play('perk');
  UI.banner(m.perk.name, m.perk.desc);
}

function useCrate() {
  const c = St.crate;
  if (c.state === 'offer' && c.owner === 'self') {
    const id = St.takeCrateWeapon();
    send('box', { kind: 'take' });
    Player.giveWeapon(id, false);
    return;
  }
  if (c.state !== 'idle' || !spend(ZM.boxPrice)) return;
  const move = St.crateShouldMove();
  const result = move ? 'move' : St.crateWeapon(Player.ownedWeapons());
  const spots = places().crateSpots.map((_, i) => i).filter((i) => i !== c.spot && St.zoneOpen(places().crateSpots[i].zone));
  const next = move ? spots[Math.floor(Math.random() * spots.length)] : c.spot;
  St.rollCrate('self', result, next);
  Z.crateRefunded = false;
  send('box', { kind: result, n: next });
}

function useBench() {
  const b = St.bench;
  if (b.state === 'ready') {
    const id = St.takeBenchWeapon();
    Player.giveWeapon(id, true);
    UI.banner(`${wname(id)} Mk II`, 'Double damage, bigger magazine, more ammo');
    return;
  }
  if (b.state !== 'idle') return;
  const slot = Player.currentSlot(), w = Player.currentWeapon();
  if (!slot || w.isMelee || w.thrown || slot.up || !spend(ZM.upgradePrice)) return;
  Player.removeWeapon(P.activeSlot);
  St.startBench(slot.id, true);
}

function openDoor(id, mine) {
  if (!St.openDoor(id)) return;
  const d = places().doors.find((x) => x.id === id), { box: [x0, x1, z0, z1], y0 = 0 } = d.piles[0];
  Sfx.play('door', { pos: _v.set((x0 + x1) / 2, y0 + 1, (z0 + z1) / 2) });
  if (mine) send('door', { kind: id });
  else UI.toast(`The way to ${d.name} is open`);
}

// ---------------------------------------------------------------------------
// Admin panel (testing): each marks the run as cheated (no record) and returns a note for a toast
// ---------------------------------------------------------------------------
const admin = {
  points(n) {
    P.cheated = true;
    Z.points += n;
    UI.zombiesPoints(n);
    return `+${n.toLocaleString()} points`;
  },
  perks() {
    P.cheated = true;
    Object.keys(PERKS).forEach((id) => P.perks.add(id));
    P.maxHp = ZM.armourHp; P.hp = ZM.armourHp;   // Armour Plating
    Sfx.play('perk');
    return 'Every perk';
  },
  /** Every zombie standing dies (by our hand: the points are ours). */
  killAll() {
    P.cheated = true;
    const live = Horde.list.filter((z) => !z.dead);
    live.forEach((z) => damage(z, 9e6, 'body'));
    return `${live.length} zombie${live.length === 1 ? '' : 's'} killed`;
  },
  /** Start round n now (host only: the round is the host's). */
  round(n) {
    if (!isHost()) return 'Only the game\'s host can change the round';
    if (Z.phase === 'over') return null;
    P.cheated = true;
    n = U.clamp(Math.round(n) || 1, 1, 99);
    Horde.list.forEach((z) => { if (!z.dead) Horde.kill(z); });
    startRound(n, teamList().length);
    return `Round ${n}`;
  },
  /** A power-up two metres ahead (everyone sees it, as if a zombie had dropped it). */
  drop(kind) {
    if (!POWERUPS[kind] || !standing()) return null;
    P.cheated = true;
    const id = 5_000_000 + Math.floor(Math.random() * 4_000_000);   // clear of the host's own numbering
    const x = P.pos.x - Math.sin(P.yaw) * 2, z = P.pos.z - Math.cos(P.yaw) * 2, y = Math.max(0, P.pos.y);
    addDrop(id, kind, x, z, y);
    Sfx.play('pu_spawn', { pos: _v.set(x, y, z) });
    send('drop', { id, kind, x, z, n: Math.round(y * 100) });
    return POWERUPS[kind].label;
  },
  /** Open every door, or only the one with this id. */
  doors(only = null) {
    P.cheated = true;
    const shut = places().doors.filter((d) => !St.isDoorOpen(d.id) && (!only || d.id === only));
    shut.forEach((d) => openDoor(d.id, true));
    return shut.length ? `${shut.length} door${shut.length === 1 ? '' : 's'} opened` : 'Every door was open';
  },
  /** Go down, to test the downed state and revives (solo without Second Wind, that ends the run). */
  down() {
    if (!standing()) return null;
    P.cheated = true;
    goDown();
    return 'Down';
  }
};

// ---------------------------------------------------------------------------
// Network
// ---------------------------------------------------------------------------
function onNet(from, msg) {
  if (!Z.on) return;
  if (msg.type === MSG.ZSTATE) { onState(from, msg); return; }
  switch (msg.ev) {
    case 'hit': {
      if (!isHost()) break;
      const z = Horde.byId(msg.id);
      if (z && !z.dead && Horde.damage(z, instakill() ? z.hp + 1 : msg.n, { from: Net.peers.get(from)?.pos, zone: msg.kind })) zombieDied(z, from, msg.kind);
      break;
    }
    case 'die': {
      const z = Horde.byId(msg.id);
      if (z && z.tier === 3 && !z.burst) { Horde.kill(z); burst(z, msg.by); }   // even if a snapshot said dead first
      else if (z && !z.dead) { Horde.kill(z); Sfx.play('z_die', { pos: z.pos }); }
      if (msg.by && msg.by === selfId()) credit(msg.kind, z?.lastGun ?? last?.gun, z ? z.tier : last?.tier);
      break;
    }
    case 'drop':
      if (!drops.some((d) => d.id === msg.id) && !Z.picked.has(msg.id)) {
        addDrop(msg.id, msg.kind, msg.x, msg.z, msg.n / 100);
        Sfx.play('pu_spawn', { pos: _v.set(msg.x, msg.n / 100, msg.z) });
      }
      break;
    case 'pick': pick(msg.id, msg.kind, peerName(from)); break;
    case 'round':
      if (msg.kind === 'start' && (msg.n !== Z.round || Z.phase !== 'round')) { Z.round = msg.n; Z.phase = 'round'; roundStarted(msg.n); }
      else if (msg.kind === 'end' && Z.phase === 'round') { Z.phase = 'break'; roundEnded(); }
      break;
    case 'over': if (!isHost()) gameOver(false); break;
    case 'door': openDoor(msg.kind, false); break;
    case 'box':
      if (msg.kind === 'take') { if (St.crate.state === 'offer' && St.crate.owner === from) St.takeCrateWeapon(); }
      else if (msg.kind === 'move' || Config.WEAPONS[msg.kind]) St.rollCrate(from, msg.kind, msg.n);
      break;
    case 'boxmove': St.moveCrate(msg.n); break;
    case 'hurt': hurt(msg.n, { x: msg.x, z: msg.z }); break;
    case 'revive': if (Z.down && !Z.down.self) standUp(peerName(from)); break;
    case 'buyback': onBuyBack(from, msg.kind); break;
    case 'gundrop': {
      const at = { x: msg.x, y: msg.y, z: msg.z };
      if (addGun({ id: msg.id, weapon: msg.kind, ...at, yaw: msg.yaw, mag: msg.mag, reserve: msg.res, up: msg.up, skin: msg.skin })) Sfx.play('mag_in', { pos: _v.copy(at) });
      break;
    }
    case 'guntake': if (isHost()) handOver(msg.id, from); break;
    case 'guntaken': gunTaken(msg.id, msg.by); break;
    case 'start':
      if (Z.phase === 'wait') { Z.host = from; Z.heardHost = now(); Z.round = msg.n; Z.phase = msg.kind === 'round' ? 'round' : 'break'; }
      break;
  }
}

function onState(from, msg) {
  const me = selfId();
  if (isHost()) {
    if (!(from < me)) return;          // two hosts: the lower id keeps the horde
    Z.host = from;
  } else if (Z.host && Z.host !== from && Z.phase !== 'wait') {
    if (Net.peers.has(Z.host) && Z.host < from && now() - Z.heardHost < ZM.hostTimeout) return;
    Z.host = from;
  } else Z.host = from;
  Z.heardHost = now();
  if (Z.phase === 'wait') {
    Z.round = msg.round;
    Z.phase = msg.left > 0 ? 'round' : 'break';
    UI.banner(Z.round ? `Round ${Z.round}` : 'Zombies', 'You joined the game in progress');
  } else if (Z.phase !== 'over' && msg.round > Z.round) {
    Z.round = msg.round; Z.phase = 'round'; roundStarted(msg.round);
  }
  Z.left = msg.left;
  Horde.applySnapshot(msg.z);
}

// ---------------------------------------------------------------------------
// HUD, scoreboard, results, minimap
// ---------------------------------------------------------------------------
function hud(players) {
  const t = clock();
  const powers = [];
  if (t < Z.instakillUntil) powers.push({ label: POWERUPS.instakill.label, t: Z.instakillUntil - t });
  if (t < Z.doubleUntil) powers.push({ label: POWERUPS.double.label, t: Z.doubleUntil - t });
  UI.zombies({
    round: Z.round, left: Z.left, phase: Z.phase,
    team: players.map((p) => ({
      name: p.name, me: p.key === 'self',
      points: p.key === 'self' ? Z.points : p.peer.score,
      state: p.key === 'self' ? (Z.out ? 'out' : P.down ? 'down' : '') : (p.peer.dead ? 'out' : p.peer.down ? 'down' : '')
    })),
    perks: [...P.perks].map((id) => ({ name: PERKS[id].name, color: PERKS[id].color })),
    powers,
    prompt: Z.prompt,
    down: Z.down ? { t: Z.down.t, self: Z.down.self } : null
  });
}

function rows() {
  const list = [{ name: P.name, level: Progress.shownLevel(), state: Z.out ? 'Out' : P.down ? 'Down' : '', kills: Z.kills, score: Z.points, me: true }];
  zmPeers().forEach((p) => list.push({ name: p.name, level: p.level, state: p.dead ? 'Out' : p.down ? 'Down' : '', kills: p.kills, score: p.score }));
  return list.sort((a, b) => b.score - a.score || b.kills - a.kills);
}

function scoreboard() {
  return { title: `Zombies · round ${Math.max(1, Z.round)}`, time: Z.phase === 'round' ? `${Z.left} left` : 'Break', mode: 'ZM', rows: rows() };
}

function results() {
  return {
    mode: 'ZM', modeLabel: `Zombies · ${World.map().NAME}`,
    stats: [['Round', Math.max(1, Z.round)], ['Points earned', Z.earned.toLocaleString()], ['Kills', Z.kills], ['Headshots', Z.headshots], ['Downs', Z.downs], ['Revives', Z.revives]],
    rows: rows(),
    note: P.cheated ? 'Not saved to your records: admin tools were used' : Z.best ? recordNote(Z.best) : Net.mode() === 'online' && Net.username() ? 'Saving your run…' : ''
  };
}

function minimapDots() {
  const out = [];
  Horde.list.forEach((z) => { if (!z.dead) out.push({ x: z.pos.x, z: z.pos.z, color: '#f26464', r: 2.4 }); });
  drops.forEach((d) => out.push({ x: d.pos.x, z: d.pos.z, color: '#b8ff4d', r: 3.4 }));
  guns.forEach((g) => out.push({ x: g.pos.x, z: g.pos.z, color: g.up ? '#b884ff' : '#ffd9a0', r: 2.8 }));
  const c = St.crate;
  if (c.group && c.state !== 'away' && c.state !== 'leaving') out.push({ x: c.group.position.x, z: c.group.position.z, color: '#e8d23a', r: 3.8 });
  zmPeers().forEach((p) => { if (p.down && !p.dead && Math.sin(now() * 8) > 0) out.push({ x: p.pos.x, z: p.pos.z, color: '#ffffff', r: 4.2 }); });
  teamList().forEach((p) => { if (canBuyBack(p)) out.push({ x: p.pos.x, z: p.pos.z, color: '#6fc3ff', r: 4.2 }); });
  return out;
}

// ---------------------------------------------------------------------------
// Menu art
// ---------------------------------------------------------------------------
const posed = [];

/** Draw zombies standing where the menu wants them (they share the horde's meshes, so never during a game). */
function showcase(poses) {
  if (Z.on) return;
  if (!poses) { hideAll(); return; }
  poses.forEach((p, i) => {
    const z = posed[i] || (posed[i] = { pos: new THREE.Vector3(), yaw: 0, look: null, hb: null, anim: { yOff: 0, fall: 0, climb: false } });
    if (!z.look || z.look.tier !== (p.tier || 0)) z.look = newLook(seeded(i * 7 + 3), p.tier || 0);
    z.pos.set(p.x, p.y || 0, p.z);
    z.yaw = p.yaw;
    Object.assign(z.anim, { phase: p.phase || 0, speed: p.speed || 0, tier: p.tier || 0, attack: p.attack ?? -1 });
  });
  draw(posed.slice(0, poses.length));
}

/** A small deterministic generator, so the menu zombies look the same every visit. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export const Zombies = {
  init, active: () => Z.on, start, leave, update, raycast, damage, meleeTarget, blast, hurt, interact, onNet,
  dropWeapon, toggleInventory, placeWeapon,
  groundGuns: () => guns.map((g) => ({ weapon: g.weapon, mag: g.mag, up: g.up, pos: g.pos.toArray() })),
  scoreboard, results, minimapDots, showcase, warm: (until) => modelsMade() && World.warm(bodies, until), screaming: () => caller ? 1 : 0, admin,
  isHost: () => isHost()
};
