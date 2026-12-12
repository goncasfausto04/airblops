/**
 * The airlift's footprint on the apron: what the army brought to the gate, and
 * the clutter of an evacuation cut short. All of it is cover.
 *
 *   - a utility helicopter parked south-east of the A350's nose (rotor high
 *     overhead; you can walk under its tail boom)
 *   - a HESCO checkpoint (an L of gabion walls with a command tent and a radio
 *     mast) at the east edge
 *   - a field hospital tent with a red cross, stretchers and supply cases
 *     south-west of the tail
 *   - a stack of shipping containers in the south-west corner
 *   - mobile light towers, a water truck, a follow-me car, piles of luggage
 *     left by the evacuees, chocks at the A350's wheels and cones round it
 *
 * Spawns, patrol points, doorways, stair feet and the slide's foot are kept
 * clear (see gameplay.js).
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { fuselageLoft, latheX, mergeSorted, resampleStations, uniformAngles } from '../../world/aircraft.js';

const c0 = { cast: false };
const OLIVE = 0x5d6450, KHAKI = 0xa89a74;

let mats = null;
function materials() {
  if (mats) return mats;
  const hesco = Assets.canvasTex(128, (ctx, w, h) => {
    ctx.fillStyle = '#b3a37c'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { ctx.fillStyle = `rgba(90,78,52,${0.05 + Assets.hash(i, 1, 3) * 0.1})`; ctx.fillRect(Assets.hash(i, 2, 3) * w, Assets.hash(i, 3, 3) * h, 3, 3); }
    ctx.strokeStyle = '#5f5a4c'; ctx.lineWidth = 2;
    for (let k = 0; k <= 4; k++) { ctx.beginPath(); ctx.moveTo(k * w / 4, 0); ctx.lineTo(k * w / 4, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, k * h / 4); ctx.lineTo(w, k * h / 4); ctx.stroke(); }
  });
  const cross = Assets.canvasTex(128, (ctx, w) => {
    ctx.fillStyle = '#efefe9'; ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#d01f26'; ctx.fillRect(w * 0.38, w * 0.12, w * 0.24, w * 0.76); ctx.fillRect(w * 0.12, w * 0.38, w * 0.76, w * 0.24);
  });
  mats = {
    hesco: Object.assign(new THREE.MeshStandardMaterial({ map: hesco, roughness: 0.95, vertexColors: true }), { userData: { uv: 1.1 } }),
    cross: new THREE.MeshStandardMaterial({ map: cross, roughness: 0.8 }),
    heli: new THREE.MeshStandardMaterial({ color: 0x4f5648, roughness: 0.6, metalness: 0.25 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x14202a, roughness: 0.05, metalness: 0.7, envMapIntensity: 2 })
  };
  return mats;
}

export function military(B, M) {
  const m = materials();
  helicopter(B, M, m, 19.6, 17.6, 0);
  checkpoint(B, M, m);
  fieldHospital(B, M, m, -24.5, 22.8);
  containers(B, M, -35.2, 29.6);
  lightTower(B, M, -9.0, 31.4, 0.4);
  lightTower(B, M, 36.4, 4.6, -0.3);
  waterTruck(B, M, -28.6, -9.4, Math.PI / 2);
  followMe(B, M, 6.4, 30.2, Math.PI / 2 - 0.2);
  [[-18.6, -23.2, 0.4], [8.4, -21.2, -0.3], [-2.4, 25.2, 1.1], [27.2, -7.6, 0.2]].forEach(([x, z, ry], i) => luggagePile(B, M, x, z, ry, i));
  chocksAndCones(B, M);
}

// ---------------------------------------------------------------------------
// Helicopter
// ---------------------------------------------------------------------------
/** A twin-engine utility helicopter (generic), nose toward local +X; rotor 16 m across. */
function helicopter(B, M, m, x, z, ry) {
  const f = B.frame(x, z, ry + Math.PI / 2);   // (frame's local +Z is the nose)
  const stations = [
    [-4.4, 0.25, 0.3, 2.45], [-3.6, 0.7, 0.75, 2.2], [-2.2, 1.25, 1.05, 1.85], [0, 1.4, 1.15, 1.75], [2.2, 1.35, 1.1, 1.72],
    [3.6, 1.2, 0.95, 1.6], [4.6, 0.85, 0.7, 1.45], [5.2, 0.35, 0.35, 1.35], [5.4, 0.05, 0.05, 1.3]
  ];
  // Glazing and the open door, in the loft's terms (x along the body, t round it from the roof;
  // the loft's +Z side, t < π, is the frame's -X side): every pane is a patch of the loft laid
  // just over the skin, so it follows the body (flat boxes stood off it)
  const TAU = Math.PI * 2, both = (p) => [p, { ...p, t0: TAU - p.t1, t1: TAU - p.t0 }];
  const PANES = [
    ...both({ x0: 4.0, x1: 5.12, t0: 0.05, t1: 1.3 }),     // windscreen, split by the centre post
    ...both({ x0: 4.45, x1: 5.0, t0: 1.55, t1: 2.15 }),    // chin windows
    ...both({ x0: 2.75, x1: 3.7, t0: 0.72, t1: 1.45 }),    // cockpit doors
    { x0: -1.7, x1: -0.95, t0: 0.95, t1: 1.45 }, { x0: 0.15, x1: 0.9, t0: 0.95, t1: 1.45 },   // cabin, closed side
    { x0: -3.1, x1: -2.55, t0: TAU - 1.45, t1: TAU - 1.0 }
  ];
  const DOOR = { x0: -0.2, x1: 1.4, t0: TAU - 2.45, t1: TAU - 0.86 };   // open, frame +X side
  const SLID = { x0: -2.05, x1: -0.35, t0: DOOR.t0, t1: DOOR.t1 };      // the door slid back over the cabin
  const SLID_PANE = { x0: -1.6, x1: -0.8, t0: TAU - 1.45, t1: TAU - 0.95 };
  const edges = [...PANES, DOOR, SLID, SLID_PANE];
  const xs = mergeSorted(Array.from({ length: 50 }, (_, i) => -4.4 + i * 0.2), edges.flatMap((p) => [p.x0, p.x1]), 0.02);
  const fine = resampleStations(stations, xs);
  const ts = mergeSorted(uniformAngles(48), edges.flatMap((p) => [p.t0, p.t1]), 0.01);
  const inP = (p, x, t) => x > p.x0 && x < p.x1 && t > p.t0 && t < p.t1;
  const loft = (key, o) => Assets.getGeo(key, () => fuselageLoft(fine, { ts, ...o }));
  const turn = { ry: -Math.PI / 2 };   // (the loft runs along X; the frame turns it so +X is the nose)
  f.vis(loft('heliBody', { skip: (x, t) => inP(DOOR, x, t) }), m.heli, 0, 0, 0, turn);
  f.vis(loft('heliGlass', { inset: -0.015, skip: (x, t) => !PANES.some((p) => inP(p, x, t)) }), m.glass, 0, 0, 0, { ...turn, cast: false });
  f.vis(loft('heliSlid', { inset: -0.06, skip: (x, t) => !inP(SLID, x, t) }), m.heli, 0, 0, 0, turn);
  f.vis(loft('heliSlidPane', { inset: -0.075, skip: (x, t) => !inP(SLID_PANE, x, t) }), m.glass, 0, 0, 0, { ...turn, cast: false });
  // The cabin seen through the door: a lining facing inward, end walls, the floor at the sill, a bench
  f.vis(Assets.getGeo('heliCabin', () => {
    const g = fuselageLoft(fine.filter(([x]) => x >= -0.6 && x <= 1.8), { ts, inset: 0.05 }), idx = g.index.array;
    for (let i = 0; i < idx.length; i += 3) { const k = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = k; }
    g.computeVertexNormals();
    return g;
  }), M.dark, 0, 0, 0, { ...turn, tint: 0x3a3f38, cast: false });
  const endWall = (x) => Assets.getGeo(`heliEnd${x}`, () => {
    const [, hw, hh, cy] = fine.find((st) => Math.abs(st[0] - x) < 0.11) || [x, 1.3, 1.1, 1.75];
    const sh = new THREE.Shape(); sh.absellipse(0, cy, hw - 0.04, hh - 0.04, 0, TAU, false, 0);
    return new THREE.ShapeGeometry(sh, 24);
  });
  f.vis(endWall(-0.6), M.dark, 0, 0, -0.6, { tint: 0x2e322c, cast: false });
  f.vis(endWall(1.8), M.dark, 0, 0, 1.8, { tint: 0x2e322c, cast: false, ry: Math.PI });
  f.vis(Assets.boxGeo(1.5, 0.06, 2.3), M.dark, 0, 0.84, 0.6, { tint: 0x23262a, cast: false });
  f.vis(Assets.boxGeo(0.45, 0.42, 1.9), M.fabric, -0.85, 1.06, 0.6, { tint: 0x5a5f4a, cast: false });
  f.vis(Assets.boxGeo(0.12, 0.6, 1.9), M.fabric, -1.06, 1.5, 0.6, { tint: 0x5a5f4a, cast: false });
  // Colliders following the loft: per segment, three boxes with their corners on the elliptical
  // section (a single box left the nose, the tail cone and the lower sides walk-through)
  // (each segment in two, so the steps stay near the skin where the body tapers)
  const cuts = stations.slice(0, -1).flatMap((a, i) => (i < stations.length - 2 ? [a, a.map((v, k) => (v + stations[i + 1][k]) / 2)] : [a]));
  for (let i = 0; i < cuts.length - 1; i++) {
    const [x0, w0, h0, c0] = cuts[i], [x1, w1, h1, c1] = cuts[i + 1];
    const w = Math.min(w0, w1), h = Math.min(h0, h1), c = (c0 + c1) / 2;
    [[0.95, 0.31], [0.78, 0.63], [0.45, 0.89]].forEach(([a, b], k) => f.col(0, c, (x0 + x1) / 2, w * a * 2, h * b * 2, x1 - x0, { surface: 'metal', map: k === 0 }));
  }
  [-1, 1].forEach((s) => f.col(s * 1.45, 0.9, -1.4, 0.5, 0.6, 1.8, { surface: 'metal', map: false }));
  // Engine deck and the rotor mast, the main rotor (four drooping blades)
  f.box(0, 3.1, -0.4, 1.5, 0.7, 4.2, m.heli, { surface: 'metal', bevel: 0.2 });
  f.vis(Assets.cylGeo(0.18, 0.24, 0.9, 10), M.steel, 0, 3.85, -0.1, { tint: 0x55595e });
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + 0.4;
    f.vis(Assets.boxGeo(0.5, 0.06, 7.8), M.dark, Math.sin(a) * 4.0, 4.15, -0.1 + Math.cos(a) * 4.0, { ry: a, rx: 0.02 });
  }
  // Tail boom, fin with the tail rotor, the horizontal stabiliser (high: walk under it)
  f.vis(Assets.cylGeo(0.32, 0.5, 6.4, 12), m.heli, 0, 2.55, -7.4, { rx: Math.PI / 2 + 0.06 });
  f.col(0, 2.6, -7.4, 0.9, 1.0, 6.4, { surface: 'metal', map: false });
  f.box(0, 3.5, -10.6, 0.25, 2.3, 1.6, m.heli, { surface: 'metal' });
  f.vis(Assets.boxGeo(3.0, 0.08, 0.7), m.heli, 0, 2.6, -10.0);
  for (let k = 0; k < 2; k++) f.vis(Assets.boxGeo(0.05, 2.2, 0.18), M.dark, 0.2, 3.9, -10.8, { rz: k * Math.PI / 2 });
  // The wheels and the sponsons
  [-1, 1].forEach((s) => {
    [[2.9, 0.36], [-1.4, 0.42]].forEach(([lz, r]) => f.vis(Assets.cylGeo(r, r, 0.25, 12), M.rubber, s * 1.25, r, lz, { rz: Math.PI / 2 }));
    f.vis(Assets.boxGeo(0.5, 0.6, 1.8), m.heli, s * 1.45, 0.9, -1.4);   // sponsons
    // The nose wheels' legs, from the hub up into the belly
    f.vis(Assets.boxGeo(0.09, 1.0, 0.14), m.heli, s * 1.07, 0.85, 2.9);
    f.vis(Assets.boxGeo(0.3, 0.08, 0.08), M.steel, s * 1.16, 0.36, 2.9, { tint: 0x55595e });
    f.col(s * 1.25, 0.36, 2.9, 0.3, 0.72, 0.72, { surface: 'metal', map: false });
  });
}

