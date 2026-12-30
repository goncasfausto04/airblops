/**
 * Map building blocks: colliders, boxes, local frames, walls with openings,
 * stairs, painted lines and decal materials. Exposed to maps through World.B.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { addGeo, compose, vis } from './batching.js';
import { mats } from './materials.js';
import { addPane } from './glass.js';
import { colliders } from './state.js';

/** Oriented box collider. o: move (blocks players), shot (blocks bullets), view (stops the spectator's camera even if bullets pass), surface, map (show on minimap). */
export function collider(cx, cy, cz, sx, sy, sz, rotY = 0, o = {}) {
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const cos = Math.cos(rotY), sin = Math.sin(rotY);
  const ex = hx * Math.abs(cos) + hz * Math.abs(sin), ez = hx * Math.abs(sin) + hz * Math.abs(cos);
  const c = {
    cx, cy, cz, hx, hy, hz, cos, sin, rotY, minY: cy - hy, maxY: cy + hy,
    aabbMinX: cx - ex, aabbMaxX: cx + ex, aabbMinZ: cz - ez, aabbMaxZ: cz + ez,
    move: o.move !== false, shot: o.shot !== false, view: !!o.view, surface: o.surface || 'concrete', topSurface: o.topSurface, map: o.map !== false,
    // (rails and guards: too thin to stand on, or players balance on them to climb where they shouldn't)
    thin: Math.min(hx, hz) < 0.05
  };
  colliders.push(c);
  return c;
}
export function box(cx, cy, cz, sx, sy, sz, mat, o = {}) {
  const geo = o.bevel ? Assets.chamferBox(sx, sy, sz, o.bevel) : Assets.boxGeo(sx, sy, sz);
  addGeo(geo, mat, compose(cx, cy, cz, 0, o.rotY || 0, 0), o);
  if (!o.noCol) collider(cx, cy, cz, sx, sy, sz, o.rotY || 0, o);
}
/**
 * Queue every mesh under `root` (an Object3D built and posed like a normal scene
 * graph, never added to the scene) into the batches. Per-mesh options come from
 * mesh.userData (tint, cast, uv, keepUV, ao); `o` applies to all of them.
 */
export function group(root, o = {}) {
  root.updateMatrixWorld(true);
  root.traverse((m) => { if (m.isMesh) addGeo(m.geometry, m.material, m.matrixWorld, Object.assign({}, o, m.userData)); });
}
export function boxMM(x0, y0, z0, x1, y1, z1, mat, o = {}) {
  box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), mat, o);
}
/** Local frame at (ox, oz) rotated by rotY: lets props be authored in their own coordinates. */
export function frame(ox, oz, rotY) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const tx = (lx, lz) => ox + lx * c + lz * s, tz = (lx, lz) => oz - lx * s + lz * c;
  return {
    box: (lx, ly, lz, sx, sy, sz, mat, o = {}) => box(tx(lx, lz), ly, tz(lx, lz), sx, sy, sz, mat, Object.assign({}, o, { rotY: rotY + (o.rotY || 0) })),
    vis: (geo, mat, lx, ly, lz, o = {}) => vis(geo, mat, tx(lx, lz), ly, tz(lx, lz), Object.assign({}, o, { ry: rotY + (o.ry || 0), order: 'YXZ' })),
    col: (lx, ly, lz, sx, sy, sz, o = {}) => collider(tx(lx, lz), ly, tz(lx, lz), sx, sy, sz, rotY, o),
    pt: (lx, lz) => [tx(lx, lz), tz(lx, lz)]
  };
}
/**
 * Straight wall with rectangular openings (doors/windows on any floor).
 * o: { axis: 'x' | 'z' (direction the wall runs), at (the other horizontal coordinate),
 *      from, to (extent along the wall), height, thickness, mat, tint, surface,
 *      openings: [{ a, b (along-wall range), y0, y1, glass }] }
 * The wall is split at every opening edge; each strip keeps only its solid height ranges.
 * Glass openings get a breakable pane (world/glass.js) and a steel frame.
 */
