/**
 * Zombies-mode stations on the bridge, built the first time zombies mode starts
 * and hidden in multiplayer:
 *   - weapon racks on the walls (buy the gun, or ammo for one you carry)
 *   - the loot crate: a random gun; after a few rolls it is airlifted to another spot
 *   - four perk machines
 *   - the overhaul bench on the bus's upper deck (doubles a gun's damage)
 *   - debris at the foot of the stairs: the upper floors and the bus's upper deck stay
 *     closed until someone pays
 * Everything solid has colliders (and blocks the ground navigation grid),
 * switched off outside zombies mode.
 *
 * The crate and the doors are shared between co-op players (index.js sends
 * their events); the bench and the racks are personal.
 *
 * API
 *   buildStations(scene), setActive(on), resetStations(crateSpot), updateStations(dt)
 *   nearestStation(pos, fwd) -> { kind: 'rack' | 'crate' | 'perk' | 'bench' | 'door', ... } | null
 *   openDoor(id) -> newly opened?, isDoorOpen(id), openDoorIds()
 *   crate: { spot, state, owner, weaponId, t } ; rollCrate(owner, weaponId | 'move', nextSpot), takeCrateWeapon(),
 *          moveCrate(spot) (an idle crate only: a player joining a game in progress)
 *   bench: { state, weaponId, up, t } ; startBench(weaponId), takeBenchWeapon()
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { Weapons } from '../weapons/index.js';
import { World } from '../world/index.js';
import { BENCH_SPOT, CRATE_POOL, CRATE_SPOTS, DOORS, PERKS, PERK_SPOTS, WALL_BUYS, ZM } from './rules.js';

let built = false, active = false;
const racks = [], machines = [], doors = [];
export const crate = { spot: 0, state: 'idle', owner: null, weaponId: null, t: 0, nextSpot: 0, group: null, lid: null, glow: null, beam: null, display: null, displayId: null, solids: [], use: null };
export const bench = { state: 'idle', weaponId: null, up: false, t: 0, group: null, display: null, displayId: null, glow: null };

const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...o });
const add = (parent, geo, mat, x, y, z, o = {}) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (o.rx || o.ry || o.rz) m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
  m.castShadow = o.cast !== false; m.receiveShadow = true;
  parent.add(m);
  return m;
};
const sign = (lines, o) => { const t = World.B.signTex(lines, o); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.18, emissiveMap: t }); };

/** A gun model (world detail) lying along a wall, side on. */
function gunModel(id) {
  const g = Weapons.build(id, false);
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return g;
}

/** Collider + optional navigation block for a box given by its centre and size (rotY 0 or PI/2 only). */
function solid(cx, cy, cz, sx, sy, sz, rotY = 0, surface = 'metal') {
  const c = World.addCollider(cx, cy, cz, sx, sy, sz, rotY, { surface, map: false });
  c.move = c.shot = false;
  const swap = Math.abs(Math.sin(rotY)) > 0.5;
  const hx = (swap ? sz : sx) / 2, hz = (swap ? sx : sz) / 2;
  return { c, nav: cy - sy / 2 < 0.5 ? [cx - hx, cz - hz, cx + hx, cz + hz] : null, on: false };
}
function enable(s, on) {
  if (!s || s.on === on) return;
  s.on = on;
  s.c.move = s.c.shot = on;
  if (s.nav) World.setBlocked(s.nav[0], s.nav[1], s.nav[2], s.nav[3], on);
}

