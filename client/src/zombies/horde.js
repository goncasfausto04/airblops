/**
 * The horde: zombie simulation on the zombies host, and the mirrored horde on
 * every other player's screen.
 *
 * Host: zombies climb in over the torn bays of the blast fences or claw their
 * way up through the backyard ground, then chase the nearest standing player.
 * Chasing uses flow fields (one per chased player, refreshed as they move;
 * see world/navigation.js), a straight run when the player is in plain sight,
 * and the map's elevated routes (stairs, the cabin) when the player is upstairs.
 * Zombies push each other apart, and swing at players in reach.
 *
 * Clients rebuild the same list from the host's zstate snapshots and smooth it.
 * If the host leaves, adopt() turns the mirror into the simulation.
 *
 * A zombie: { id, pos, yaw, hp, maxHp, tier, speed, state ('climb' | 'rise' |
 * 'chase' | 'attack' | 'dead'), dead, anim, look, hb (hit spheres, model.js) }
 *
 * API
 *   list, reset(), alive()
 *   spawn(round, players)                       host
 *   update(dt, ctx)                             host; ctx { players: [{ key, pos, standing }], onAttack(z, player), onGroan(z) }
 *   damage(z, dmg, zone) -> killed              host
 *   kill(z)                                     death animation (host and clients)
 *   snapshot() -> number[]                      host -> zstate
 *   applySnapshot(numbers), updateMirror(dt, onGroan)   clients
 *   adopt()                                     client becomes host
 *   byId(id)
 */
import * as THREE from 'three';
import { ZSTATE_STRIDE } from '@shared/protocol.js';
import { Config } from '../core/config.js';
import { HALF_Z } from '../maps/bay54/layout.js';
import { World } from '../world/index.js';
import { newLook } from './model.js';
import { CLIMB_POINTS, RISE_POINTS, SPEEDS, ZM, speedTier, zombieHealth } from './rules.js';

const list = [];
const index = new Map();       // id -> zombie
let nextId = 1;
const fields = new Map();      // flow-field key -> { field, x, z, t }
let fieldBudget = 0, entries = null;
const _dir = new THREE.Vector3(), _step = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const RADIUS = 0.32, HEIGHT = 1.75;
const now = () => performance.now() / 1000;

/** Small seeded random generator, so every screen gives zombie #id the same look. */
function seeded(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function create(id, tier) {
  const z = {
    id, tier, speed: SPEEDS[tier] * (0.92 + Math.random() * 0.16), hp: 100, maxHp: 100,
    pos: new THREE.Vector3(), vel: new THREE.Vector3(), velY: 0, yaw: 0, dead: false, deathT: 0, state: 'chase',
    climb: null, riseT: 0, target: null, retargetT: 0, route: null, attackT: 0, hitDone: false,
    stuckT: 0, stuckPos: new THREE.Vector3(), nudge: null, nudgeT: 0, groanT: 1 + Math.random() * 4,
    anim: { phase: Math.random() * 6, speed: 0, tier, attack: -1, climb: false, yOff: 0, fall: 0, flinch: 0 },
    look: newLook(seeded(id)), hb: null,
    net: null, seen: 0
  };
  list.push(z);
  index.set(id, z);
  return z;
}

function remove(z) {
  const i = list.indexOf(z);
  if (i >= 0) list.splice(i, 1);
  index.delete(z.id);
}

function reset() {
  list.length = 0;
  index.clear();
  fields.clear();
  nextId = 1;
}

const alive = () => list.reduce((n, z) => n + (z.dead ? 0 : 1), 0);

// ---------------------------------------------------------------------------
// Spawning (host)
// ---------------------------------------------------------------------------
/** Entry points with their landing spots (computed once the nav grid exists). */
function entryPoints() {
  if (entries) return entries;
  entries = [
    ...CLIMB_POINTS.map((c) => {
      const land = World.nearestFreePoint(c.x, c.sz * (HALF_Z - 2.6)) || new THREE.Vector3(c.x, 0, c.sz * (HALF_Z - 3));
      return { kind: 'climb', x: c.x, z: c.sz * (HALF_Z + 3), land, top: c.h + 0.45, sz: c.sz };
    }),
    ...RISE_POINTS.map((r) => ({ kind: 'rise', ...(World.nearestFreePoint(r.x, r.z) || new THREE.Vector3(r.x, 0, r.z)) }))
  ];
  return entries;
}

/** Pick an entry near the players, but not right next to one. */
function pickEntry(players) {
  const standing = players.filter((p) => p.standing);
  const all = entryPoints();
  const weights = all.map((e) => {
    const x = e.kind === 'climb' ? e.land.x : e.x, z = e.kind === 'climb' ? e.land.z : e.z;
    const d = standing.reduce((m, p) => Math.min(m, Math.hypot(p.pos.x - x, p.pos.z - z)), 99);
    return d < 6 ? 0.05 : d < 32 ? 1 : 0.3;
  });
  let r = Math.random() * weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < all.length; i++) { r -= weights[i]; if (r <= 0) return all[i]; }
  return all[all.length - 1];
}