// ---------------------------------------------------------------------------
// Checkpoint, tents, containers
// ---------------------------------------------------------------------------
/** HESCO gabion wall from (x0, z0) to (x1, z1), h high, 1.1 m thick. */
function hesco(B, m, x0, z0, x1, z1, h = 1.6) {
  const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
  B.box((x0 + x1) / 2, h / 2, (z0 + z1) / 2, 1.1, h, len, m.hesco, { rotY: ry, surface: 'concrete' });
}

/** The army's checkpoint at the east edge: an L of HESCO walls, a command tent inside it, a radio mast. */
function checkpoint(B, M, m) {
  hesco(B, m, 38.2, -12.6, 38.2, -5.4);
  hesco(B, m, 38.7, -13.2, 43.6, -13.2);
  B.props.wire(38.2, -12.2, 38.2, -5.6, 1.85, 0.28);
  tent(B, M, 41.2, -8.8, Math.PI / 2, 4.2, 3.8, OLIVE);
  // Radio mast with guy wires, a generator, a field table
  B.vis(Assets.cylGeo(0.05, 0.07, 7.0, 6), M.steel, 43.2, 3.5, -11.6, { tint: 0x55595e });
  B.collider(43.2, 1.0, -11.6, 0.2, 2.0, 0.2, 0, { surface: 'metal', map: false });
  B.box(39.6, 0.45, -11.4, 1.4, 0.9, 0.8, M.paint, { tint: OLIVE, surface: 'metal', bevel: 0.05 });
  B.vis(Assets.boxGeo(1.6, 0.05, 0.8), M.panel, 40.2, 0.78, -6.6, { tint: 0x6b6f62 });
  B.vis(Assets.boxGeo(0.4, 0.3, 0.3), M.dark, 40.0, 0.95, -6.6);
  B.collider(40.2, 0.4, -6.6, 1.6, 0.8, 0.8, 0, { surface: 'metal', map: false });
}

