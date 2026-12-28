/**
 * The hangar's building: floor, walls, a roof with holes blown in it, the trusses under it, the open doorway to the
 * north with one leaf fallen, the apron and the airport's dark outline outside, and the squad's kit on the floor.
 *
 * API: shell(B, M), HOLES (the roof's missing panels, for the light shafts), ROOF, PANEL
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

const W = 21, SOUTH = 15, NORTH = -26;   // half width, the end behind the camera, the doorway's wall
export const ROOF = 12, PANEL = 3;
/**
 * Missing roof panels [x, z] (centres, on the PANEL grid). The sun comes down at 0.525 m east and 0.54 m south per
 * metre, so a hole lights the floor about 6.3 m west and 6.5 m north of it.
 */
export const HOLES = [
  [7.5, 7.5], [7.5, 4.5], [10.5, 7.5], [4.5, 7.5],            // the squad
  [-1.5, -4.5], [-1.5, -7.5], [1.5, -7.5], [-4.5, -7.5],      // the tail
  [10.5, -10.5], [13.5, -10.5], [10.5, -7.5],                 // the nose
  [10.5, -1.5]                                                // the engine
];
const DOOR = { x0: -10.5, x1: 13.5, h: 9.4 };
const DARK = 0x565b60, WALL = 0x7c8286, RUST = 0x5a3c2a;

export function shell(B, M) {
  // (the floor is one box, the apron outside a separate one just below it)
  B.vis(Assets.boxGeo(W * 2, 0.2, SOUTH - NORTH), M.concrete, 0, -0.1, (SOUTH + NORTH) / 2, { cast: false, tint: 0x8d8a86, ao: false });
  B.vis(Assets.boxGeo(700, 0.2, 500), M.asphalt, 0, -0.13, NORTH - 250, { cast: false, tint: 0x6a6864, ao: false });
  [-7, 7].forEach((x) => B.vis(Assets.boxGeo(0.16, 0.01, 40), M.paint, x, 0.004, -5.5, { cast: false, tint: 0xb08a2a }));
  B.vis(Assets.boxGeo(0.16, 0.01, 180), M.paint, 1.5, -0.026, NORTH - 92, { cast: false, tint: 0xb08a2a });
  walls(B, M);
  roof(B, M);
  doorway(B, M);
  outside(B, M);
  kit(B, M);
}

function walls(B, M) {
  const depth = SOUTH - NORTH, zc = (SOUTH + NORTH) / 2;
  [-1, 1].forEach((s) => {
    B.vis(Assets.boxGeo(0.2, ROOF, depth), M.corr, s * W, ROOF / 2, zc, { tint: WALL });
    B.vis(Assets.boxGeo(0.14, 2.2, depth), M.concrete, s * (W - 0.18), 1.1, zc, { cast: false, tint: 0x6f6d69 });
    for (let z = NORTH + 2; z < SOUTH; z += 6) {
      B.vis(Assets.boxGeo(0.5, ROOF, 0.14), M.steel, s * (W - 0.5), ROOF / 2, z - 0.2, { tint: DARK });
      B.vis(Assets.boxGeo(0.5, ROOF, 0.14), M.steel, s * (W - 0.5), ROOF / 2, z + 0.2, { tint: DARK });
      B.vis(Assets.boxGeo(0.1, ROOF, 0.4), M.steel, s * (W - 0.5), ROOF / 2, z, { tint: DARK });
    }
  });
  B.vis(Assets.boxGeo(W * 2, ROOF, 0.2), M.corr, 0, ROOF / 2, SOUTH, { tint: WALL });
}

