/**
 * The tank that burnt out in the south lane (an original generic design, no real type): a low wide hull on
 * six wheels a side, skirts shaken loose, a faceted turret with its hatches blown open, and one track thrown on the road.
 *
 * API: tank(B, M, x, z, ry, turret) (along local Z, the front toward -Z; the turret turned by `turret` radians)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { bar, bodyGeo, louvres } from '../../world/vehicle-kit.js';
import { baseShade, solidShade } from '../ground-shadows.js';
import { ponteMats } from './materials.js';
import { scorch } from './wreckage.js';

const { hash } = Assets, no = { cast: false };
const HULL = 0x8f8f78, DARK = 0x6a675c, IRON = 0x4d4740, TRACK = 0x3b3631;
const WHEELS = [-2.0, -1.2, -0.4, 0.4, 1.2, 2.0], WR = 0.34, END = { z: 2.82, y: 0.62, r: 0.34 };

/** Plates from stacked outlines: each ring [y, [[x, z], ...]] (x >= 0, front to back, mirrored across), flat shaded. */
function facets(key, rings) {
  return Assets.getGeo(key, () => {
    const full = rings.map(([y, half]) => [...half.map(([x, z]) => [x, y, z]), ...half.slice().reverse().map(([x, z]) => [-x, y, z])]);
    const pos = [], n = full[0].length, tri = (a, b, c) => pos.push(...a, ...b, ...c);
    for (let k = 0; k < full.length - 1; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, [a, b, c, d] = [full[k][i], full[k][j], full[k + 1][j], full[k + 1][i]];
      tri(a, d, b); tri(b, d, c);
    }
    const top = full[full.length - 1], low = full[0];
    for (let i = 1; i < n - 1; i++) { tri(top[0], top[i + 1], top[i]); tri(low[0], low[i], low[i + 1]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
    g.computeVertexNormals();
    return g;
  });
}
/** A spun part along Z (gun barrel, muzzle): [[r, z], ...]. */
const spunZ = (key, pts, seg = 14) => Assets.getGeo(key, () => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg).rotateX(Math.PI / 2));
/** A dished wheel facing +X, w wide. */
const roadWheel = (r, w) => Assets.getGeo(`tkWheel${r}_${w}`, () => {
  const h = w / 2, p = [[0.001, h * 0.8], [r * 0.2, h * 0.8], [r * 0.26, h * 0.4], [r * 0.66, h * 0.3], [r * 0.74, h * 0.9], [r * 0.95, h], [r, h * 0.85], [r, -h]];
  return new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)).reverse(), 18).rotateZ(-Math.PI / 2);
});

/** The track's links: each [z, y, angle] along its loop round the end wheels, sagging a little on top. */
function links(pitch) {
  const R = END.r + 0.05, pts = [], arc = (cz, cy, a0, a1) => { for (let i = 0; i <= 10; i++) { const a = a0 + ((a1 - a0) * i) / 10; pts.push([cz + Math.cos(a) * R, cy + Math.sin(a) * R]); } };
  pts.push([-2.1, 0.035], [2.1, 0.035]);
  arc(END.z, END.y, -Math.PI * 0.36, Math.PI / 2);
  for (let i = 1; i < 10; i++) pts.push([END.z - (2 * END.z * i) / 10, END.y + R - Math.sin((i / 10) * Math.PI) * 0.05]);
  arc(-END.z, END.y, Math.PI / 2, Math.PI * 1.36);
  pts.push([-2.1, 0.035]);
  const out = []; let left = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]], dz = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dz, dy);
    for (; left < L; left += pitch) out.push([a[0] + (dz * left) / L, a[1] + (dy * left) / L, Math.atan2(dy, dz)]);
    left -= L;
  }
  return out;
}

function runningGear(f, M, s, thrown) {
  const P = ponteMats(), x = s * 1.4, flip = s < 0 ? { ry: Math.PI } : {};
  WHEELS.forEach((z, i) => {
    const drop = thrown && i === 1 ? 0.05 : 0;
    f.vis(roadWheel(WR, 0.46), P.burnt, x, WR + 0.06 - drop, z, { ...flip, tint: i % 3 ? DARK : 0x8a7a66 });
  });
  [-1, 1].forEach((e) => {
    f.vis(roadWheel(END.r, 0.4), P.burnt, x, END.y, e * END.z, { ...flip, tint: IRON });
    if (e > 0) for (let k = 0; k < 11; k++) { const a = (k / 11) * Math.PI * 2; f.vis(Assets.boxGeo(0.07, 0.09, 0.07), M.steel, x + s * 0.16, END.y + Math.sin(a) * END.r, END.z + Math.cos(a) * END.r, { rx: -a, tint: IRON, ...no }); }
  });
  if (thrown) return;
  links(0.17).forEach(([z, y, a]) => {
    f.vis(Assets.boxGeo(0.58, 0.045, 0.145), M.steel, x, y, z, { rx: -a, tint: TRACK });
    if (y < 0.9) f.vis(Assets.boxGeo(0.5, 0.03, 0.035), M.steel, x, y - Math.cos(a) * 0.034, z + Math.sin(a) * 0.034, { rx: -a, tint: 0x57504a, ...no });
  });
}