/** A ridge tent (walls plus a pitched roof) of w x d, its ridge along local Z, on a frame at (x, z, ry). */
function tent(B, M, x, z, ry, w, d, tint, roofMat = null) {
  const f = B.frame(x, z, ry), wall = 1.7, ridge = 3.0;
  f.box(0, wall / 2, 0, w, wall, d, M.fabric, { tint, surface: 'fabric' });
  const roof = Assets.profileGeo(`tentRoof_${w}`, [[-w / 2 - 0.15, 0], [w / 2 + 0.15, 0], [0, ridge - wall]], 1, 0);
  // (profileGeo extrudes along X: turned so it runs along the tent's Z)
  f.vis(roof, M.fabric, 0, wall, 0, { ry: Math.PI / 2, sx: d + 0.2, tint });
  // Panels laid on the roof's slopes (the slope runs from the eave, w / 2 + 0.15 out, to the ridge)
  if (roofMat) {
    const half = w / 2 + 0.15, slope = Math.atan2(ridge - wall, half), y = wall + (ridge - wall) * (1 - w / 4 / half) + 0.02 / Math.cos(slope);
    [-1, 1].forEach((s) => f.vis(Assets.boxGeo(1.2, 0.02, 1.2), roofMat, s * w / 4, y, 0, { rz: -s * slope, ...c0 }));
  }
  // The door flap rolled up on one end, guy ropes' pegs
  f.vis(Assets.boxGeo(1.3, 1.6, 0.04), M.dark, 0, 0.8, d / 2 + 0.01, c0);
  f.vis(Assets.cylGeo(0.12, 0.12, 1.4, 8), M.fabric, 0, 1.68, d / 2 + 0.05, { rz: Math.PI / 2, tint });
}