function spawn(round, players) {
  const z = create(nextId++, speedTier(round));
  if (nextId > 9000000) nextId = 1;
  z.hp = z.maxHp = zombieHealth(round);
  const e = pickEntry(players);
  if (e.kind === 'climb') {
    z.state = 'climb';
    z.climb = { x0: e.x, z0: e.z, x1: e.land.x, z1: e.land.z, top: e.top, t: 0, dur: 1.8 + Math.random() * 0.5 };
    z.pos.set(e.x, 0, e.z);
    z.yaw = e.sz < 0 ? Math.PI : 0;
  } else {
    z.state = 'rise';
    z.riseT = 0;
    z.pos.set(e.x, 0, e.z);
    z.yaw = Math.random() * Math.PI * 2;
    z.anim.yOff = -1.7;
  }
  return z;
}

// ---------------------------------------------------------------------------
// Chasing (host)
// ---------------------------------------------------------------------------
/** Flow field toward (x, z) under `key`, refreshed when the goal moved or got old (a few per frame at most). */
function fieldTo(key, x, z) {
  let f = fields.get(key);
  const stale = !f || Math.hypot(f.x - x, f.z - z) > 1.2 || now() - f.t > 2;
  if (stale && (fieldBudget > 0 || !f)) {
    fieldBudget--;
    f = { field: World.flowField(x, z, f ? f.field : null), x, z, t: now() };
    fields.set(key, f);
  }
  return f.field;
}

/** For a player upstairs: the route to take and where to leave it (the route point closest to them). */
function routeFor(target) {
  let best = null, bd = 1e9;
  World.routes.forEach((r) => r.vec.forEach((v, i) => {
    if (v.y < 1) return;
    const d = v.distanceTo(target);
    if (d < bd) { bd = d; best = { r, stop: i }; }
  }));
  if (!best) return null;
  const pts = best.r.vec;
  const ends = best.r.deadEnd ? [0] : [0, pts.length - 1];
  return { ...best, ends: ends.filter((i) => pts[i].y < 0.5) };
}

/** Steer toward a point on the same level; returns the unit direction in _dir. */
function steerTo(z, x, zz) {
  _dir.set(x - z.pos.x, 0, zz - z.pos.z);
  const d = _dir.length();
  if (d > 1e-4) _dir.multiplyScalar(1 / d);
  return d;
}

