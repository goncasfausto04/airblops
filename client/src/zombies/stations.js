/**
 * Zombies-mode stations, one set per map (built the first time zombies starts on it, from
 * places/), hidden in multiplayer and on the other maps:
 *   - weapon racks on the walls (buy the gun, or ammo for one you carry)
 *   - the loot crate: a random gun; after a few rolls it is airlifted to another spot
 *   - four perk machines (cabinets of their own in machines.js)
 *   - the overhaul bench (doubles a gun's damage; the machine itself is in overhaul.js)
 *   - debris closing the paid areas: piles where you pay (at a stair foot, or barricading a
 *     doorway) and lids filling stairwells at the top, so jumping past a pile leads nowhere
 * Everything solid has colliders (and blocks the ground navigation grid), switched off outside
 * zombies mode. The crate and bench models are shared by the sets and moved to the active one.
 *
 * The crate and the doors are shared between co-op players (index.js sends
 * their events); the bench and the racks are personal.
 *
 * API
 *   buildStations(scene, mapId, places)  build (once per map) and make that map's set current
 *   setActive(on), resetStations(crateSpot), updateStations(dt)
 *   nearestStation(pos, fwd) -> { kind: 'rack' | 'crate' | 'perk' | 'bench' | 'door', ... } | null
 *   dispense(machine)     play a perk machine's vending animation (after buying)
 *   openDoor(id) -> newly opened?, isDoorOpen(id), openDoorIds()
 *   crate: { spot, state, owner, weaponId, t } ; rollCrate(owner, weaponId | 'move', nextSpot), takeCrateWeapon(),
 *          moveCrate(spot) (an idle crate only: a player joining a game in progress)
 *   bench: { state, weaponId, up, t } ; startBench(weaponId), takeBenchWeapon()
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { Armoury } from '../match/armoury.js';
import { Weapons } from '../weapons/index.js';
import { World } from '../world/index.js';
import { buildCabinet } from './machines.js';
import { SIZE, buildOverhaul } from './overhaul.js';
import { CRATE_POOL, PERKS, ZM } from './rules.js';

let shared = false, active = false;
const sets = new Map();     // mapId -> { id, places, racks, machines, doors, crateSolids, benchSolid, benchUse }
let cur = null;
export const crate = { spot: 0, state: 'idle', owner: null, weaponId: null, t: 0, nextSpot: 0, group: null, lid: null, glow: null, beam: null, display: null, displayId: null, use: null };
export const bench = { state: 'idle', weaponId: null, up: false, t: 0, group: null, machine: null };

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
function gunModel(id, look = null) {
  const g = Weapons.build(id, false, look);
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
  s.c.move = on; s.c.shot = on && !s.mesh;   // (bullets go through a mesh)
  if (s.nav) World.setBlocked(s.nav[0], s.nav[1], s.nav[2], s.nav[3], on);
}

// ---------------------------------------------------------------------------
// Building
// ---------------------------------------------------------------------------
function buildRack(scene, set, w) {
  const wep = Config.WEAPONS[w.id];
  const g = new THREE.Group();
  const yaw = Math.atan2(-w.nx, -w.nz);    // local -Z (the front) along the wall normal, toward the player
  g.position.set(w.x, w.y || 0, w.z); g.rotation.y = yaw;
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
  set.racks.push({ ...w, group: g, use: new THREE.Vector3(w.x + fx * 0.4, (w.y || 0) + 1.0, w.z + fz * 0.4) });
}

function buildMachine(scene, set, spot) {
  const p = PERKS[spot.id];
  const g = new THREE.Group();
  g.position.set(spot.x, spot.y, spot.z); g.rotation.y = spot.ry;
  const cabinet = buildCabinet(spot.id, p);
  g.add(cabinet.group);
  scene.add(g);
  g.visible = false;
  const fx = -Math.sin(spot.ry), fz = -Math.cos(spot.ry);
  const s = solid(spot.x, spot.y + 1.025, spot.z, 0.95, 2.05, 0.75, spot.ry);
  set.machines.push({ ...spot, perk: p, group: g, cabinet, solid: s, use: new THREE.Vector3(spot.x + fx * 0.75, spot.y + 1.0, spot.z + fz * 0.75) });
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
  scene.add(g);
  g.visible = false;
}

function buildBench(scene) {
  bench.machine = buildOverhaul(ZM.upgradePrice);
  bench.group = bench.machine.group;
  scene.add(bench.group);
  bench.group.visible = false;
}

/** A map's bench: its collider and use point (the shared model moves there when the set is current). */
function benchSpot(set) {
  const [w, h, d] = SIZE, s = set.places.bench, fx = -Math.sin(s.ry), fz = -Math.cos(s.ry);
  set.benchSolid = solid(s.x, s.y + h / 2, s.z, w, h, d, s.ry);
  set.benchUse = new THREE.Vector3(s.x + fx * 0.75, s.y + 1.0, s.z + fz * 0.75);
}

