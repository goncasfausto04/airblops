/**
 * The airlift's footprint on the apron: what the army brought to the gate, and
 * the clutter of an evacuation cut short. All of it is cover.
 *
 *   - a utility helicopter parked south-east of the A350's nose (rotor high
 *     overhead; you can walk under its tail boom; helicopter.js)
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
import { bar, genset, kitMats, wheel } from '../../world/vehicle-kit.js';
import { helicopter } from './helicopter.js';
import { label } from './labels.js';
import { followMe, waterTruck } from './trucks.js';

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
    cross: new THREE.MeshStandardMaterial({ map: cross, roughness: 0.8 })
  };
  return mats;
}

export function military(B, M) {
  const m = materials();
  helicopter(B, M, 19.6, 17.6, 0);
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
  // The frame showing through: ridge and eave poles, seams over the roof, a vent and laced windows
  const pole = { tint: 0x4f4a3c };
  f.vis(Assets.cylGeo(0.04, 0.04, d + 0.5, 8), M.wood, 0, ridge - 0.02, 0, { rx: Math.PI / 2, ...pole });
  const half = w / 2 + 0.15, up = Math.atan2(ridge - wall, half), L = Math.hypot(half, ridge - wall);
  [-1, 1].forEach((s) => {
    f.vis(Assets.boxGeo(0.04, 0.26, d + 0.16), M.fabric, s * (w / 2 + 0.13), wall - 0.09, 0, { tint });   // valance
    for (let k = -1; k <= 1; k++) f.vis(Assets.boxGeo(+L.toFixed(3), 0.02, 0.07), M.fabric, s * half / 2, (wall + ridge) / 2 + 0.005, k * d * 0.34, { ...c0, rz: -s * up, tint: new THREE.Color(tint).multiplyScalar(0.8) });
    [-d / 4, d / 4].forEach((dz) => {
      f.vis(Assets.boxGeo(0.02, 0.5, 0.8), M.dark, s * (w / 2 + 0.005), 1.05, dz, c0);
      f.vis(Assets.cylGeo(0.06, 0.06, 0.9, 6), M.fabric, s * (w / 2 + 0.05), 1.36, dz, { rx: Math.PI / 2, tint });
    });
    [-1, 1].forEach((e) => bar(f, [s * (w / 2 + 0.14), wall, e * d / 2], [s * (w / 2 + 0.42), 0.02, e * (d / 2 + 0.1)], 0.018, M.fabric, { ...c0, tint: 0xcfc8ae }));
  });
  // The door flap rolled up on one end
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
    // Corner posts and castings, the rails along the edges, and the doors at the east end
    const P = kitMats().paint, post = { tint: new THREE.Color(tints[i]).multiplyScalar(0.82) }, f = B.frame(x + dx, z + dz, 0), ex = L / 2;
    [-1, 1].forEach((sz) => {
      [-1, 1].forEach((sx) => {
        f.vis(Assets.boxGeo(0.14, H - 0.02, 0.14), P, sx * (ex - 0.06), y + H / 2, sz * (W / 2 - 0.06), post);
        [0.07, H - 0.07].forEach((cy) => f.vis(Assets.boxGeo(0.2, 0.13, 0.18), P, sx * (ex - 0.085), y + cy, sz * (W / 2 - 0.07), { tint: 0x55595e }));
      });
      [0.07, H - 0.07].forEach((cy) => f.vis(Assets.boxGeo(L - 0.3, 0.11, 0.05), P, 0, y + cy, sz * (W / 2 + 0.002), post));
    });
    [0.08, H - 0.08].forEach((cy) => f.vis(Assets.boxGeo(0.06, 0.12, W - 0.24), P, ex + 0.004, y + cy, 0, post));
    f.vis(Assets.boxGeo(0.02, H - 0.3, 0.03), M.dark, ex + 0.004, y + H / 2, 0, c0);
    [-0.86, -0.34, 0.34, 0.86].forEach((o) => {
      f.vis(Assets.cylGeo(0.022, 0.022, H - 0.16, 6), M.steel, ex + 0.05, y + H / 2, o, { tint: 0x8d939a });
      [0.5, 1.3, 2.1].forEach((cy) => f.vis(Assets.boxGeo(0.06, 0.07, 0.1), M.steel, ex + 0.03, y + cy, o, { ...c0, tint: 0x6b7178 }));
      f.vis(Assets.boxGeo(0.03, 0.04, 0.34), M.steel, ex + 0.08, y + 1.12, o + (o > 0 ? -0.15 : 0.15), { ...c0, tint: 0x8d939a });
    });
    label(B, f, i % 2 ? 'LISU 402 118 9' : 'LISU 158 704 2', ex + 0.035, y + 2.3, 0.6, 0.47, { ry: Math.PI / 2 });
    label(B, f, i % 2 ? 'LISU 402 118 9' : 'LISU 158 704 2', -1.6, y + 2.2, W / 2 + 0.05, 2.2);
  });
}

/** A mobile light tower: a trailer with a generator, a mast and a bank of four lamps. */
function lightTower(B, M, x, z, ry) {
  const f = B.frame(x, z, ry);
  const P = kitMats().paint, dark = { tint: 0x3b4046 };
  f.col(0, 0.75, 0, 1.4, 1.0, 2.6, { surface: 'metal' });
  genset(f, M, { key: 'tower', w: 1.36, len: 2.5, y0: 0.32, y1: 1.24, tint: 0xd9a520, band: 0x2c3035 });
  [-1, 1].forEach((s) => {
    wheel(f, M, s * 0.78, 0, 0.3, 0.18);
    f.vis(Assets.boxGeo(0.24, 0.05, 0.76), P, s * 0.78, 0.63, 0, dark);   // mudguard
    [-1.05, 1.05].forEach((lz) => {   // outriggers down on their pads
      f.vis(Assets.boxGeo(0.2, 0.08, 0.08), P, s * 0.74, 0.36, lz, dark);
      f.vis(Assets.boxGeo(0.07, 0.42, 0.07), P, s * 0.82, 0.23, lz, { tint: 0xd9a520 });
      f.vis(Assets.boxGeo(0.2, 0.03, 0.2), P, s * 0.82, 0.02, lz, dark);
    });
  });
  bar(f, [0, 0.36, 1.2], [0, 0.3, 1.95], 0.08, P, dark);
  // The mast in three lengths, its cable, and four lamps on a crossbar
  [[0.1, 1.0, 3.6], [0.075, 3.5, 5.7], [0.055, 5.6, 7.7]].forEach(([t, y0, y1]) => f.vis(Assets.boxGeo(t * 2, y1 - y0, t * 2), P, 0, (y0 + y1) / 2, -0.9, { tint: 0x9aa0a6 }));
  [3.6, 5.7].forEach((y) => f.vis(Assets.boxGeo(0.26, 0.08, 0.26), P, 0, y, -0.9, dark));
  f.vis(Assets.boxGeo(1.7, 0.08, 0.08), P, 0, 7.6, -0.9, dark);
  [-0.6, 0.6].forEach((lx) => [7.38, 7.84].forEach((y) => {
    f.vis(Assets.chamferBox(0.6, 0.4, 0.18, 0.04), M.dark, lx, y, -0.84);
    f.vis(Assets.boxGeo(0.52, 0.32, 0.02), M.lightPanel, lx, y, -0.745, c0);
  }));
  f.col(0, 4.4, -0.9, 0.2, 6.5, 0.2, { surface: 'metal', map: false });
}

