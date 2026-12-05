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
 * The match supplies a context object every frame:
 *   { player, mode, damagePlayer(dmg, attacker, weaponName, fromPos, head),
 *     onBotKill(killer, victim, weaponName, head), pickSpawn(team, who),
 *     cameraPos, playerLoud }
 *
 * API
 *   spawn(scene, count, mode, ctx, skill), clear(scene), update(dt, ctx)
 *   damage(bot, dmg, attacker, dir, zone) -> killed?
 *   hearNoise(pos, radius, sourceTeam, mode), isEnemy(mode, teamA, teamB)
 *   list   live array of bot objects
 * ========================================================================== */
import * as THREE from 'three';
import { Sfx } from '../audio/sfx.js';
import { Characters } from '../characters/characters.js';
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';
import { Effects } from '../effects/effects.js';
import { World } from '../world/index.js';

const bots = [];
const BOT_NAMES = ['A350_Ghost', 'Beluga_XL', 'A380_Titan', 'Toulouse_01', 'Hamburg_FAL', 'A321_Neo', 'Getafe_Ops', 'Filton_Wing', 'Mobile_AL', 'Tianjin_04', 'Broughton_W', 'Blagnac_Six'];
const BOT_WEAPONS = ['m4a1', 'mp5k', 'awp', 'm870', 'm249', 'm4a1s'];
const FFA_SKINS = ['B', 'C', 'D', 'E'];
const _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3();
let botSkill = 1;
const _move = new THREE.Vector3(), _eye = new THREE.Vector3(), _tp = new THREE.Vector3(), _mz = new THREE.Vector3(), _aim = new THREE.Vector3();

/** Floating name label (shown above allied bots in TDM). */
function nameTag(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 30px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.strokeText(text.toUpperCase(), 128, 32);
  g.fillStyle = color; g.fillText(text.toUpperCase(), 128, 32);
  const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
  sp.scale.set(1.3, 0.325, 1); sp.position.y = 2.15; sp.renderOrder = 5;
  return sp;
}

function clear(scene) { bots.forEach(b => scene.remove(b.group)); bots.length = 0; }

function spawn(scene, count, mode, ctx, skill = 1) {
  clear(scene);
  botSkill = skill;
  const off = Math.floor(Math.random() * BOT_WEAPONS.length);
  const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
  for (let i = 0; i < count; i++) {
    const team = mode === 'TDM' ? (i % 2 === 0 ? 'B' : 'A') : 'B';
    const skin = mode === 'TDM' ? team : FFA_SKINS[i % FFA_SKINS.length];
    const wid = BOT_WEAPONS[(i + off) % BOT_WEAPONS.length];
    const group = Characters.create(skin, wid, i);
    scene.add(group);
    const b = {
      id: `bot_${i}`, name: names[i % names.length], team, weaponId: wid, group, rig: group.userData.rig,
      hitMeshes: group.userData.hitMeshes, pos: new THREE.Vector3(), vel: new THREE.Vector3(), velY: 0, yaw: 0, pitch: 0,
      hp: 100, maxHp: 100, dead: false, respawn: 0, deathT: 0, deathStyle: 0, side: 1,
      target: null, targetVisible: false, lastSeen: new THREE.Vector3(), lastSeenT: -99, hasLastSeen: false,
      reaction: 0, aimTime: 0, senseT: Math.random() * 0.15, alertUntil: 0, investigate: null,
      path: null, pathIdx: 0, goal: null, repathT: 0, route: null, holdT: 0, scanT: 0,
      strafeDir: Math.random() < 0.5 ? -1 : 1, strafeT: 0, crouch: 0, wantCrouch: false, crouchT: 0,
      mag: Config.WEAPONS[wid].magSize, reloadT: 0, fireCd: 1 + Math.random(), burst: 0, kick: 0,
      stuckT: 0, stuckPos: new THREE.Vector3(), flinch: 0, stepAcc: 0,
      kills: 0, deaths: 0, score: 0, skill: botSkill * (0.88 + Math.random() * 0.24), lastAttacker: null
    };
    if (mode === 'TDM' && team === 'A') { const tag = nameTag(b.name, '#7dd3fc'); group.add(tag); b.tag = tag; }
    for (const hm of b.hitMeshes) hm.userData.ownerBot = b;
    respawnBot(b, ctx, true);
    bots.push(b);
  }
}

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