/** A pile's defaults: 2.3 m high, on the ground, used from its centre. */
const pileOf = (p) => ({ y0: 0, h: 2.3, use: null, face: 1, ...p });

function buildDoor(scene, set, d) {
  const g = new THREE.Group();
  const wood = std({ color: 0x6b4a2b, roughness: 0.9 }), plate = std({ color: 0x6b7280, metalness: 0.45, roughness: 0.55 }), dark = std({ color: 0x3b3229, roughness: 0.95 });
  const solids = [], uses = [];
  d.piles.map(pileOf).forEach(({ box: [x0, x1, z0, z1], y0, h, use, face }, k) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0;
    const along = sx > sz;          // planks span the pile's long side (the stair's width, the doorway)
    const L = along ? sx : sz;
    const n = Math.max(3, Math.round((h - 0.3) / 0.44) + 1);
    for (let i = 0; i < n; i++) {   // planks and sheets wedged across, crooked
      const y = y0 + 0.25 + i * (h - 0.4) / (n - 1), tilt = (Assets.hash(i, k, 7) - 0.5) * 0.5, out = (i - (n - 1) / 2) * 0.004;   // (they cross: never two in one plane)
      add(g, Assets.boxGeo(along ? L + 0.1 : 0.06, 0.22, along ? 0.06 : L + 0.1), i % 2 ? plate : wood, cx + (along ? 0 : out), y, cz + (along ? out : 0), { rx: along ? 0 : tilt, rz: along ? tilt : 0 });
    }
    add(g, Assets.boxGeo(along ? 0.5 : 0.36, 0.5, along ? 0.36 : 0.5), wood, cx + (along ? -L * 0.25 : 0), y0 + 0.25, cz + (along ? 0 : L * 0.25));
    // The price board, in front of the planks on the side it is bought from
    const board = sign([{ text: `CLEAR DEBRIS · ${d.price}`, y: 0.55, size: 0.58 }], { w: 512, h: 72, bg: '#2a1a0c', fg: '#ffcf70' });
    const sd = use ? Math.sign(along ? use[1] - cz : use[0] - cx) || 1 : face;
    add(g, Assets.boxGeo(along ? L * 0.9 : 0.02, 0.2, along ? 0.02 : L * 0.9), board, cx + (along ? 0 : sd * 0.08), y0 + 1.15, cz + (along ? sd * 0.08 : 0), { cast: false });
    solids.push(solid(cx, y0 + h / 2, cz, sx, h, sz, 0, 'wood'));
    uses.push(new THREE.Vector3(use ? use[0] : cx, y0 + 1.0, use ? use[1] : cz));
  });
  (d.lids || []).forEach((lid, k) => {
    buildLid(g, lid, k, wood, plate, dark);
    const [x0, x1, z0, z1] = lid.box;
    solids.push(solid((x0 + x1) / 2, (lid.y0 + lid.y1) / 2, (z0 + z1) / 2, x1 - x0, lid.y1 - lid.y0, z1 - z0, 0, 'wood'));
  });
  (d.boards || []).forEach(({ box: [x0, x1, z0, z1], y0, y1 }, k) => {   // planks nailed over a window
    const along = x1 - x0 > z1 - z0, L = along ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = (j) => Assets.hash(k, j, 23);
    for (let i = 0; i < 3; i++) {
      const tilt = (r(i) - 0.5) * 0.28, y = y0 + (i + 0.5) * (y1 - y0) / 3, out = (i + (k % 2) * 3) * 0.004;   // (never two in one plane, the next window's included)
      add(g, Assets.boxGeo(along ? L + 0.3 : 0.04, 0.2, along ? 0.04 : L + 0.3), r(i + 5) < 0.25 ? plate : wood, cx + (along ? 0 : out), y, cz + (along ? out : 0), along ? { rz: tilt } : { rx: tilt });
    }
    solids.push(solid(cx, (y0 + y1) / 2, cz, x1 - x0, y1 - y0, z1 - z0, 0, 'wood'));
  });
  (d.fences || []).forEach((f) => {
    buildFence(g, f, plate);
    const { box: [x0, x1, z0, z1], y0, capped } = f, y1 = capped ? f.y1 : SKY;   // (nobody jumps over it, whatever they stand on)
    solids.push({ ...solid((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0), mesh: true });
  });
  bakeDoor(g);
  scene.add(g);
  g.visible = false;
  set.doors.push({ ...d, group: g, solids, open: false, use: uses[0], uses });
}

