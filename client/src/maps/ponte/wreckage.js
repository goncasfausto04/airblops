/**
 * What the war broke on the bridge: heaps of shattered deck, concrete barriers knocked over, the blast holes
 * through the road, and the railings torn off their posts. Everything is built of the same few pieces: broken
 * slabs with their reinforcement showing, angular lumps, bent bars and tubes.
 *
 * API: heap(B, M, x, z, r, h, seed, o) (o.col: it blocks movement), barriers(B, M, x, z, ry, seed),
 *      crater(B, M, i) (hole i of HOLES), cutHoles(w, d) (a ground sheet with the holes left out, as flat geometry),
 *      tornRail(B, M, x0, x1, z, side, rails, seed), sandWall(B, M, x, z, ry, len, rows, back) (cheap sandbags),
 *      bent(k), bentFar(k), slabPiece(k) (the pieces, as geometry), scorch(B, x, z, size, rot), HOLES, HOLE_R
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { ponteMats } from './materials.js';

const { hash } = Assets, RUST = 0x7a4a30, no = { cast: false };

/** Blast holes in the road of the two yards, where zombies crawl up from the rail deck below. */
export const HOLES = [[-33, -11.5], [-32.5, 9.5], [-30.5, 0], [33, -11.5], [32.5, 9.5], [30.5, 0]];
export const HOLE_R = 1.05;

// ------------------------------------------------------------------ pieces
const flat = (g) => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; };
/** An angular lump about 2 across, 4 shapes. */
const lump = (k) => Assets.getGeo(`wkLump${k % 4}`, () => {
  const g = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const s = Math.round(P.getX(i) * 50) * 7 + Math.round(P.getY(i) * 50) * 13 + Math.round(P.getZ(i) * 50) * 29, f = 0.72 + hash(s, k % 4, 5) * 0.5;
    P.setXYZ(i, P.getX(i) * f, P.getY(i) * f * 0.72, P.getZ(i) * f * 0.9);
  }
  return flat(g);
});
/** A broken piece of slab about 2 across and 0.28 thick, its outline snapped off crooked, 4 shapes. */
export const slabPiece = (k) => Assets.getGeo(`wkSlab${k % 4}`, () => {
  const n = 6 + (k % 2), pts = Array.from({ length: n }, (_, i) => {
    const a = ((i + (hash(i, k % 4, 7) - 0.5) * 0.7) / n) * Math.PI * 2, r = 0.7 + hash(i, k % 4, 8) * 0.45;
    return new THREE.Vector2(Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.85);
  });
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.28, bevelEnabled: false });
  g.translate(0, 0, -0.14); g.rotateX(-Math.PI / 2);
  const P = g.attributes.position;   // (the lower face a little smaller: the break slopes)
  for (let i = 0; i < P.count; i++) if (P.getY(i) < 0) { P.setX(i, P.getX(i) * 0.9); P.setZ(i, P.getZ(i) * 0.86); }
  return flat(g);
});
const tube = (key, pts, r, seg = 6) => Assets.getGeo(key, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 4, false));
/** A bent reinforcing bar from its root at the origin out along +X, 3 shapes (about 0.8 long). */
export const bent = (k) => tube(`wkBar${k % 3}`, [[[-0.1, 0, 0], [0.25, 0.02, 0.02], [0.5, 0.16, 0.06], [0.62, 0.42, 0.04]], [[-0.1, 0, 0], [0.3, -0.03, 0], [0.62, -0.18, -0.08], [0.78, -0.36, -0.1]], [[-0.1, 0, 0], [0.35, 0.05, 0.05], [0.7, 0.03, 0.2]]][k % 3], 0.012, 5);
/** The same bars for where nobody comes close: a bent three-sided strip, a fifth of the triangles. */
export const bentFar = (k) => Assets.getGeo(`wkBarFar${k % 3}`, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[[-0.1, 0, 0], [0.45, 0.12, 0.05], [0.62, 0.42, 0.04]], [[-0.1, 0, 0], [0.4, -0.06, -0.02], [0.78, -0.36, -0.1]], [[-0.1, 0, 0], [0.35, 0.05, 0.05], [0.7, 0.03, 0.2]]][k % 3].map((p) => new THREE.Vector3(...p))), 2, 0.014, 3, false));

// ------------------------------------------------------------------ heaps
/**
 * A heap of broken deck round (x, z): grit and dust spread low, slabs fallen against each other on top with their
 * bars sticking out, and lumps that get smaller the further they rolled. r: radius, h: height.
 */