// ---------------------------------------------------------------------------
// Building
// ---------------------------------------------------------------------------
function buildRack(scene, w) {
  const wep = Config.WEAPONS[w.id];
  const g = new THREE.Group();
  const yaw = Math.atan2(-w.nx, -w.nz);    // local -Z (the front) along the wall normal, toward the player
  g.position.set(w.x, 0, w.z); g.rotation.y = yaw;
  const board = std({ color: 0x6b737d, roughness: 0.85 }), brass = std({ color: 0xc9a227, metalness: 0.4 });
  add(g, Assets.boxGeo(1.3, 0.62, 0.04), board, 0, 1.5, -0.02);
  add(g, Assets.boxGeo(1.38, 0.05, 0.06), brass, 0, 1.83, -0.03);
  add(g, Assets.boxGeo(1.38, 0.05, 0.06), brass, 0, 1.17, -0.03);
  add(g, Assets.boxGeo(1.0, 0.16, 0.012), sign([{ text: `${wep.name.toUpperCase()}  ·  ${w.price}`, y: 0.55, size: 0.62 }], { w: 512, h: 80, bg: '#11151a', fg: '#f2d36b' }), 0, 1.06, -0.05, { cast: false });
  const gun = gunModel(w.id);
  gun.rotation.y = -Math.PI / 2;     // bore along the wall, left side facing out
  // Fit it on the board, centred (the model's origin is its trigger)
  const box = new THREE.Box3().setFromObject(gun);
  const scale = Math.min(1.25, 1.1 / Math.max(0.2, box.max.x - box.min.x));
  gun.scale.setScalar(scale);
  gun.position.set(-(box.min.x + box.max.x) / 2 * scale, 1.5 - (box.min.y + box.max.y) / 2 * scale, -0.1);
  g.add(gun);
  scene.add(g);
  g.visible = false;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  racks.push({ ...w, group: g, use: new THREE.Vector3(w.x + fx * 0.4, 1.0, w.z + fz * 0.4) });
}

function buildMachine(scene, spot) {
  const p = PERKS[spot.id], col = new THREE.Color(p.color);
  const g = new THREE.Group();
  g.position.set(spot.x, spot.y, spot.z); g.rotation.y = spot.ry;
  const body = std({ color: col, roughness: 0.45, metalness: 0.2 });
  add(g, Assets.chamferBox(0.95, 2.05, 0.75, 0.04), body, 0, 1.025, 0);
  add(g, Assets.boxGeo(0.8, 1.15, 0.02), sign([
    { text: p.name.toUpperCase(), y: 0.2, size: 0.064 },
    { text: p.desc.split(' · ')[0], y: 0.42, size: 0.052, weight: 500 },
    { text: String(p.price), y: 0.78, size: 0.17, color: '#ffe9a0' }
  ], { w: 512, h: 740, bg: '#0d1014', fg: p.color, border: p.color }), 0, 1.25, -0.386, { cast: false });
  add(g, Assets.boxGeo(0.95, 0.1, 0.77), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(1.6), toneMapped: false }), 0, 2.0, 0, { cast: false });
  add(g, Assets.boxGeo(0.3, 0.2, 0.06), std({ color: 0x111317 }), 0, 0.42, -0.39);
  scene.add(g);
  g.visible = false;
  const fx = -Math.sin(spot.ry), fz = -Math.cos(spot.ry);
  const s = solid(spot.x, spot.y + 1.025, spot.z, 0.95, 2.05, 0.75, spot.ry);
  machines.push({ ...spot, perk: p, group: g, solid: s, use: new THREE.Vector3(spot.x + fx * 0.75, spot.y + 1.0, spot.z + fz * 0.75) });
}

