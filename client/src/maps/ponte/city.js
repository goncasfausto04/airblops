/**
 * Lisbon, Almada and the other towns around the river (backdrop), grown from
 * the baked land use (geo.js): every urban terrain cell gets buildings at its
 * real density (OpenStreetMap building counts) and height (tagged storeys);
 * industrial cells get sheds; woods and parks get trees. Old quarters are
 * pastel houses with terracotta hip roofs (most of Lisbon); places with tall
 * buildings, and most of Almada, get flat-roofed modern blocks. Buildings grow a little with
 * distance so the far city still reads. Landmarks keep their sites clear
 * (landmarks.js keepOut). Everything is far outside the shadow camera, so
 * nothing casts shadows; all buildings share four materials.
 *
 * API: city(B, M), townMaterials() -> { facade, modern, roof, flat }, houseRoof(), storeyHeight(n), wallsMeet(a, b)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { CLS, DROP, GEO, grid, cellAt, groundAt, lisbonSide } from './geo.js';
import { keepOut } from './landmarks.js';

const PASTELS = [0xf1ede4, 0xe9cf7a, 0xe6aaa2, 0xe0a866, 0xaecbe0, 0xf3e2c0, 0xd2dcb8, 0xe0b9cf, 0xf4f1ea, 0xe7c35c];
const MODERN = [0xf2efe8, 0xe6e1d6, 0xd9d4ca, 0xeadbc8, 0xe8cfc0, 0xcfd6da];
const ROOFS = [0xc0603a, 0xb3532f, 0xcc7448, 0xa8492c];
const SHEDS = [0xa7a49c, 0x8e9aa6, 0xb9ad94, 0x9c9c98, 0x7d8d9a];
const c = { cast: false };

let shared = null;
/** Facades (old: windows with shutters; modern: ribbon windows), roof tiles, flat roofs. Tinted per building. */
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
  const modernTex = Assets.canvasTex(256, (ctx, w) => {
    ctx.fillStyle = '#f6f4ef'; ctx.fillRect(0, 0, w, w);
    for (let gy = 0; gy < 4; gy++) {
      ctx.fillStyle = '#3a4656'; ctx.fillRect(0, gy * 64 + 18, w, 26);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let x = 0; x < w; x += 32) ctx.fillRect(x, gy * 64 + 18, 3, 26);
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, gy * 64 + 44, w, 4);
    }
  });
  const roofTex = Assets.canvasTex(128, (ctx, w) => {
    ctx.fillStyle = '#d9d0c6'; ctx.fillRect(0, 0, w, w);
    for (let y = 0; y < w; y += 16) {
      ctx.fillStyle = 'rgba(70,30,15,0.35)'; ctx.fillRect(0, y + 12, w, 4);
      for (let x = (y / 16) % 2 ? 0 : 8; x < w; x += 16) { ctx.fillStyle = 'rgba(70,30,15,0.18)'; ctx.fillRect(x, y, 2, 14); }
    }
  });
  const mk = (map, uv, env) => { const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.85 }); m.userData.uv = uv; m.envMapIntensity = env; return m; };
  shared = { facade: mk(facadeTex, 9, 0.5), modern: mk(modernTex, 9, 0.5), roof: mk(roofTex, 4, 0.4), flat: mk(null, 4, 0.3) };
  return shared;
}

/** Four-sided hip roof of unit size (scale to the building), base at y = 0. */
export const houseRoof = () => Assets.getGeo('hipRoof', () => { const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true); g.rotateY(Math.PI / 4); g.translate(0, 0.5, 0); return g; });

/** Storeys to game height (exaggerated a little, like the footprints, so the city reads from the map). */
export const storeyHeight = (n) => 2 + n * 2.1;

/**
 * Whether two buildings run into each other with walls that face the same way almost in one plane. Squeezed together,
 * many do, and that far away the depth buffer can't tell two walls half a metre apart. A building: { x, z, w, d, turn }.
 */