function fieldHospital(B, M, m, x, z) {
  tent(B, M, x, z, Math.PI / 2, 4.4, 8.0, KHAKI, m.cross);
  B.vis(Assets.boxGeo(0.04, 1.0, 1.0), m.cross, x + 4.03, 1.1, z + 1.4, c0);
  // Stretchers on trestles outside, supply cases
  [[-1.2, 2.9], [1.2, 2.9]].forEach(([dx, dz]) => {
    B.vis(Assets.boxGeo(2.0, 0.06, 0.6), M.fabric, x + dx, 0.62, z + dz, { tint: 0x5a6b52 });
    [-0.8, 0.8].forEach((e) => B.vis(Assets.boxGeo(0.06, 0.6, 0.6), M.steel, x + dx + e, 0.3, z + dz, { tint: 0x55595e }));
    B.collider(x + dx, 0.33, z + dz, 2.0, 0.66, 0.6, 0, { surface: 'fabric', map: false });
  });
  B.collider(x, 0.33, z + 2.9, 4.6, 0.66, 0.7, 0, { surface: 'fabric', map: false });
  [[4.9, -1.6], [5.2, -0.5], [4.9, 0.6]].forEach(([dx, dz], i) => B.box(x + dx, 0.3, z + dz, 0.9, 0.6, 0.6, M.paint, { tint: i % 2 ? 0x3e4a3a : 0x6b6f62, surface: 'metal', bevel: 0.04 }));
}

