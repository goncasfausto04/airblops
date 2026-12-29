/* ==========================================================================
 * Bots — AI-controlled operators
 * --------------------------------------------------------------------------
 * Each bot runs a small loop every frame:
 *   perceive  (every ~0.15 s) pick the closest visible enemy: field of view +
 *             line of sight to chest/head; hears gunfire and sprinting footsteps
 *   think     choose a mode: engage (target visible) > route (on stairs/cabin) >
 *             hunt (last known position / noise) > patrol (random point of interest,
 *             sometimes an elevated route)
 *   move      follow an A* path on the ground nav grid or a route polyline; strafe
 *             and crouch while engaging; collide with the world like the player
 *   shoot     reaction delay, bursts, probabilistic hits that scale with distance,
 *             time-on-target, target movement and difficulty; reloads
 *
 * Targets: the local player, the other real players in the match (their avatars)
 * and the other bots. In a room only one player runs the bots (bots/sync.js): on
 * the others they are mirrors that follow the host's snapshots and never think.
 *
 * The match supplies a context object every frame:
 *   { player, peers (avatars of real players in the match), mode,
 *     damagePlayer(dmg, attacker, weaponName, fromPos, head),
 *     hitPeer(peer, dmg, bot, weaponName, fromPos, head),
 *     onBotKill(killer, victim, weaponName, head), pickSpawn(team, who),
 *     onShot(bot, end, flags)   (SHOT_FLAGS: for the mirrors), cameraPos, playerLoud }
 *
 * API
 *   spawn(scene, count, ctx, skill), add(scene, ctx), remove(bot), clear(), update(dt, ctx)
 *   duel(scene, ctx, weaponId, name)   arena 1v1: the only bot, new, with this gun (ctx.noRespawn keeps a dead one down,
 *                                      ctx.climb sends it up the routes after someone on an upper level)
 *   randomName()
 *   damage(bot, dmg, attacker, dir, zone) -> killed?
 *   hearNoise(pos, radius)
 *   Mirrors (another player runs the bots):
 *     addMirror(scene, { id, name, weaponId, skin, tone }), setMirrorState(bot, state),
 *     updateMirror(dt, cameraPos), showShot(bot, end, flags, cameraPos), adopt() (we run them now)
 *   byId(id), list   live array of bot objects (b.id: small integer, the same on every client)
 * ========================================================================== */
import * as THREE from 'three';
import { SHOT_FLAGS } from '@shared/protocol.js';
import { Sfx } from '../audio/sfx.js';
import { Characters } from '../characters/characters.js';
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';
import { Effects } from '../effects/effects.js';
import { World } from '../world/index.js';

const bots = [];
const BOT_NAMES = ['A350_Ghost', 'Beluga_XL', 'A380_Titan', 'Toulouse_01', 'Hamburg_FAL', 'A321_Neo', 'Getafe_Ops', 'Filton_Wing', 'Mobile_AL', 'Tianjin_04', 'Broughton_W', 'Blagnac_Six'];
const BOT_WEAPONS = ['m4a1', 'mp5k', 'awp', 'm870', 'm249', 'aug', 'glock'];
const FFA_SKINS = ['B', 'C', 'D', 'E'];
const _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3();
let botSkill = 1, nextId = 1, names = BOT_NAMES.slice();
const _move = new THREE.Vector3(), _eye = new THREE.Vector3(), _tp = new THREE.Vector3(), _mz = new THREE.Vector3(), _aim = new THREE.Vector3();

/** Remove every bot and free its model (each match builds new ones). */
function clear() {
  bots.forEach((b) => Characters.dispose(b.group));
  bots.length = 0;
}

/** Build a bot (model + state) and add it to the list. Mirrors use the host's id, name, gun and look. */
function make(scene, { id, name, weaponId, skin, tone, team = 'B' }) {
  const group = Characters.create(skin, weaponId, tone);
  scene.add(group);
  const b = {
    id, name, team, skin, tone, weaponId, group, rig: group.userData.rig, mirror: false,
    hitMeshes: group.userData.hitMeshes, pos: new THREE.Vector3(), vel: new THREE.Vector3(), velY: 0, yaw: 0, pitch: 0,
    hp: 100, maxHp: 100, dead: false, respawn: 0, deathT: 0, deathStyle: 0, side: 1,
    target: null, targetKind: null, targetVisible: false, lastSeen: new THREE.Vector3(), lastSeenT: -99, hasLastSeen: false,
    reaction: 0, aimTime: 0, senseT: Math.random() * 0.15, alertUntil: 0, investigate: null,
    path: null, pathIdx: 0, goal: null, repathT: 0, route: null, holdT: 0, scanT: 0,
    strafeDir: Math.random() < 0.5 ? -1 : 1, strafeT: 0, crouch: 0, wantCrouch: false, crouchT: 0,
    mag: Config.WEAPONS[weaponId].magSize, reloadT: 0, fireCd: 1 + Math.random(), burst: 0, kick: 0,
    stuckT: 0, stuckPos: new THREE.Vector3(), flinch: 0, stepAcc: 0,
    kills: 0, deaths: 0, score: 0, skill: botSkill * (0.88 + Math.random() * 0.24), lastAttacker: null,
    net: null   // mirrors: the latest snapshot { pos, yaw, pitch, crouch }
  };
  for (const hm of b.hitMeshes) hm.userData.ownerBot = b;
  bots.push(b);
  return b;
}