// ---------------------------------------------------------------------------
// Luggage, chocks
// ---------------------------------------------------------------------------
/** Suitcases and bags dumped in a heap (low cover). */
function luggagePile(B, M, x, z, fry, seed) {
  const f = B.frame(x, z, fry);
  for (let i = 0; i < 9; i++) {
    const h = (k) => Assets.hash(i, k, seed + 11);
    const w = 0.4 + h(1) * 0.3, d = 0.25 + h(2) * 0.15, t = 0.55 + h(3) * 0.25, layer = i < 5 ? 0 : 1;
    const tint = [0x2b2f36, 0x7a2c2c, 0x34465a, 0x5a4a32, 0x6b6f75, 0x2f5d3a][i % 6];
    f.vis(Assets.chamferBox(t, d, w, 0.03), M.fabric, (h(4) - 0.5) * 1.4, d / 2 + layer * 0.3, (h(5) - 0.5) * 0.9, { ry: h(6) * Math.PI, rx: layer ? (h(7) - 0.5) * 0.4 : 0, tint });
  }
  // Cases left standing round the heap, out to the edge of what it blocks
  [[-0.62, -0.36], [0.6, -0.34], [0.64, 0.3], [-0.6, 0.36], [0.02, 0.4], [0.05, -0.42]].forEach(([lx, lz], i) => {
    const h = 0.6 + Assets.hash(i, 8, seed) * 0.14, ry = (Assets.hash(i, 9, seed) - 0.5) * 0.5;
    const g = B.frame(...f.pt(lx, lz), fry + ry), P = kitMats().paint, hard = (i + seed) % 2;
    g.vis(Assets.chamferBox(0.44, h - 0.05, 0.24, 0.03), hard ? P : M.fabric, 0, h / 2 + 0.025, 0, { tint: [0x34465a, 0x2b2f36, 0x6b6f75, 0x7a2c2c, 0x2f5d3a, 0x5a4a32][(i + seed) % 6] });
    // Ribs or a pocket, the pulled-out handle, the wheels
    if (hard) [-0.12, 0, 0.12].forEach((dx) => g.vis(Assets.boxGeo(0.03, h - 0.16, 0.256), P, dx, h / 2 + 0.02, 0, { ...c0, tint: 0x1f2226 }));
    else g.vis(Assets.chamferBox(0.32, h * 0.4, 0.27, 0.02), M.fabric, 0, h * 0.36, 0, { ...c0, tint: 0x3a3f46 });
    [-0.09, 0.09].forEach((dx) => g.vis(Assets.boxGeo(0.016, 0.3, 0.016), M.steel, dx, h + 0.13, 0.07, c0));
    g.vis(Assets.boxGeo(0.22, 0.03, 0.03), M.dark, 0, h + 0.28, 0.07, c0);
    [-0.16, 0.16].forEach((dx) => g.vis(Assets.cylGeo(0.035, 0.035, 0.05, 8), M.rubber, dx, 0.035, 0.07, { ...c0, rz: Math.PI / 2 }));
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
