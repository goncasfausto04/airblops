/**
 * Centre piece: an A320 fuselage section on its transport cradle, walkable cabin, end stairs.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { FUSE, FUSE_STAIRS } from './layout.js';

/** A320 fuselage barrel section on a transport cradle, axis along Z, open ends with stairs. */
export function fuselage(B, M) {
  const { R, cy, floor, halfLen, door } = FUSE;
  const A = B.aircraft;
  // Side doors: cut-outs around +X (t ≈ PI/2) and -X (t ≈ 3PI/2) once the shell is turned to run along Z
  const holes = [
    { x0: -door, x1: door, t0: 0.98, t1: 1.98 },
    { x0: -door, x1: door, t0: Math.PI * 2 - 1.98, t1: Math.PI * 2 - 0.98 }
  ];
  const primer = new THREE.MeshStandardMaterial({ map: sectionTex(), roughness: 0.6, metalness: 0.15, side: THREE.DoubleSide });
  const lining = new THREE.MeshStandardMaterial({ color: 0xd8d4cb, roughness: 0.85, emissive: 0x18160f });
  primer.envMapIntensity = lining.envMapIntensity = 0.5;
  const outer = A.fuselageShell(-halfLen, halfLen, R, cy, 40, 40, holes, false);
  const inner = A.fuselageShell(-halfLen, halfLen, R - 0.09, cy, 20, 32, holes, true);
  outer.rotateY(Math.PI / 2); inner.rotateY(Math.PI / 2);
  B.vis(outer, primer, 0, 0, 0, { keepUV: true });
  B.vis(inner, lining, 0, 0, 0, { keepUV: true, cast: false });
  [-1, 1].forEach((sz) => B.vis(Assets.getGeo('frameRing', () => new THREE.TorusGeometry(R - 0.03, 0.07, 8, 40)), M.steel, 0, cy, sz * halfLen, { tint: 0x8b939c }));

  // Cabin floor, ceiling, lights and two seat blocks per side (aisle stays clear)
  B.vis(Assets.boxGeo(3.7, 0.04, halfLen * 2), M.paint, 0, floor + 0.02, 0, { tint: 0x5b6470, cast: false });
  B.vis(Assets.boxGeo(2.4, 0.06, halfLen * 2), M.interior, 0, 5.55, 0, { cast: false });
  for (let z = -4; z <= 4; z += 2) B.vis(Assets.boxGeo(0.3, 0.03, 1.0), M.lightPanel, 0, 5.51, z, { cast: false });
  const seatBlock = (sx, z0, z1) => {
    for (let z = z0; z < z1 - 0.1; z += 0.8) {
      B.vis(Assets.chamferBox(1.2, 0.14, 0.5, 0.04), M.seat, sx * 1.22, floor + 0.48, z + 0.4);
      B.vis(Assets.chamferBox(1.2, 0.72, 0.12, 0.04), M.seat, sx * 1.22, floor + 0.9, z + 0.66, { rx: 0.12 });
      B.vis(Assets.boxGeo(1.1, 0.4, 0.4), M.paint, sx * 1.22, floor + 0.22, z + 0.4, { tint: 0x3f4652 });
    }
    B.collider(sx * 1.25, floor + 0.58, (z0 + z1) / 2, 1.24, 1.16, z1 - z0, 0, { surface: 'fabric' });
  };
  [-1, 1].forEach((sx) => { seatBlock(sx, 1.6, 4.0); seatBlock(sx, -4.0, -1.6); });

  // Colliders: belly/floor (players walk underneath), crown, side walls with door gaps
  B.collider(0, (1.95 + floor) / 2, 0, 3.9, floor - 1.95, halfLen * 2, 0, { surface: 'metal' });
  B.collider(0, 5.75, 0, 3.9, 0.4, halfLen * 2, 0, { surface: 'metal' });
  [-1, 1].forEach((sx) => {
    B.collider(sx * 1.95, (floor + 5.6) / 2, (-halfLen - door) / 2, 0.16, 5.6 - floor, halfLen - door, 0, { surface: 'metal' });
    B.collider(sx * 1.95, (floor + 5.6) / 2, (halfLen + door) / 2, 0.16, 5.6 - floor, halfLen - door, 0, { surface: 'metal' });
    B.collider(sx * 1.95, 5.3, 0, 0.16, 0.6, door * 2, 0, { surface: 'metal' });
  });

  // Transport cradle: two saddles; the gap between them is a walk-through under the belly
  [-1, 1].forEach((sz) => {
    const z = sz * 3.4;
    B.box(0, 0.95, z, 4.6, 1.9, 0.5, M.paint, { tint: 0x2f6fb0, surface: 'metal', bevel: 0.04 });
    B.vis(Assets.boxGeo(4.9, 0.25, 0.9), M.steel, 0, 0.12, z, { tint: 0x374151 });
    [-2.1, 2.1].forEach((x) => B.vis(Assets.cylGeo(0.2, 0.2, 0.3, 12), M.rubber, x, 0.2, z + sz * 0.55, { rz: Math.PI / 2 }));
    // Stairs from the ground up to each open end
    B.stairs(0, sz * (halfLen + FUSE_STAIRS.steps * FUSE_STAIRS.run), 0, -sz, 1.6, floor, FUSE_STAIRS.steps, FUSE_STAIRS.run, 0xf2c21b);
  });
  // Cradle rails on the ground (flat enough to walk over)
  [-1.6, 1.6].forEach((x) => B.vis(Assets.boxGeo(0.25, 0.1, 9.2), M.steel, x, 0.05, 0, { tint: 0x374151 }));
}