function spawn(scene, count, ctx, skill = 1) {
  clear();
  botSkill = skill;
  nextId = 1;   // mirrors match ids together with names and guns, so a new match may reuse them
  names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  for (let i = 0; i < count; i++) add(scene, ctx);
}

/** One more bot (the bot host keeps the match at the chosen player count): a free name, the least used gun. */
function add(scene, ctx) {
  const i = bots.length;
  const team = 'B', skin = FFA_SKINS[i % FFA_SKINS.length];
  const used = new Set(bots.map((o) => o.name));
  const name = names.find((n) => !used.has(n)) || `Bot_${nextId}`;
  const count = (w) => bots.filter((o) => o.weaponId === w).length;
  const least = Math.min(...BOT_WEAPONS.map(count));
  const pool = BOT_WEAPONS.filter((w) => count(w) === least);
  const weaponId = pool[Math.floor(Math.random() * pool.length)];
  const b = make(scene, { id: nextId++, name, weaponId, skin, tone: i % 3, team });
  respawnBot(b, ctx, true);
  return b;
}

/** Arena 1v1: one bot alone, with the round's gun, at the spot ctx.pickSpawn gives. */
function duel(scene, ctx, weaponId, name) {
  clear();
  const b = make(scene, { id: nextId++, name, weaponId, skin: FFA_SKINS[0], tone: 0, team: 'B' });
  respawnBot(b, ctx);
  return b;
}
const randomName = () => BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];

/** One bot fewer (a real player took its slot). */
function remove(b) {
  const i = bots.indexOf(b);
  if (i < 0) return;
  Characters.dispose(b.group);
  bots.splice(i, 1);
}

const byId = (id) => bots.find((b) => b.id === id) || null;

/** Reset a bot's state and place it at a spawn chosen by the match. */
function respawnBot(b, ctx, initial = false) {
  const sp = ctx.pickSpawn(b.team, b);
  b.pos.set(sp.x, 0.05, sp.z); b.vel.set(0, 0, 0); b.velY = 0;
  b.yaw = sp.yaw ?? Math.random() * 6.28; b.pitch = 0;
  b.hp = b.maxHp; b.dead = false; b.deathT = 0;
  b.target = null; b.targetVisible = false; b.hasLastSeen = false; b.investigate = null;
  b.path = null; b.route = null; b.holdT = initial ? Math.random() * 1.5 : 0; b.goal = null;
  b.mag = Config.WEAPONS[b.weaponId].magSize; b.reloadT = 0; b.fireCd = 0.8; b.crouch = 0; b.flinch = 0;
  b.group.visible = true; b.group.position.copy(b.pos); b.group.rotation.y = b.yaw;
  Characters.animate(b.rig, 0.016, { speed: 0, crouch: 0, pitch: 0 });
}

const angDiff = U.angDiff;

/** Alert idle bots within `radius` to investigate pos (it's free-for-all: every noise is a foe's). */
function hearNoise(pos, radius) {
  const now = performance.now() / 1000;
  for (const b of bots) {
    if (b.dead || b.targetVisible) continue;
    if (b.pos.distanceTo(pos) > radius) continue;
    b.investigate = pos.clone(); b.alertUntil = now + 4;
    if (!b.route) b.holdT = 0;
  }
}

/** Apply damage; returns true if the bot died (death pose chosen from the hit direction). */
function damage(b, dmg, attacker, dir, zone) {
  if (b.dead) return false;
  b.hp -= dmg;
  b.flinch = Math.min(1, b.flinch + 0.55);
  b.alertUntil = performance.now() / 1000 + 5;
  b.lastAttacker = attacker;
  if (attacker && attacker.pos && !b.targetVisible) { b.investigate = attacker.pos.clone(); b.holdT = 0; }
  if (b.hp <= 0) {
    b.dead = true; b.deaths++; b.deathT = 0; b.respawn = Config.MATCH.respawnBot;
    b.targetVisible = false; b.target = null;
    b.deathStyle = zone === 'head' ? 0 : (Math.random() < 0.5 ? 0 : (Math.random() < 0.5 ? 1 : 2));
    if (dir) {
      const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
      const facing = fx * dir.x + fz * dir.z;
      if (b.deathStyle !== 2) b.deathStyle = facing > 0 ? 1 : 0;
      b.deathPush = dir.clone().setY(0).normalize().multiplyScalar(zone === 'head' ? 2.2 : 1.4);
    } else b.deathPush = null;
    b.side = Math.random() < 0.5 ? -1 : 1;
    return true;
  }
  return false;
}

