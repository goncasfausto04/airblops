/**
 * What the airport's buildings share: plain materials (the world's metal and concrete look blotchy on big clean
 * walls), upright picture planes, number plates from one sheet, and roof gear. Everything is scenery: no
 * colliders, no shadows unless the caller says so.
 *
 * API: buildingMats() -> { clad, cast, plain, smooth, glass, lamp, red }, upright(w, h) (a plane facing +Z, its picture once),
 *      plate(B, text, x, y, z, w, h, o) (a yellow number plate facing +Z; texts in PLATES only),
 *      roofGear(B, M, x0, x1, z0, z1, y, seed)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

const c = { cast: false };

let shared = null;
/** clad: ribbed metal cladding, cast: precast concrete panels, plain: concrete without joints, smooth: paint, glass: dark windows, lamp / red: lit lamps. Tinted per piece. */
export function buildingMats() {
  if (shared) return shared;
  const ribs = Assets.canvasTex(128, (ctx, w) => {
    ctx.fillStyle = '#dcdcda'; ctx.fillRect(0, 0, w, w);
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = 'rgba(0,0,0,0.20)'; ctx.fillRect(x, 0, 3, w);
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x + 3, 0, 2, w);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.fillRect(0, w - 3, w, 3);
  });
  // Precast panels, 3 m tiles: joints, a little rain streaking under the upper one
  const cast = Assets.canvasTex(256, (ctx, w) => {
    ctx.fillStyle = '#d8d6d0'; ctx.fillRect(0, 0, w, w);
    for (let i = 0; i < 700; i++) { const k = Assets.hash(i, 1, 33); ctx.fillStyle = `rgba(${k > 0.5 ? '255,255,255' : '60,56,48'},0.05)`; ctx.fillRect(Assets.hash(i, 2, 33) * w, Assets.hash(i, 3, 33) * w, 3 + k * 9, 2 + k * 5); }
    for (let i = 0; i < 16; i++) { ctx.fillStyle = 'rgba(70,64,54,0.05)'; ctx.fillRect(Assets.hash(i, 4, 33) * w, 0, 2 + Assets.hash(i, 5, 33) * 7, 40 + Assets.hash(i, 6, 33) * 120); }
    ctx.fillStyle = 'rgba(50,46,40,0.55)'; ctx.fillRect(0, 0, w, 2); ctx.fillRect(0, 0, 2, w);
    ctx.fillStyle = 'rgba(50,46,40,0.3)'; ctx.fillRect(0, w / 2, w, 2);
  });
  // Plain concrete, no joints: soft blotches, pores, faint streaks (the edge walls and the blocks on the apron)
  const plain = Assets.pixelTex(256, (u, v) => {
    const n = Assets.fbm(u * 4, v * 4, 4, 41, 4), streak = Assets.vnoise(u * 32, v * 2, 32, 7), fine = Assets.vnoise(u * 64, v * 64, 64, 5);
    const g = 200 + (n - 0.5) * 46 + (streak - 0.5) * 14 + (fine - 0.5) * 16 - (fine > 0.93 ? 40 : 0);
    return [g, g - 2, g - 8];
  });
  const mk = (o, uv, env = 0.5) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...o }); m.userData.uv = uv; m.envMapIntensity = env; return m; };
  shared = {
    clad: mk({ map: ribs, ...Assets.relief(ribs, 1.2), roughness: 0.6, metalness: 0.15 }, 3.2),
    cast: mk({ map: cast, ...Assets.relief(cast, 1.6), roughness: 0.9 }, 3),
    plain: mk({ map: plain, ...Assets.relief(plain, 2), roughness: 0.95 }, 2.6, 0.35),
    smooth: mk({ roughness: 0.5, metalness: 0.05 }, 2),
    glass: mk({ roughness: 0.12, metalness: 0.6 }, 2, 1),
    lamp: mk({ emissive: 0xfff2e2, emissiveIntensity: 0.9 }, 1),
    red: mk({ emissive: 0xff2a1a, emissiveIntensity: 1.6 }, 1)
  };
  shared.lamp.userData.lamp = true; shared.red.userData.glow = 0;   // (light-volume.js)
  return shared;
}

export const upright = (w, h) => Assets.getGeo(`up_${w.toFixed(3)}_${h.toFixed(3)}`, () => new THREE.PlaneGeometry(w, h));

/** Every plate's text: the stands' numbers, then the baggage doors'. */
export const PLATES = ['22', '23', '24', '25', '26', '27', '28', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9'];
let plates = null;
function plateMat(B) {
  if (plates) return plates;
  const S = 128;
  const tex = Assets.canvasTex(S * 4, (ctx) => {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 84px Arial, sans-serif';
    PLATES.forEach((t, i) => {
      const x = (i % 4) * S, y = Math.floor(i / 4) * S;
      ctx.fillStyle = i < 7 ? '#e0b400' : '#d9dcde'; ctx.fillRect(x, y, S, S);
      ctx.fillStyle = i < 7 ? '#111' : '#25303a'; ctx.fillText(t, x + S / 2, y + S / 2 + 4, S - 24);
    });
  }, { height: S * 4, clamp: true });
  plates = B.decalMat(tex);
  plates.transparent = false; plates.depthWrite = true;
  return plates;
}
export function plate(B, text, x, y, z, w, h, o = {}) {
  const i = PLATES.indexOf(text), col = i % 4, row = Math.floor(i / 4);
  if (i < 0) return;
  const geo = Assets.getGeo(`plate_${text}`, () => {
    const g = new THREE.PlaneGeometry(1, 1), uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + 0.02 + uv.getX(k) * 0.96) / 4, 1 - (row + 0.02 + (1 - uv.getY(k)) * 0.96) / 4);
    return g;
  });
  B.vis(geo, plateMat(B), x, y, z, { ...c, keepUV: true, sx: w, sy: h, ...o });
}

/** Air plant, ducts and stairheads scattered over a flat roof at y. */
export function roofGear(B, M, x0, x1, z0, z1, y, seed = 1) {
  const m = buildingMats(), n = Math.max(1, Math.round((x1 - x0) / 11));
  for (let i = 0; i < n; i++) {
    const r = (k) => Assets.hash(i, k, 90 + seed), x = x0 + (i + 0.3 + r(1) * 0.4) * (x1 - x0) / n, z = z0 + 3 + r(2) * Math.max(0, z1 - z0 - 6);
    if (r(3) < 0.2) {
      B.vis(Assets.boxGeo(3.4, 2.6, 4.2), m.smooth, x, y + 1.3, z, { ...c, tint: 0xc9c6bd, groundY: y });
      B.vis(Assets.boxGeo(1.0, 2.0, 0.05), m.smooth, x, y + 1.0, z + 2.12, { ...c, tint: 0x4d565e, groundY: y });
      continue;
    }
    const w = 1.8 + r(4) * 2.2, h = 1.1 + r(5) * 0.9, d = 1.6 + r(6);
    B.vis(Assets.boxGeo(w, h, d), m.clad, x, y + 0.2 + h / 2, z, { ...c, tint: 0xb4b9bd, groundY: y });
    B.vis(Assets.cylGeo(0.5, 0.5, 0.2, 10), m.smooth, x, y + h + 0.3, z, { ...c, tint: 0x3c4248 });
    if (r(7) > 0.5) B.vis(Assets.boxGeo(0.7, 0.5, 5), m.smooth, x, y + 0.45, z + (r(8) > 0.5 ? d / 2 + 2.5 : -d / 2 - 2.5), { ...c, tint: 0xa4a9ad, groundY: y });
  }
}
