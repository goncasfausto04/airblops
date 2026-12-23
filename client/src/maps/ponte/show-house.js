/**
 * The two mirrored two-storey show houses (team bases): the stands of a home fair that was on the bridge when
 * the war came, and the armies moved into. Painted boards over a dado of azulejos, white trim, a clay roof,
 * a garage door under a striped awning, flower boxes and washing under the windows; inside, a fitted kitchen
 * and a bedroom with the armies' crates among the furniture. Alpha's is blue, Bravo's terracotta.
 *
 * The openings, floors, stairs and the blocks of furniture are the map's cover: bots, zombies and spawns are
 * laid out round them (gameplay.js, zombies/places/ponte.js). The rest is dressing without colliders, kept
 * against the walls, above head height or under 2 cm.
 *
 * API: showHouse(B, M, s), LAWN (the two lawns beside each house)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { OPS } from './layout.js';
import { ponteMats } from './materials.js';

const WHITE = 0xf1ede2, WOOD = 0xc79a6b, DARK_WOOD = 0x8a6242;
const LOOK = {
  [-1]: { walls: 0x86b9de, team: 0x2f7fe0, shutter: 0x24476e, paper: 0xc9dcea, kitchen: 0x9fc4c0, sign: '#1f4f96', name: 'CASA ALFA' },
  [1]: { walls: 0xf2a67e, team: 0xd24343, shutter: 0x3f6b4a, paper: 0xf0d8bd, kitchen: 0xe6cf8c, sign: '#8e2a22', name: 'CASA BRAVO' }
};
/** The lawns along each house's sides: from the wall to |z| = edge, with a picket fence on the outer side (depth range per side). */
export const LAWN = { edge: 9.2, fence: { [-1]: [3.7, 9.7], [1]: [1.6, 7.6] } };
const off = { cast: false, noCol: true };

/**
 * s = -1 (Alpha, the Lisbon end) or +1 (Bravo, the Almada end). Local depth d runs from the front facade
 * (d = 0, facing mid) to the back (d = OPS.depth = 11): world x = s * (OPS.front + d). The layout is
 * identical for both teams (mirrored).
 */