const SKY = 12;   // how high a fence stops people, well over the mesh
let wire = null;
/** A mesh fence on something high (a roof), along x or z: posts, a rail along the top and see-through mesh. */
function buildFence(g, { box: [x0, x1, z0, z1], y0, y1 }, steel) {
  wire = wire || new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, map: Assets.canvasTex(128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(92,99,104,0.9)'; ctx.lineWidth = 2;
    for (let i = -4; i < 8; i++) for (const s of [1, -1]) { ctx.beginPath(); ctx.moveTo((i * w) / 4, s > 0 ? 0 : h); ctx.lineTo((i * w) / 4 + w, s > 0 ? h : 0); ctx.stroke(); }
  }) });
  const along = x1 - x0 > z1 - z0, L = along ? x1 - x0 : z1 - z0, H = y1 - y0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, n = Math.max(1, Math.round(L / 2.5));
  const mesh = new THREE.PlaneGeometry(L, H - 0.05), uv = mesh.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L * 2, uv.getY(i) * H * 2);
  add(g, mesh, wire, cx, y0 + H / 2 - 0.025, cz, { ry: along ? 0 : Math.PI / 2, cast: false });
  add(g, Assets.boxGeo(along ? L : 0.04, 0.04, along ? 0.04 : L), steel, cx, y1 - 0.02, cz);
  for (let i = 0; i <= n; i++) {
    const u = (i / n - 0.5) * (L - 0.06);
    add(g, Assets.boxGeo(0.045, H - 0.04, 0.045), steel, cx + (along ? u : 0), y0 + H / 2 - 0.02, cz + (along ? 0 : u));
  }
}

/**
 * Merge a door's planks, blocks and boards per material: it only ever shows or hides whole, and its
 * 40-odd loose boxes were a draw call each, in the main pass and again in the shadow pass.
 */
function bakeDoor(g) {
  g.updateMatrixWorld(true);
  const buckets = new Map();
  g.children.forEach((m) => {
    if (!buckets.has(m.material)) buckets.set(m.material, { items: [], cast: m.castShadow });
    buckets.get(m.material).items.push({ geo: m.geometry, matrix: m.matrix.clone() });
  });
  g.remove(...g.children);
  buckets.forEach(({ items, cast }, mat) => {
    const mesh = new THREE.Mesh(Assets.mergeGeometries(items), mat);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    g.add(mesh);
  });
}

/**
 * Debris filling a stairwell: boards across the hole at its bottom (seen from the stairs below),
 * and a heap of blocks and sheets on them up to the lid's top (seen from the floor above).
 */
function buildLid(g, { box: [x0, x1, z0, z1], y0, y1 }, k, wood, plate, dark) {
  const alongX = x1 - x0 > z1 - z0, L = alongX ? x1 - x0 : z1 - z0, W = alongX ? z1 - z0 : x1 - x0;
  const at = (u, v) => (alongX ? [x0 + u, z0 + v] : [x0 + v, z0 + u]);   // u along the hole, v across it
  const box = (l, h, w) => Assets.boxGeo(alongX ? l : w, h, alongX ? w : l);
  for (let u = 0.15, i = 0; u < L; u += 0.3, i++) {
    const [x, z] = at(u, W / 2), tilt = (Assets.hash(i, k, 3) - 0.5) * 0.1;
    add(g, box(0.27, 0.06, W + 0.08), i % 3 === 1 ? plate : wood, x, y0 + 0.05, z, alongX ? { rx: tilt } : { rz: tilt });
  }
  const n = Math.max(2, Math.round(L / 0.9)), seg = L / n, H = y1 - y0 - 0.1;
  for (let i = 0; i < n; i++) {
    const r = (j) => Assets.hash(i, k, j + 11);
    const hh = H * (0.8 + 0.2 * r(1)), [x, z] = at(seg * (i + 0.5), W / 2);
    add(g, box(seg * (0.82 + 0.12 * r(2)), hh, W * (0.82 + 0.12 * r(3))), r(4) < 0.5 ? wood : dark, x, y0 + 0.1 + hh / 2, z, { ry: (r(5) - 0.5) * 0.2 });
    const sh = Math.min(H + 0.2, 1.3), [px, pz] = at(seg * (i + 0.3 + 0.4 * r(6)), W * (0.25 + 0.5 * r(7)));
    add(g, box(seg * 0.8, sh, 0.03), plate, px, y0 + 0.1 + sh / 2, pz, alongX ? { rx: (r(8) - 0.5) * 0.5 } : { rz: (r(8) - 0.5) * 0.5 });
  }
}

