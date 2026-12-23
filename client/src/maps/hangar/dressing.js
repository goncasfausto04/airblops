/**
 * The hangar's small things, placed for the one view the menu has of them (index.js HOME): on the floor round the
 * squad, what fell out of the cabin, the sign and lamps over the doorway, the engine hoist, the pipes on the wall.
 *
 * API: dressing(B, M), rod(B, mat, a, b, r, o)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

const _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);

/** A round bar from a to b. */
export function rod(B, mat, a, b, r, o = {}) {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = _d.length();
  _e.setFromQuaternion(_q.setFromUnitVectors(UP, _d.normalize()));
  B.vis(Assets.cylGeo(1, 1, 1, o.seg || 6), mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, { rx: _e.x, ry: _e.y, rz: _e.z, sx: r, sy: len, sz: r, ao: false, ...o });
}

let brassShared = null;
const brassMat = () => (brassShared ||= new THREE.MeshStandardMaterial({ color: 0xc79a45, roughness: 0.32, metalness: 0.9 }));

export function dressing(B, M) {
  floor(B, M);
  squadKit(B, M);
  cabinSpill(B, M);
  overhead(B, M);
  walls(B, M);
}

/** Puddles, oil, spent cases, grit and the lamp's cable. */
function floor(B, M) {
  const wet = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.12, metalness: 0, envMapIntensity: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  [[-0.9, 2.7, 0.75, 1], [0.2, -2.6, 1.15, 2], [3.4, 2.9, 0.6, 3], [-3.0, -0.6, 0.9, 4], [1.5, -4.6, 1.3, 5]].forEach(([x, z, s, k]) => {
    const pts = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2, r = 0.72 + 0.16 * Math.sin(a * 2 + k) + 0.12 * Math.sin(a * 5 + k * 2); return new THREE.Vector2(Math.cos(a) * r * 1.3, Math.sin(a) * r * 0.75); });
    B.vis(new THREE.ShapeGeometry(new THREE.Shape(pts)).rotateX(-Math.PI / 2), wet, x, 0.007, z, { sx: s, sz: s, ry: k, cast: false, keepUV: true, ao: false });
  });
  // Cracks, tyre marks and oil, as one decal under the squad
  const marks = B.decalTex((ctx, w, h) => {
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      let x = Assets.hash(i, 1, 5) * w, y = Assets.hash(i, 2, 5) * h, a = Assets.hash(i, 3, 5) * 6;
      ctx.strokeStyle = 'rgba(12,10,9,0.7)'; ctx.lineWidth = 1 + Assets.hash(i, 4, 5) * 1.6; ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 14; k++) { a += (Assets.hash(i, k, 6) - 0.5) * 1.3; x += Math.cos(a) * 13; y += Math.sin(a) * 13; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    [0, 46].forEach((off) => { ctx.strokeStyle = 'rgba(14,13,12,0.34)'; ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(-20, h * 0.72 + off); ctx.bezierCurveTo(w * 0.4, h * 0.7 + off, w * 0.6, h * 0.4 + off, w + 20, h * 0.16 + off); ctx.stroke(); });
    for (let i = 0; i < 60; i++) { const x = Assets.hash(i, 7, 5) * w, y = Assets.hash(i, 8, 5) * h, r = 1 + Assets.hash(i, 9, 5) ** 4 * 16; ctx.fillStyle = `rgba(16,13,10,${0.2 + Assets.hash(i, 10, 5) * 0.3})`; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, i, 0, 7); ctx.fill(); }
  }, 512, 512);
  B.vis(B.plane(8, 8), B.decalMat(marks), 0.6, 0.004, 0.6, { cast: false, keepUV: true, ao: false });
  // Spent cases and grit in the light
  const brass = brassMat(), cse = Assets.cylGeo(0.0065, 0.0065, 0.048, 6);
  for (let i = 0; i < 46; i++) {
    const h = (k) => Assets.hash(i, k, 131), a = h(1) * 6.3, r = 0.25 + h(2) * 1.5;
    B.vis(cse, brass, 0.2 + Math.cos(a) * r, 0.011, 2.2 + Math.sin(a) * r * 0.7, { rx: Math.PI / 2, ry: 0, rz: h(3) * 6.3, cast: false, ao: false });
  }
  const stone = Assets.getGeo('hangarGrit', () => new THREE.DodecahedronGeometry(1, 0));
  for (let i = 0; i < 70; i++) {
    const h = (k) => Assets.hash(i, k, 137), s = 0.012 + h(3) ** 3 * 0.075;
    B.vis(stone, M.concrete, -4.5 + h(1) * 9, s * 0.5, -5 + h(2) * 8.4, { sx: s * 1.3, sy: s * 0.8, sz: s, ry: h(4) * 6, tint: 0x8c8378, ao: false });
  }
  // The work lamp's cable, across the floor to the generator
  const path = new THREE.CatmullRomCurve3([[5.9, 0.1, -4.2], [4.6, 0.02, -3.4], [3.2, 0.02, -4.1], [1.6, 0.02, -3.2], [-0.4, 0.02, -3.9], [-2.2, 0.02, -2.9], [-3.4, 0.02, -2.0]].map((p) => new THREE.Vector3(...p)));
  B.vis(new THREE.TubeGeometry(path, 60, 0.018, 5), M.rubber, 0, 0, 0, { cast: false, ao: false });
}

