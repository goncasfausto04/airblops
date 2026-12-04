/**
 * Ground-level navigation: a 0.5 m occupancy grid built from the colliders,
 * A* with string-pulling for bot paths, and random free points for patrols.
 */
import * as THREE from 'three';
import { bounds, colliders } from './state.js';

const NAV = { cell: 0.5, minX: 0, minZ: 0, w: 0, h: 0, grid: null };
export function buildNav() {
  NAV.minX = bounds.minX; NAV.minZ = bounds.minZ;
  NAV.w = Math.ceil((bounds.maxX - bounds.minX) / NAV.cell);
  NAV.h = Math.ceil((bounds.maxZ - bounds.minZ) / NAV.cell);
  NAV.grid = new Uint8Array(NAV.w * NAV.h);
  const inflate = 0.45;
  colliders.forEach(c => {
    if (!c.move || c.minY > 1.75 || c.maxY < 0.45) return;
    const x0 = Math.max(0, Math.floor((c.aabbMinX - inflate - NAV.minX) / NAV.cell));
    const x1 = Math.min(NAV.w - 1, Math.floor((c.aabbMaxX + inflate - NAV.minX) / NAV.cell));
    const z0 = Math.max(0, Math.floor((c.aabbMinZ - inflate - NAV.minZ) / NAV.cell));
    const z1 = Math.min(NAV.h - 1, Math.floor((c.aabbMaxZ + inflate - NAV.minZ) / NAV.cell));
    for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
      const wx = NAV.minX + (gx + 0.5) * NAV.cell, wz = NAV.minZ + (gz + 0.5) * NAV.cell;
      const dx = wx - c.cx, dz = wz - c.cz;
      const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
      if (Math.abs(lx) < c.hx + inflate && Math.abs(lz) < c.hz + inflate) NAV.grid[gz * NAV.w + gx] = 1;
    }
  });
  for (let gx = 0; gx < NAV.w; gx++) { NAV.grid[gx] = 1; NAV.grid[(NAV.h - 1) * NAV.w + gx] = 1; }
  for (let gz = 0; gz < NAV.h; gz++) { NAV.grid[gz * NAV.w] = 1; NAV.grid[gz * NAV.w + NAV.w - 1] = 1; }
}
const cellOf = (x, z) => [Math.floor((x - NAV.minX) / NAV.cell), Math.floor((z - NAV.minZ) / NAV.cell)];
const free = (gx, gz) => gx >= 0 && gz >= 0 && gx < NAV.w && gz < NAV.h && NAV.grid[gz * NAV.w + gx] === 0;
function nearestFree(x, z) {
  const [gx, gz] = cellOf(x, z);
  if (free(gx, gz)) return [gx, gz];
  for (let r = 1; r < 14; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
      if (free(gx + dx, gz + dz)) return [gx + dx, gz + dz];
    }
  }
  return null;
}
export function walkable(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
  const steps = Math.ceil(len / (NAV.cell * 0.5));
  for (let i = 0; i <= steps; i++) {
    const t = i / Math.max(1, steps);
    const [gx, gz] = cellOf(ax + dx * t, az + dz * t);
    if (!free(gx, gz)) return false;
  }
  return true;
}
let gScore = null, came = null, closed = null, stamp = 0, stampArr = null;
export function findPath(sx, sz, tx, tz) {
  const N = NAV.w * NAV.h;
  if (!gScore) { gScore = new Float32Array(N); came = new Int32Array(N); closed = new Uint8Array(N); stampArr = new Uint32Array(N); }
  const s = nearestFree(sx, sz), t = nearestFree(tx, tz);
  if (!s || !t) return null;
  stamp++;
  const sI = s[1] * NAV.w + s[0], tI = t[1] * NAV.w + t[0];
  const heap = []; // [f, idx]
  const hpush = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const hpop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const H = (i) => { const x = i % NAV.w, z = (i / NAV.w) | 0; const dx = Math.abs(x - t[0]), dz = Math.abs(z - t[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  const touch = (i) => { if (stampArr[i] !== stamp) { stampArr[i] = stamp; gScore[i] = 1e9; closed[i] = 0; came[i] = -1; } };
  touch(sI); gScore[sI] = 0; hpush(H(sI), sI);
  let found = false, iter = 0;
  while (heap.length && iter++ < 30000) {
    const [, cur] = hpop();
    if (cur === tI) { found = true; break; }
    touch(cur);
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % NAV.w, cz = (cur / NAV.w) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nx = cx + dx, nz = cz + dz;
      if (!free(nx, nz)) continue;
      if (dx && dz && (!free(cx + dx, cz) || !free(cx, cz + dz))) continue;
      const ni = nz * NAV.w + nx;
      touch(ni);
      if (closed[ni]) continue;
      const g = gScore[cur] + (dx && dz ? 1.414 : 1);
      if (g < gScore[ni]) { gScore[ni] = g; came[ni] = cur; hpush(g + H(ni), ni); }
    }
  }
  if (!found) return null;
  const cells = [];
  for (let c = tI; c !== -1 && cells.length < 4000; c = came[c]) { cells.push(c); if (c === sI) break; }
  cells.reverse();
  const pts = cells.map(i => [NAV.minX + ((i % NAV.w) + 0.5) * NAV.cell, NAV.minZ + (((i / NAV.w) | 0) + 0.5) * NAV.cell]);
  // string pulling
  const out = [];
  let anchor = [sx, sz];
  let k = 0;
  while (k < pts.length - 1) {
    let far = k + 1;
    for (let j = pts.length - 1; j > k + 1; j--) { if (walkable(anchor[0], anchor[1], pts[j][0], pts[j][1])) { far = j; break; } }
    out.push(new THREE.Vector3(pts[far][0], 0, pts[far][1]));
    anchor = pts[far]; k = far;
  }
  if (!out.length) out.push(new THREE.Vector3(pts[pts.length - 1][0], 0, pts[pts.length - 1][1]));
  return out;
}
export function randomFreePoint() {
  for (let i = 0; i < 60; i++) {
    const x = bounds.minX + 2 + Math.random() * (bounds.maxX - bounds.minX - 4), z = bounds.minZ + 2 + Math.random() * (bounds.maxZ - bounds.minZ - 4);
    const [gx, gz] = cellOf(x, z);
    if (free(gx, gz)) return new THREE.Vector3(x, 0, z);
  }
  return new THREE.Vector3(0, 0, 0);
}