function buildCrate(scene) {
  const g = new THREE.Group();
  const shell = std({ color: 0x3d4a2a, roughness: 0.6, metalness: 0.25 });
  const trim = std({ color: 0xb8bcc2, roughness: 0.35, metalness: 0.8 });
  add(g, Assets.chamferBox(1.6, 0.62, 0.85, 0.03), shell, 0, 0.31, 0);
  [-0.8, 0.8].forEach((x) => add(g, Assets.boxGeo(0.05, 0.64, 0.88), trim, x, 0.32, 0));
  const decal = World.B.decalTex((ctx, w, h) => {
    ctx.fillStyle = '#e8d23a';
    ctx.beginPath(); ctx.arc(w / 2, h / 2, h * 0.1, 0, Math.PI * 2); ctx.fill();
    for (let k = 0; k < 3; k++) {                    // trefoil
      const a = k * Math.PI * 2 / 3 - Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.arc(w / 2, h / 2, h * 0.4, a - 0.5, a + 0.5); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#3d4a2a'; ctx.beginPath(); ctx.arc(w / 2, h / 2, h * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8d23a'; ctx.beginPath(); ctx.arc(w / 2, h / 2, h * 0.09, 0, Math.PI * 2); ctx.fill();
  }, 256, 256);
  const decalMat = new THREE.MeshStandardMaterial({ map: decal, transparent: true, depthWrite: false, roughness: 0.6 });
  [-1, 1].forEach((s) => add(g, new THREE.PlaneGeometry(0.42, 0.42), decalMat, 0, 0.33, s * 0.428, { ry: s > 0 ? 0 : Math.PI, cast: false }));
  // Lid, hinged at the back edge
  const lid = new THREE.Group(); lid.position.set(0, 0.62, 0.42); g.add(lid);
  add(lid, Assets.chamferBox(1.6, 0.1, 0.85, 0.03), shell, 0, 0.05, -0.425);
  add(lid, Assets.boxGeo(1.62, 0.03, 0.06), trim, 0, 0.08, -0.84);
  crate.lid = lid;
  crate.glow = add(g, Assets.boxGeo(1.5, 0.02, 0.75), new THREE.MeshBasicMaterial({ color: 0xd8ff7a, toneMapped: false }), 0, 0.6, 0, { cast: false });
  // Beacon so the crate can be found from anywhere
  const beamTex = Assets.canvasTex(32, (ctx, w, h) => {
    const grd = ctx.createLinearGradient(0, h, 0, 0);
    grd.addColorStop(0, 'rgba(210,255,120,0.55)'); grd.addColorStop(1, 'rgba(210,255,120,0)');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, w, h);
  }, { height: 128, clamp: true });
  crate.beam = add(g, new THREE.CylinderGeometry(0.16, 0.26, 28, 12, 1, true), new THREE.MeshBasicMaterial({
    map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false
  }), 0, 14.6, 0, { cast: false });
  crate.group = g;
  crate.solids = CRATE_SPOTS.map((p) => solid(p.x, 0.4, p.z, 1.6, 0.8, 0.85, p.ry));
  scene.add(g);
  g.visible = false;
}

function buildBench(scene) {
  const s = BENCH_SPOT, g = new THREE.Group();
  g.position.set(s.x, s.y, s.z); g.rotation.y = s.ry;
  const steel = std({ color: 0x5b6470, metalness: 0.5, roughness: 0.45 });
  add(g, Assets.boxGeo(0.72, 0.06, 0.62), std({ color: 0x8a5a34, roughness: 0.8 }), 0, 0.88, 0);
  [-0.31, 0.31].forEach((x) => [-0.26, 0.26].forEach((z) => add(g, Assets.boxGeo(0.05, 0.86, 0.05), steel, x, 0.43, z)));
  add(g, Assets.boxGeo(0.7, 0.42, 0.22), std({ color: 0x2b2f36 }), 0, 1.12, 0.22);
  add(g, Assets.boxGeo(0.44, 0.16, 0.02), new THREE.MeshBasicMaterial({ color: 0xb48cff, toneMapped: false }), 0, 1.16, 0.105, { cast: false });
  add(g, Assets.boxGeo(0.16, 0.12, 0.12), steel, -0.22, 0.97, -0.12);   // vice
  add(g, Assets.boxGeo(0.62, 0.13, 0.012), sign([{ text: `OVERHAUL · ${ZM.upgradePrice}`, y: 0.55, size: 0.6 }], { w: 512, h: 96, bg: '#14101c', fg: '#c9b0ff' }), 0, 1.42, 0.2, { cast: false });
  bench.glow = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xb48cff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  bench.glow.scale.set(0.9, 0.5, 1); bench.glow.position.set(0, 1.05, -0.05);
  g.add(bench.glow);
  bench.group = g;
  scene.add(g);
  g.visible = false;
  const fx = -Math.sin(s.ry), fz = -Math.cos(s.ry);
  bench.solid = solid(s.x, s.y + 0.6, s.z, 0.72, 1.2, 0.62, s.ry);
  bench.use = new THREE.Vector3(s.x + fx * 0.55, s.y + 1.0, s.z + fz * 0.55);
}