/** Packs, jerrycans, a radio and an open ammunition box round the squad and on the crates. */
function squadKit(B, M) {
  const pack = (x, y, z, ry, tint) => {
    const f = B.frame(x, z, ry);
    f.vis(Assets.chamferBox(0.36, 0.5, 0.22, 0.07), M.fabric, 0, y + 0.25, 0, { tint, rx: -0.14 });
    f.vis(Assets.chamferBox(0.28, 0.24, 0.1, 0.04), M.fabric, 0, y + 0.18, 0.15, { tint, rx: -0.14 });
    [-0.11, 0.11].forEach((lx) => f.vis(Assets.boxGeo(0.03, 0.46, 0.012), M.fabric, lx, y + 0.27, 0.122, { tint: 0x2b2a22, rx: -0.14 }));
    f.vis(Assets.cylGeo(0.07, 0.07, 0.4, 10), M.fabric, 0, y + 0.55, 0, { rz: Math.PI / 2, tint: 0x4a4a38 });
  };
  pack(-0.15, 0, -1.6, 0.5, 0x6b5f42); pack(1.65, 0, -0.75, -0.3, 0x43492f);
  // Jerrycans
  [[2.75, -1.75, 0.3], [3.05, -2.0, -0.2]].forEach(([x, z, ry]) => {
    const f = B.frame(x, z, ry);
    f.vis(Assets.chamferBox(0.34, 0.42, 0.16, 0.04), M.paint, 0, 0.21, 0, { tint: 0x3e4a2c });
    [-0.08, 0, 0.08].forEach((lx) => f.vis(Assets.boxGeo(0.018, 0.018, 0.13), M.paint, lx, 0.455, 0, { tint: 0x3e4a2c }));
    f.vis(Assets.cylGeo(0.025, 0.025, 0.06, 8), M.steel, 0.13, 0.44, 0);
  });
  // An open ammunition box with its belt hanging out
  const f = B.frame(1.55, 1.0, 0.35);
  f.vis(Assets.chamferBox(0.3, 0.2, 0.17, 0.012), M.paint, 0, 0.1, 0, { tint: 0x4b5236 });
  f.vis(Assets.boxGeo(0.3, 0.015, 0.17), M.paint, 0, 0.27, -0.13, { tint: 0x4b5236, rx: 1.25 });
  f.vis(Assets.boxGeo(0.26, 0.012, 0.14), M.dark, 0, 0.202, 0);
  const brass = brassMat();
  for (let i = 0; i < 18; i++) {
    const over = Math.min(i, 5), down = Math.max(0, Math.min(i - 5, 8)), along = Math.max(0, i - 13);
    f.vis(Assets.cylGeo(0.007, 0.004, 0.07, 6), brass, 0.02, 0.222 - down * 0.0255, 0.0 + over * 0.019 + along * 0.02, { rz: Math.PI / 2, cast: false, ao: false });
  }
  // On the crates: the radio with its aerial, a map and a lantern
  const r = B.frame(3.75, -1.2, -0.25), top = 1.12;
  r.vis(Assets.chamferBox(0.36, 0.28, 0.2, 0.02), M.paint, 0, top + 0.14, 0, { tint: 0x3b4230 });
  r.vis(Assets.boxGeo(0.2, 0.08, 0.01), M.dark, -0.05, top + 0.2, 0.105);
  [-0.1, 0, 0.1].forEach((lx) => r.vis(Assets.cylGeo(0.016, 0.016, 0.02, 8), M.steel, lx, top + 0.09, 0.11, { rx: Math.PI / 2 }));
  rod(B, M.dark, [3.9, top + 0.26, -1.28], [4.05, top + 1.5, -1.36], 0.006);
}