const isEnemy = (mode, teamA, teamB) => mode === 'FFA' || teamA !== teamB;
const angDiff = U.angDiff;

/** Alert idle bots within `radius` (that are hostile to sourceTeam) to investigate pos. */
function hearNoise(pos, radius, sourceTeam, mode) {
  const now = performance.now() / 1000;
  for (const b of bots) {
    if (b.dead || b.targetVisible) continue;
    if (sourceTeam && !isEnemy(mode, b.team, sourceTeam)) continue;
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
  const consider = (ent, isPlayer, crouched) => {
    const p = ent.pos;
    const dx = p.x - b.pos.x, dy = p.y - b.pos.y, dz = p.z - b.pos.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d > 75) return;
    const near = d < 5.5 || now < b.alertUntil;
    if (!near) {
      const hd = Math.hypot(dx, dz) || 1;
      if ((fx * dx + fz * dz) / hd < 0.3) return;
    }
    const chestY = crouched ? 0.85 : 1.25, headY = crouched ? 1.15 : 1.6;
    _tp.set(p.x, p.y + chestY, p.z);
    let vis = World.lineClear(_eye, _tp);
    if (!vis) { _tp.y = p.y + headY; vis = World.lineClear(_eye, _tp); }
    if (!vis) return;
    const score = d - (b.target === ent ? 8 : 0) - (isPlayer ? 3 : 0);
    if (score < bestScore) { bestScore = score; best = { ent, isPlayer }; }
  };
  if (!player.dead && isEnemy(ctx.mode, b.team, player.team)) consider(player, true, player.crouching);
  for (const o of bots) {
    if (o === b || o.dead || !isEnemy(ctx.mode, b.team, o.team)) continue;
    consider(o, false, o.crouch > 0.5);
  }
  // Hearing sprinting footsteps (Dead Silence perk is silent)
  if (!best && !player.dead && isEnemy(ctx.mode, b.team, player.team) && ctx.playerLoud && b.pos.distanceTo(player.pos) < 13) {
    b.investigate = player.pos.clone(); b.alertUntil = now + 2;
  }
  if (best) {
    if (b.target !== best.ent || !b.targetVisible) {
      b.reaction = (0.26 + Math.random() * 0.32) / b.skill * (b.target === best.ent ? 0.5 : 1);
      b.aimTime = 0;
    }
    b.target = best.ent; b.targetIsPlayer = best.isPlayer; b.targetVisible = true;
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

/** Decide the bot's mode for this frame. */
function think(b, dt, ctx, now) {
  const tgtAlive = b.target && !targetDead(b.target);
  if (b.targetVisible && tgtAlive) { b.mode = 'engage'; return; }
  if (b.targetVisible && !tgtAlive) b.targetVisible = false;
  if (b.route) { b.mode = 'route'; return; }
  const huntPos = b.investigate || (b.hasLastSeen && now - b.lastSeenT < 7 ? b.lastSeen : null);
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
  const tgt = b.target;
  // accuracy model
  const tgtSpeed = b.targetIsPlayer ? Math.hypot(ctx.player.vel.x, ctx.player.vel.z) : Math.hypot(tgt.vel.x, tgt.vel.z);
  let p = 0.5 * b.skill;
  p *= Math.max(0.22, 1 - Math.max(0, dist - 7) / 62);
  p *= Math.min(1, 0.38 + b.aimTime * 0.75);
  if (tgtSpeed > 6.5) p *= 0.6; else if (tgtSpeed > 3) p *= 0.8;
  if (b.targetIsPlayer && ctx.player.sliding) p *= 0.55;
  if (b.targetIsPlayer && !ctx.player.grounded) p *= 0.7;
  if ((b.targetIsPlayer && ctx.player.crouching) || (!b.targetIsPlayer && tgt.crouch > 0.5)) p *= 0.85;
  if (Math.hypot(b.vel.x, b.vel.z) > 1.5) p *= 0.85;
  p *= Math.max(0.2, 1 - b.flinch * 1.2);
  if (wep.isSniper) p = Math.min(0.85, p * 1.55);
  if (wep.pellets) p = Math.min(0.9, p * (dist < 9 ? 1.8 : 0.9));
  p = Math.min(0.82, p);
  const hit = Math.random() < p;
  b.lastFireT = now;
  const head = hit && Math.random() < (wep.isSniper ? 0.22 : 0.1) * b.skill;
  // muzzle position
  b.rig.gun.updateMatrixWorld(true);
  const mz = b.rig.gun.getObjectByName('muzzle');
  if (mz) mz.getWorldPosition(_mz); else _mz.set(b.pos.x, b.pos.y + 1.4, b.pos.z);
  const tp = tgt.pos;
  const crouched = b.targetIsPlayer ? ctx.player.crouching : tgt.crouch > 0.5;
  _aim.set(tp.x, tp.y + (head ? (crouched ? 1.15 : 1.6) : (crouched ? 0.8 : 1.2)), tp.z);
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
  Effects.shatterAlong(_mz, end);
  Effects.tracer(_mz, end, b.team === 'A' && ctx.mode === 'TDM' ? 0x7dd3fc : 0xffb070, { opacity: 0.85 });
  if (!wep.suppressed) Effects.muzzle(_mz, wep.pellets ? 1.3 : 0.9, true);
  Sfx.play('shot', { kind: wep.audio, suppressed: wep.suppressed, pos: _mz, volume: 0.9 });
  if (!hit || blocked) {
    if (wallHit) { Effects.impact(wallHit.point, wallHit.normal, wallHit.surface); if (ctx.cameraPos.distanceTo(wallHit.point) < 10) Sfx.play('impact', { pos: wallHit.point, surface: wallHit.surface, ricochet: true }); }
    if (b.targetIsPlayer) {
      // near-miss whiz
      _f.subVectors(ctx.cameraPos, _mz);
      const along = _f.dot(_d);
      if (along > 0) { _e.copy(_mz).addScaledVector(_d, along); if (_e.distanceTo(ctx.cameraPos) < 2.2) Sfx.play('whiz', { pos: _e }); }
    }
    return;
  }
  let dmg = Config.damageAt(wep, dist) * (wep.pellets ? Math.min(wep.pellets, 2 + Math.round(9 / Math.max(1, dist * 0.6))) : 1);
  dmg *= (head ? Math.min(2, wep.headMult) : 1) * (wep.isSniper ? 0.78 : 0.62);
  if (b.targetIsPlayer) ctx.damagePlayer(Math.round(dmg), b, wep.name, _mz, head);
  else {
    Effects.bodyHit(_aim, _d, head);
    const killed = damage(tgt, dmg * 1.15, b, _d, head ? 'head' : 'body');
    if (killed) ctx.onBotKill(b, tgt, wep.name, head);
  }
}

function update(dt, ctx) {
  const now = performance.now() / 1000;
  for (const b of bots) {
    if (b.dead) {
      b.deathT += dt;
      if (b.deathPush && b.deathT < 0.35) { b.pos.addScaledVector(b.deathPush, dt * (1 - b.deathT / 0.35)); World.resolveMovement(b.pos, 0.3, 0.5, 0); }
      b.group.position.copy(b.pos);
      Characters.animate(b.rig, dt, { dead: true, deathT: b.deathT, deathStyle: b.deathStyle, side: b.side });
      b.respawn -= dt;
      if (b.respawn <= 0) respawnBot(b, ctx);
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
      b.pitch = Math.atan2(tp.y + 1.2 - (b.pos.y + 1.45), dist);
      if (!b.route && b.pos.y < 0.8) {
        b.strafeT -= dt;
        if (b.strafeT <= 0) { b.strafeT = 0.6 + Math.random() * 1.1; b.strafeDir = Math.random() < 0.75 ? -b.strafeDir : b.strafeDir; b.wantCrouch = !wep.pellets && Math.random() < (wep.isSniper ? 0.6 : 0.22); }
        const sx = Math.cos(faceYaw), sz = -Math.sin(faceYaw);
        const pref = wep.isSniper ? 0 : (wep.pellets || wep.id === 'mp5k' ? 7 : 22);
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
    if (hs > 2.4 && b.crouch < 0.5) {
      b.stepAcc += hs * dt;
      if (b.stepAcc > 1.7) { b.stepAcc = 0; if (ctx.cameraPos.distanceTo(b.pos) < 26) Sfx.play('footstep', { pos: b.pos, volume: 0.32 }); }
    }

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
        if (b.mag <= 0) { b.reloadT = Math.max(1.6, wep.reloadTime) * 1.1; Sfx.play('mag_out', { pos: b.pos }); continue; }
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

export const Bots = { list: bots, spawn, clear, update, damage, hearNoise, isEnemy };