/** Two 20 ft containers side by side and one on top (corrugated, faded colours). */
function containers(B, M, x, z) {
  const L = 6.06, W = 2.44, H = 2.59, tints = [0x8a3b2a, 0x2f5d7c, 0x6d7a3a];
  [[0, 0, 0], [0, -W - 0.05, 1], [0.4, 0, 2, H]].forEach(([dx, dz, i, y = 0]) => {
    B.box(x + dx, y + H / 2, z + dz, L, H, W, M.corr, { tint: tints[i], surface: 'metal' });
    // Doors at the east end: bars and the door seam
    [-0.6, 0.6].forEach((o) => B.vis(Assets.boxGeo(0.04, H - 0.3, 0.06), M.steel, x + dx + L / 2 + 0.02, y + H / 2, z + dz + o, { tint: 0x4a4e52 }));
  });
}

/** A mobile light tower: a trailer with a generator, a mast and a bank of four lamps. */
function lightTower(B, M, x, z, ry) {
  const f = B.frame(x, z, ry);
  f.box(0, 0.75, 0, 1.4, 1.0, 2.6, M.paint, { tint: 0xe9b422, surface: 'metal', bevel: 0.06 });
  [-1, 1].forEach((s) => f.vis(Assets.cylGeo(0.3, 0.3, 0.2, 12), M.rubber, s * 0.8, 0.3, 0, { rz: Math.PI / 2 }));
  f.vis(Assets.cylGeo(0.06, 0.08, 6.5, 8), M.steel, 0, 4.4, -0.9, { tint: 0x8d939a });
  f.vis(Assets.boxGeo(1.6, 0.6, 0.25), M.dark, 0, 7.6, -0.9);
  f.vis(Assets.boxGeo(1.5, 0.5, 0.04), M.lightPanel, 0, 7.6, -0.76, c0);
  f.col(0, 4.4, -0.9, 0.2, 6.5, 0.2, { surface: 'metal', map: false });
}

// ---------------------------------------------------------------------------
// Vehicles, luggage, chocks
// ---------------------------------------------------------------------------
function waterTruck(B, M, x, z, ry) {
  const f = B.props.vehicle(x, z, ry, 6.4, 2.3, 0.6, 0xe9ebee, { cab: 1.6, wheel: 0.45 });
  const tank = Assets.getGeo('waterTank', () => latheX([[0.01, 0], [0.9, 0.05], [0.95, 0.3], [0.95, 3.7], [0.9, 3.95], [0.01, 4.0]], 16, 1));
  f.vis(tank, M.paint, 0, 1.95, -1.3, { ry: -Math.PI / 2, tint: 0x3a7cc0 });
  f.col(0, 1.95, 0.7, 1.9, 1.9, 4.0, { surface: 'metal' });
  f.vis(Assets.boxGeo(2.32, 0.12, 6.0), M.paint, 0, 1.0, 0, { tint: 0x1d4f91, cast: false });
}

