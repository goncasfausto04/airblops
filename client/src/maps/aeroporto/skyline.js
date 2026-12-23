/**
 * What you see over the runway from gate 21, after photographs of the real view: a belt of dark pines along the
 * airport's edge, the cargo sheds in it, and above them Alta de Lisboa's blocks in cream and terracotta, where
 * they really stand (skyline-data.js, scripts/bake-skyline.js). To the south the Alvalade stadium with its four
 * masts; on the horizon the Monsanto hill with its aerial. And a plain row of roofs behind the terminal, which
 * only the results screen's high camera sees.
 *
 * Scenery only: nothing moves, casts a shadow or has a collider.
 *
 * API: skyline(B, M, groundAt) (groundAt(x, z): the land's height, from city.js)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { townMaterials, wallsMeet } from '../ponte/city.js';
import { buildingMats } from './building-parts.js';
import { BLOCKS } from './skyline-data.js';

const c = { cast: false };
/** Metres a storey: taller than life, as the map's distances are squeezed and its aircraft aren't (scripts/bake-skyline.js uses it too). */
const STOREY = 5.6;
const WALLS = [0xf3e6c8, 0xeecf95, 0xf6f0e2, 0xdb9c74, 0xe8bf86, 0xf3e8d2, 0xcf8264, 0xecdcc0];

export function skyline(B, M, groundAt) {
  blocks(B, groundAt);
  pines(B, M, groundAt);
  sheds(B, groundAt);
  stadium(B, groundAt);
  hills(B);
  behind(B, M);
}

/** A block of flats: its walls down into the land, a flat roof, the lift housing on it. */
function flats(B, x, z, w, d, ry, g, storeys, { tint, modern }, r) {
  const m = townMaterials(), f = B.frame(x, z, ry), H = storeys * STOREY;
  f.vis(Assets.boxGeo(w, H + 4, d), modern ? m.modern : m.facade, 0, g + H / 2 - 2, 0, { ...c, tint, groundY: g, uv: STOREY * 4 });
  f.vis(Assets.boxGeo(w + 0.5, 0.6, d + 0.5), m.flat, 0, g + H + 0.3, 0, { ...c, tint: 0xa9a196 });
  f.vis(Assets.boxGeo(Math.min(5, w * 0.3), 2.4, Math.min(4, d * 0.5)), m.flat, (r - 0.5) * w * 0.5, g + H + 1.8, 0, { ...c, tint });
}

/** The real blocks. Those whose walls meet almost in one plane share one paint, so nothing shows where they swap places. */
function blocks(B, groundAt) {
  const all = [];
  for (let i = 0; i < BLOCKS.length; i += 6) {
    const [x, z, w, d, turn, storeys] = BLOCKS.slice(i, i + 6), r = (k) => Assets.hash(x, z, 120 + k), b = { x, z, w, d, turn: turn / 100 };
    b.look = { tint: WALLS[Math.floor(r(1) * WALLS.length)], modern: storeys > 9 || r(2) > 0.8 };
    all.forEach((a) => { if (a.look !== b.look && wallsMeet(a, b)) { const old = b.look; [...all, b].forEach((o) => { if (o.look === old) o.look = a.look; }); } });
    all.push(Object.assign(b, { storeys, r: r(2) }));
  }
  all.forEach((b) => flats(B, b.x, b.z, b.w, b.d, b.turn, groundAt(b.x, b.z), b.storeys, b.look, b.r));
}

// ---------------------------------------------------------------------------
// The pines
// ---------------------------------------------------------------------------
/** Thick woods and gaps along the fence, then loose trees up the slope behind. */
function pines(B, M, groundAt) {
  const crown = Assets.sphGeo(1, 7, 4);
  const tree = (x, z, h, r) => {
    const g = groundAt(x, z), tint = [0x2f4a27, 0x3a552c, 0x44602f, 0x35502e][Math.floor(r * 4)];
    B.vis(Assets.cylGeo(0.22, 0.3, 1, 4, true), M.grass, x, g + h * 0.3, z, { ...c, sy: h * 0.6, tint: 0x5a4632 });
    B.vis(crown, M.grass, x, g + h * 0.72, z, { ...c, sx: h * 0.5, sy: h * 0.3, sz: h * 0.5, ry: r * 6, tint });
    B.vis(crown, M.grass, x + h * 0.28 * (r - 0.5), g + h * 0.5, z + 1, { ...c, sx: h * 0.36, sy: h * 0.26, sz: h * 0.36, ry: r * 9, tint });
  };
  for (let x = -560, i = 0; x < 760; x += 7, i++) {
    const r = (k) => Assets.hash(i, k, 131), thick = Assets.fbm(x / 190 + 9, 0.5, 3, 17, 64);
    if (r(0) < thick * 1.5) tree(x + r(1) * 6, 437 + r(2) * 22, 7 + r(3) * 5 + thick * 4, r(4));
    if (r(5) < 0.3) tree(x + r(6) * 6, 470 + r(7) * 60, 7 + r(8) * 4, r(9));
  }
}