/** Roof panels but for the holes, some hanging by an edge; a truss every 6 m and purlins across them. */
function roof(B, M) {
  const gone = new Set(HOLES.map(([x, z]) => `${x},${z}`)), panel = Assets.boxGeo(PANEL, 0.08, PANEL);
  for (let x = -W + PANEL / 2; x < W; x += PANEL) for (let z = SOUTH - PANEL / 2; z > NORTH - 1; z -= PANEL) {
    if (!gone.has(`${x},${z}`)) B.vis(panel, M.corr, x, ROOF + 0.3, z, { tint: 0x6d7174, ao: false });
  }
  // Torn panels hanging into the holes' edges
  [[-6.1, -7.6, 1.15, 0.2], [2.9, -5.2, -0.95, -0.3], [8.9, -10.6, 1.05, 0.15], [14.9, -10.3, -1.2, 0.1]].forEach(([x, z, rz, ry]) =>
    B.vis(Assets.boxGeo(2.4, 0.05, 2.7), M.corr, x, ROOF - 0.75, z, { rz, ry, tint: 0x5c5048, ao: false }));
  for (let z = SOUTH - 5; z > NORTH; z -= 6) truss(B, M, 0, ROOF - 0.1, z, W * 2, {});
  for (let x = -18; x <= 18; x += 6) B.vis(Assets.boxGeo(0.12, 0.16, SOUTH - NORTH), M.steel, x, ROOF + 0.16, (SOUTH + NORTH) / 2, { tint: DARK, ao: false });
  // One truss came down across the left side
  truss(B, M, -13.6, 4.6, -9.5, 17, { rz: 0.62, ry: 0.5, tint: RUST });
  // Cables hanging from the roof
  [[-3.2, -6.2, 3.4], [-2.6, -9.1, 2.2], [3.1, -8.6, 4.1], [12.2, -3.1, 3.0], [5.4, -9.4, 1.8]].forEach(([x, z, l], i) =>
    B.vis(Assets.cylGeo(0.02, 0.02, 1, 5), M.rubber, x, ROOF - l / 2, z, { sy: l, rz: (i % 3 - 1) * 0.07, rx: 0.05 }));
}

/** A lattice truss, its top chord at height y: two chords and the diagonals between them. */
function truss(B, M, x, y, z, len, o) {
  const g = new THREE.Group(), tint = o.tint || DARK, H = 1.1, n = Math.round(len / 1.5);
  const add = (geo, px, py, rz = 0) => { const m = new THREE.Mesh(geo, M.steel); m.position.set(px, py, 0); m.rotation.z = rz; m.userData = { tint, ao: false }; g.add(m); };
  [0, -H].forEach((py) => add(Assets.boxGeo(len, 0.13, 0.13), 0, py));
  const step = len / n, a = Math.atan2(H, step), bar = Assets.boxGeo(Math.hypot(H, step), 0.07, 0.07);
  for (let i = 0; i < n; i++) add(bar, -len / 2 + (i + 0.5) * step, -H / 2, i % 2 ? a : -a);
  g.position.set(x, y, z); g.rotation.set(0, o.ry || 0, o.rz || 0);
  B.group(g);
}

function doorway(B, M) {
  const { x0, x1, h } = DOOR, z = NORTH;
  B.boxMM(-W, 0, z - 0.1, x0, ROOF, z + 0.1, M.corr, { tint: WALL, noCol: true });
  B.boxMM(x1, 0, z - 0.1, W, ROOF, z + 0.1, M.corr, { tint: WALL, noCol: true });
  B.boxMM(x0, h, z - 0.1, x1, ROOF, z + 0.1, M.corr, { tint: WALL, noCol: true });
  B.vis(Assets.boxGeo(x1 - x0 + 1, 0.5, 0.6), M.steel, (x0 + x1) / 2, h, z + 0.35, { tint: DARK, ao: false });
  // The leaves: one slid open, one bent half off its rail, one down on the floor
  B.vis(Assets.boxGeo(5.6, h, 0.16), M.panel, x0 - 1.4, h / 2, z + 0.4, { tint: 0x7a8389 });
  B.vis(Assets.boxGeo(5.6, h, 0.16), M.panel, x1 - 1.3, h / 2 - 0.35, z + 0.75, { tint: 0x7a8389, rz: -0.13, rx: -0.08 });
  B.vis(Assets.boxGeo(5.2, 0.16, 8.4), M.panel, -3.2, 0.5, z + 4.2, { tint: 0x5e666b, rz: 0.1, rx: 0.06, ry: 0.35 });
}