export function wallsMeet(a, b) {
  const quarter = Math.round((b.turn - a.turn) / (Math.PI / 2)), skew = Math.abs(b.turn - a.turn - quarter * Math.PI / 2);
  if (skew > 0.22) return false;   // (walls that cross at more of an angle than this do it along a thin line)
  // b's middle and half sizes along a's two axes, and three steps of the depth buffer at that distance
  const cos = Math.cos(a.turn), sin = Math.sin(a.turn), dx = b.x - a.x, dz = b.z - a.z, near = Math.max(0.8, Math.hypot(b.x, b.z) ** 2 / 5.5e5);
  const at = [dx * cos - dz * sin, dx * sin + dz * cos], half = quarter % 2 ? [b.d / 2, b.w / 2] : [b.w / 2, b.d / 2], A = [a.w / 2, a.d / 2];
  return [0, 1].some((m) => Math.abs(at[1 - m]) < A[1 - m] + half[1 - m] && [-1, 1].some((side) => Math.abs(side * at[m] + half[m] - A[m]) < near + skew * half[1 - m]));
}

export function* city(B, M) {
  const mats = townMaterials(), built = new Map(), square = (v) => Math.round(v / 40);
  // Keeps a building and returns true, or false when a wall of it would meet a neighbour's in one plane
  const fits = (b) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if ((built.get(`${square(b.x) + i},${square(b.z) + j}`) || []).some((a) => wallsMeet(a, b))) return false;
    const k = `${square(b.x)},${square(b.z)}`;
    if (built.has(k)) built.get(k).push(b); else built.set(k, [b]);
    return true;
  };
  const { coords, n, c: cls, l } = grid();
  const isTown = (v) => v === CLS.urban || v === CLS.industrial;
  for (let iz = 0; iz < n - 1; iz++) for (let ix = 0; ix < n - 1; ix++) {
    if (!ix) yield;
    const ks = [iz * n + ix, iz * n + ix + 1, (iz + 1) * n + ix, (iz + 1) * n + ix + 1];
    const kinds = ks.map((k) => cls[k] >> 5);
    const x0 = coords[ix], x1 = coords[ix + 1], z0 = coords[iz], z1 = coords[iz + 1];
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, dist = Math.hypot(mx, mz);
    if (dist < GEO.proj.D0) continue;                          // the river around the bridge stays clear
    const seed = ix * 977 + iz * 131;
    const h = (a, b = 0) => Assets.hash(seed + a, b, 61);
    const town = kinds.filter(isTown).length;
    if (town >= 2) {
      const tk = ks.filter((k, i) => isTown(kinds[i]));
      const dens = tk.reduce((s, k) => s + (cls[k] & 31), 0) / tk.length;
      const lvs = tk.map((k) => l[k]).filter((v) => v > 0);
      const levels = lvs.length ? lvs.reduce((s, v) => s + v, 0) / lvs.length : 0;
      const industrial = kinds.filter((v) => v === CLS.industrial).length > kinds.filter((v) => v === CLS.urban).length;
      const size = 6 + dist * 0.006;
      const pitch = size * (industrial ? 2.3 : 1.45);
      const fill = (industrial ? 0.5 : Math.min(0.92, 0.32 + dens / 28)) * town / 4;
      const ry = Math.atan2(mx, mz) + (h(1) - 0.5) * 0.4;      // facades turned toward the river (and the map)
      const nx = Math.max(1, Math.round((x1 - x0) / pitch)), nz = Math.max(1, Math.round((z1 - z0) / pitch));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const r = (a) => Assets.hash(seed * 7 + i * 13 + j, a, 67);
        if (r(1) > fill) continue;
        const x = x0 + (i + 0.5 + (r(2) - 0.5) * 0.45) * (x1 - x0) / nx, z = z0 + (j + 0.5 + (r(3) - 0.5) * 0.45) * (z1 - z0) / nz;
        if (keepOut(x, z) || !isTown(cellAt(x, z).cls)) continue;
        const g = groundAt(x, z);
        if (g < 0.5 - DROP) continue;
        if (industrial) shed(B, mats, x, z, g, size, ry, r, fits);
        else building(B, mats, x, z, g, size, ry + (r(4) - 0.5) * 0.15, levels, !lisbonSide(x, z), r, fits);
      }
    }
    // Woods and parks: clumps of trees
    const green = kinds.filter((v) => v === CLS.forest).length * 2 + kinds.filter((v) => v === CLS.park).length;
    if (green >= 3) {
      const tr = 3.2 + dist * 0.004, area = (x1 - x0) * (z1 - z0);
      const count = Math.min(14, Math.round(area / (tr * tr * (green >= 6 ? 5 : 14))));
      for (let t = 0; t < count; t++) {
        const x = x0 + h(10 + t, 1) * (x1 - x0), z = z0 + h(10 + t, 2) * (z1 - z0);
        const kind = cellAt(x, z).cls;
        if ((kind !== CLS.forest && kind !== CLS.park) || keepOut(x, z)) continue;
        const g = groundAt(x, z), s = tr * (0.7 + h(10 + t, 3) * 0.6);
        if (g < 0.5 - DROP) continue;
        B.vis(Assets.sphGeo(1, 6, 4), M.grass, x, g + s * 0.55, z, { sx: s * 1.25, sy: s, sz: s * 1.25, ry: h(10 + t, 4) * 6, tint: kind === CLS.forest ? 0x3d6334 : 0x4f7a3e, ...c });
      }
    }
  }
}