function targetDead(ent) { return !ent || ent.dead; }

/** Pick the best visible enemy (closest, sticky to the current target, player preferred). */
function perceive(b, ctx, now) {
  const { player } = ctx;
  let best = null, bestScore = 1e9;
  _eye.set(b.pos.x, b.pos.y + (b.crouch > 0.5 ? 1.08 : 1.58), b.pos.z);
  const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw);
  const consider = (ent, kind, crouched) => {
    const p = ent.pos;
    const dx = p.x - b.pos.x, dy = p.y - b.pos.y, dz = p.z - b.pos.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > 75) return;
    const near = d < 5.5 || now < b.alertUntil;
    if (!near) {
      const hd = Math.hypot(dx, dz) || 1;
      if ((fx * dx + fz * dz) / hd < 0.3) return;
    }
    const chestY = ent.prone ? Config.PHYS.chestProne : crouched ? 0.85 : 1.25, headY = ent.prone ? Config.PHYS.eyeProne : crouched ? 1.15 : 1.6;
    _tp.set(p.x, p.y + chestY, p.z);
    let vis = World.lineClear(_eye, _tp);
    if (!vis) { _tp.y = p.y + headY; vis = World.lineClear(_eye, _tp); }
    if (!vis) return;
    const score = d - (b.target === ent ? 8 : 0) - (kind !== 'bot' ? 3 : 0);
    if (score < bestScore) { bestScore = score; best = { ent, kind }; }
  };
  if (!player.dead) consider(player, 'self', player.crouching);
  // The other real players in the match (always enemies: multiplayer is free-for-all)
  for (const p of ctx.peers || []) if (!p.dead) consider(p, 'peer', p.crouch > 0.5);
  for (const o of bots) {
    if (o === b || o.dead) continue;
    consider(o, 'bot', o.crouch > 0.5);
  }
  // Hearing sprinting footsteps (Dead Silence perk is silent)
  if (!best && !player.dead && ctx.playerLoud && b.pos.distanceTo(player.pos) < 13) {
    b.investigate = player.pos.clone(); b.alertUntil = now + 2;
  }
  if (best) {
    if (b.target !== best.ent || !b.targetVisible) {
      b.reaction = (0.26 + Math.random() * 0.32) / b.skill * (b.target === best.ent ? 0.5 : 1);
      b.aimTime = 0;
    }
    b.target = best.ent; b.targetKind = best.kind; b.targetVisible = true;
    b.lastSeen.copy(best.ent.pos); b.lastSeenT = now; b.hasLastSeen = true;
    b.alertUntil = now + 4; b.investigate = null;
  } else {
    b.targetVisible = false;
  }
}

/** New patrol goal: 30% an unoccupied elevated route, otherwise a random point of interest. */
function chooseGoal(b, ctx) {
  b.route = null; b.path = null;
  if (Math.random() < 0.3) {
    const free = World.routes.filter(r => !bots.some(o => o !== b && !o.dead && o.route && o.route.r === r));
    if (free.length) {
      const r = free[Math.floor(Math.random() * free.length)];
      const ends = r.deadEnd ? [0] : [0, r.vec.length - 1];
      let endIdx = ends[0];
      if (ends.length > 1 && b.pos.distanceTo(r.vec[ends[1]]) < b.pos.distanceTo(r.vec[ends[0]])) endIdx = ends[1];
      b.pendingRoute = { r, start: endIdx };
      setPath(b, r.vec[endIdx]);
      if (b.path) return;
    }
  }
  b.pendingRoute = null;
  const pois = World.pois;
  let goal = null;
  for (let i = 0; i < 6; i++) {
    const p = pois[Math.floor(Math.random() * pois.length)];
    if (p.distanceTo(b.pos) > 8) { goal = p; break; }
  }
  setPath(b, goal || World.randomFreePoint());
}

function setPath(b, goal) {
  b.goal = goal.clone();
  b.path = World.findPath(b.pos.x, b.pos.z, goal.x, goal.z);
  b.pathIdx = 0; b.repathT = 2.5 + Math.random();
  if (!b.path) { b.goal = null; }
}

/** Begin the pending route once the bot stands at its entry point (otherwise path there first). */
function startRoute(b) {
  const pr = b.pendingRoute;
  if (!pr) return;
  const sp = pr.r.vec[pr.start];
  if (Math.hypot(b.pos.x - sp.x, b.pos.z - sp.z) > 2.2) {
    setPath(b, sp);
    if (!b.path) b.pendingRoute = null;
    return;
  }
  b.pendingRoute = null;
  const dir = pr.start === 0 ? 1 : -1;
  b.route = { r: pr.r, idx: pr.start + dir, dir, holdAt: pr.r.deadEnd ? pr.r.vec.length - 1 : -1 };
  b.path = null;
}