export function showHouse(B, M, s) {
  const P = ponteMats(), C = LOOK[s];
  const X = (d) => s * (OPS.front + d);
  const xRange = (d0, d1) => [Math.min(X(d0), X(d1)), Math.max(X(d0), X(d1))];
  const F = OPS.floor, H = OPS.height, Z = OPS.halfZ, T = 0.3;
  /** Axis-aligned block from depth & z ranges, and the same without a collider or a shadow. */
  const blk = (d0, d1, y0, y1, z0, z1, mat, o) => { const [x0, x1] = xRange(d0, d1); B.boxMM(x0, y0, z0, x1, y1, z1, mat, o); };
  const show = (d0, d1, y0, y1, z0, z1, mat, tint, o = {}) => blk(d0, d1, y0, y1, z0, z1, mat, { tint, ...off, ...o });
  const solid = (d0, d1, y0, y1, z0, z1, surface = 'wood') => { const [x0, x1] = xRange(d0, d1); B.collider((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, 0, { surface }); };
  /** Opening on a side wall given in depth units. */
  const side = (d0, d1, y0, y1, glass = false) => { const [a, b] = xRange(d0, d1); return { a, b, y0, y1, glass }; };

  // ---- Walls (out: which way the outside is) ----
  const [x0, x1] = xRange(0, 11);
  const walls = [
    // Front: two windows and the garage door below, a long picture window above
    { axis: 'z', at: X(T / 2), from: -Z, to: Z, out: -s, openings: [
      { a: -5.6, b: -3.4, y0: 1.0, y1: 2.3, glass: true }, { a: -2.2, b: 2.2, y0: 0, y1: 2.9 }, { a: 3.4, b: 5.6, y0: 1.0, y1: 2.3, glass: true },
      { a: -4.5, b: 4.5, y0: F + 1.0, y1: F + 2.4, glass: true }] },
    // Back: door below (spawn exit), window above
    { axis: 'z', at: X(11 - T / 2), from: -Z, to: Z, out: s, openings: [{ a: -0.9, b: 0.9, y0: 0, y1: 2.3 }, { a: -2.0, b: 2.0, y0: F + 1.0, y1: F + 2.2, glass: true }] },
    // North: door near the front (the stairs run along this wall inside), window above the stairs
    { axis: 'x', at: -Z + T / 2, from: x0, to: x1, out: -1, openings: [side(1.0, 2.6, 0, 2.3), side(3.5, 8.0, F + 1.0, F + 2.2, true)] },
    // South: window and rear door below, window above
    { axis: 'x', at: Z - T / 2, from: x0, to: x1, out: 1, openings: [side(2.0, 6.5, 1.0, 2.3, true), side(8.5, 10.1, 0, 2.3), side(3.0, 8.0, F + 1.0, F + 2.2, true)] }
  ];
  walls.forEach((w) => {
    B.wall({ ...w, height: H, thickness: T, mat: P.boards, tint: C.walls, surface: 'wood' });
    lay(B, w, w.out, T, 0.02, 0.86, 0.012, P.azulejo, 0xffffff);
    lay(B, w, w.out, T, 0.86, 0.93, 0.03, P.trim, WHITE);
    lay(B, w, w.out, T, F - 0.2, F - 0.02, 0.05, P.trim, WHITE);
    lay(B, w, -w.out, T, 0.03, H - 0.012, 0.012, P.paper, C.paper, T);
    lay(B, w, -w.out, T, 0.03, 0.15, 0.025, P.trim, WHITE, T);
    w.openings.forEach((p) => casing(B, P, w, p, T));
  });
  [[0, -Z], [0, Z], [11, -Z], [11, Z]].forEach(([d, z]) => {
    const cd = d ? 1 : -1, cz = Math.sign(z);
    show(d - cd * 0.12, d + cd * 0.035, 0.005, H, z - cz * 0.12, z + cz * 0.035, P.trim, WHITE);
  });

  // ---- Floors, ceilings and the roof. The upper floor leaves a stairwell along the north wall (depth 3..9) ----
  blk(0.1, 10.9, 0.005, 0.03, -Z + 0.1, Z - 0.1, P.checker, { ...off });
  [[0.1, 10.9, -Z + 1.8, Z - 0.1], [0.1, 3, -Z + 0.1, -Z + 1.8], [9, 10.9, -Z + 0.1, -Z + 1.8]].forEach(([d0, d1, z0, z1]) => {
    blk(d0, d1, F - 0.2, F, z0, z1, M.wood, { tint: 0xd9b58c, surface: 'wood' });
    show(Math.max(d0, T), Math.min(d1, 11 - T), F - 0.212, F - 0.2, Math.max(z0, -Z + T), Math.min(z1, Z - T), P.plaster, 0xffffff, { ao: false });
  });
  show(T, 11 - T, H - 0.012, H, -Z + T, Z - T, P.plaster, 0xffffff, { ao: false });
  blk(-0.5, 11.5, H, H + 0.2, -Z - 0.5, Z + 0.5, M.paint, { tint: WHITE, surface: 'wood' });
  roof(B, M, P, X(5.5), H + 0.2, s);

  // ---- The front: awning over the garage door, shutters, flower boxes, the name in tiles ----
  B.vis(Assets.boxGeo(0.5, 0.36, 4.7), M.steel, X(0.5), 3.0, 0, { tint: 0xc9ccca });   // the rolled-up garage door
  for (let k = 0; k < 11; k++) {
    const z = (k - 5) * 0.44, tint = k % 2 ? WHITE : C.team;
    B.vis(Assets.boxGeo(0.96, 0.02, 0.44), P.cloth, X(-0.46), 3.22, z, { rz: s * 0.3, tint, cast: k % 2 === 0 });
    B.vis(Assets.boxGeo(0.015, 0.16, 0.44), P.cloth, X(-0.92), 3.0, z, { tint, cast: false });
  }
  const shutter = (d0, d1, y0, y1, z0, z1) => show(d0, d1, y0, y1, z0, z1, M.corr, C.shutter);
  [[-6.12, -5.72, 1], [-3.28, -2.88, 1], [2.88, 3.28, 1], [5.72, 6.12, 1]].forEach(([a, b]) => shutter(-0.045, 0, 0.98, 2.32, a, b));
  [[-5.35, -4.62], [4.62, 5.35]].forEach(([a, b]) => shutter(-0.045, 0, F + 0.97, F + 2.43, a, b));
  show(-0.3, 0, F + 0.62, F + 0.86, -4.3, 4.3, P.trim, WHITE);
  for (let k = 0; k < 26; k++) {
    const z = -4.15 + k * 0.332, h = Assets.hash(k, s + 2, 5);
    B.vis(Assets.sphGeo(1, 6, 4), P.cloth, X(-0.15), F + 0.88, z, { sx: 0.13, sy: 0.1 + h * 0.03, sz: 0.19, tint: k % 3 ? [0xd8413c, 0xe8739a, 0xf2f0ea][Math.floor(h * 3)] : 0x4c7d3c, cast: false });
  }
  const sign = new THREE.MeshStandardMaterial({ map: B.signTex([{ text: C.name, y: 0.53, size: 0.6 }], { w: 512, h: 84, bg: '#f3f0e6', fg: C.sign, border: C.sign }), roughness: 0.35 });
  B.vis(Assets.boxGeo(0.04, 0.56, 3.4), sign, X(-0.02), H - 0.38, 0, { keepUV: true, cast: false });

  // Washing on a line under the south window, well over head height
  const [wx0, wx1] = xRange(3, 8);
  B.vis(Assets.boxGeo(wx1 - wx0, 0.015, 0.015), M.rubber, (wx0 + wx1) / 2, F + 0.86, Z + 0.4, { cast: false });
  [3.05, 7.95].forEach((d) => B.vis(Assets.boxGeo(0.03, 0.03, 0.45), M.steel, X(d), F + 0.86, Z + 0.22, { cast: false, tint: 0x6b7075 }));
  [[3.6, 0.8, 0.62, 0xf1ede2], [4.45, 0.45, 0.55, C.team], [5.05, 0.4, 0.5, 0xe8c24a], [5.9, 0.95, 0.66, 0xdfe6ea], [6.75, 0.42, 0.56, 0x7fa66a], [7.35, 0.5, 0.45, 0xd98a9c]]
    .forEach(([d, w, h, tint]) => B.vis(Assets.boxGeo(w, h, 0.015), P.cloth, X(d), F + 0.86 - h / 2, Z + 0.4, { tint, cast: false }));

  garden(B, M, P, s, X);

  // ---- Inside: the stairs along the north wall, climbing toward the back, and the rails upstairs ----
  B.stairs(X(3), -Z + 0.95, s, 0, 1.4, F, 12, 0.5, WHITE, s > 0 ? [1, 0] : [0, 1]);
  const rail = { tint: WHITE, shot: false, surface: 'wood' };
  blk(3, 9, F, F + 1.0, -Z + 1.75, -Z + 1.85, P.trim, { ...rail, cast: false });
  blk(2.95, 3.05, F, F + 1.0, -Z + 0.31, -Z + 1.75, P.trim, { ...rail, cast: false });
  show(2.93, 9.02, F + 1.0, F + 1.05, -Z + 1.73, -Z + 1.87, M.wood, WOOD);
  show(2.93, 3.07, F + 1.0, F + 1.05, -Z + 0.31, -Z + 1.73, M.wood, WOOD);

  // Kitchen counter under the south window (clear of the rear door): cupboard doors, worktop, sink
  solid(2.6, 6.2, 0, 0.95, Z - 1.2, Z - 0.35);
  show(2.62, 6.18, 0.1, 0.91, Z - 1.16, Z - 0.35, P.trim, C.kitchen);
  show(2.66, 6.14, 0.005, 0.1, Z - 1.08, Z - 0.35, M.dark, 0xffffff);
  show(2.6, 6.2, 0.91, 0.95, Z - 1.2, Z - 0.35, M.wood, WOOD);
  for (let k = 0; k < 6; k++) {
    show(2.66 + k * 0.588, 3.2 + k * 0.588, 0.14, 0.87, Z - 1.175, Z - 1.16, P.trim, WHITE);
    show(3.08 + k * 0.588, 3.11 + k * 0.588, 0.55, 0.75, Z - 1.195, Z - 1.175, M.chrome, 0xffffff);
  }
  show(4.0, 4.7, 0.95, 0.956, Z - 1.05, Z - 0.6, M.chrome, 0xb9bfc4);
  B.vis(Assets.cylGeo(0.018, 0.018, 0.28, 6), M.chrome, X(4.35), 1.09, Z - 0.52, { cast: false });
  B.vis(Assets.boxGeo(0.025, 0.025, 0.22), M.chrome, X(4.35), 1.23, Z - 0.62, { cast: false });
  // Cooker and washing machine side by side
  solid(1.89, 2.51, 0, 1.08, 3.15, 4.45, 'metal');
  [3.16, 3.81].forEach((z, k) => {
    show(1.89, 2.49, 0.02, 1.08, z, z + 0.63, P.trim, 0xf6f6f4);
    show(2.49, 2.505, 0.9, 1.02, z + 0.04, z + 0.59, M.dark, 0xffffff);
    if (k) B.vis(Assets.cylGeo(0.21, 0.21, 0.03, 16), M.dark, X(2.495), 0.48, z + 0.315, { rz: Math.PI / 2, cast: false });
    else show(2.49, 2.51, 0.25, 0.72, z + 0.08, z + 0.55, M.dark, 0xffffff);
  });
  [[2.05, 3.32], [2.05, 3.62], [2.33, 3.32], [2.33, 3.62]].forEach(([d, z]) => B.vis(Assets.cylGeo(0.09, 0.09, 0.012, 10), M.dark, X(d), 1.085, z, { cast: false }));
  // The army's crates, beside the garage door's lane
  B.props.crate(X(4.6), 1.7);
  B.props.crate(X(4.7), 1.5, 1.0, 1.2, 0.3);
  B.props.crate(X(7.8), -1.6, 1.2);
  // Bookcase against the back wall
  solid(10.1, 10.7, 0, 2.4, -4.2, -1.8);
  show(10.64, 10.7, 0.03, 2.4, -4.16, -1.84, M.wood, DARK_WOOD);
  [-4.2, -3.02, -1.84].forEach((z) => show(10.1, 10.69, 0.03, 2.4, z, z + 0.04, M.wood, WOOD));
  [0.08, 0.66, 1.24, 1.82, 2.36].forEach((y, k) => {
    show(10.12, 10.68, y, y + 0.035, -4.16, -1.84, M.wood, WOOD);
    if (k === 4) return;
    for (let z = -4.13, i = 0; z < -1.98; i++) {
      const r = Assets.hash(i, k, 12), w = 0.05 + r * 0.07, h = 0.28 + Assets.hash(i, k, 13) * 0.16;
      if (z + w > -3.03 && z < -2.97) z = -2.97;
      if (r > 0.16) show(10.28, 10.6, y + 0.035, y + 0.035 + h, z, z + w - 0.004, P.trim, [0x9b3a2f, 0x2f5a7a, 0xd8c9a0, 0x3f6b4a, 0xc98a3a, 0x5a4a6a][Math.floor(Assets.hash(i, k, 14) * 6)]);
      z += w + (r > 0.85 ? 0.25 : 0);
    }
  });

  // Upstairs: a long sideboard under the picture window, a wardrobe, a rug, the army's crate
  solid(1.4, 2.2, F, F + 0.95, -3.4, 3.4);
  show(1.42, 2.18, F + 0.1, F + 0.91, -3.38, 3.38, M.wood, DARK_WOOD, { cast: true });
  show(1.5, 2.1, F + 0.005, F + 0.1, -3.3, 3.3, M.dark, 0xffffff);
  show(1.4, 2.2, F + 0.91, F + 0.95, -3.4, 3.4, M.wood, WOOD);
  for (let k = 0; k < 8; k++) {
    show(2.18, 2.192, F + 0.14, F + 0.87, -3.32 + k * 0.833, -2.54 + k * 0.833, M.wood, k % 3 ? WOOD : WHITE);
    show(2.192, 2.21, F + 0.62, F + 0.66, -3.05 + k * 0.833, -2.8 + k * 0.833, M.chrome, 0xffffff);
  }
  solid(10.1, 10.7, F, F + 2.0, 0.5, 5.5);
  show(10.12, 10.7, F + 0.005, F + 1.95, 0.5, 5.5, P.trim, WHITE);
  show(10.1, 10.7, F + 1.95, F + 2.0, 0.48, 5.52, M.wood, WOOD);
  for (let k = 0; k < 8; k++) {
    show(10.105, 10.12, F + 0.1, F + 1.9, 0.53 + k * 0.622, 1.11 + k * 0.622, P.trim, C.paper);
    show(10.09, 10.105, F + 0.95, F + 1.1, (k % 2 ? 0.58 : 1.03) + k * 0.622, (k % 2 ? 0.61 : 1.06) + k * 0.622, M.chrome, 0xffffff);
  }
  B.props.crate(X(6.5), 4.2, 1.0, F);
  show(3.4, 8.2, F, F + 0.012, -2.6, 2.6, P.cloth, C.team);
  show(3.6, 8.0, F + 0.012, F + 0.016, -2.4, 2.4, P.paper, C.paper);
  // Pictures on the back wall, globe lamps on both floors
  [[3.2, 1.1, 0.8, 0x5d86a8], [4.4, 0.7, 0.9, 0xc07a4a], [5.4, 0.6, 0.6, 0x6d8f5a]].forEach(([z, w, h, tint]) => {
    show(10.66, 10.688, 1.75 - h / 2, 1.75 + h / 2, z - w / 2, z + w / 2, M.wood, DARK_WOOD);
    show(10.65, 10.66, 1.75 - h / 2 + 0.06, 1.75 + h / 2 - 0.06, z - w / 2 + 0.06, z + w / 2 - 0.06, M.paint, tint);
  });
  [2.5, 6.5, 9.5].forEach((d) => [F - 0.21, H - 0.01].forEach((y) => {
    B.vis(Assets.cylGeo(0.012, 0.012, 0.16, 5), M.dark, X(d), y - 0.08, 1.5, { cast: false });
    B.vis(Assets.sphGeo(0.17, 12, 8), M.lightPanel, X(d), y - 0.3, 1.5, { cast: false, ao: false, lamp: 5, lampColor: 0xf4f3ff, lampDrop: 0.45, lampSize: 1.8 });
  }));
}

/**
 * A thin layer on one side of a wall (dir: +1 or -1 along its normal) between two heights, cut round the
 * wall's openings. inset shortens both ends (the inside of a room is smaller than its walls).
 */
function lay(B, w, dir, T, y0, y1, t, mat, tint, inset = 0) {
  const from = w.from + inset, to = w.to - inset, at = w.at + dir * (T / 2 + t / 2);
  const cuts = [...new Set([from, to, ...w.openings.flatMap((p) => [p.a, p.b])])].filter((u) => u >= from && u <= to).sort((p, q) => p - q);
  const put = (a, b, lo, hi) => {
    if (hi - lo < 1e-3) return;
    const o = { tint, cast: false, noCol: true };
    if (w.axis === 'z') B.boxMM(at - t / 2, lo, a, at + t / 2, hi, b, mat, o); else B.boxMM(a, lo, at - t / 2, b, hi, at + t / 2, mat, o);
  };
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i], b = cuts[i + 1], mid = (a + b) / 2;
    let y = y0;
    w.openings.filter((p) => p.a < mid && p.b > mid && p.y1 > y0 && p.y0 < y1).sort((p, q) => p.y0 - q.y0).forEach((p) => { put(a, b, y, Math.min(p.y0, y1)); y = p.y1; });
    put(a, b, y, y1);
  }
}

