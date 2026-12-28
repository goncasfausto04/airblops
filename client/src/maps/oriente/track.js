/**
 * The tracks: gravel over the station's viaduct, concrete sleepers in it and two steel rails, along the real lines
 * between the platforms. The rails stand 5 cm proud: low enough to walk over, so they have no collider.
 *
 * API: tracks(B), gravelMat() (loose gravel, for a wagon's load)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { STATION, TRAIN_Z } from './layout.js';

/** The middles of the tracks (z): the trains', the free lanes behind them, the works wagons' and the shut train's. */
const LINES = [TRAIN_Z, -TRAIN_Z, -11.1, 11.1, -23, 22.95];
const GAUGE = 1.668, HALF = 130;       // the Iberian gauge, between the rails; how far the tracks go on each way
const TILE = 2.4, BED = 3;             // a texture covers four sleepers along and the bed's width

let mats = null;
function trackMats() {
  if (mats) return mats;
  const S = 1024;
  /** Stones of several greys and browns, packed close; the dark round them is what gives them relief. */
  function* gravel(ctx, w, h, m, seed) {
    ctx.fillStyle = '#4a463f'; ctx.fillRect(0, 0, w, h);
    const n = Math.round((w * h) / (m * m) * 900);
    for (let i = 0; i < n; i++) {
      const x = Assets.hash(i, 1, seed) * w, y = Assets.hash(i, 2, seed) * h, r = (0.016 + Assets.hash(i, 3, seed) * 0.022) * m, turn = Assets.hash(i, 4, seed) * 3;
      const l = 45 + Assets.hash(i, 5, seed) * 24, hue = 28 + Assets.hash(i, 6, seed) * 16;
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        if (x + ox < -r * 2 || x + ox > w + r * 2 || y + oy < -r * 2 || y + oy > h + r * 2) continue;
        // each stone: its dark edge, its shaded sides, and a lighter top a little off its middle
        for (const [scale, off, light] of [[1.14, 0, 0.42], [1, 0, 0.8], [0.62, 0.2, 1.1]]) {
          ctx.fillStyle = `hsl(${hue} 9% ${l * light}%)`; ctx.beginPath();
          for (let k = 0; k < 6; k++) { const a = turn + (k * Math.PI) / 3, q = r * scale * (0.75 + Assets.hash(i, k, seed + 7) * 0.5); ctx.lineTo(x + ox + Math.cos(a) * q - off * r * 0.6, y + oy + Math.sin(a) * q - off * r); }
          ctx.fill();
        }
      }
      if (i % 400 === 399) yield;
    }
  }
  const ground = Assets.canvasTex(S, (ctx, w, h) => gravel(ctx, w, h, S / TILE, 41));
  const bed = Assets.canvasTex(S, function* (ctx, w, h) {
    const mx = w / TILE, my = h / BED;
    yield* gravel(ctx, w, h, S / TILE, 41);
    // rust and brake dust between the rails, then the sleepers with their fastenings
    const rust = ctx.createLinearGradient(0, 0, 0, h);
    [[0, 0], [0.2, 0.3], [0.5, 0.34], [0.8, 0.3], [1, 0]].forEach(([k, a]) => rust.addColorStop(k, `rgba(74,48,30,${a})`));
    ctx.fillStyle = rust; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const x = (0.3 + i * 0.6) * mx, l = 56 + Assets.hash(i, 9, 3) * 6;
      ctx.fillStyle = '#3a352e'; ctx.fillRect(x - 0.14 * mx, 0.19 * my, 0.28 * mx, (BED - 0.38) * my);
      ctx.fillStyle = `hsl(38 8% ${l}%)`; ctx.fillRect(x - 0.12 * mx, 0.21 * my, 0.24 * mx, (BED - 0.42) * my);
      ctx.fillStyle = 'rgba(92,62,40,0.3)'; ctx.fillRect(x - 0.12 * mx, 0.45 * my, 0.24 * mx, 0.42 * my); ctx.fillRect(x - 0.12 * mx, (BED - 0.87) * my, 0.24 * mx, 0.42 * my);
      ctx.fillStyle = '#2b2723';
      for (const s of [-1, 1]) for (const d of [-0.13, 0.13]) ctx.fillRect(x - 0.06 * mx, (BED / 2 + s * (GAUGE / 2 + 0.035) + d - 0.03) * my, 0.12 * mx, 0.06 * my);
    }
  });
  const mk = (map) => new THREE.MeshStandardMaterial({ vertexColors: true, map, ...Assets.relief(map, 2.6), roughness: 0.96, envMapIntensity: 0.4 });
  mats = { ground: mk(ground), bed: mk(bed), rail: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.75, envMapIntensity: 0.8 }) };
  mats.ground.userData.uv = TILE;
  return mats;
}

export const gravelMat = () => trackMats().ground;

export function tracks(B) {
  const { ground, bed, rail } = trackMats(), flat = { cast: false, ao: false };
  // (none under the middle platform: the escalators' hall is there)
  const side = STATION.wide / 2 - 0.05, lay = (x0, x1, z0, z1) => B.vis(B.plane(x1 - x0, z1 - z0), ground, (x0 + x1) / 2, 0, (z0 + z1) / 2, { ...flat, tint: 0xf2efe8 });
  lay(-HALF, HALF, -34, -side); lay(-HALF, HALF, side, 46); lay(-HALF, 1 - STATION.x, -side, side); lay(STATION.x - 1, HALF, -side, side);
  const strip = Assets.getGeo('oriente-bed', () => {
    const g = new THREE.PlaneGeometry(HALF * 2, BED), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * HALF * 2 / TILE);
    return g.rotateX(-Math.PI / 2);
  });
  for (const z of LINES) {
    B.vis(strip, bed, 0, 0.012, z, { ...flat, keepUV: true });
    for (const s of [-1, 1]) {
      const at = z + s * (GAUGE / 2 + 0.035);
      B.vis(Assets.boxGeo(HALF * 2, 0.022, 0.15), rail, 0, 0.018, at, { ...flat, tint: 0x5b4334 });      // its rusty foot
      B.vis(Assets.boxGeo(HALF * 2, 0.05, 0.05), rail, 0, 0.03, at, { ...flat, tint: 0x6b5240 });
      B.vis(Assets.boxGeo(HALF * 2, 0.006, 0.066), rail, 0, 0.055, at, { ...flat, tint: 0xc6cacd });      // the shiny head
    }
  }
}
