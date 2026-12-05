/**
 * Lisbon on its hills north of the airbase (backdrop): pastel houses with
 * terracotta roofs packed over the slopes, taller blocks in the low town, a
 * castle with crenellated walls on the highest hill, a white domed church, a
 * twin-towered cathedral and clumps of trees. Everything is far outside the
 * shadow camera, so nothing casts shadows; houses and roofs share two
 * materials (tinted per building), so the whole city is two draw calls.
 *
 * API: lisbon(B, M), townHouse(B, mats, x, z, ground, i, seed)   (also used across the river)
 *      townMaterials() -> { facade, roof }
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

/** The hills the city stands on (flattened ellipsoids). */
const HILLS = [
  { x: 0, z: -470, rx: 780, rz: 250, top: 24, y: -6 },        // the broad slope
  { x: -300, z: -500, rx: 210, rz: 150, top: 74, y: -10 },     // west hill (domed church)
  { x: 80, z: -560, rx: 230, rz: 170, top: 112, y: -10 },      // castle hill
  { x: 390, z: -490, rx: 200, rz: 150, top: 66, y: -10 },      // east hill
  { x: -90, z: -380, rx: 150, rz: 100, top: 40, y: -10 }       // cathedral hill
];
const PASTELS = [0xf1ede4, 0xe9cf7a, 0xe6aaa2, 0xd9a066, 0xaecbe0, 0xf3e2c0, 0xc9d8b4, 0xe0b9cf];
const ROOFS = [0xc0603a, 0xb3532f, 0xcc7448, 0xa8492c];
const c = { cast: false };

/** Ground height of the city's hills at (x, z), or -Infinity off them. */
function ground(x, z) {
  let best = -Infinity;
  HILLS.forEach((h) => {
    const q = 1 - ((x - h.x) / h.rx) ** 2 - ((z - h.z) / h.rz) ** 2;
    if (q > 0) best = Math.max(best, h.y + (h.top - h.y) * Math.sqrt(q));
  });
  return best;
}

let shared = null;
/** Facade (white walls, windows with frames and shutters; tinted per house) and roof tiles. */
export function townMaterials() {
  if (shared) return shared;
  const facadeTex = Assets.canvasTex(256, (ctx, w) => {
    ctx.fillStyle = '#f4f1ea'; ctx.fillRect(0, 0, w, w);
    for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) {
      const x = gx * 64 + 18, y = gy * 64 + 12, k = Assets.hash(gx, gy, 3);
      if (k > 0.55) { ctx.fillStyle = k > 0.8 ? '#3f6b4a' : '#8a5a34'; ctx.fillRect(x - 7, y, 6, 40); ctx.fillRect(x + 28, y, 6, 40); }
      ctx.fillStyle = '#fbfaf6'; ctx.fillRect(x - 2, y - 2, 32, 44);
      ctx.fillStyle = '#34465a'; ctx.fillRect(x, y, 28, 40);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(0, w - 6, w, 6);
  });
  const roofTex = Assets.canvasTex(128, (ctx, w) => {
    ctx.fillStyle = '#d9d0c6'; ctx.fillRect(0, 0, w, w);
    for (let y = 0; y < w; y += 16) {
      ctx.fillStyle = 'rgba(70,30,15,0.35)'; ctx.fillRect(0, y + 12, w, 4);
      for (let x = (y / 16) % 2 ? 0 : 8; x < w; x += 16) { ctx.fillStyle = 'rgba(70,30,15,0.18)'; ctx.fillRect(x, y, 2, 14); }
    }
  });
  const facade = new THREE.MeshStandardMaterial({ map: facadeTex, vertexColors: true, roughness: 0.85 });
  facade.userData.uv = 12; facade.envMapIntensity = 0.5;
  const roof = new THREE.MeshStandardMaterial({ map: roofTex, vertexColors: true, roughness: 0.8 });
  roof.userData.uv = 4; roof.envMapIntensity = 0.4;
  shared = { facade, roof };
  return shared;
}

const roofGeo = () => Assets.getGeo('hipRoof', () => { const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1); g.rotateY(Math.PI / 4); g.translate(0, 0.5, 0); return g; });

/** One house or block standing on `groundY`: pastel walls, terracotta hip roof. */
export function townHouse(B, mats, x, z, groundY, i, seed, tall = false) {
  const h = (n) => Assets.hash(i, n, seed);
  const w = 9 + h(1) * 9, d = 8 + h(2) * 8, storeys = tall ? 4 + Math.floor(h(3) * 5) : 2 + Math.floor(h(3) * 3);
  const ht = storeys * 3.1, ry = (h(4) - 0.5) * 0.5, base = groundY - 3;
  B.vis(Assets.boxGeo(w, ht + 3, d), mats.facade, x, base + (ht + 3) / 2, z, { ry, tint: PASTELS[Math.floor(h(5) * PASTELS.length)], ...c });
  B.vis(roofGeo(), mats.roof, x, base + ht + 3, z, { ry, sx: w + 0.6, sy: Math.min(w, d) * 0.28, sz: d + 0.6, tint: ROOFS[Math.floor(h(6) * ROOFS.length)], ...c });
}