/** White casing round an opening, on both faces of the wall (1 cm into the opening, over the wall's cut edge). */
function casing(B, P, w, p, T) {
  const t = T / 2 + 0.04, e = 0.01, k = 0.1, o = { tint: WHITE, cast: false, noCol: true };
  const put = (a, b, y0, y1) => { if (w.axis === 'z') B.boxMM(w.at - t, y0, a, w.at + t, y1, b, P.trim, o); else B.boxMM(a, y0, w.at - t, b, y1, w.at + t, P.trim, o); };
  put(p.a - k, p.b + k, p.y1 - e, p.y1 + k);
  if (p.y0 > 0) put(p.a - k, p.b + k, p.y0 - k, p.y0 + e);
  const y0 = p.y0 > 0 ? p.y0 + e : 0.005;
  put(p.a - k, p.a + e, y0, p.y1 - e); put(p.b - e, p.b + k, y0, p.y1 - e);
}

/** Hip roof of clay tiles with its ridge and hips, a whitewashed chimney, the aerial and the army's flag. */
function roof(B, M, P, cx, y, s) {
  const hx = OPS.depth / 2 + 0.52, hz = OPS.halfZ + 0.52, h = 2.4, r = hz - hx;
  const geo = Assets.getGeo('showHouseRoof', () => {
    const A = [-hx, 0, -hz], Bq = [hx, 0, -hz], Cq = [hx, 0, hz], D = [-hx, 0, hz], E = [0, h, -r], G = [0, h, r], slope = Math.hypot(hx, h);
    const pos = [], uv = [], tri = (...v) => v.forEach(([p, along]) => { pos.push(...p); uv.push(along / 2, (p[1] / h) * slope / 1.6); });
    tri([D, hz], [Cq, hz + 2 * hx], [G, hz + hx]); tri([Bq, 0], [A, 2 * hx], [E, hx]);
    tri([Cq, 0], [Bq, 2 * hz], [E, hz + r]); tri([Cq, 0], [E, hz + r], [G, hz - r]);
    tri([A, 0], [D, 2 * hz], [G, hz + r]); tri([A, 0], [G, hz + r], [E, hz - r]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  });
  const clay = 0xd0714a;
  B.vis(geo, P.tiles, cx, y, 0, { tint: clay, keepUV: true });
  // Stepped boxes stop bullets and grenades where the slopes are
  [0, 1, 2].forEach((k) => { const f = 1 - (k + 0.6) / 3; B.collider(cx, y + (k + 0.5) * h / 3, 0, hx * 2 * f, h / 3, (r + hx * f) * 2, 0, { surface: 'concrete', map: false }); });
  const ridge = (a, b) => {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), len = D.length(), m = new THREE.Mesh(Assets.cylGeo(0.1, 0.1, len, 6), M.paint);
    m.position.copy(A).addScaledVector(D, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()); m.userData = { tint: 0xb55f3e, cast: false };
    B.group(m);
  };
  ridge([cx, y + h, -r], [cx, y + h, r]);
  [-1, 1].forEach((sx) => [-1, 1].forEach((sz) => ridge([cx + sx * hx, y + 0.02, sz * hz], [cx, y + h, sz * r])));
  const put = (dx, dy, z, sx, sy, sz, tint, mat = M.paint) => B.vis(Assets.boxGeo(sx, sy, sz), mat, cx + s * dx, y + dy, z, { tint });
  put(2.2, 1.7, 3.2, 0.8, 2.6, 0.8, WHITE); put(2.2, 3.05, 3.2, 1.0, 0.12, 1.0, 0xb55f3e); put(2.2, 3.25, 3.2, 0.6, 0.3, 0.6, WHITE); put(2.2, 3.46, 3.2, 0.9, 0.12, 0.9, 0xb55f3e);
  // Television aerial
  put(-1.6, 2.6, 2.4, 0.05, 2.4, 0.05, 0x8d939a, M.steel); put(-1.6, 3.7, 2.4, 1.4, 0.03, 0.03, 0x8d939a, M.steel);
  [-0.6, -0.3, 0, 0.3, 0.6].forEach((k) => put(-1.6 + k, 3.72, 2.4, 0.02, 0.02, 0.9 - k * 0.4, 0x8d939a, M.steel));
  // The army's mast and flag
  B.vis(Assets.cylGeo(0.04, 0.07, 5, 6), M.steel, cx + s * 3, y + 3, -3.6, { tint: 0xd8d4c8 });
  B.vis(Assets.boxGeo(0.02, 1.0, 1.6), P.cloth, cx + s * 3, y + 4.9, -2.78, { tint: LOOK[s].team, ry: 0.15 });
}