/** Head for the elevated route that passes nearest to pos, from its closer end (the paths are only on the ground). */
function climbTo(b, pos) {
  let best = null, bd = Infinity;
  World.routes.forEach((r) => r.vec.forEach((v) => { const d = v.y > 2 ? v.distanceTo(pos) : Infinity; if (d < bd) { bd = d; best = r; } }));
  if (!best) return;
  const last = best.vec.length - 1, start = !best.deadEnd && b.pos.distanceTo(best.vec[last]) < b.pos.distanceTo(best.vec[0]) ? last : 0;
  b.pendingRoute = { r: best, start }; b.holdT = 0;
  setPath(b, best.vec[start]);
}

/** Decide the bot's mode for this frame. */
function think(b, dt, ctx, now) {
  // A real player who left the match (or the room) is no target any more
  const tgtAlive = b.target && !targetDead(b.target) && (b.targetKind !== 'peer' || (ctx.peers || []).includes(b.target));
  if (b.targetVisible && tgtAlive) { b.mode = 'engage'; return; }
  if (b.targetVisible && !tgtAlive) b.targetVisible = false;
  if (b.route) { b.mode = 'route'; return; }
  const huntPos = b.investigate || (b.hasLastSeen && now - b.lastSeenT < 7 ? b.lastSeen : null);
  if (ctx.climb && huntPos && huntPos.y > 2 && b.pos.y < 0.8) {   // they're on the upper level: go up the route that passes closest
    climbTo(b, huntPos);
    b.investigate = null; b.hasLastSeen = false; b.mode = 'patrol';
    return;
  }
  if (huntPos && b.pos.y < 0.8) {
    b.mode = 'hunt'; b.pendingRoute = null;
    if (!b.goal || b.goal.distanceTo(huntPos) > 3 || !b.path) setPath(b, huntPos);
    if (b.goal && Math.hypot(b.pos.x - b.goal.x, b.pos.z - b.goal.z) < 1.4) {
      b.investigate = null; b.hasLastSeen = false; b.holdT = 1.2 + Math.random() * 1.6; b.path = null; b.goal = null;
    }
    return;
  }
  b.mode = 'patrol';
  if (b.holdT > 0) { b.holdT -= dt; return; }
  if (b.pos.y > 0.8 && !b.route) {
    // elevated without a route (fell back onto a deck): find nearest route node and walk out
    let bestR = null, bestI = 0, bd = 1e9;
    World.routes.forEach(r => r.vec.forEach((v, i) => { const d = v.distanceTo(b.pos); if (d < bd) { bd = d; bestR = r; bestI = i; } }));
    if (bestR) { b.route = { r: bestR, idx: bestI, dir: -1, holdAt: -1 }; return; }
  }
  if (!b.path) {
    if (b.pendingRoute) { startRoute(b); return; }
    chooseGoal(b, ctx);
  }
}

/** Steer along a route polyline. Holds at dead ends, aborts if the bot fell off. Returns speed. */
function followRoute(b, dt, out) {
  const R = b.route, pts = R.r.vec;
  if (R.idx < 0 || R.idx >= pts.length) { b.route = null; b.holdT = 0.5; return 0; }
  const p = pts[R.idx];
  const dx = p.x - b.pos.x, dz = p.z - b.pos.z, d = Math.hypot(dx, dz);
  const prev = pts[Math.max(0, Math.min(pts.length - 1, R.idx - R.dir))];
  if (b.pos.y < Math.min(prev.y, p.y) - 1.2) { b.route = null; b.holdT = 0.3; return 0; }
  if (b.pos.y < 0.5 && p.y < 0.5 && d > 6) { b.route = null; return 0; }
  if (d < 0.45) {
    if (R.idx === R.holdAt) { R.holdAt = -1; b.holdT = 4 + Math.random() * 6; R.dir = -R.dir; R.idx += R.dir; b.crouch = Math.random() < 0.5 ? 1 : 0; return 0; }
    R.idx += R.dir;
    if (R.idx < 0 || R.idx >= pts.length) { b.route = null; b.holdT = 0.6; }
    return 0;
  }
  out.set(dx / d, 0, dz / d);
  return 3.6;
}

/** Steer along the A* path. Returns the desired speed (0 when idle). */
function followPath(b, out) {
  if (!b.path) return 0;
  const p = b.path[b.pathIdx];
  if (!p) { b.path = null; return 0; }
  const dx = p.x - b.pos.x, dz = p.z - b.pos.z, d = Math.hypot(dx, dz);
  if (d < 0.55) {
    b.pathIdx++;
    if (b.pathIdx >= b.path.length) {
      b.path = null;
      if (b.pendingRoute) startRoute(b);
      else if (b.mode === 'patrol') b.holdT = 0.8 + Math.random() * 2.5;
    }
    return 0;
  }
  out.set(dx / d, 0, dz / d);
  return b.mode === 'hunt' ? 4.6 : 3.9;
}