/** What fell out of the cabin: suitcases, a row of seats, a trolley. Under the tail's torn end. */
function cabinSpill(B, M) {
  const bag = (x, z, ry, w, h, d, tint, tip = 0) => {
    const f = B.frame(x, z, ry), o = { tint, rx: tip ? Math.PI / 2 : 0 }, y = tip ? d / 2 : h / 2 + 0.03;
    f.vis(Assets.chamferBox(w, h, d, 0.035), M.paint, 0, y, 0, o);
    [-0.3, -0.1, 0.1, 0.3].forEach((k) => f.vis(Assets.boxGeo(0.02, h * 0.86, d + 0.012), M.paint, k * w, y, 0, o));
    if (!tip) f.vis(Assets.boxGeo(0.16, 0.025, 0.03), M.dark, 0, y + h / 2 + 0.03, 0);
  };
  bag(-0.15, -4.5, 0.4, 0.46, 0.66, 0.26, 0xa33a2a, 1); bag(0.75, -5.3, -0.5, 0.42, 0.6, 0.24, 0x2c5f8a); bag(-1.35, -3.9, 1.1, 0.5, 0.72, 0.28, 0x30343a, 1);
  bag(1.3, -5.0, 0.9, 0.38, 0.54, 0.22, 0xc08a2c, 1); bag(-2.1, -4.6, -0.3, 0.42, 0.6, 0.24, 0x4f6b4a);
  // A row of three, thrown on its back
  const g = new THREE.Group(), add = (geo, mat, x, y, z, rx = 0, tint) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.userData = { ao: false, tint }; g.add(m); };
  [-0.47, 0, 0.47].forEach((x) => {
    add(Assets.chamferBox(0.44, 0.12, 0.44, 0.04), M.seat, x, 0.42, 0);
    add(Assets.chamferBox(0.44, 0.74, 0.11, 0.04), M.seat, x, 0.8, -0.24, -0.2);
    add(Assets.chamferBox(0.28, 0.17, 0.05, 0.02), M.fabric, x, 1.06, -0.225, -0.2, 0xb9b4a6);
  });
  [-0.71, -0.235, 0.235, 0.71].forEach((x) => add(Assets.chamferBox(0.05, 0.05, 0.4, 0.015), M.alu, x, 0.62, -0.02));
  [-0.5, 0.5].forEach((x) => [-0.16, 0.16].forEach((z) => add(Assets.cylGeo(0.018, 0.018, 0.4, 6), M.alu, x, 0.18, z, z)));
  g.position.set(-0.75, 0.32, -5.4); g.rotation.set(-1.05, 0.55, 0.12);
  B.group(g);
}