/** Build a map's set (once) and make it the current one; the shared crate and bench models the first time. */
export function buildStations(scene, mapId, places) {
  if (!shared) { shared = true; buildCrate(scene); buildBench(scene); }
  if (cur && cur.id !== mapId) setActive(false);
  let set = sets.get(mapId);
  if (!set) {
    set = { id: mapId, places, racks: [], machines: [], doors: [] };
    places.wallBuys.forEach((w) => buildRack(scene, set, w));
    places.perkSpots.forEach((p) => buildMachine(scene, set, p));
    set.crateSolids = places.crateSpots.map((p) => solid(p.x, (p.y || 0) + 0.4, p.z, 1.6, 0.8, 0.85, p.ry));
    benchSpot(set);
    places.doors.forEach((d) => buildDoor(scene, set, d));
    sets.set(mapId, set);
  }
  cur = set;
  const b = places.bench;
  bench.group.position.set(b.x, b.y, b.z); bench.group.rotation.y = b.ry;
  bench.use = set.benchUse;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
function placeCrate(spot) {
  crate.spot = spot;
  const s = cur.places.crateSpots[spot];
  crate.group.position.set(s.x, s.y || 0, s.z);
  crate.group.rotation.y = s.ry;
  cur.crateSolids.forEach((c, i) => enable(c, active && i === spot));
  crate.use = new THREE.Vector3(s.x, (s.y || 0) + 0.8, s.z);
}

/**
 * Show or hide the current map's set (and switch its colliders) for zombies mode. Call it while
 * that map is the active one: the colliders and navigation blocks live in its slot.
 */
export function setActive(on) {
  if (!cur) return;
  active = on;
  cur.racks.forEach((r) => { r.group.visible = on; });
  cur.machines.forEach((m) => { m.group.visible = on; enable(m.solid, on); });
  bench.group.visible = on; enable(cur.benchSolid, on);
  crate.group.visible = on && crate.state !== 'away';
  cur.crateSolids.forEach((c, i) => enable(c, on && i === crate.spot && crate.state !== 'away'));
  cur.doors.forEach((d) => { d.group.visible = on && !d.open; d.solids.forEach((s) => enable(s, on && !d.open)); });
  if (!on) clearDisplay(crate), bench.machine.unload();
}

/** New game: doors closed, crate idle at `crateSpot`, bench free. */
export function resetStations(crateSpot) {
  cur.doors.forEach((d) => { d.open = false; });
  Object.assign(crate, { state: 'idle', owner: null, weaponId: null, t: 0, uses: 0, moveAfter: rollMoveAfter() });
  placeCrate(crateSpot);
  Object.assign(bench, { state: 'idle', weaponId: null, up: false, t: 0 });
  cur.machines.forEach((m) => m.cabinet.reset());
  clearDisplay(crate); bench.machine.unload();
  crate.lid.rotation.x = 0; crate.glow.visible = false; crate.beam.visible = true;
  setActive(true);
}

const rollMoveAfter = () => ZM.boxMoveAfter[0] + Math.floor(Math.random() * (ZM.boxMoveAfter[1] - ZM.boxMoveAfter[0] + 1));

export function dispense(m) { m.cabinet.dispense(); }

export function openDoor(id) {
  const d = cur?.doors.find((x) => x.id === id);
  if (!d || d.open) return false;
  d.open = true;
  d.group.visible = false;
  d.solids.forEach((s) => enable(s, false));
  return true;
}
export const isDoorOpen = (id) => !!cur?.doors.find((x) => x.id === id)?.open;
/** May zombies come from this area, and the crate go to it? A places file's `zones` names the door that opens each one. */
export const zoneOpen = (zone) => !zone || isDoorOpen(cur?.places.zones?.[zone]);
export const openDoorIds = () => (cur ? cur.doors.filter((d) => d.open).map((d) => d.id) : []);

/** Put the idle crate at another spot straight away (syncing a player who joins mid-game). */
export function moveCrate(spot) {
  if (crate.state !== 'idle' || !cur?.places.crateSpots[spot] || spot === crate.spot) return;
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
  const look = Armoury.look(weaponId);
  bench.machine.load(gunModel(weaponId, look), gunModel(weaponId, { ...look, mk2: true }));
  Sfx.play('overhaul', { pos: bench.group.position });
}

export function takeBenchWeapon() {
  const id = bench.weaponId;
  bench.machine.unload();
  Object.assign(bench, { state: 'idle', weaponId: null, t: 0 });
  return id;
}

/** Animate the crate (lid, cycling guns, the airlift) and the bench. Returns events: 'crate-moved' when it lands elsewhere. */
export function updateStations(dt) {
  if (!active) return null;
  let event = null;
  cur.machines.forEach((m) => m.cabinet.update(dt));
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
    c.group.position.y = (cur.places.crateSpots[c.spot].y || 0) + (c.t - 0.6) * (c.t - 0.6) * 3;
    c.group.rotation.y += dt * c.t * 2;
    if (c.t > 3.2) { c.state = 'away'; c.t = 0; c.group.visible = false; cur.crateSolids.forEach((x) => enable(x, false)); }
  } else if (c.state === 'away') {
    c.t += dt;
    if (c.t > 5) {
      Object.assign(c, { state: 'idle', owner: null, weaponId: null, t: 0, uses: 0, moveAfter: rollMoveAfter() });
      placeCrate(c.nextSpot);
      c.group.visible = true;
      c.glow.visible = false;
      event = 'crate-moved';
    }
  } else {
    c.lid.rotation.x = Math.max(0, c.lid.rotation.x - dt * 3);
  }
  // Bench
  if (bench.state === 'working') {
    bench.t += dt;
    bench.machine.update(bench.t);
    if (bench.t >= ZM.upgradeTime) { bench.state = 'ready'; bench.t = 0; Sfx.play('crate_ready', { pos: bench.group.position }); }
  } else if (bench.state === 'ready') {
    bench.t += dt;
    bench.machine.update(ZM.upgradeTime + bench.t);
    if (bench.t >= ZM.upgradeOffer) takeBenchWeapon();
  }
  return event;
}