/** The lawns either side of the house, a picket fence along each, a letterbox by the front corner. */
function garden(B, M, P, s, X) {
  const pickets = (d0, d1, z) => {
    const a = Math.min(X(d0), X(d1)), b = Math.max(X(d0), X(d1)), n = Math.round((b - a) / 0.17);
    for (let k = 0; k <= n; k++) B.vis(Assets.boxGeo(0.09, 0.82 + (k % 2) * 0.06, 0.025), M.paint, a + ((b - a) * k) / n, 0.47, z, { tint: WHITE });
    [0.3, 0.7].forEach((y) => B.vis(Assets.boxGeo(b - a, 0.07, 0.04), M.paint, (a + b) / 2, y, z + 0.035, { tint: WHITE, cast: false }));
    B.collider((a + b) / 2, 0.45, z, b - a + 0.09, 0.9, 0.09, 0, { surface: 'wood', shot: false });
  };
  [-1, 1].forEach((sz) => {
    B.vis(B.plane(OPS.depth, LAWN.edge - OPS.halfZ), M.grass, X(OPS.depth / 2), 0.014, sz * (LAWN.edge + OPS.halfZ) / 2, { cast: false, tint: 0xb9d98a });
    B.vis(Assets.boxGeo(OPS.depth, 0.04, 0.1), M.concPlain, X(OPS.depth / 2), 0.02, sz * (LAWN.edge + 0.05), { cast: false });
    pickets(...LAWN.fence[sz], sz * (LAWN.edge - 0.1));
  });
  const lx = X(-0.7), lz = -7.1;
  B.vis(Assets.boxGeo(0.08, 1.0, 0.08), M.wood, lx, 0.5, lz, { tint: DARK_WOOD });
  B.vis(Assets.chamferBox(0.24, 0.26, 0.44, 0.05), M.paint, lx, 1.12, lz, { tint: LOOK[s].team });
  B.collider(lx, 0.62, lz, 0.24, 1.25, 0.4, 0, { surface: 'wood', map: false });
}