/** The sign and stripes over the doorway, the lamps under the trusses and the hoist the engine hung from. */
function overhead(B, M) {
  const sign = B.signTex([{ text: 'HANGAR 7', size: 0.62, y: 0.4, weight: 900 }, { text: 'KEEP DOORWAY CLEAR  ·  NO NAKED FLAMES', size: 0.17, y: 0.83 }], { w: 1024, h: 192, bg: '#22303c', fg: '#d8cfb6', border: '#d8cfb6' });
  B.vis(B.plane(8.4, 1.575), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.8 }), 1.2, 10.72, -25.84, { rx: Math.PI / 2, cast: false, keepUV: true, ao: false });
  for (let i = 0; i < 34; i++) B.vis(Assets.boxGeo(0.7, 0.3, 0.04), M.paint, -10.05 + i * 0.7, 9.42, -25.32, { cast: false, ao: false, tint: i % 2 ? 0x191a1b : 0xb88f22 });
  const shade = Assets.getGeo('hangarShade', () => new THREE.CylinderGeometry(0.09, 0.34, 0.3, 14, 1, true)), bell = new THREE.MeshStandardMaterial({ color: 0x2d3a38, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide });
  const bulb = new THREE.MeshBasicMaterial({ color: 0xffc873 });
  [[-9, -8, 0], [-3, -8, 1, 0.16], [3, -8, 1], [9, -8, 0, -0.3], [-9, -20, 0], [-3, -20, 1], [3, -20, 0, 0.4], [9, -20, 1], [-9, 1, 0], [9, -2, 1]].forEach(([x, z, lit, lean = 0]) => {
    const l = 1.5, y = 10.9;
    rod(B, M.rubber, [x, y, z], [x + Math.sin(lean) * l, y - Math.cos(lean) * l, z], 0.012);
    const px = x + Math.sin(lean) * l, py = y - Math.cos(lean) * l;
    B.vis(shade, bell, px, py - 0.1, z, { rz: lean, keepUV: true, ao: false, cast: false });
    if (lit) B.vis(Assets.sphGeo(0.1, 8, 6), bulb, px, py - 0.2, z, { cast: false, ao: false, lamp: 2, lampColor: 0xffc873 });
  });
  // The crane's beam, its trolley and the chains, one still with its hook
  B.vis(Assets.boxGeo(41, 0.5, 0.3), M.paint, 0, 10.4, -8.9, { tint: 0xa8842a, ao: false });
  B.vis(Assets.chamferBox(0.9, 0.5, 0.7, 0.05), M.paint, 3.4, 9.95, -8.9, { tint: 0x3a3d40, ao: false });
  const link = Assets.getGeo('hangarLink', () => new THREE.TorusGeometry(0.055, 0.014, 4, 8).scale(0.7, 1.25, 1));
  [[3.15, 3.0, 0.02], [3.65, 5.5, -0.03]].forEach(([x, bottom, lean]) => {
    for (let i = 0, y = 9.7; y > bottom; i++, y -= 0.11) B.vis(link, M.steel, x + lean * (9.7 - y), y, -8.9, { ry: (i % 2) * Math.PI / 2, ao: false, cast: false });
  });
  B.vis(Assets.getGeo('hangarHook', () => new THREE.TorusGeometry(0.16, 0.04, 6, 14, 4.2)), M.paint, 3.28, 2.78, -8.9, { rz: 2.2, tint: 0xa8842a, ao: false });
}

/** Pipes, a cable tray and an extinguisher post down the left wall, and a work stand knocked over by the tail. */
function walls(B, M) {
  const x = -20.1;
  [[3.2, 0.11, 0x8a2f26], [3.55, 0.07, 0x7b8085], [3.8, 0.07, 0x7b8085]].forEach(([y, r, tint]) => rod(B, M.paint, [x, y, 14], [x, y, -25.5], r, { tint, seg: 8 }));
  B.vis(Assets.boxGeo(0.3, 0.1, 39), M.steel, x, 5.2, -5.5, { tint: 0x6a6f73, ao: false });
  const tint = 0xc9a227, f = B.frame(-11.6, -6.2, 0.5), P = (lx, y, lz) => { const [px, pz] = f.pt(lx, lz); return [px, y, pz]; };
  [-1, 1].forEach((sx) => [-0.6, 0.6].forEach((lz) => rod(B, M.paint, P(sx, 0, lz), P(sx, 3.5, lz), 0.035, { tint })));
  [0.5, 1.5].forEach((y) => { [-0.6, 0.6].forEach((lz) => rod(B, M.paint, P(-1, y, lz), P(1, y + 0.9, lz), 0.02, { tint })); });
  [2.95, 3.5].forEach((y) => { [-0.6, 0.6].forEach((lz) => rod(B, M.paint, P(-1, y, lz), P(1, y, lz), 0.025, { tint })); rod(B, M.paint, P(-1, y, -0.6), P(-1, y, 0.6), 0.025, { tint }); });
  f.vis(Assets.boxGeo(2.1, 0.07, 1.3), M.alu, 0, 2.4, 0);
  for (let i = 0; i < 8; i++) f.vis(Assets.boxGeo(0.28, 0.04, 0.8), M.alu, 1.15 + i * 0.24, 2.15 - i * 0.29, 0);
  [-0.4, 0.4].forEach((lz) => rod(B, M.paint, P(1.0, 2.4, lz), P(3.05, 0, lz), 0.03, { tint }));
}