function buildDoor(scene, d) {
  const g = new THREE.Group();
  const wood = std({ color: 0x6b4a2b, roughness: 0.9 }), plate = std({ color: 0x6b7280, metalness: 0.45, roughness: 0.55 });
  const solids = [];
  let use = null;
  d.piles.forEach(([x0, x1, z0, z1], k) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0, H = 2.3;
    const along = sx > sz;          // the pile spans the stair's width
    const L = along ? sx : sz;
    for (let i = 0; i < 5; i++) {   // planks and sheets wedged across, crooked
      const y = 0.25 + i * 0.44, tilt = (Assets.hash(i, k, 7) - 0.5) * 0.5;
      add(g, Assets.boxGeo(along ? L + 0.1 : 0.06, 0.22, along ? 0.06 : L + 0.1), i % 2 ? plate : wood, cx, y, cz, { rx: along ? 0 : tilt, rz: along ? tilt : 0 });
    }
    add(g, Assets.boxGeo(along ? 0.5 : 0.36, 0.5, along ? 0.36 : 0.5), wood, cx + (along ? -L * 0.25 : 0), 0.25, cz + (along ? 0 : L * 0.25));
    add(g, Assets.boxGeo(along ? L * 0.9 : 0.02, 0.2, along ? 0.02 : L * 0.9), sign([{ text: `CLEAR DEBRIS · ${d.price}`, y: 0.55, size: 0.58 }], { w: 512, h: 72, bg: '#2a1a0c', fg: '#ffcf70' }), cx, 1.15, cz, { cast: false });
    solids.push(solid(cx, H / 2, cz, sx, H, sz, 0, 'wood'));
    if (!use) use = new THREE.Vector3(cx, 1.0, cz);
  });
  scene.add(g);
  g.visible = false;
  doors.push({ ...d, group: g, solids, open: false, use, uses: d.piles.map(([x0, x1, z0, z1]) => new THREE.Vector3((x0 + x1) / 2, 1.0, (z0 + z1) / 2)) });
}