/** The airport past the doorway, as dark shapes in the haze. */
function outside(B, M) {
  const box = (x, y, z, w, h, d, tint = 0x3c3a3a) => B.vis(Assets.boxGeo(w, h, d), M.concPlain, x, y, z, { cast: false, tint, ao: false });
  box(-34, 5, -120, 70, 10, 18); box(-18, 11.5, -122, 22, 3, 12);
  box(52, 4, -135, 60, 8, 20); box(74, 10, -138, 10, 14, 14);
  B.vis(Assets.cylGeo(2.1, 2.8, 26, 12), M.concPlain, -9, 13, -112, { cast: false, tint: 0x35343a, ao: false });   // the tower
  B.vis(Assets.cylGeo(5, 3.4, 3.6, 12), M.concPlain, -9, 27.5, -112, { cast: false, tint: 0x2a2b30, ao: false });
  B.vis(Assets.cylGeo(4.2, 4.9, 1, 12), M.concPlain, -9, 29.8, -112, { cast: false, tint: 0x35343a, ao: false });
  B.vis(Assets.cylGeo(0.12, 0.2, 9, 6), M.steel, -8, 34, -112, { cast: false, rz: 0.2, ao: false });
  [[-6, -37, 2.2, 0.8], [10, -42, 3, 1.1], [3, -52, 2.6, 0.9]].forEach(([x, z, r, h], i) => B.props.rubble(x, z, r, h, 31 + i));
}

/** What the squad brought and what was here: crates, a chest, sandbags, a work lamp, rubble under the holes. */
function kit(B, M) {
  const P = B.props;
  P.crate(3.85, -1.3, 1.1, 0, 0.3); P.crate(4.95, -1.8, 1.1, 0, -0.12); P.crate(4.6, -1.65, 0.8, 1.1, 0.6);
  P.toolChest(-3.9, -3.2, 0.35 + Math.PI, 0x7a2a22);
  P.sandbags(4.4, 1.3, -0.5, 2.6, 4);
  [[-5.6, -5.4, 1.7, 0.5], [11.5, -11.5, 2.0, 0.6], [8.4, -5.2, 1.5, 0.45], [-12.5, -4.2, 2.4, 1.0], [14.5, -15, 2.4, 1.0]].forEach(([x, z, r, h], i) => P.rubble(x, z, r, h, 3 + i));
  [[-1.2, -4.6, 5, 0.4], [4.5, -8, 8, 1.2], [-6.5, -11, 9, 2.2], [8.5, -12, 7, 0.2]].forEach(([x, z, s, r]) => P.scorch(x, z, s, r));
  // Long rifle cases and ammunition boxes by the crates
  B.vis(Assets.chamferBox(1.25, 0.2, 0.42, 0.03), M.paint, 3.3, 0.1, 1.9, { ry: 0.5, tint: 0x2b3026 });
  B.vis(Assets.chamferBox(1.25, 0.2, 0.42, 0.03), M.paint, 3.35, 0.31, 1.88, { ry: 0.62, tint: 0x333a2d });
  [[2.9, -1.0, 0.2], [3.25, -1.15, -0.3], [3.05, -1.05, 0.1, 0.24]].forEach(([x, z, ry, y = 0]) => B.vis(Assets.chamferBox(0.3, 0.24, 0.16, 0.015), M.paint, x, y + 0.12, z, { ry, tint: 0x4b5236 }));
  // A work lamp on its stand, behind the squad and facing the wreck
  const x = 5.9, z = -4.2;
  [0, 2.1, 4.2].forEach((a) => B.vis(Assets.cylGeo(0.025, 0.025, 1.0, 6), M.steel, x + Math.cos(a) * 0.3, 0.4, z + Math.sin(a) * 0.3, { rz: Math.cos(a) * 0.6, rx: -Math.sin(a) * 0.6, tint: 0xc9a227 }));
  B.vis(Assets.cylGeo(0.03, 0.03, 1.5, 6), M.steel, x, 1.45, z, { tint: 0xc9a227 });
  [-0.28, 0.28].forEach((dx) => {
    B.vis(Assets.chamferBox(0.46, 0.34, 0.14, 0.02), M.paint, x + dx, 2.3, z, { tint: 0xc9a227 });
    B.vis(Assets.boxGeo(0.38, 0.26, 0.01), M.lightPanel, x + dx, 2.3, z + 0.08, { cast: false, lamp: 4, lampTo: [0, 0, 1], halo: 0.9, haloColor: 0xffe2b8, haloDay: true });
  });
}