const _eye = new THREE.Vector3(), _to = new THREE.Vector3();

/** The station the player can use from `pos` looking along `fwd` (both world space), or null. */
export function nearestStation(pos, fwd) {
  if (!active) return null;
  let best = null, bd = 1e9;
  // `own`: the station's solids, which the line of sight may end on; anything else in the way (a wall) rules it out
  const consider = (use, reach, item, own = []) => {
    if (!use) return;
    const dx = use.x - pos.x, dz = use.z - pos.z, dy = use.y - (pos.y - 0.6);
    const d = Math.hypot(dx, dz);
    if (d > reach || Math.abs(dy) > 1.3) return;
    if (d > 0.5 && (dx * fwd.x + dz * fwd.z) / d < 0.15) return;   // roughly facing it
    if (d >= bd) return;
    if (d > 0.1) {   // no buying through walls
      const hit = World.raycast(_eye.set(pos.x, pos.y - 0.45, pos.z), _to.set(dx / d, 0, dz / d), d, 'move');
      if (hit && !own.some((s) => s && s.c === hit.collider)) return;
    }
    bd = d; best = item;
  };
  cur.racks.forEach((r) => consider(r.use, 1.5, { kind: 'rack', rack: r }));
  cur.machines.forEach((m) => consider(m.use, 1.4, { kind: 'perk', machine: m }));
  if (crate.state !== 'away' && crate.state !== 'leaving') consider(crate.use, 1.9, { kind: 'crate' }, [cur.crateSolids[crate.spot]]);
  consider(bench.use, 1.4, { kind: 'bench' }, [cur.benchSolid]);
  cur.doors.forEach((d) => { if (!d.open) d.uses.forEach((u) => consider(u, 1.6, { kind: 'door', door: d }, d.solids)); });
  return best;
}