export function heap(B, M, x, z, r, h, seed = 1, o = {}) {
  const P = ponteMats(), RINGS = 5, SEG = 16, H = (i, k) => hash(i, k, seed * 17 + 3);
  const g = new THREE.BufferGeometry(), pos = [], idx = [];
  for (let k = 0; k <= RINGS; k++) for (let j = 0; j < SEG; j++) {
    const t = k / RINGS, a = (j / SEG) * Math.PI * 2, R = r * t * (0.82 + H(j, 40) * 0.42);
    const y = k === RINGS ? -0.02 : h * 0.62 * (1 - t) ** 1.25 * (0.75 + H(j + k * 31, 41) * 0.5);
    pos.push(x + Math.cos(a) * R, y, z + Math.sin(a) * R * 0.85);
    if (k < RINGS) { const n = (j + 1) % SEG, p = k * SEG; idx.push(p + j, p + n, p + SEG + j, p + n, p + SEG + n, p + SEG + j); }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx); g.computeVertexNormals();
  B.vis(g, P.broken, 0, 0, 0, { tint: 0x958c80, cast: false });
  const slabs = h > 0.5 ? 4 : h > 0.28 ? 2 : 0;
  for (let i = 0; i < slabs; i++) {
    const a = (i / slabs) * Math.PI * 2 + H(i, 1) * 1.1, s = r * (0.42 + H(i, 2) * 0.16), d = r * 0.36;
    const at = [x + Math.cos(a) * d, h * (0.5 + H(i, 3) * 0.16), z + Math.sin(a) * d * 0.85], tip = 0.35 + H(i, 4) * 0.55;
    // (leaning down and outward: turned to face a, then tipped)
    const pose = { ry: -a, rz: -tip, rx: (H(i, 5) - 0.5) * 0.4, order: 'YXZ' };
    B.vis(slabPiece(i + seed), i % 2 ? P.conc : P.road, ...at, { ...pose, sx: s, sy: Math.min(1, s * 1.5), sz: s, tint: i % 2 ? 0xd6cfc2 : 0xffffff });
    [-0.5, 0, 0.45].forEach((dz, j) => {
      const c = Math.cos(a), q = Math.sin(a), out = s * 0.95;
      B.vis(bent(i + j), M.steel, at[0] + c * out * Math.cos(tip) - q * dz * s, at[1] - out * Math.sin(tip), at[2] + q * out * Math.cos(tip) + c * dz * s, { ry: -a + (H(j, i + 6) - 0.5) * 0.5, rz: -tip * 0.6, sx: 0.8, sy: 0.8, sz: 0.8, tint: RUST, ...no, order: 'YXZ' });
    });
  }
  const n = Math.round(10 + r * 14);
  for (let i = 0; i < n; i++) {
    const a = H(i, 10) * Math.PI * 2, d = Math.sqrt(H(i, 11)) * r * 1.25, s = (0.035 + (1 - Math.min(1, d / r / 1.25)) * 0.1 + H(i, 12) ** 4 * 0.14) * Math.min(1.1, 0.55 + r * 0.45);
    const top = d < r ? h * 0.55 * (1 - d / r) ** 1.25 : 0;
    B.vis(lump(i), i % 3 ? P.broken : P.conc, x + Math.cos(a) * d, top + s * 0.35, z + Math.sin(a) * d * 0.85, { sx: s * 1.25, sy: s, sz: s, rx: H(i, 13) * 3, ry: a * 3, rz: H(i, 14) * 3, tint: [0xd2cabd, 0xb3aa9d, 0x9a9186][i % 3], cast: s > 0.1 });
  }
  if (!o.col) return;   // (wide at the foot, narrower where the slabs stand up)
  B.collider(x, h * 0.25, z, r * 1.5, h * 0.5, r * 1.25, 0, { surface: 'concrete' });
  B.collider(x, h * 0.42, z, r * 0.95, h * 0.84, r * 0.8, 0, { surface: 'concrete' });
}