/** Fire one shot: roll a hit from the accuracy model, draw tracer/flash, apply damage. */
function fireAt(b, ctx, now, dist) {
  const wep = Config.WEAPONS[b.weaponId];
  const tgt = b.target, self = b.targetKind === 'self';
  const crouched = self ? ctx.player.crouching : tgt.crouch > 0.5;
  // accuracy model (sliding and jumping are known only for the local player)
  const tgtSpeed = Math.hypot(tgt.vel.x, tgt.vel.z);
  let p = 0.5 * b.skill;
  p *= Math.max(0.22, 1 - Math.max(0, dist - 7) / 62);
  p *= Math.min(1, 0.38 + b.aimTime * 0.75);
  if (tgtSpeed > 6.5) p *= 0.6; else if (tgtSpeed > 3) p *= 0.8;
  if (self && ctx.player.sliding) p *= 0.55;
  if (self && !ctx.player.grounded) p *= 0.7;
  if (crouched) p *= 0.85;
  if (Math.hypot(b.vel.x, b.vel.z) > 1.5) p *= 0.85;
  p *= Math.max(0.2, 1 - b.flinch * 1.2);
  if (wep.isSniper) p = Math.min(0.85, p * 1.55);
  if (wep.pellets) p = Math.min(0.9, p * (dist < 9 ? 1.8 : 0.9));
  p = Math.min(0.82, p);
  const hit = Math.random() < p;
  const head = hit && Math.random() < (wep.isSniper ? 0.22 : 0.1) * b.skill;
  muzzleOf(b, _mz);
  const tp = tgt.pos;
  _aim.set(tp.x, tp.y + (tgt.prone ? (head ? Config.PHYS.eyeProne : Config.PHYS.chestProne) : head ? (crouched ? 1.15 : 1.6) : (crouched ? 0.8 : 1.2)), tp.z);
  if (!hit) {
    const miss = 0.5 + dist * 0.035;
    _aim.x += (Math.random() - 0.5) * miss * 2; _aim.y += (Math.random() - 0.3) * miss; _aim.z += (Math.random() - 0.5) * miss * 2;
  }
  _d.subVectors(_aim, _mz).normalize();
  const wallHit = World.raycast(_mz, _d, 120, true);
  let end = hit ? _aim : null;
  if (!hit) end = wallHit ? wallHit.point.clone() : _e.copy(_mz).addScaledVector(_d, 90);
  if (hit && wallHit && wallHit.dist < _mz.distanceTo(_aim) - 0.3) { end = wallHit.point.clone(); }
  const blocked = hit && end !== _aim;
  const landed = hit && !blocked;
  ctx.onShot?.(b, end, (wallHit && !landed ? SHOT_FLAGS.wall : 0) | (landed ? SHOT_FLAGS.body : 0) | (landed && head ? SHOT_FLAGS.head : 0));
  shotEffects(b, _mz, end, ctx.cameraPos);
  if (!landed) {
    if (wallHit) wallImpact(wallHit, ctx.cameraPos);
    whiz(_mz, _d, ctx.cameraPos);
    return;
  }
  let dmg = Config.damageAt(wep, dist) * (wep.pellets ? Math.min(wep.pellets, 2 + Math.round(9 / Math.max(1, dist * 0.6))) : 1);
  dmg *= (head ? Math.min(2, wep.headMult) : 1) * (wep.isSniper ? 0.78 : 0.62);
  if (self) ctx.damagePlayer(Math.round(dmg), b, wep.name, _mz, head);
  else if (b.targetKind === 'peer') { Effects.bodyHit(_aim, _d, head); ctx.hitPeer(tgt, Math.round(dmg), b, wep.name, _mz, head); }
  else {
    Effects.bodyHit(_aim, _d, head);
    const killed = damage(tgt, dmg * 1.15, b, _d, head ? 'head' : 'body');
    if (killed) ctx.onBotKill(b, tgt, wep.name, head);
  }
}

/** Tracer, muzzle flash, gunshot and broken glass of one bot shot (the host and the mirrors alike). */
function shotEffects(b, from, end, cameraPos) {
  const wep = Config.WEAPONS[b.weaponId];
  Effects.shatterAlong(from, end);
  Effects.tracer(from, end, 0xffb070, { opacity: 0.85 });
  if (!wep.suppressed) {
    Effects.muzzle(from, wep.pellets ? 1.3 : 0.9, true);
    b.lastFireT = performance.now() / 1000;   // shows on the minimap (ui/map.js)
  }
  Sfx.play('shot', { ...World.shotSpace(from, cameraPos), kind: wep.audio, suppressed: wep.suppressed, pos: from, volume: 0.9 });
}

function footsteps(b, speed, dt, cameraPos) {
  if (speed <= 2.4 || b.crouch >= 0.5) return;
  b.stepAcc += speed * dt;
  if (b.stepAcc < 1.7) return;
  b.stepAcc %= 1.7;
  if (cameraPos.distanceTo(b.pos) >= 26) return;
  const surface = World.floorSurface(b.pos);
  if (surface) Sfx.play('footstep', { pos: b.pos, surface, volume: 0.32 });
}