/** Desired walking direction for a chasing zombie (in _dir); false to stand still. */
function chaseDir(z) {
  const t = z.target.pos;
  const dy = t.y - z.pos.y;
  // On a route (stairs, cabin): follow it point by point
  if (z.route) {
    const R = z.route, pts = R.r.vec, p = pts[R.idx];
    if (!p) { z.route = null; return false; }
    const d = steerTo(z, p.x, p.z);
    if (d < 0.45) {
      if (R.idx === R.stop) z.route = null;
      else R.idx += R.dir;
    }
    if (z.pos.y < Math.min(p.y, pts[Math.max(0, Math.min(pts.length - 1, R.idx - R.dir))].y) - 1.3) z.route = null;   // fell off
    return true;
  }
  // Plain sight on the same level: run straight at them
  const flat = Math.hypot(t.x - z.pos.x, t.z - z.pos.z);
  if (Math.abs(dy) < 0.9 && flat < 8) {
    _a.set(z.pos.x, z.pos.y + 0.9, z.pos.z); _b.set(t.x, t.y + 0.9, t.z);
    if (World.lineClear(_a, _b)) { steerTo(z, t.x, t.z); return true; }
  }
  // Player upstairs, zombie on the ground: walk to the route's foot, then up
  if (t.y > 1.3 && z.pos.y < 0.8) {
    const plan = routeFor(t);
    if (plan && plan.ends.length) {
      const pts = plan.r.vec;
      const entry = plan.ends.reduce((a, b) => (pts[a].distanceTo(z.pos) < pts[b].distanceTo(z.pos) ? a : b));
      const foot = pts[entry];
      if (Math.hypot(foot.x - z.pos.x, foot.z - z.pos.z) < 1.0) {
        const dir = plan.stop > entry ? 1 : -1;
        z.route = { r: plan.r, idx: entry + dir, dir, stop: plan.stop };
        return chaseDir(z);
      }
      const step = World.flowStep(fieldTo(`R:${plan.r.name}:${entry}`, foot.x, foot.z), z.pos.x, z.pos.z, _step);
      if (step) { steerTo(z, step.x, step.z); return true; }
      steerTo(z, foot.x, foot.z); return true;
    }
  }
  // Zombie upstairs, player below: back down the nearest route
  if (z.pos.y > 0.8 && t.y < 0.8) {
    let best = null, bd = 1e9;
    World.routes.forEach((r) => r.vec.forEach((v, i) => { const d = v.distanceTo(z.pos); if (d < bd) { bd = d; best = { r, i }; } }));
    if (best) {
      const pts = best.r.vec, ends = (best.r.deadEnd ? [0] : [0, pts.length - 1]).filter((i) => pts[i].y < 0.5);
      if (ends.length) {
        const end = ends.reduce((a, b) => (Math.abs(a - best.i) < Math.abs(b - best.i) ? a : b));
        const dir = end > best.i ? 1 : end < best.i ? -1 : 0;
        if (dir) { z.route = { r: best.r, idx: best.i, dir, stop: end }; return chaseDir(z); }
      }
    }
  }
  // Same level elsewhere: down the flow field toward the player
  const step = World.flowStep(fieldTo(z.target.key, t.x, t.z), z.pos.x, z.pos.z, _step);
  if (step) { steerTo(z, step.x, step.z); return true; }
  if (flat > 0.5) { steerTo(z, t.x, t.z); return true; }
  return false;
}