export function tank(B, M, x, z, ry, turret = 0) {
  const P = ponteMats(), f = B.frame(x, z, ry), skin = P.burnt, hull = { tint: HULL }, metal = { surface: 'metal' };
  baseShade(f, 0, 0, 4.5, 8.2);
  for (const side of [-1, 1]) solidShade(f, side * 1.35, 0, 0.6, 5.4);
  // Hull: the narrow belly between the tracks and the wide upper part over them
  f.vis(Assets.boxGeo(2.0, 0.6, 5.9), skin, 0, 0.74, 0.05, { tint: DARK });
  f.vis(bodyGeo('tankHull', 3.3, [[-3.22, 0.98], [-3.28, 1.08], [-1.75, 1.47], [1.3, 1.5], [3.2, 1.5], [3.27, 1.42], [3.12, 0.98]], 0.98, [], { bevel: 0.03, crease: 20 }), skin, 0, 0, 0, hull);
  f.vis(Assets.boxGeo(2.0, 0.75, 0.07), skin, 0, 0.72, -3.05, { rx: 0.42, tint: HULL });
  f.vis(Assets.boxGeo(2.0, 0.62, 0.06), skin, 0, 0.8, 3.06, { rx: -0.12, tint: DARK });
  [-1, 1].forEach((s) => {
    runningGear(f, M, s, s > 0);
    // Skirt plates: one gone, one hanging by a corner
    [-2.35, -1.2, -0.05, 1.1, 2.25].forEach((k, i) => {
      if (i === (s > 0 ? 2 : 3)) return;
      const askew = i === (s > 0 ? 1 : 4);
      f.vis(Assets.chamferBox(0.035, 0.5, 1.11, 0.012), skin, s * 1.71, askew ? 0.83 : 0.92, k, { rx: askew ? 0.16 : 0, rz: s * (askew ? 0.1 : 0.02), tint: i % 2 ? HULL : 0x9c9478 });
      [-0.4, 0.4].forEach((d) => f.vis(Assets.boxGeo(0.03, 0.05, 0.05), M.steel, s * 1.735, 1.1, k + d, { tint: IRON, ...no }));
    });
    // Mudguards front and rear, the front one bent up on the side that took the hit
    f.vis(Assets.boxGeo(0.64, 0.03, 0.5), skin, s * 1.34, s > 0 ? 1.12 : 0.97, -3.4, { rx: s > 0 ? 0.5 : -0.28, rz: s > 0 ? 0.12 : 0, tint: HULL });
    f.vis(Assets.boxGeo(0.64, 0.34, 0.03), M.rubber, s * 1.34, 0.84, 3.24, { rx: 0.08 });
    // Lamps in their guards, tow hooks, stowage bins and tools on the fenders
    f.vis(Assets.cylGeo(0.09, 0.09, 0.12, 12), M.dark, s * 1.12, 1.34, -2.78, { rx: Math.PI / 2 });
    bar(f, [s * 0.98, 1.2, -2.86], [s * 0.98, 1.47, -2.84], 0.025, M.steel, { tint: IRON, ...no }); bar(f, [s * 1.26, 1.2, -2.86], [s * 1.26, 1.47, -2.84], 0.025, M.steel, { tint: IRON, ...no });
    bar(f, [s * 0.98, 1.47, -2.84], [s * 1.26, 1.47, -2.84], 0.025, M.steel, { tint: IRON, ...no });
    f.vis(Assets.boxGeo(0.1, 0.16, 0.16), M.steel, s * 0.72, 0.8, -3.16, { tint: IRON });
    f.vis(Assets.chamferBox(0.36, 0.2, 1.1, 0.03), skin, s * 1.42, 1.6, 1.0, { tint: 0x9a927a });
    f.vis(Assets.boxGeo(0.015, 0.2, 0.03), M.dark, s * 1.61, 1.6, 1.0, no);
    bar(f, [s * 1.5, 1.52, -1.5], [s * 1.5, 1.52, 0.2], 0.045, M.dark, no);
  });
  // Glacis: driver's hatch thrown back, his periscopes, spare links bolted on
  f.vis(Assets.cylGeo(0.3, 0.3, 0.06, 16), M.dark, -0.5, 1.485, -1.62, no);
  f.vis(Assets.cylGeo(0.29, 0.29, 0.05, 16), skin, -0.5, 1.63, -1.3, { rx: -1.0, tint: HULL });
  [-0.2, 0, 0.2].forEach((d) => f.vis(Assets.boxGeo(0.13, 0.08, 0.07), M.dark, -0.5 + d, 1.44, -1.99, { rx: 0.25, ...no }));
  for (let k = 0; k < 5; k++) f.vis(Assets.boxGeo(0.15, 0.06, 0.5), M.steel, 0.25 + k * 0.17, 1.31, -2.5, { rx: -0.25, tint: k % 2 ? TRACK : 0x5b4a3c, ...no });
  // Engine deck: louvres, exhausts, the tow cable along the side
  [-0.75, 0, 0.75].forEach((d) => f.vis(Assets.boxGeo(0.66, 0.02, 1.3), M.dark, d, 1.515, 2.35, no));
  [-0.75, 0, 0.75].forEach((d) => { for (let k = 0; k < 8; k++) f.vis(Assets.boxGeo(0.62, 0.05, 0.05), skin, d, 1.54, 1.8 + k * 0.157, { rx: 0.6, tint: DARK, ...no }); });
  [-0.6, 0.6].forEach((d) => louvres(f, M, d, 1.24, 3.23, 0.8, 0.3, 4, { tint: IRON }));
  f.vis(Assets.getGeo('tkCable', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-1.02, 1.5, -1.5], [-1.14, 1.54, -0.6], [-1.16, 1.54, 1.2], [-1.1, 1.55, 2.4], [-0.95, 1.54, 3.1], [-0.6, 1.2, 3.36], [-0.5, 0.72, 3.3]].map((p) => new THREE.Vector3(...p))), 22, 0.025, 5, false)), M.steel, 0, 0, 0, { tint: 0x5a5148, ...no });

  turretAt(B, M, f, ry + turret);

  // The thrown track: off the +X side's wheels and laid out on the road ahead in a slack curve
  for (let k = 0; k < 34; k++) {
    const t = k / 33, lx = 1.42 + Math.sin(t * 3.0) * 0.5 + t * t * 0.35, lz = 0.6 - t * 5.6, slope = Math.atan2(Math.cos(t * 3.0) * 1.5 + t * 0.7, 5.6);
    f.vis(Assets.boxGeo(0.58, 0.045, 0.145), M.steel, lx, 0.03 + (hash(k, 2, 77) > 0.8 ? 0.02 : 0), lz, { ry: -slope, rz: (hash(k, 1, 77) - 0.5) * 0.06, tint: TRACK });
    f.vis(Assets.boxGeo(0.08, 0.06, 0.06), M.steel, lx, 0.075, lz, { ry: -slope, tint: 0x5f564d, ...no });
  }

  // Colliders: hull, glacis in two steps, tracks
  f.col(0, 0.96, 0.77, 3.4, 1.1, 5.0, metal);
  f.col(0, 0.94, -2.1, 3.3, 0.9, 0.8, metal);
  f.col(0, 0.8, -2.93, 3.3, 0.76, 0.86, metal);
  [-1, 1].forEach((s) => f.col(s * 1.4, 0.5, 0, 0.62, 1.0, 6.4, metal));
  f.col(1.34, 1.12, -3.5, 0.6, 0.26, 0.28, { ...metal, map: false });   // the bent mudguard
  scorch(B, x, z, 7.5, ry + 0.6);
}