function wallImpact(hit, cameraPos) {
  Effects.impact(hit.point, hit.normal, hit.surface);
  if (cameraPos.distanceTo(hit.point) < 10) Sfx.play('impact', { pos: hit.point, surface: hit.surface, ricochet: true });
}

/** Near miss: the crack of a bullet passing the camera. */
function whiz(from, dir, cameraPos) {
  _f.subVectors(cameraPos, from);
  const along = _f.dot(dir);
  if (along <= 0) return;
  _e.copy(from).addScaledVector(dir, along);
  if (_e.distanceTo(cameraPos) < 2.2) Sfx.play('whiz', { pos: _e });
}

/** World position of a bot's muzzle. */
function muzzleOf(b, out) {
  b.rig.gun.updateMatrixWorld(true);
  const mz = b.rig.gun.getObjectByName('muzzle');
  return mz ? mz.getWorldPosition(out) : out.set(b.pos.x, b.pos.y + 1.4, b.pos.z);
}

function update(dt, ctx) {
  const now = performance.now() / 1000;
  for (const b of bots) {
    if (b.mirror) continue;
    if (b.dead) {
      b.deathT += dt;
      if (b.deathPush && b.deathT < 0.35) { b.pos.addScaledVector(b.deathPush, dt * (1 - b.deathT / 0.35)); World.resolveMovement(b.pos, 0.3, 0.5, 0); }
      b.group.position.copy(b.pos);
      Characters.animate(b.rig, dt, { dead: true, deathT: b.deathT, deathStyle: b.deathStyle, side: b.side });
      b.respawn -= dt;
      if (b.respawn <= 0 && !ctx.noRespawn) respawnBot(b, ctx);
      continue;
    }
    b.flinch = Math.max(0, b.flinch - dt * 2.4);
    b.kick = Math.max(0, b.kick - dt * 10);
    b.senseT -= dt;
    if (b.senseT <= 0) { b.senseT = 0.12 + Math.random() * 0.06; perceive(b, ctx, now); }
    think(b, dt, ctx, now);

    // ---- Movement intent ----
    _move.set(0, 0, 0);
    let speed = 0, faceYaw;
    const wep = Config.WEAPONS[b.weaponId];
    if (b.mode === 'engage') {
      const tp = b.target.pos;
      const dx = tp.x - b.pos.x, dz = tp.z - b.pos.z, dist = Math.hypot(dx, dz) || 1;
      faceYaw = Math.atan2(-dx, -dz);
      b.pitch = Math.atan2(tp.y + (b.target.prone ? Config.PHYS.chestProne : 1.2) - (b.pos.y + 1.45), dist);
      if (!b.route && b.pos.y < 0.8) {
        b.strafeT -= dt;
        if (b.strafeT <= 0) { b.strafeT = 0.6 + Math.random() * 1.1; b.strafeDir = Math.random() < 0.75 ? -b.strafeDir : b.strafeDir; b.wantCrouch = !wep.pellets && Math.random() < (wep.isSniper ? 0.6 : 0.22); }
        const sx = Math.cos(faceYaw), sz = -Math.sin(faceYaw);
        const pref = wep.isSniper ? 0 : (wep.pellets || wep.id === 'mp5k' || wep.pistol ? 7 : 22);
        let fwd = 0;
        if (pref && dist > pref + 4) fwd = 1; else if (dist < 4.5) fwd = -0.6;
        if (b.wantCrouch && !fwd) { speed = 0; }
        else {
          _move.set(sx * b.strafeDir + (dx / dist) * fwd, 0, sz * b.strafeDir + (dz / dist) * fwd).normalize();
          speed = fwd > 0 ? 4.2 : 2.7;
        }
        b.crouch += ((b.wantCrouch && speed === 0 ? 1 : 0) - b.crouch) * Math.min(1, dt * 6);
      } else {
        b.crouch += ((b.route && b.holdT > 0 ? 0.6 : 0) - b.crouch) * Math.min(1, dt * 6);
      }
    } else {
      b.pitch *= 1 - Math.min(1, dt * 4);
      b.crouch += (0 - b.crouch) * Math.min(1, dt * 5);
      if (b.mode === 'route') {
        if (b.holdT > 0) { b.holdT -= dt; b.crouch = Math.max(b.crouch, 0); }
        else speed = followRoute(b, dt, _move);
      } else speed = followPath(b, _move);
      if (speed > 0) faceYaw = Math.atan2(-_move.x, -_move.z);
      else {
        b.scanT -= dt;
        if (b.scanT <= 0) { b.scanT = 1.2 + Math.random() * 1.6; b.scanYaw = b.yaw + (Math.random() - 0.5) * 2.4; }
        faceYaw = b.scanYaw ?? b.yaw;
      }
      if (b.path) { b.repathT -= dt; if (b.repathT <= 0 && b.goal) setPath(b, b.goal); }
    }
    if (faceYaw !== null) {
      const d = angDiff(faceYaw, b.yaw);
      b.yaw += Math.sign(d) * Math.min(Math.abs(d), (b.mode === 'engage' ? 7.5 : 5) * dt);
    }

    // ---- Integrate ----
    const tvx = _move.x * speed, tvz = _move.z * speed;
    const acc = Math.min(1, dt * 9);
    b.vel.x += (tvx - b.vel.x) * acc; b.vel.z += (tvz - b.vel.z) * acc;
    const px = b.pos.x, pz = b.pos.z;
    b.pos.x += b.vel.x * dt; b.pos.z += b.vel.z * dt;
    b.velY -= Config.PHYS.gravity * dt; b.pos.y += b.velY * dt;
    const res = World.resolveMovement(b.pos, 0.4, b.crouch > 0.5 ? Config.PHYS.crouchHeight : 1.78, b.velY);
    b.velY = res.velY;
    b.pos.x = U.clamp(b.pos.x, World.bounds.minX + 0.5, World.bounds.maxX - 0.5); b.pos.z = U.clamp(b.pos.z, World.bounds.minZ + 0.5, World.bounds.maxZ - 0.5);
    const moved = Math.hypot(b.pos.x - px, b.pos.z - pz);
    // stuck handling
    if (speed > 0.5) {
      b.stuckT += dt;
      if (b.stuckT > 1.1) {
        if (b.stuckPos.distanceTo(b.pos) < 0.35) {
          if (b.mode === 'engage') b.strafeDir *= -1;
          else if (b.route) { b.route.idx += b.route.dir; }
          else if (b.goal) { b.path = null; b.goal = null; b.pendingRoute = null; b.holdT = 0.2; }
        }
        b.stuckT = 0; b.stuckPos.copy(b.pos);
      }
    } else { b.stuckT = 0; b.stuckPos.copy(b.pos); }

    b.group.position.copy(b.pos);
    b.group.rotation.y = b.yaw;
    const hs = moved / Math.max(dt, 1e-4);
    const moveAng = hs > 0.3 ? angDiff(Math.atan2(-(b.pos.x - px), -(b.pos.z - pz)), b.yaw) : 0;
    Characters.animate(b.rig, dt, { speed: hs, moveAng, crouch: b.crouch, pitch: b.pitch, flinch: b.flinch, kick: b.kick });

    // footsteps
    if (res.grounded) footsteps(b, hs, dt, ctx.cameraPos);

    // ---- Weapon handling ----
    b.fireCd -= dt;
    b.reaction -= dt;
    if (b.reloadT > 0) {
      b.reloadT -= dt;
      if (b.reloadT <= 0) { b.mag = wep.magSize; }
      continue;
    }
    if (b.mode === 'engage') {
      b.aimTime += dt;
      const tp = b.target.pos;
      const dist = b.pos.distanceTo(tp);
      const facing = Math.abs(angDiff(Math.atan2(-(tp.x - b.pos.x), -(tp.z - b.pos.z)), b.yaw)) < 0.2;
      if (b.reaction <= 0 && facing && b.fireCd <= 0 && (!wep.isSniper || b.aimTime > 0.75)) {
        if (b.mag <= 0) {
          b.reloadT = Math.max(1.6, wep.reloadTime) * 1.1;
          Sfx.play(wep.shellReload ? 'shell_in' : 'mag_out', { pos: b.pos, kind: wep.audio });
          continue;
        }
        b.mag--; b.kick = 1;
        fireAt(b, ctx, now, dist);
        if (b.burst <= 0) b.burst = wep.auto ? 3 + Math.floor(Math.random() * 4) : 1;
        b.burst--;
        if (wep.isSniper) b.fireCd = 1.9 + Math.random() * 0.9;
        else if (wep.pellets) b.fireCd = 1.0 + Math.random() * 0.4;
        else if (b.burst > 0) b.fireCd = wep.fireRate * (1.3 + Math.random() * 0.4);
        else b.fireCd = (wep.auto ? 0.35 : wep.fireRate * 1.6) + Math.random() * 0.45;
      }
    } else if (b.mag < wep.magSize * 0.4 && b.mode !== 'hunt') {
      b.reloadT = Math.max(1.6, wep.reloadTime) * 1.1;
    }
  }
}