function pickTarget(z, players) {
  let best = null, bd = 1e9;
  for (const p of players) {
    if (!p.standing) continue;
    const d = Math.hypot(p.pos.x - z.pos.x, p.pos.z - z.pos.z) + Math.abs(p.pos.y - z.pos.y) * 3;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function move(z, dt, speed) {
  const acc = Math.min(1, dt * (z.tier === 2 ? 7 : 5));
  z.vel.x += (_dir.x * speed - z.vel.x) * acc;
  z.vel.z += (_dir.z * speed - z.vel.z) * acc;
  z.pos.x += z.vel.x * dt; z.pos.z += z.vel.z * dt;
  z.velY -= Config.PHYS.gravity * dt; z.pos.y += z.velY * dt;
  const res = World.resolveMovement(z.pos, RADIUS, HEIGHT, z.velY);
  z.velY = res.velY;
  const b = World.bounds;
  z.pos.x = Math.max(b.minX + 0.4, Math.min(b.maxX - 0.4, z.pos.x));
  z.pos.z = Math.max(b.minZ + 0.4, Math.min(b.maxZ - 0.4, z.pos.z));
}

function turnTo(z, yaw, dt, rate = 6) {
  let d = yaw - z.yaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  z.yaw += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
}

function updateDead(z, dt) {
  z.deathT += dt;
  z.anim.fall = Math.min(Math.PI / 2, z.anim.fall + dt * 4.2);
  if (z.pos.y > 0.01) { z.velY -= Config.PHYS.gravity * dt; z.pos.y += z.velY * dt; const r = World.resolveMovement(z.pos, 0.2, 0.4, z.velY); z.velY = r.velY; }
  if (z.deathT > 2.2) z.anim.yOff = -(z.deathT - 2.2) * 0.7;
  return z.deathT < 3.4;
}

function update(dt, ctx) {
  fieldBudget = 3;
  for (let i = list.length - 1; i >= 0; i--) {
    const z = list[i], a = z.anim;
    a.flinch = Math.max(0, a.flinch - dt * 4);
    if (z.dead) { if (!updateDead(z, dt)) remove(z); continue; }
    if ((z.groanT -= dt) <= 0) { z.groanT = 2.5 + Math.random() * 5; ctx.onGroan?.(z); }
    let speed = 0;
    if (z.state === 'climb') {
      const c = z.climb;
      c.t = Math.min(1, c.t + dt / c.dur);
      z.pos.set(c.x0 + (c.x1 - c.x0) * c.t, c.top * 4 * c.t * (1 - c.t), c.z0 + (c.z1 - c.z0) * c.t);
      a.climb = c.t < 0.75;
      a.speed = 1;
      a.phase += dt * 5;
      if (c.t >= 1) { z.state = 'chase'; z.pos.y = 0; z.velY = 0; a.climb = false; }
      continue;
    }
    if (z.state === 'rise') {
      z.riseT += dt;
      const k = Math.min(1, z.riseT / 1.5);
      a.yOff = -1.7 * (1 - k) * (1 - k);
      a.climb = true; a.phase += dt * 4;
      if (k >= 1) { z.state = 'chase'; a.yOff = 0; a.climb = false; }
      continue;
    }
    // Pick (or keep) the nearest standing player
    if ((z.retargetT -= dt) <= 0 || !z.target || !z.target.standing) {
      z.retargetT = 0.8 + Math.random() * 0.6;
      const t = pickTarget(z, ctx.players);
      if (t !== z.target) z.route = null;
      z.target = t;
    }
    if (z.state === 'attack') {
      z.attackT += dt;
      a.attack = z.attackT / ZM.attackTime;
      const t = z.target;
      if (t) turnTo(z, Math.atan2(-(t.pos.x - z.pos.x), -(t.pos.z - z.pos.z)), dt, 8);
      if (!z.hitDone && z.attackT >= ZM.attackWindup) {
        z.hitDone = true;
        if (t && t.standing && Math.hypot(t.pos.x - z.pos.x, t.pos.z - z.pos.z) < ZM.attackReach && Math.abs(t.pos.y - z.pos.y) < 1.2) ctx.onAttack(z, t);
      }
      if (z.attackT >= ZM.attackTime) { z.state = 'chase'; a.attack = -1; }
      move(z, dt, 0);
    } else if (z.target) {
      const t = z.target;
      const flat = Math.hypot(t.pos.x - z.pos.x, t.pos.z - z.pos.z);
      if (flat < ZM.attackRange && Math.abs(t.pos.y - z.pos.y) < 1.0) {
        z.state = 'attack'; z.attackT = 0; z.hitDone = false; z.vel.multiplyScalar(0.3);
        ctx.onSwing?.(z);
        continue;
      }
      if (z.nudge && (z.nudgeT -= dt) > 0) { _dir.copy(z.nudge); speed = z.speed * 0.8; }
      else if (chaseDir(z)) speed = z.speed;
      move(z, dt, speed);
      if (speed > 0) turnTo(z, Math.atan2(-z.vel.x, -z.vel.z), dt, z.tier === 2 ? 9 : 5);
      // Stuck on something: sidestep for a moment
      z.stuckT += dt;
      if (z.stuckT > 1.2) {
        if (speed > 0 && z.stuckPos.distanceTo(z.pos) < 0.25) {
          const side = Math.random() < 0.5 ? 1 : -1;
          z.nudge = new THREE.Vector3(-_dir.z * side, 0, _dir.x * side).add(_a.copy(_dir).multiplyScalar(-0.3)).normalize();
          z.nudgeT = 0.6; z.route = null;
        }
        z.stuckT = 0; z.stuckPos.copy(z.pos);
      }
    } else {
      move(z, dt, 0);
    }
    a.speed = Math.hypot(z.vel.x, z.vel.z);
    a.phase += dt * (a.speed * 2.7 + 0.4);
  }
  separate();
}

/** Push overlapping zombies apart (they crowd, but do not stand inside each other). */
function separate() {
  const n = list.length, min = 0.62;
  for (let i = 0; i < n; i++) {
    const a = list[i];
    if (a.dead || a.state === 'climb' || a.state === 'rise') continue;
    for (let j = i + 1; j < n; j++) {
      const b = list[j];
      if (b.dead || b.state === 'climb' || b.state === 'rise' || Math.abs(a.pos.y - b.pos.y) > 1) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d2 = dx * dx + dz * dz;
      if (d2 >= min * min || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), push = (min - d) / 2 / d;
      a.pos.x -= dx * push; a.pos.z -= dz * push;
      b.pos.x += dx * push; b.pos.z += dz * push;
    }
  }
}

// ---------------------------------------------------------------------------
// Damage and death
// ---------------------------------------------------------------------------
/** Host: apply damage. Returns true if this killed the zombie. */
function damage(z, dmg) {
  if (!z || z.dead) return false;
  z.hp -= dmg;
  z.anim.flinch = 1;
  if (z.hp > 0) return false;
  kill(z);
  return true;
}

function kill(z) {
  if (z.dead) return;
  z.dead = true; z.state = 'dead'; z.deathT = 0; z.hp = 0;
  z.anim.attack = -1; z.anim.climb = false; z.velY = 0;
  if (z.anim.yOff < 0) z.anim.yOff = Math.min(0, z.anim.yOff);
}

const byId = (id) => index.get(id);

// ---------------------------------------------------------------------------
// Network
// ---------------------------------------------------------------------------
/** Host: the horde as numbers (ZSTATE_STRIDE per zombie; see protocol.js). */
function snapshot() {
  const out = [];
  for (const z of list) {
    if (out.length >= ZSTATE_STRIDE * 24) break;
    const a = z.anim;
    const flags = z.tier | (a.climb ? 4 : 0) | (a.attack >= 0 ? 8 : 0) | (z.state === 'rise' ? 16 : 0) | (z.dead ? 32 : 0);
    out.push(z.id, Math.round(z.pos.x * 10), Math.round((z.pos.y + (z.dead ? 0 : a.yOff)) * 10), Math.round(z.pos.z * 10),
      Math.round(z.yaw * 100), Math.max(0, Math.round(z.hp)), flags);
  }
  return out;
}

/** Client: bring the mirrored horde up to date with a snapshot. */
function applySnapshot(arr) {
  const t = now();
  for (let i = 0; i + ZSTATE_STRIDE <= arr.length; i += ZSTATE_STRIDE) {
    const [id, x, y, zz, yaw, hp, flags] = arr.slice(i, i + ZSTATE_STRIDE);
    let z = index.get(id);
    if (!z) {
      if (flags & 32) continue;   // already dead when we first hear of it
      z = create(id, flags & 3);
      z.pos.set(x / 10, y / 10, zz / 10); z.yaw = yaw / 100;
    }
    z.net = { x: x / 10, y: y / 10, z: zz / 10, yaw: yaw / 100, flags };
    z.hp = hp; z.maxHp = Math.max(z.maxHp, hp);
    z.seen = t;
    if (flags & 32) kill(z);
  }
  for (let i = list.length - 1; i >= 0; i--) {
    const z = list[i];
    if (!z.dead && t - z.seen > 0.6) remove(z);
  }
}

/** Client: smooth toward the latest snapshot and animate. */
function updateMirror(dt, onGroan) {
  for (let i = list.length - 1; i >= 0; i--) {
    const z = list[i], a = z.anim, n = z.net;
    a.flinch = Math.max(0, a.flinch - dt * 4);
    if (z.dead) { if (!updateDead(z, dt)) remove(z); continue; }
    if (!n) continue;
    const px = z.pos.x, pz = z.pos.z, k = Math.min(1, dt * 12);
    z.pos.x += (n.x - z.pos.x) * k; z.pos.y += (n.y - z.pos.y) * k; z.pos.z += (n.z - z.pos.z) * k;
    let d = n.yaw - z.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    z.yaw += d * k;
    const sp = Math.hypot(z.pos.x - px, z.pos.z - pz) / Math.max(dt, 1e-4);
    a.speed += (sp - a.speed) * Math.min(1, dt * 8);
    a.climb = !!(n.flags & (4 | 16));
    if (n.flags & 8) { if (a.attack < 0) a.attack = 0; a.attack = Math.min(1, a.attack + dt / ZM.attackTime); } else a.attack = -1;
    a.phase += dt * (a.speed * 2.7 + 0.4);
    if ((z.groanT -= dt) <= 0) { z.groanT = 2.5 + Math.random() * 5; onGroan?.(z); }
  }
}

/** Client -> host: the mirrored zombies become simulated ones where they stand. */
function adopt() {
  for (const z of list) {
    if (z.dead) continue;
    z.state = 'chase'; z.climb = null; z.route = null; z.target = null; z.velY = 0;
    z.anim.yOff = 0; z.anim.climb = false; z.anim.attack = -1;
    if (Math.abs(z.pos.z) > HALF_Z - 1.5) {   // was still climbing the fence: put it down inside
      const p = World.nearestFreePoint(z.pos.x, Math.sign(z.pos.z) * (HALF_Z - 3));
      if (p) z.pos.copy(p);
    }
    z.pos.y = Math.max(0, z.pos.y);
    z.hp = Math.max(1, z.hp);
  }
  nextId = list.reduce((m, z) => Math.max(m, z.id + 1), nextId);
}

export const Horde = { list, reset, alive, spawn, update, damage, kill, snapshot, applySnapshot, updateMirror, adopt, byId };