/** Faded primer-green section texture: panel lines, window cut-outs, stencils, soot (u runs along the axis). */
function sectionTex() {
  const W = 1024, H = 1024;
  return Assets.canvasTex(W, (ctx) => {
    ctx.fillStyle = '#8c967f'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(Math.random() * W, Math.random() * H, 3, 3);
    }
    ctx.strokeStyle = 'rgba(40,55,40,0.35)'; ctx.lineWidth = 2;
    for (let u = 0; u < W; u += W / 10) { ctx.beginPath(); ctx.moveTo(u, 0); ctx.lineTo(u, H); ctx.stroke(); }
    for (let v = 0; v < H; v += H / 12) { ctx.beginPath(); ctx.moveTo(0, v); ctx.lineTo(W, v); ctx.stroke(); }
    const tY = (t) => (t / (Math.PI * 2)) * H;
    ctx.fillStyle = '#1b2533';
    for (let i = 0; i < 18; i++) {
      const u = (i + 0.5) / 18 * W;
      if (Math.abs(u - W / 2) < 70) continue;   // no windows at the door frame
      [1.37, Math.PI * 2 - 1.37].forEach((t) => { ctx.beginPath(); ctx.ellipse(u, tY(t), 13, 21, 0, 0, Math.PI * 2); ctx.fill(); });
    }
    ctx.fillStyle = 'rgba(30,40,30,0.75)';
    ctx.font = 'bold 34px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center';
    [1.05, Math.PI * 2 - 1.05].forEach((t, k) => {
      ctx.save(); ctx.translate(W * 0.28, tY(t)); if (k) ctx.scale(-1, -1);
      ctx.fillText('A320 SECTION 15/21 — MSN 54', 0, 0); ctx.restore();
    });
    ctx.fillStyle = '#8f3a2c';
    ctx.fillRect(0, tY(Math.PI) - 6, W, 12);
    // Soot from the fires, heaviest around the belly and the open ends
    for (let i = 0; i < 26; i++) {
      const x = Assets.hash(i, 1, 5) * W, y = (0.25 + Assets.hash(i, 2, 5) * 0.6) * H, r = 40 + Assets.hash(i, 3, 5) * 140;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(18,16,14,0.7)'); g.addColorStop(1, 'rgba(18,16,14,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ['left', 'right'].forEach((side) => {
      const g = ctx.createLinearGradient(side === 'left' ? 0 : W, 0, side === 'left' ? 160 : W - 160, 0);
      g.addColorStop(0, 'rgba(15,13,12,0.85)'); g.addColorStop(1, 'rgba(15,13,12,0)');
      ctx.fillStyle = g; ctx.fillRect(side === 'left' ? 0 : W - 160, 0, 160, H);
    });
  }, { height: H });
}