// ---------------------------------------------------------------------------
// Mirrors: another player in the room runs the bots (bots/sync.js feeds these)
// ---------------------------------------------------------------------------
const SKIN_LETTERS = 'ABCDE';
const skinIndex = (letter) => Math.max(0, SKIN_LETTERS.indexOf(letter));

/** A bot copied from the host's roster entry. */
function addMirror(scene, { id, name, weaponId, skin, tone }) {
  const wid = Config.WEAPONS[weaponId] && BOT_WEAPONS.includes(weaponId) ? weaponId : 'm4a1';
  const b = make(scene, { id, name, weaponId: wid, skin: SKIN_LETTERS[skin] || 'B', tone });
  b.mirror = true;
  b.group.visible = false;   // until its first snapshot places it
  return b;
}

/** The roster entry the host sends for a bot. */
const rosterEntry = (b) => [b.id, b.name, b.weaponId, skinIndex(b.skin), b.tone];

/** Latest snapshot for a mirror: { x, y, z, yaw, pitch, hp, dead, crouch, side, deathStyle, kills, deaths }. */
function setMirrorState(b, s) {
  const first = !b.net;
  b.net = s;
  b.kills = s.kills; b.deaths = s.deaths; b.score = s.kills * 100;
  if (s.hp < b.hp && !s.dead) b.flinch = Math.min(1, b.flinch + 0.55);
  b.hp = s.hp;
  if (s.dead && !b.dead) { b.dead = true; b.deathT = 0; b.deathStyle = s.deathStyle; b.side = s.side; }
  const far = Math.hypot(s.x - b.pos.x, s.y - b.pos.y, s.z - b.pos.z) > 4;
  if (first || (!s.dead && b.dead) || far) {
    // first sight, a respawn or a jump: snap there instead of sliding across the map
    b.dead = s.dead; b.deathT = s.dead ? 9 : 0;
    b.pos.set(s.x, s.y, s.z); b.yaw = s.yaw; b.pitch = s.pitch; b.crouch = s.crouch ? 1 : 0;
    b.vel.set(0, 0, 0);
  }
  b.group.visible = true;
}