// ------------------------------------------------------------------ barriers
const PROFILE = [[-0.3, 0], [-0.3, 0.08], [-0.17, 0.34], [-0.1, 0.82], [0.1, 0.82], [0.17, 0.34], [0.3, 0.08], [0.3, 0]];
/** A concrete road barrier along X, `len` long, its +X end snapped off when `broken`. */
const barrierGeo = (len, broken) => Assets.getGeo(`wkBarrier${len}${broken ? 'b' : ''}`, () => {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(PROFILE.map(([a, b]) => new THREE.Vector2(a, b))), { depth: len, bevelEnabled: false });
  g.translate(0, 0, -len / 2); g.rotateY(Math.PI / 2);
  if (broken) {
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) if (P.getX(i) > 0) P.setX(i, P.getX(i) - hash(Math.round(P.getY(i) * 40), Math.round(P.getZ(i) * 40), 3) * 0.34);
  }
  return flat(g);
});
/** Two concrete road barriers: one standing, its neighbour snapped and thrown on its side (low cover). */
export function barriers(B, M, x, z, ry, seed = 1) {
  const P = ponteMats(), f = B.frame(x, z, ry), tint = 0xd8d1c4, s = hash(seed, 1, 9) > 0.5 ? 1 : -1;
  f.vis(barrierGeo(1.9, false), P.conc, -s * 0.75, 0, 0, { tint });
  [-0.6, 0.6].forEach((d) => f.vis(Assets.boxGeo(0.2, 0.06, 0.612), M.dark, -s * 0.75 + d, 0.03, 0, no));   // the forklift slots
  f.vis(Assets.boxGeo(0.34, 0.1, 0.24), P.trim, -s * 0.75, 0.83, 0, { tint: 0xc4502a });                        // its marker block
  f.col(-s * 0.75, 0.17, 0, 1.9, 0.34, 0.58, { surface: 'concrete' });
  f.col(-s * 0.75, 0.58, 0, 1.9, 0.48, 0.3, { surface: 'concrete' });
  // On its side: the foot's slope on the ground, the crown away from the road
  const t = B.frame(...f.pt(s * 1.05, 0.3), ry + s * 0.35);
  t.vis(barrierGeo(1.3, true), P.conc, 0, 0.26, -0.42, { rx: Math.PI / 2 - 0.03, tint: 0xc9c1b3 });
  [-0.12, 0.02, 0.15].forEach((d, i) => t.vis(bent(i), M.steel, 0.4, 0.26 + d, -0.1 + i * 0.1, { tint: RUST, ...no }));
  t.col(-0.08, 0.28, 0, 1.15, 0.56, 0.8, { surface: 'concrete' });
  for (let i = 0; i < 12; i++) {
    const k = 0.03 + hash(i, seed, 14) ** 2 * 0.1;
    t.vis(lump(i), i % 2 ? P.broken : P.conc, 0.6 + hash(i, seed, 15) * 0.8, k * 0.4, -0.6 + hash(i, seed, 16) * 1.2, { sx: k * 1.3, sy: k, sz: k, rx: i, ry: i * 2, tint: 0xc2b9ab, ...no });
  }
}

/**
 * A wall of sandbags `len` long, like the shared one (world/props.js) at a fraction of its cost: the shadow comes from
 * a plain core hidden in the bags, and with `back` (a wall behind it) the bags nobody can see are left out.
 */
export function sandWall(B, M, x, z, ry, len, rows = 6, back = 0) {
  const f = B.frame(x, z, ry), n = Math.max(2, Math.round(len / 0.54)), bag = Assets.sphGeo(1, 8, 4), tall = rows * 0.155;
  for (let r = 0; r < rows; r++) for (let i = 0; i < n - (r % 2); i++) [-1, 1].forEach((side, k) => {
    if (side === back && r < rows - 1) return;
    const h = hash(i * 2 + k, r, 17), tint = [0x6f6548, 0x625a40, 0x7a6f50][(i + r + k) % 3];
    f.vis(bag, M.fabric, -len / 2 + 0.27 + (r % 2) * 0.27 + i * 0.54, 0.1 + r * 0.155, side * 0.16, { sx: 0.3, sy: 0.105, sz: 0.18, ry: (h - 0.5) * 0.3, rz: (h - 0.5) * 0.12, tint, ...no });
  });
  f.vis(Assets.boxGeo(+(len - 0.3).toFixed(2), +(tall - 0.05).toFixed(3), 0.42), M.fabric, 0, tall / 2 - 0.025, 0, { tint: 0x6a6146 });
  f.col(0, tall / 2 + 0.03, 0, len, tall + 0.06, 0.68, { surface: 'fabric' });
}