// ---------------------------------------------------------------------------
// Sheds, stadium, hills
// ---------------------------------------------------------------------------
/** The cargo terminals and the workshops past the runway: [x, z, width, depth, height, walls, band]. */
const SHEDS = [
  [266, 446, 74, 24, 11, 0xd9dbd8, 0x2f5f95], [361, 444, 62, 24, 10, 0xc9ccca, 0x9c3a30], [184, 450, 30, 18, 8, 0xb9b29d, 0x7c7a70],
  [98, 447, 38, 18, 8, 0xcfd2cf, 0x5f6d78], [24, 444, 30, 16, 7, 0xbcae8f, 0x7c7a70], [-115, 446, 34, 16, 8, 0xd3d0c6, 0x3f6f96],
  [-198, 442, 26, 14, 7, 0xc6bda8, 0x6b6f72], [-292, 474, 60, 26, 10, 0xc3c8ca, 0x4d6a86]
];
function sheds(B, groundAt) {
  const m = buildingMats();
  SHEDS.forEach(([x, z, w, d, h, tint, band]) => {
    const g = groundAt(x, z);
    B.vis(Assets.boxGeo(w, h + 3, d), m.clad, x, g + h / 2 - 1.5, z, { ...c, tint, uv: 5, groundY: g });
    B.vis(Assets.boxGeo(w + 0.4, 1.6, d + 0.4), m.smooth, x, g + h - 0.6, z, { ...c, tint: band });
    for (let k = -w / 2 + 6; k < w / 2 - 4; k += 9) B.vis(Assets.boxGeo(4.4, 4.6, 0.2), m.smooth, x + k, g + 2.3, z - d / 2 - 0.1, { ...c, tint: 0x565e64 });
  });
}

/** Alvalade: a round bowl with a pale roof, hung from four tall masts. */
function stadium(B, groundAt) {
  const m = buildingMats(), x = 801, z = 723, g = groundAt(x, z), f = B.frame(x, z, 0.5), H = 24;
  f.vis(Assets.cylGeo(37, 34, H + 8, 20, true), m.clad, 0, g + H / 2 - 4, 0, { ...c, uv: 8, tint: 0x55785f });
  f.vis(Assets.cylGeo(33, 39, 4, 20), m.smooth, 0, g + H + 2, 0, { ...c, tint: 0xd5d8d6 });
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => {
    f.vis(Assets.cylGeo(0.5, 1.1, 46, 6), m.smooth, a * 31, g + 23, b * 31, { ...c, tint: 0xd8b64a });
    f.vis(Assets.boxGeo(0.4, 0.4, 24), m.smooth, a * 23, g + 35, b * 23, { ...c, ry: Math.atan2(a, b), rx: 0.85, tint: 0xcfd2d2 });
  });
}

/** The skyline of the hills behind the city, one strip: Monsanto's long back to the south-west, with its aerial. */
function hills(B) {
  const R = 1330, n = 72, pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n, a = -0.75 + k * 2.4;                  // the direction, from +Z (across the runway) toward +X (south)
    const hump = Math.exp(-(((a - 1.16) / 0.26) ** 2)), low = 0.5 + 0.5 * Math.sin(a * 5.2 + 1) * Math.sin(a * 2.3);
    const top = 8 + low * 12 + hump * 46 + Assets.fbm(k * 12, 3, 3, 23, 64) * 8;
    pos.push(Math.sin(a) * R, -60, Math.cos(a) * R, Math.sin(a) * R, top, Math.cos(a) * R);
    if (i) { const v = i * 2; idx.push(v - 2, v - 1, v, v, v - 1, v + 1); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x35453a, roughness: 1, side: THREE.DoubleSide }));
  mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  B.mesh(mesh);
  const x = Math.sin(1.16) * (R - 4), z = Math.cos(1.16) * (R - 4);
  B.vis(Assets.cylGeo(0.7, 1.6, 44, 5), buildingMats().smooth, x, 84, z, { ...c, tint: 0xb9bdbf });
}

/** Behind the terminal: plain ground and a few roofs, all that the results screen's camera sees over it. */
function behind(B, M) {
  B.vis(B.plane(1900, 1300), M.grass, -620, -0.4, -770, { ...c, tint: 0x7b7a66, uv: 60 });
  for (let i = 0; i < 46; i++) {
    const r = (k) => Assets.hash(i, k, 141), d = 190 + r(1) * 520;
    flats(B, -700 + i * 22 + r(2) * 14, -d, 18 + r(3) * 22, 11, (r(4) - 0.5) * 0.7, -0.4, 3 + Math.floor(r(5) * 5), { tint: WALLS[Math.floor(r(6) * WALLS.length)], modern: r(7) > 0.8 }, r(7));
  }
}