const _prev = new THREE.Vector3();
/** Smooth the mirrors toward their snapshots and animate them. */
function updateMirror(dt, cameraPos) {
  for (const b of bots) {
    if (!b.mirror || !b.net) continue;
    const s = b.net, k = Math.min(1, dt * 14);
    _prev.copy(b.pos);
    b.pos.x += (s.x - b.pos.x) * k; b.pos.y += (s.y - b.pos.y) * k; b.pos.z += (s.z - b.pos.z) * k;
    b.vel.subVectors(b.pos, _prev).multiplyScalar(1 / Math.max(dt, 1e-4));
    b.group.position.copy(b.pos);
    if (b.dead) {
      b.deathT += dt;
      Characters.animate(b.rig, dt, { dead: true, deathT: b.deathT, deathStyle: b.deathStyle, side: b.side });
      continue;
    }
    b.yaw += angDiff(s.yaw, b.yaw) * k;
    b.pitch += (s.pitch - b.pitch) * k;
    b.crouch += ((s.crouch ? 1 : 0) - b.crouch) * Math.min(1, dt * 6);
    b.flinch = Math.max(0, b.flinch - dt * 2.4);
    b.kick = Math.max(0, b.kick - dt * 10);
    b.group.rotation.y = b.yaw;
    const hs = Math.hypot(b.vel.x, b.vel.z);
    const moveAng = hs > 0.3 ? angDiff(Math.atan2(-b.vel.x, -b.vel.z), b.yaw) : 0;
    Characters.animate(b.rig, dt, { speed: hs, moveAng, crouch: b.crouch, pitch: b.pitch, flinch: b.flinch, kick: b.kick });
    footsteps(b, hs, dt, cameraPos);
  }
}

/** A shot the host's bot fired (end point and SHOT_FLAGS): draw it here. */
function showShot(b, end, flags, cameraPos) {
  if (b.dead) return;
  b.kick = 1;
  muzzleOf(b, _mz);
  shotEffects(b, _mz, end, cameraPos);
  const dist = _mz.distanceTo(end);
  if (dist < 0.05) return;
  _d.subVectors(end, _mz).multiplyScalar(1 / dist);
  if (flags & SHOT_FLAGS.body) {
    // a hit on us shows as the damage indicator, not as blood in front of the camera
    if (end.distanceTo(cameraPos) > 1.4) Effects.bodyHit(end, _d, !!(flags & SHOT_FLAGS.head));
    return;
  }
  if (flags & SHOT_FLAGS.wall) {
    const wall = World.raycast(_mz, _d, dist + 0.5, true);
    if (wall) wallImpact(wall, cameraPos);
  }
  whiz(_mz, _d, cameraPos);
}

/** The host left: the mirrors become our own bots, where they stand. */
function adopt() {
  for (const b of bots) {
    if (!b.mirror) continue;
    b.mirror = false;
    b.net = null;
    b.target = null; b.targetVisible = false; b.hasLastSeen = false; b.investigate = null;
    b.path = null; b.route = null; b.pendingRoute = null; b.goal = null; b.holdT = 0.3;
    b.mag = Config.WEAPONS[b.weaponId].magSize; b.reloadT = 0; b.fireCd = 0.6; b.velY = 0;
    b.skill = botSkill * (0.88 + Math.random() * 0.24);
    b.group.visible = true;
    if (b.dead) b.respawn = 1.5;
  }
  nextId = Math.max(nextId, ...bots.map((b) => b.id + 1));
}

/** The host's skill setting applies to bots it adds later. */
function setSkill(skill) { botSkill = skill; }

export const Bots = {
  list: bots, spawn, add, duel, randomName, remove, clear, update, damage, hearNoise, byId, setSkill,
  addMirror, rosterEntry, setMirrorState, updateMirror, showShot, adopt
};