export function lisbon(B, M) {
  const mats = townMaterials();
  // Hills (dry grass), then the houses over them
  HILLS.forEach((hl) => B.vis(Assets.sphGeo(1, 32, 12), M.grass, hl.x, hl.y, hl.z, { sx: hl.rx, sy: hl.top - hl.y, sz: hl.rz, tint: 0x8f9a64, cast: false, uv: 14 }));
  let i = 0;
  for (let gz = -250; gz > -720; gz -= 21) {
    for (let gx = -720; gx < 720; gx += 23) {
      i++;
      const x = gx + (Assets.hash(i, 7, 41) - 0.5) * 12, z = gz + (Assets.hash(i, 8, 41) - 0.5) * 10;
      const y = ground(x, z);
      if (y < 2 || Assets.hash(i, 9, 41) < 0.3) continue;
      if (Math.hypot((x - 80) / 70, (z + 560) / 55) < 1) continue;   // the castle's grounds
      townHouse(B, mats, x, z, y, i, 41, z > -340 && Math.abs(x) < 450);
    }
  }
  castle(B, M, 80, -560);
  domedChurch(B, M, -300, -500);
  cathedral(B, M, -90, -380);
  // Clumps of trees on the slopes
  for (let k = 0; k < 140; k++) {
    const x = (Assets.hash(k, 1, 77) - 0.5) * 1300, z = -260 - Assets.hash(k, 2, 77) * 420, y = ground(x, z);
    if (y < 2) continue;
    const r = 4 + Assets.hash(k, 3, 77) * 4;
    B.vis(Assets.sphGeo(1, 10, 6), M.grass, x, y + r * 0.6, z, { sx: r * 1.3, sy: r, sz: r * 1.3, tint: 0x46673a, cast: false, uv: 8 });
  }
}

/** Medieval castle on the top of a hill: curtain wall with battlements and square towers. */
function castle(B, M, cx, cz) {
  const y0 = ground(cx, cz) - 4, stone = { tint: 0xc2b498, ...c }, W = 72, D = 48, wallH = 16, t = 3;
  const merlons = (x0, z0, x1, z1, top) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / 2.6), ry = Math.atan2(x1 - x0, z1 - z0);
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n;
      B.vis(Assets.boxGeo(t, 1.4, 1.3), M.concPlain, x0 + (x1 - x0) * f, top + 0.7, z0 + (z1 - z0) * f, { ry, ...stone });
    }
  };
  const corners = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]];
  corners.forEach(([ax, az], k) => {
    const [bx, bz] = corners[(k + 1) % 4];
    const len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
    B.vis(Assets.boxGeo(t, wallH, len), M.concPlain, cx + (ax + bx) / 2, y0 + wallH / 2, cz + (az + bz) / 2, { ry, ...stone });
    merlons(cx + ax, cz + az, cx + bx, cz + bz, y0 + wallH);
  });
  [...corners, [0, -D / 2], [0, D / 2], [-W / 2, 0], [W / 2, 0]].forEach(([tx, tz], k) => {
    const s = k < 4 ? 9 : 7, th = wallH + 7 + (k % 3) * 2;
    B.vis(Assets.boxGeo(s, th, s), M.concPlain, cx + tx, y0 + th / 2, cz + tz, stone);
    merlons(cx + tx - s / 2, cz + tz - s / 2, cx + tx + s / 2, cz + tz - s / 2, y0 + th);
    merlons(cx + tx - s / 2, cz + tz + s / 2, cx + tx + s / 2, cz + tz + s / 2, y0 + th);
  });
  // Keep inside the walls, with a flag pole
  B.vis(Assets.boxGeo(16, 26, 14), M.concPlain, cx - 8, y0 + 13, cz + 4, stone);
  merlons(cx - 16, cz - 3, cx, cz - 3, y0 + 26); merlons(cx - 16, cz + 11, cx, cz + 11, y0 + 26);
  B.vis(Assets.cylGeo(0.3, 0.3, 10, 6), M.steel, cx - 8, y0 + 31, cz + 4, { tint: 0x55595d, ...c });
  B.vis(Assets.boxGeo(0.2, 3, 5), M.paint, cx - 8, y0 + 34.2, cz + 6.6, { tint: 0x1f7a3a, ...c });
}

/** White church with a drum, a dome and a lantern. */
function domedChurch(B, M, x, z) {
  const y0 = ground(x, z) - 3, white = { tint: 0xf3efe6, ...c };
  B.vis(Assets.boxGeo(34, 22, 34), M.concPlain, x, y0 + 11, z, white);
  B.vis(Assets.cylGeo(11, 11, 10, 20), M.concPlain, x, y0 + 27, z, white);
  B.vis(Assets.sphGeo(11, 20, 10), M.concPlain, x, y0 + 32, z, { sy: 0.95, ...white });
  B.vis(Assets.cylGeo(2.2, 2.2, 6, 10), M.concPlain, x, y0 + 45, z, white);
  B.vis(Assets.sphGeo(2.4, 10, 6), M.concPlain, x, y0 + 48, z, white);
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => B.vis(Assets.boxGeo(6, 28, 6), M.concPlain, x + a * 15, y0 + 14, z + b * 15, white));
}

/** Romanesque cathedral: a nave and two crenellated towers on its front. */
function cathedral(B, M, x, z) {
  const y0 = ground(x, z) - 3, stone = { tint: 0xd2c7ae, ...c };
  B.vis(Assets.boxGeo(18, 18, 44), M.concPlain, x, y0 + 9, z - 6, stone);
  B.vis(Assets.boxGeo(19, 3, 45), M.concPlain, x, y0 + 19.5, z - 6, { tint: 0xa8492c, ...c });
  [-1, 1].forEach((s) => {
    B.vis(Assets.boxGeo(9, 34, 9), M.concPlain, x + s * 8, y0 + 17, z + 18, stone);
    for (let k = 0; k < 3; k++) B.vis(Assets.boxGeo(2, 1.6, 9), M.concPlain, x + s * 8 - 3.5 + k * 3.5, y0 + 34.8, z + 18, stone);
  });
  B.vis(Assets.cylGeo(3.2, 3.2, 0.6, 16), M.dark, x, y0 + 24, z + 22.6, { rx: Math.PI / 2, ...c });   // rose window
}
