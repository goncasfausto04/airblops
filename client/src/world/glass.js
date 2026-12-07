/**
 * Breakable window panes. Walls register their glass openings here instead of
 * batching them; buildPanes() merges every pane into one mesh (one draw call).
 * A pane breaks when a shot, a thrown shuriken or a blast goes through it: its
 * triangles collapse, its collider stops blocking movement (a crouch-jump gets
 * through the frame), and the pane is returned so the caller can play the
 * shatter effect. resetPanes() restores every pane (new match).
 *
 * API: addPane(cx, cy, cz, sx, sy, sz), buildPanes(parent),
 *      panesAlong(a, b) -> broken panes, panesNear(p, r) -> broken panes, resetPanes()
 *      glassState() / setGlassState(s)   each map keeps its own panes (World swaps them)
 * A pane: { cx, cy, cz, hx, hy, hz, broken }
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { collider } from './builders.js';
import { mats } from './materials.js';

let panes = [];
const VERTS = 36;          // a non-indexed box
let mesh = null, original = null;

export const glassState = () => ({ panes, mesh, original });
export function setGlassState(s) { ({ panes, mesh, original } = s || { panes: [], mesh: null, original: null }); }

export function addPane(cx, cy, cz, sx, sy, sz) {
  const c = collider(cx, cy, cz, sx, sy, sz, 0, { surface: 'glass', shot: false });
  panes.push({ cx, cy, cz, hx: sx / 2, hy: sy / 2, hz: sz / 2, sx, sy, sz, collider: c, broken: false });
}

export function buildPanes(parent) {
  if (!panes.length) return;
  const items = panes.map((p) => ({
    geo: Assets.boxGeo(p.sx, p.sy, p.sz), matrix: new THREE.Matrix4().makeTranslation(p.cx, p.cy, p.cz),
    uvScale: mats.glass.userData.uv || 0, color: null, ao: false
  }));
  const geo = Assets.mergeGeometries(items, false, false);   // non-indexed: each pane owns VERTS vertices
  original = geo.attributes.position.array.slice();
  mesh = new THREE.Mesh(geo, mats.glass);
  mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  mesh.renderOrder = 1;
  parent.add(mesh);
}

function breakPane(i) {
  const p = panes[i];
  p.broken = true;
  p.collider.move = false;
  const pos = mesh.geometry.attributes.position, a = pos.array;
  for (let v = i * VERTS; v < (i + 1) * VERTS; v++) { a[v * 3] = p.cx; a[v * 3 + 1] = p.cy; a[v * 3 + 2] = p.cz; }
  pos.needsUpdate = true;
  return p;
}

/** Break every intact pane the segment a -> b passes through. */
export function panesAlong(a, b) {
  const out = [];
  if (!mesh) return out;
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  for (let i = 0; i < panes.length; i++) {
    const p = panes[i];
    if (p.broken) continue;
    // Slab test of the segment against the pane's box, slightly padded
    let t0 = 0, t1 = 1, hit = true;
    for (const [o, d, c, h] of [[a.x, dx, p.cx, p.hx + 0.03], [a.y, dy, p.cy, p.hy], [a.z, dz, p.cz, p.hz + 0.03]]) {
      if (Math.abs(d) < 1e-9) { if (o < c - h || o > c + h) { hit = false; break; } continue; }
      let ta = (c - h - o) / d, tb = (c + h - o) / d;
      if (ta > tb) { const t = ta; ta = tb; tb = t; }
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
      if (t0 > t1) { hit = false; break; }
    }
    if (hit) out.push(breakPane(i));
  }
  return out;
}

/** Break every intact pane within r of p (explosions). */
export function panesNear(pt, r) {
  const out = [];
  if (!mesh) return out;
  panes.forEach((p, i) => {
    if (p.broken) return;
    const dx = Math.max(0, Math.abs(pt.x - p.cx) - p.hx), dy = Math.max(0, Math.abs(pt.y - p.cy) - p.hy), dz = Math.max(0, Math.abs(pt.z - p.cz) - p.hz);
    if (dx * dx + dy * dy + dz * dz < r * r) out.push(breakPane(i));
  });
  return out;
}

export function resetPanes() {
  if (!mesh) return;
  mesh.geometry.attributes.position.array.set(original);
  mesh.geometry.attributes.position.needsUpdate = true;
  panes.forEach((p) => { p.broken = false; p.collider.move = true; });
}
