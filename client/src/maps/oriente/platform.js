/**
 * The platforms: cream stone with panels of grey-green mosaic, a pale kerb that stands a little over the track, and a
 * concrete side below it. The same paving fits all three, since they are two tiles apart.
 *
 * API: platform(B, box, far, holes)   box: { x0, x1, y0, y1, z0, z1 }; far: scenery past the map, which nobody stands
 *      on; holes: [{ x0, x1, z0, z1 }], in a row along the platform and as wide as each other, that its paving leaves open
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

const WIDE = 8.5;          // a tile covers the platform from side to side, and as much of its length
const SHADE = 0xdcdad6;    // past the map the roof's shadow isn't drawn: a little darker instead
const LIP = 0.12, IN = 0.06;   // the kerb's height, and how far the side stands back under it

let paving = null;
function pavingMat() {
  if (paving) return paving;
  const S = 1024, m = S / WIDE, long = WIDE / 4;
  const map = Assets.canvasTex(S, function* (ctx, w, h) {
    // (the tile starts in the middle of a platform: draw it from its edge, half a tile on)
    const row = (y0, y1, draw) => { for (const off of [-S / 2, S / 2]) { ctx.save(); ctx.translate(0, off); draw(y0 * m, y1 * m); ctx.restore(); } };
    const rnd = (i, j, k) => Assets.hash(i, j, k);
    /** Slabs from y0 to y1, `n` to a tile's length. */
    const slabs = (y0, y1, n, tone, seed) => row(y0, y1, (a, b) => {
      for (let i = 0; i < n; i++) {
        const l = tone + (rnd(i, seed, 7) - 0.5) * 7;
        ctx.fillStyle = `hsl(40 10% ${l}%)`; ctx.fillRect((i * w) / n, a, w / n + 1, b - a);
        ctx.fillStyle = 'rgba(70,62,50,0.55)'; ctx.fillRect((i * w) / n, a, 1.6, b - a);
      }
      ctx.fillStyle = 'rgba(70,62,50,0.55)'; ctx.fillRect(0, a, w, 1.6);
    });
    /** Mosaic panels from y0 to y1, one in each quarter of the tile's length, small square stones. */
    const mosaic = (y0, y1, seed) => row(y0, y1, (a, b) => {
      const s = m * 0.105, gap = m * 0.42;
      for (let q = 0; q < 4; q++) {
        const x0 = q * long * m + gap, x1 = (q + 1) * long * m, nx = Math.round((x1 - x0) / s), nz = Math.round((b - a) / s);
        ctx.fillStyle = '#85837a'; ctx.fillRect(x0, a, x1 - x0, b - a);
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          ctx.fillStyle = `hsl(${62 + rnd(i, j, seed) * 40} 6% ${35 + rnd(j + q * 31, i, seed + 1) * 11}%)`;
          ctx.fillRect(x0 + (i * (x1 - x0)) / nx + 0.9, a + (j * (b - a)) / nz + 0.9, (x1 - x0) / nx - 1.8, (b - a) / nz - 1.8);
        }
      }
    });
    slabs(0, WIDE, 4, 53, 1); yield;
    slabs(0, 0.55, 7, 62, 2); slabs(0.55, 1.3, 10, 54, 3); slabs(7.2, 7.95, 10, 54, 4); slabs(7.95, WIDE, 7, 62, 5); yield;
    mosaic(1.3, 3.2, 11); yield;
    mosaic(3.65, 4.85, 12); yield;
    mosaic(5.3, 7.2, 13); yield;
    // wear: soft dark patches, wrapped round the tile's edges
    for (let i = 0; i < 26; i++) {
      const x = rnd(i, 1, 21) * w, y = rnd(i, 2, 21) * h, r = (0.3 + rnd(i, 3, 21) * 0.9) * m, dark = 0.05 + rnd(i, 4, 21) * 0.07;
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, `rgba(52,46,38,${dark})`); g.addColorStop(1, 'rgba(52,46,38,0)');
        ctx.fillStyle = g; ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  });
  paving = new THREE.MeshStandardMaterial({ vertexColors: true, map, ...Assets.relief(map, 1.4, { soft: true }), roughness: 0.82, envMapIntensity: 0.5 });
  paving.userData.uv = WIDE;
  return paving;
}

export function platform(B, b, far = false, holes = []) {
  const M = B.mats, long = b.x1 - b.x0, wide = b.z1 - b.z0, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, top = b.y1, side = top - LIP - b.y0;
  if (!far) B.collider(x, (b.y0 + top) / 2, z, long, top - b.y0, wide, 0, { map: false });
  const paved = (x0, x1, z0, z1) => B.vis(B.plane(x1 - x0, z1 - z0), pavingMat(), (x0 + x1) / 2, top, (z0 + z1) / 2, { ao: false, cast: false, tint: far ? SHADE : 0xffffff });
  if (!holes.length) paved(b.x0, b.x1, b.z0, b.z1);
  else {
    const { z0, z1 } = holes[0], row = [...holes].sort((p, q) => p.x0 - q.x0), lap = 0.01;      // (the strips lie a little over each other: no pinholes)
    paved(b.x0, b.x1, b.z0, z0 + lap); paved(b.x0, b.x1, z1 - lap, b.z1);
    row.forEach((h, i) => paved(i ? row[i - 1].x1 : b.x0, h.x0, z0, z1)); paved(row[row.length - 1].x1, b.x1, z0, z1);
  }
  const kerb = { tint: 0xc6c0b3, ao: false, cast: false }, wall = { tint: 0xa39c90, ao: !far, cast: !far };
  for (const s of [-1, 1]) {
    B.vis(sheet(long, LIP), M.concPlain, x, top - LIP / 2, z + (s * wide) / 2, { ...kerb, ry: s > 0 ? 0 : Math.PI });
    B.vis(sheet(long, side), M.concPlain, x, b.y0 + side / 2, z + s * (wide / 2 - IN), { ...wall, ry: s > 0 ? 0 : Math.PI });
  }
}
const sheet = (w, h) => Assets.getGeo(`oriente-sheet_${w}_${h}`, () => new THREE.PlaneGeometry(w, h));