function followMe(B, M, x, z, ry) {
  const f = B.props.vehicle(x, z, ry, 4.4, 1.8, 0.75, 0xf2c200, { cab: 2.2, wheel: 0.34 });
  // The checkered "FOLLOW ME" board on the roof, the beacon
  f.vis(Assets.boxGeo(1.4, 0.5, 0.08), checkerMat(B), 0, 2.55, -0.6, { keepUV: true, ...c0 });
  f.vis(Assets.cylGeo(0.1, 0.1, 0.15, 8), M.paint, 0.5, 2.3, -0.2, { tint: 0xff8a00 });
}

let checker = null;
function checkerMat(B) {
  if (!checker) {
    checker = B.decalMat(B.signTex([{ text: 'FOLLOW ME', y: 0.52, size: 0.42 }], { bg: '#f2c200', fg: '#111', w: 512, h: 160 }));
    checker.transparent = false; checker.depthWrite = true;
  }
  return checker;
}

/** Suitcases and bags dumped in a heap (low cover). */
function luggagePile(B, M, x, z, ry, seed) {
  const f = B.frame(x, z, ry);
  for (let i = 0; i < 9; i++) {
    const h = (k) => Assets.hash(i, k, seed + 11);
    const w = 0.4 + h(1) * 0.3, d = 0.25 + h(2) * 0.15, t = 0.55 + h(3) * 0.25, layer = i < 5 ? 0 : 1;
    const tint = [0x2b2f36, 0x7a2c2c, 0x34465a, 0x5a4a32, 0x6b6f75, 0x2f5d3a][i % 6];
    f.vis(Assets.chamferBox(t, d, w, 0.03), M.fabric, (h(4) - 0.5) * 1.4, d / 2 + layer * 0.3, (h(5) - 0.5) * 0.9, { ry: h(6) * Math.PI, rx: layer ? (h(7) - 0.5) * 0.4 : 0, tint });
  }
  // Cases left standing round the heap, out to the edge of what it blocks
  [[-0.62, -0.36], [0.6, -0.34], [0.64, 0.3], [-0.6, 0.36], [0.02, 0.4], [0.05, -0.42]].forEach(([lx, lz], i) => {
    const h = 0.6 + Assets.hash(i, 8, seed) * 0.14, ry = (Assets.hash(i, 9, seed) - 0.5) * 0.5;
    f.vis(Assets.chamferBox(0.44, h, 0.24, 0.03), M.fabric, lx, h / 2, lz, { ry, tint: [0x34465a, 0x2b2f36, 0x6b6f75, 0x7a2c2c, 0x2f5d3a, 0x5a4a32][(i + seed) % 6] });
  });
  f.col(0, 0.35, 0, 1.6, 0.7, 1.1, { surface: 'fabric' });
}

/** Chocks at the A350's wheels, cones at its wing tips, engines and tail. */
function chocksAndCones(B, M) {
  const chock = Assets.getGeo('chock', () => Assets.profileGeo('chockProfile', [[-0.18, 0], [0.18, 0], [0, 0.2]], 1, 0));
  [[-2.5, -4.9], [-2.5, 4.9]].forEach(([x, z]) => [-1.8, 1.8].forEach((dx) => B.vis(chock, M.paint, x + dx, 0, z, { sx: 1.2, ry: Math.PI / 2, tint: 0xe9b422 })));
  [-0.75, 0.75].forEach((dx) => B.vis(chock, M.paint, 23.6 + dx, 0, 0, { sx: 0.9, ry: Math.PI / 2, tint: 0xe9b422 }));
  [[-14.6, -30.2], [-14.6, 30.2], [6.9, -12.4], [6.9, 12.4], [-33, 0]].forEach(([x, z]) => B.props.cone(x, z));
}