/** The turret on its ring, in its own turned frame: gun, hatches, smoke tubes, basket. */
function turretAt(B, M, f, ry) {
  const P = ponteMats(), skin = P.burnt, t = B.frame(...f.pt(0, -0.1), ry), body = { tint: 0x98967f };
  t.vis(Assets.cylGeo(1.12, 1.12, 0.1, 28), M.dark, 0, 1.53, 0, no);
  t.vis(facets('tkTurret', [
    [1.57, [[0.5, -1.35], [1.05, -0.8], [1.15, 0.5], [0.95, 1.5]]],
    [1.84, [[0.56, -1.78], [1.32, -0.95], [1.36, 0.55], [1.06, 1.85]]],
    [2.26, [[0.48, -1.0], [0.98, -0.62], [1.06, 0.6], [0.88, 1.72]]],
  ]), skin, 0, 0, 0, body);
  // Gun: mantlet, sleeve, evacuator, muzzle, held a little high
  const tilt = 0.075, up = (d) => 1.93 + (d - 1.5) * Math.tan(tilt);
  t.vis(Assets.chamferBox(0.86, 0.42, 0.5, 0.09), skin, 0, 1.94, -1.62, { rx: tilt, tint: HULL });
  t.vis(spunZ('tkGun', [[0.001, 2.1], [0.17, 2.1], [0.17, 1.5], [0.115, 1.42], [0.105, 0.35], [0.15, 0.3], [0.155, -0.3], [0.1, -0.36], [0.085, -1.98], [0.115, -2.0], [0.115, -2.24], [0.06, -2.24], [0.055, -2.0]].reverse()), skin, 0, up(3.75), -3.75, { rx: tilt, tint: DARK });
  t.vis(Assets.cylGeo(0.055, 0.055, 0.02, 10), M.dark, 0, up(5.8), -5.8, { rx: Math.PI / 2 + tilt, ...no });
  t.vis(Assets.cylGeo(0.035, 0.035, 0.16, 8), M.dark, 0.28, 1.98, -1.9, { rx: Math.PI / 2, ...no });
  // Commander's cupola with its ring of periscopes, the lid blown back; the loader's hatch open to the dark
  t.vis(Assets.cylGeo(0.38, 0.42, 0.18, 18), skin, 0.45, 2.33, 0.35, { tint: HULL });
  t.vis(Assets.cylGeo(0.28, 0.28, 0.012, 16), M.dark, 0.45, 2.426, 0.35, no);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.2; t.vis(Assets.boxGeo(0.14, 0.07, 0.06), M.glassDark || M.dark, 0.45 + Math.sin(a) * 0.37, 2.4, 0.35 + Math.cos(a) * 0.37, { ry: a, ...no }); }
  t.vis(Assets.cylGeo(0.3, 0.3, 0.05, 16), skin, 0.45, 2.66, 0.78, { rx: 1.25, tint: IRON });
  t.vis(Assets.cylGeo(0.29, 0.31, 0.05, 16), skin, -0.5, 2.28, 0.3, { tint: HULL });
  t.vis(Assets.cylGeo(0.25, 0.25, 0.012, 16), M.dark, -0.5, 2.312, 0.3, no);
  t.vis(Assets.boxGeo(0.5, 0.04, 0.46), skin, -0.86, 2.46, 0.3, { rz: -1.0, tint: IRON });
  // Gunner's sight, antenna stumps, lifting eyes
  t.vis(Assets.chamferBox(0.3, 0.22, 0.36, 0.04), skin, 0.5, 2.35, -0.45, { tint: 0x8d8a76 });
  t.vis(Assets.boxGeo(0.2, 0.1, 0.01), M.dark, 0.5, 2.38, -0.636, no);
  bar(t, [-0.75, 2.24, 1.5], [-0.82, 2.75, 1.62], 0.03, M.dark, no);
  [-1, 1].forEach((s) => {
    for (let k = 0; k < 4; k++) t.vis(Assets.cylGeo(0.05, 0.05, 0.22, 8), M.dark, s * (1.2 - (k % 2) * 0.1), 2.06 + (k % 2) * 0.1, -0.72 + (k >> 1) * 0.16, { rx: -0.9, rz: -s * 0.5, ...no });
    t.vis(Assets.chamferBox(0.16, 0.26, 0.9, 0.03), skin, s * 1.28, 2.06, 0.55, { rz: s * 0.5, tint: 0xa39b80 });
  });
  // Basket round the bustle, bent, with what was stowed in it
  [1.78, 1.98, 2.16].forEach((y, k) => {
    const d = k * 0.02;
    bar(t, [-1.0, y, 1.8], [-0.98, y - d, 2.3], 0.028, M.steel, { tint: IRON, ...no }); bar(t, [1.0, y, 1.8], [0.9, y + d, 2.22], 0.028, M.steel, { tint: IRON, ...no });
    bar(t, [-0.98, y - d, 2.3], [0.9, y + d, 2.22], 0.028, M.steel, { tint: IRON, ...no });
  });
  [-0.98, -0.5, 0, 0.45, 0.9].forEach((d) => bar(t, [d, 1.77, 2.29 - (d + 1) * 0.04], [d, 2.18, 2.29 - (d + 1) * 0.04], 0.024, M.steel, { tint: IRON, ...no }));
  t.vis(Assets.boxGeo(1.86, 0.02, 0.44), skin, 0, 1.77, 2.02, { tint: IRON, ...no });
  t.vis(Assets.cylGeo(0.13, 0.13, 0.9, 10), P.cloth || M.dark, -0.35, 1.92, 2.04, { rz: Math.PI / 2, tint: 0x5d5a45 });
  t.vis(Assets.chamferBox(0.4, 0.28, 0.3, 0.03), skin, 0.5, 1.92, 2.02, { tint: 0x7d6f52 });
  t.col(0, 1.89, 0.25, 2.5, 0.76, 3.4, { surface: 'metal' });
  t.col(0, 1.95, -1.6, 0.9, 0.44, 0.5, { surface: 'metal' });
  t.col(0, up(3.8), -3.8, 0.28, 0.5, 4.0, { surface: 'metal', move: false, map: false });
}