export function buildStations(scene) {
  if (built) return;
  built = true;
  WALL_BUYS.forEach((w) => buildRack(scene, w));
  PERK_SPOTS.forEach((p) => buildMachine(scene, p));
  buildCrate(scene);
  buildBench(scene);
  DOORS.forEach((d) => buildDoor(scene, d));
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
function placeCrate(spot) {
  crate.spot = spot;
  const s = CRATE_SPOTS[spot];
  crate.group.position.set(s.x, 0, s.z);
  crate.group.rotation.y = s.ry;
  crate.solids.forEach((c, i) => enable(c, active && i === spot));
  crate.use = new THREE.Vector3(s.x, 0.8, s.z);
}

/** Show or hide everything (and switch the colliders) for zombies mode. */
export function setActive(on) {
  if (!built) return;
  active = on;
  racks.forEach((r) => { r.group.visible = on; });
  machines.forEach((m) => { m.group.visible = on; enable(m.solid, on); });
  bench.group.visible = on; enable(bench.solid, on);
  crate.group.visible = on && crate.state !== 'away';
  crate.solids.forEach((c, i) => enable(c, on && i === crate.spot && crate.state !== 'away'));
  doors.forEach((d) => { d.group.visible = on && !d.open; d.solids.forEach((s) => enable(s, on && !d.open)); });
  if (!on) clearDisplay(crate), clearDisplay(bench);
}

/** New game: doors closed, crate idle at `crateSpot`, bench free. */
export function resetStations(crateSpot) {
  doors.forEach((d) => { d.open = false; });
  Object.assign(crate, { state: 'idle', owner: null, weaponId: null, t: 0, uses: 0, moveAfter: rollMoveAfter() });
  placeCrate(crateSpot);
  Object.assign(bench, { state: 'idle', weaponId: null, up: false, t: 0 });
  clearDisplay(crate); clearDisplay(bench);
  crate.lid.rotation.x = 0; crate.glow.visible = false; crate.beam.visible = true;
  setActive(true);
}

const rollMoveAfter = () => ZM.boxMoveAfter[0] + Math.floor(Math.random() * (ZM.boxMoveAfter[1] - ZM.boxMoveAfter[0] + 1));

export function openDoor(id) {
  const d = doors.find((x) => x.id === id);
  if (!d || d.open) return false;
  d.open = true;
  d.group.visible = false;
  d.solids.forEach((s) => enable(s, false));
  return true;
}
export const isDoorOpen = (id) => !!doors.find((x) => x.id === id)?.open;
export const openDoorIds = () => doors.filter((d) => d.open).map((d) => d.id);

/** Put the idle crate at another spot straight away (syncing a player who joins mid-game). */
export function moveCrate(spot) {
  if (crate.state !== 'idle' || !CRATE_SPOTS[spot] || spot === crate.spot) return;
  placeCrate(spot);
}

function clearDisplay(o) {
  if (o.display) { o.display.parent?.remove(o.display); o.display = null; o.displayId = null; }
}
function showDisplay(o, id, parent, y) {
  if (o.displayId === id) return;
  clearDisplay(o);
  const g = gunModel(id);
  g.rotation.y = -Math.PI / 2;
  g.position.set(0, y, 0);
  parent.add(g);
  o.display = g; o.displayId = id;
}

/** Random crate weapon for a player who already carries `owned` (never one of those). */
export function crateWeapon(owned) {
  const pool = CRATE_POOL.filter(([id]) => !owned.includes(id));
  let r = Math.random() * pool.reduce((s, [, w]) => s + w, 0);
  for (const [id, w] of pool) { r -= w; if (r <= 0) return id; }
  return pool[0]?.[0] ?? 'm4a1';
}

/** Does the next roll airlift the crate away? (decided by whoever rolls) */
export const crateShouldMove = () => (crate.uses || 0) + 1 >= crate.moveAfter && Math.random() < 0.55;

/** A roll began (anyone's): result is a weapon id, or 'move' (then nextSpot is where it lands). */
export function rollCrate(owner, result, nextSpot) {
  if (crate.state !== 'idle') return false;
  Object.assign(crate, { state: 'rolling', owner, weaponId: result, t: 0, nextSpot, cycleT: 0 });
  crate.uses = (crate.uses || 0) + 1;
  crate.glow.visible = true;
  Sfx.play('crate_open', { pos: crate.group.position });
  return true;
}

/** The crate's owner took the weapon. */
export function takeCrateWeapon() {
  const id = crate.weaponId;
  clearDisplay(crate);
  Object.assign(crate, { state: 'idle', owner: null, weaponId: null, t: 0 });
  crate.glow.visible = false;
  return id;
}

export function startBench(weaponId, up) {
  Object.assign(bench, { state: 'working', weaponId, up, t: 0 });
  showDisplay(bench, weaponId, bench.group, 0.98);
  bench.display.position.z = -0.05;
  Sfx.play('overhaul', { pos: bench.group.position });
}

export function takeBenchWeapon() {
  const id = bench.weaponId;
  clearDisplay(bench);
  Object.assign(bench, { state: 'idle', weaponId: null, t: 0 });
  return id;
}

/** Animate the crate (lid, cycling guns, the airlift) and the bench. Returns events: 'crate-moved' when it lands elsewhere. */
export function updateStations(dt) {
  if (!active) return null;
  let event = null;
  const c = crate;
  c.beam.material.opacity = 0.32 + Math.sin(performance.now() / 400) * 0.08;
  if (c.state === 'rolling') {
    c.t += dt;
    c.lid.rotation.x = Math.min(c.lid.rotation.x + dt * 4, 1.9);
    c.cycleT -= dt;
    const k = Math.min(1, c.t / ZM.boxRoll);
    if (c.cycleT <= 0) {
      c.cycleT = 0.06 + k * k * 0.3;
      const ids = CRATE_POOL.map(([id]) => id);
      showDisplay(c, ids[Math.floor(Math.random() * ids.length)], c.group, 0.55);
      Sfx.play('crate_tick', { pos: c.group.position });
    }
    if (c.display) c.display.position.y = 0.55 + k * 0.55;
    if (c.t >= ZM.boxRoll) {
      if (c.weaponId === 'move') { c.state = 'leaving'; c.t = 0; clearDisplay(c); Sfx.play('crate_leave', { pos: c.group.position }); }
      else { c.state = 'offer'; c.t = 0; showDisplay(c, c.weaponId, c.group, 1.1); Sfx.play('crate_ready', { pos: c.group.position }); }
    }
  } else if (c.state === 'offer') {
    c.t += dt;
    if (c.display) { c.display.rotation.y = -Math.PI / 2 + Math.sin(c.t * 1.5) * 0.25; c.display.position.y = 1.1 - Math.min(0.4, c.t / ZM.boxOffer * 0.4); }
    if (c.t >= ZM.boxOffer) { clearDisplay(c); c.state = 'idle'; c.owner = null; c.glow.visible = false; }
  } else if (c.state === 'leaving') {
    c.t += dt;
    c.group.position.y = Math.max(0, (c.t - 0.6) * (c.t - 0.6) * 3);
    c.group.rotation.y += dt * c.t * 2;
    if (c.t > 3.2) { c.state = 'away'; c.t = 0; c.group.visible = false; crate.solids.forEach((x) => enable(x, false)); }
  } else if (c.state === 'away') {
    c.t += dt;
    if (c.t > 5) {
      Object.assign(c, { state: 'idle', owner: null, weaponId: null, t: 0, uses: 0, moveAfter: rollMoveAfter() });
      placeCrate(c.nextSpot);
      c.group.visible = true; c.group.position.y = 0;
      c.glow.visible = false;
      event = 'crate-moved';
    }
  } else {
    c.lid.rotation.x = Math.max(0, c.lid.rotation.x - dt * 3);
  }
  // Bench
  if (bench.state === 'working') {
    bench.t += dt;
    bench.glow.material.opacity = 0.4 + Math.random() * 0.5;
    if (bench.t >= ZM.upgradeTime) { bench.state = 'ready'; bench.t = 0; Sfx.play('crate_ready', { pos: bench.group.position }); }
  } else if (bench.state === 'ready') {
    bench.t += dt;
    bench.glow.material.opacity = 0.55 + Math.sin(bench.t * 5) * 0.2;
    if (bench.display) bench.display.position.y = 0.98 + Math.min(0.25, bench.t * 0.5);
    if (bench.t >= ZM.upgradeOffer) { takeBenchWeapon(); bench.glow.material.opacity = 0; }
  } else bench.glow.material.opacity = 0;
  return event;
}

/** The station the player can use from `pos` looking along `fwd` (both world space), or null. */
export function nearestStation(pos, fwd) {
  if (!active) return null;
  let best = null, bd = 1e9;
  const consider = (use, reach, item) => {
    if (!use) return;
    const dx = use.x - pos.x, dz = use.z - pos.z, dy = use.y - (pos.y - 0.6);
    const d = Math.hypot(dx, dz);
    if (d > reach || Math.abs(dy) > 1.3) return;
    if (d > 0.5 && (dx * fwd.x + dz * fwd.z) / d < 0.15) return;   // roughly facing it
    if (d < bd) { bd = d; best = item; }
  };
  racks.forEach((r) => consider(r.use, 1.5, { kind: 'rack', rack: r }));
  machines.forEach((m) => consider(m.use, 1.4, { kind: 'perk', machine: m }));
  if (crate.state !== 'away' && crate.state !== 'leaving') consider(crate.use, 1.9, { kind: 'crate' });
  consider(bench.use, 1.4, { kind: 'bench' });
  doors.forEach((d) => { if (!d.open) d.uses.forEach((u) => consider(u, 1.6, { kind: 'door', door: d })); });
  return best;
}