// ------------------------------------------------------------------ blast holes
/** The ragged edge of hole i, as points round its middle. */
const outline = (i) => Array.from({ length: 16 }, (_, k) => {
  const a = (k / 16) * Math.PI * 2, r = HOLE_R * (0.72 + hash(k, i, 19) * 0.34);
  return [Math.cos(a) * r, Math.sin(a) * r];
});
/** A flat sheet w x d (along X and Z, facing up) with the blast holes cut out. */
export function cutHoles(w, d) {
  const shape = new THREE.Shape([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => new THREE.Vector2(a, b)));
  HOLES.forEach(([hx, hz], i) => { if (Math.abs(hz) < d / 2) shape.holes.push(new THREE.Path(outline(i).map(([a, b]) => new THREE.Vector2(hx + a, -hz - b)))); });
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}
/** A dark box open at the top, seen from inside: what you look down into through a hole. */
const well = () => Assets.getGeo('wkWell', () => {
  const g = new THREE.BoxGeometry(5.2, 2.2, 5.2).toNonIndexed(), P = g.attributes.position;
  for (let i = 0; i < P.count; i += 3) { const a = [P.getX(i), P.getY(i), P.getZ(i)]; P.setXYZ(i, P.getX(i + 1), P.getY(i + 1), P.getZ(i + 1)); P.setXYZ(i + 1, ...a); }
  g.setDrawRange(0, Infinity);
  return flat(g);
});
/**
 * Hole i: the deck's broken thickness, its mesh of bars torn and bent down, the girders in the dark underneath,
 * plates of road thrown up round the edge and grit everywhere.
 */
export function crater(B, M, i) {
  const P = ponteMats(), [x, z] = HOLES[i], rim = outline(i), n = rim.length, pos = [], H = (a, b) => hash(a, b, 50 + i);
  for (let k = 0; k < n; k++) {
    const [a, b] = rim[k], [c, d] = rim[(k + 1) % n], q = 1.0 + H(k, 1) * 0.12, r = 1.0 + H((k + 1) % n, 1) * 0.12, y = -0.34;
    pos.push(a, 0, b, a * q, y, b * q, c, 0, d, c, 0, d, a * q, y, b * q, c * r, y, d * r);
  }
  const wall = new THREE.BufferGeometry();
  wall.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wall.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  wall.computeVertexNormals();
  B.vis(wall, P.broken, x, 0, z, { tint: 0xa79d90, ao: false, ...no });
  B.vis(well(), M.dark, x, -1.5, z, { ...no, ao: false });
  [-0.55, 0.6].forEach((d) => {
    B.vis(Assets.boxGeo(5, 0.08, 0.34), P.steel, x, -0.62, z + d, { tint: 0x4c2018, ao: false, ...no });
    B.vis(Assets.boxGeo(5, 0.5, 0.05), P.steel, x, -0.88, z + d, { tint: 0x32150f, ao: false, ...no });
  });
  B.vis(Assets.boxGeo(0.22, 0.12, 5), P.steel, x + 0.25, -1.2, z, { tint: 0x2a120d, ao: false, ...no });
  // The bars in the slab: sheared off, what is left of them bent down into the hole
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2 + (H(k, 2) - 0.5) * 0.3, r = HOLE_R * 0.92, s = 0.6 + H(k, 3) * 0.5;
    B.vis(bentFar(k % 4 ? 1 : 2), M.steel, x + Math.cos(a) * r, -0.1 - (k % 2) * 0.09, z + Math.sin(a) * r, { ry: Math.PI - a + (H(k, 4) - 0.5) * 0.7, sx: s, sy: s, sz: s, tint: RUST, ao: false, ...no });
  }
  // Plates of road surface heaved up round the edge
  for (let k = 0; k < 11; k++) {
    const a = ((k + H(k, 5) * 0.6) / 11) * Math.PI * 2, s = 0.2 + H(k, 6) * 0.17, tip = 0.22 + H(k, 7) * 0.4, r = HOLE_R * 1.06 + s * 0.5;
    B.vis(slabPiece(k), k % 4 ? P.road : P.broken, x + Math.cos(a) * r, 0.02 + s * Math.sin(tip) * 0.6, z + Math.sin(a) * r, { ry: -a, rz: -tip, sx: s, sy: 0.22, sz: s * 1.15, order: 'YXZ', tint: k % 4 ? 0xffffff : 0xb8aea0 });
  }
  for (let k = 0; k < 26; k++) {
    const a = H(k, 8) * Math.PI * 2, d = HOLE_R * (1.1 + H(k, 9) ** 2 * 1.5), s = 0.02 + H(k, 10) ** 3 * 0.09;
    B.vis(lump(k), k % 2 ? P.broken : P.conc, x + Math.cos(a) * d, s * 0.4, z + Math.sin(a) * d, { sx: s * 1.3, sy: s, sz: s, rx: k, ry: k * 2, tint: k % 3 ? 0xa39a8c : 0x77706a, ...no });
  }
}