/** A house or apartment block: old (pastel, hip roof) or modern (flat roof, ribbon windows). */
function building(B, mats, x, z, g, size, ry, levels, almada, r, fits) {
  const storeys = levels > 0 ? Math.max(2, Math.round(levels * (0.75 + r(5) * 0.5))) : (almada ? 5 + Math.floor(r(5) * 6) : 3 + Math.floor(r(5) * 3));
  const modern = storeys >= 8 || (almada && r(6) < 0.75);
  const H = storeyHeight(storeys), base = g - 2.5;
  const f = B.frame(x, z, ry), w = size * (modern ? 0.9 + r(7) * 0.6 : 0.75 + r(7) * 0.5), d = size * (modern ? 0.6 + r(8) * 0.3 : 0.7 + r(8) * 0.4);
  if (!fits({ x, z, w, d, turn: ry })) return;
  if (modern) {
    f.vis(Assets.boxGeo(w, H + 2.5, d), mats.modern, 0, base + (H + 2.5) / 2, 0, { tint: MODERN[Math.floor(r(9) * MODERN.length)], groundY: g, ...c });
    f.vis(Assets.boxGeo(w + 0.4, 0.5, d + 0.4), mats.flat, 0, g + H + 0.25, 0, { tint: 0x8d8a84, ...c });
  } else {
    f.vis(Assets.boxGeo(w, H + 2.5, d), mats.facade, 0, base + (H + 2.5) / 2, 0, { tint: PASTELS[Math.floor(r(9) * PASTELS.length)], groundY: g, ...c });
    f.vis(houseRoof(), mats.roof, 0, g + H, 0, { sx: w + 0.5, sy: Math.min(w, d) * 0.3, sz: d + 0.5, tint: ROOFS[Math.floor(r(10) * ROOFS.length)], ...c });
  }
}

/** Warehouse or workshop: long, low, flat-roofed. */
function shed(B, mats, x, z, g, size, ry, r, fits) {
  const w = size * (1.5 + r(7) * 0.8), d = size * (0.9 + r(8) * 0.5), H = 4 + r(9) * 3;
  if (!fits({ x, z, w, d, turn: ry })) return;
  const f = B.frame(x, z, ry);
  f.vis(Assets.boxGeo(w, H + 2.5, d), mats.flat, 0, g - 2.5 + (H + 2.5) / 2, 0, { tint: SHEDS[Math.floor(r(10) * SHEDS.length)], groundY: g, ...c });
  f.vis(Assets.boxGeo(w + 0.3, 0.4, d + 0.3), mats.flat, 0, g + H + 0.2, 0, { tint: 0x77746f, ...c });
}