export function wall(o) {
  const { axis, at, from, to, height, thickness = 0.3, openings = [], mat, tint, surface = 'concrete' } = o;
  const piece = (a, b, y0, y1, m, opts, t = thickness) => {
    if (axis === 'z') boxMM(at - t / 2, y0, a, at + t / 2, y1, b, m, opts);
    else boxMM(a, y0, at - t / 2, b, y1, at + t / 2, m, opts);
  };
  const cuts = [...new Set([from, to, ...openings.flatMap((p) => [p.a, p.b])])].filter((u) => u >= from && u <= to).sort((p, q) => p - q);
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i], b = cuts[i + 1];
    if (b - a < 1e-3) continue;
    const mid = (a + b) / 2;
    const holes = openings.filter((p) => p.a < mid && p.b > mid).map((p) => [p.y0, p.y1]).sort((p, q) => p[0] - q[0]);
    let y = 0;
    holes.forEach(([y0, y1]) => { if (y0 > y + 1e-3) piece(a, b, y, y0, mat, { tint, surface }); y = Math.max(y, y1); });
    if (y < height - 1e-3) piece(a, b, y, height, mat, { tint, surface });
  }
  openings.filter((p) => p.glass).forEach((p) => {
    const m = (p.a + p.b) / 2, len = p.b - p.a, y = (p.y0 + p.y1) / 2, h = p.y1 - p.y0;
    if (axis === 'z') addPane(at, y, m, 0.04, h, len); else addPane(m, y, at, len, h, 0.04);
    piece(p.a, p.b, p.y0 - 0.03, p.y0 + 0.03, mats.steel, { tint: 0x30343a, noCol: true }, thickness + 0.04);
    piece(p.a, p.b, p.y1 - 0.03, p.y1 + 0.03, mats.steel, { tint: 0x30343a, noCol: true }, thickness + 0.04);
  });
}
export const plane = (w, h) => Assets.getGeo(`pl_${w}_${h}`, () => { const g = new THREE.PlaneGeometry(w, h); g.rotateX(-Math.PI / 2); return g; });
export const markMat = (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
export const decalMat = (tex) => new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
/** Painted ground line from (x0, z0) to (x1, z1). */
export function line(x0, z0, x1, z1, width, mat, y = 0.012) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  vis(plane(width, len), mat, (x0 + x1) / 2, y, (z0 + z1) / 2, { ry: Math.atan2(x1 - x0, z1 - z0), cast: false, keepUV: true });
}

/**
 * Staircase: bottom centre (x, z), ascending direction (dx, dz), width, total rise, steps & run.
 * Each step is a solid slab only as deep as its riser, so the space under the stairs stays open: you
 * can walk (or crouch) under the high end and shoot through underneath. Visual treads/risers, sloped
 * stringers, and optional handrails with shot-through side guards, one guard per step from the
 * slab's underside to 1.2 m above the tread (no wall below the stairs). sides = [-X, +X] flags in
 * the stair's local frame (local +Z points up the stairs). base: the height the stair stands on.
 */
export function stairs(x, z, dx, dz, width, rise, steps, run, tint, sides = [1, 1], base = 0) {
  const ry = Math.atan2(dx, dz), F = frame(x, z, ry), h = rise / steps;
  const f = {
    vis: (geo, mat, lx, ly, lz, o) => F.vis(geo, mat, lx, base + ly, lz, o),
    col: (lx, ly, lz, sx, sy, sz, o) => F.col(lx, base + ly, lz, sx, sy, sz, o)
  };
  for (let i = 0; i < steps; i++) {
    const top = h * (i + 1), lz = (i + 0.5) * run;
    f.col(0, top - h / 2, lz, width, h, run, { surface: 'metal' });
    const lap = i === steps - 1 ? 0 : 0.01;   // (the top tread ends where the floor it reaches begins: over it, they flicker)
    f.vis(Assets.boxGeo(width, 0.05, run + 0.01 + lap), mats.grating, 0, top - 0.025, lz + (lap - 0.01) / 2, { tint: 0xc4cbd3 });
    // (the riser reaches down over the step below's back face, which blocks: from under the stairs it shows. It
    // ends inside its tread and keeps off the tread's front and ends, or grating and steel flicker)
    const foot = Math.max(0, top - 2 * h), head = top - 0.045;
    f.vis(Assets.boxGeo(width - 0.01, head - foot, 0.02), mats.steel, 0, (head + foot) / 2, lz - run / 2 + 0.004, { tint: 0x6b7280 });
    [-1, 1].forEach((sx, k) => {
      if (sides[k]) f.col(sx * (width / 2 + 0.06), top - h + (h + 1.2) / 2, lz, 0.06, h + 1.2, run, { shot: false, surface: 'metal', map: false });
    });
  }
  const len = Math.hypot(steps * run, rise), pitch = Math.atan2(rise, steps * run);
  [-1, 1].forEach((sx, k) => {
    f.vis(Assets.boxGeo(0.08, 0.3, len), mats.steel, sx * (width / 2 + 0.04), rise / 2 - 0.05, steps * run / 2, { rx: -pitch, tint });
    if (sides[k]) {
      f.vis(Assets.boxGeo(0.05, 0.05, len), mats.steel, sx * (width / 2 + 0.04), rise / 2 + 0.95, steps * run / 2, { rx: -pitch, tint });
      for (let t = 0.15; t < 1; t += 0.28) f.vis(Assets.boxGeo(0.04, 1.0, 0.04), mats.steel, sx * (width / 2 + 0.04), rise * t + 0.5, steps * run * t, { tint });
      // Mesh infill between the stringer and the handrail: the guard colliders there are solid, so show it
      f.vis(Assets.boxGeo(0.02, 0.8, len - 0.1), mats.grating, sx * (width / 2 + 0.04), rise / 2 + 0.5, steps * run / 2, { rx: -pitch, tint: 0x8d939a, uv: 0.25 });
    }
  });
}