// ------------------------------------------------------------------ railings
/**
 * A bay of railing torn out between the posts at x0 and x1 (at depth z; `side`: which way is off the bridge): each
 * rail snapped in the middle and its two ends curled outward and down, some uprights still on them, and in some bays the
 * missing length lying on the walkway.
 */
export function tornRail(B, M, x0, x1, z, side, rails, seed) {
  const grey = { tint: 0x8d949a }, H = (a, b) => hash(a, b, seed + 70);
  [1, -1].forEach((dir) => {
    const from = dir > 0 ? x0 + 0.06 : x1 + 0.06, v = H(dir + 2, 1) > 0.5 ? 1 : 0;
    rails.forEach((y, k) => {
      const len = 0.75 + ((k + v) % 3) * 0.32, out = side * (0.35 + v * 0.3), drop = Math.min(y - 0.16, 0.2 + v * 0.22 + k * 0.1);
      B.vis(tube(`wkRail${dir}${side}${v}${k}`, [[0, 0, 0], [dir * len * 0.45, -0.02, out * 0.08], [dir * len * 0.85, -drop * 0.4, out * 0.5], [dir * len, -drop, out]], 0.045, 7), M.steel, from, y, z, grey);
    });
    // (uprights still hanging between the two upper rails, near the post)
    [0.3, 0.55].forEach((d, k) => B.vis(Assets.boxGeo(0.03, 0.42, 0.03), M.steel, from + dir * d, rails[2] - 0.22 - k * 0.04, z + side * 0.03 * (k + 1), { rz: -dir * 0.1 * (k + 1), rx: side * 0.1, ...grey, ...no }));
  });
  if (H(1, 2) < 0.5) return;
  const g = B.frame((x0 + x1) / 2, z + side * 1.5, (H(1, 3) - 0.5) * 0.9), y = 0.17;
  [-0.4, 0, 0.4].forEach((d, k) => g.vis(Assets.boxGeo(2.3 - k * 0.3, 0.07, 0.07), M.steel, k * 0.1, y, d, { rz: (k - 1) * 0.02, ...grey, ...no }));
  for (let k = 0; k < 5; k++) g.vis(Assets.boxGeo(0.03, 0.03, 0.8), M.steel, -0.85 + k * 0.42, y + 0.005, 0, { ry: (H(k, 4) - 0.5) * 0.3, ...grey, ...no });
}

// ------------------------------------------------------------------ burn marks
let scorchMat = null;
/** A burn mark on the road, its edge ragged and fading out (the shared one, B.props.scorch, shows its square's edges). */
export function scorch(B, x, z, size, rot = 0) {
  scorchMat = scorchMat || new THREE.MeshStandardMaterial({ map: scorchTex(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  B.vis(B.plane(1, 1), scorchMat, x, 0.014, z, { sx: size * 1.25, sz: size * 1.25, ry: rot, cast: false, keepUV: true });
}
function scorchTex() {
  return Assets.canvasTex(256, (ctx, w) => {
    const img = ctx.createImageData(w, w), { fbm } = Assets;
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const dx = (x / w - 0.5) * 2, dy = (y / w - 0.5) * 2, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx) / (Math.PI * 2) + 0.5;
      const n = fbm((x / w) * 6, (y / w) * 6, 6, 23, 5), ray = fbm(a * 22, r * 1.5, 22, 29, 3);   // (rays thrown outward)
      const edge = Math.max(0, 1 - r / (0.5 + ray * 0.5)), k = Math.min(1, edge * 1.9) ** 1.3 * (0.45 + n * 0.75), i = (y * w + x) * 4, g = 16 + n * 20;
      img.data[i] = g; img.data[i + 1] = g * 0.93; img.data[i + 2] = g * 0.87; img.data[i + 3] = Math.min(1, k) * 215;
    }
    ctx.putImageData(img, 0, 0);
  }, { clamp: true });
}
