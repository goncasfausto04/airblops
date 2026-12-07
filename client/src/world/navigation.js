/**
 * Ground-level navigation: a 0.5 m occupancy grid built from the colliders,
 * A* with string-pulling for bot paths, and random free points for patrols.
 *
 * Zombies use flow fields instead of one path each: flowField(x, z) is a
 * Dijkstra distance map to a target, rebuilt now and then per chased player,
 * and flowStep() turns it into a steering point for every zombie at once.
 * Things placed after the map was built (zombies-mode debris, the loot crate,
 * perk machines) block cells through an overlay: setBlocked().
 *
 * API: buildNav(), findPath(sx, sz, tx, tz), randomFreePoint(), navFree(x, z),
 *      nearestFreePoint(x, z), setBlocked(minX, minZ, maxX, maxZ, on),
 *      flowField(tx, tz, field?) -> Uint16Array, flowStep(field, x, z, out) -> out | null
 */
import * as THREE from 'three';
import { bounds, colliders } from './state.js';

const NAV = { cell: 0.5, minX: 0, minZ: 0, w: 0, h: 0, grid: null, dyn: null };
const INFLATE = 0.45;
/** The active map's grid, to keep while another map is active (World swaps them). */
export const navState = () => ({ ...NAV });
export function setNavState(s) { Object.assign(NAV, s || { minX: 0, minZ: 0, w: 0, h: 0, grid: null, dyn: null }); }
export function buildNav() {
  NAV.minX = bounds.minX; NAV.minZ = bounds.minZ;
  NAV.w = Math.ceil((bounds.maxX - bounds.minX) / NAV.cell);
  NAV.h = Math.ceil((bounds.maxZ - bounds.minZ) / NAV.cell);
  NAV.grid = new Uint8Array(NAV.w * NAV.h);
  NAV.dyn = new Uint8Array(NAV.w * NAV.h);
  const inflate = INFLATE;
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
const free = (gx, gz) => gx >= 0 && gz >= 0 && gx < NAV.w && gz < NAV.h && NAV.grid[gz * NAV.w + gx] === 0 && NAV.dyn[gz * NAV.w + gx] === 0;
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
function walkable(ax, az, bx, bz) {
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
  if (!gScore || gScore.length !== N) { gScore = new Float32Array(N); came = new Int32Array(N); closed = new Uint8Array(N); stampArr = new Uint32Array(N); stamp = 0; }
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

/** Is the ground cell at (x, z) walkable? */
export function navFree(x, z) {
  const [gx, gz] = cellOf(x, z);
  return free(gx, gz);
}

/** Centre of the nearest walkable cell to (x, z), or null if there is none nearby. */
export function nearestFreePoint(x, z) {
  const c = nearestFree(x, z);
  return c ? new THREE.Vector3(NAV.minX + (c[0] + 0.5) * NAV.cell, 0, NAV.minZ + (c[1] + 0.5) * NAV.cell) : null;
}

/**
 * Block (on) or release the cells under an axis-aligned box, inflated like the
 * colliders. Boxes are counted, so two overlapping blockers release cleanly.
 */
export function setBlocked(minX, minZ, maxX, maxZ, on) {
  const x0 = Math.max(0, Math.floor((minX - INFLATE - NAV.minX) / NAV.cell)), x1 = Math.min(NAV.w - 1, Math.floor((maxX + INFLATE - NAV.minX) / NAV.cell));
  const z0 = Math.max(0, Math.floor((minZ - INFLATE - NAV.minZ) / NAV.cell)), z1 = Math.min(NAV.h - 1, Math.floor((maxZ + INFLATE - NAV.minZ) / NAV.cell));
  for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
    const i = gz * NAV.w + gx;
    NAV.dyn[i] = Math.max(0, NAV.dyn[i] + (on ? 1 : -1));
  }
}

const UNREACHED = 65535;
let flowHeap = null;
/**
 * Distance map (in tenths of a cell: 10 straight, 14 diagonal) from every
 * walkable cell to the target cell; UNREACHED where there is no way.
 * Pass the previous array back to reuse it.
 */
export function flowField(tx, tz, field = null) {
  const N = NAV.w * NAV.h;
  if (!field || field.length !== N) field = new Uint16Array(N);
  field.fill(UNREACHED);
  const t = nearestFree(tx, tz);
  if (!t) return field;
  // Binary heap over parallel typed arrays (cell index, cost); stale entries are skipped by the cost check
  if (!flowHeap || flowHeap.idx.length < N * 4) flowHeap = { idx: new Int32Array(N * 4), cost: new Uint16Array(N * 4) };
  const H = flowHeap;
  let size = 0;
  const push = (i, c) => {
    let k = size++;
    while (k > 0) { const p = (k - 1) >> 1; if (H.cost[p] <= c) break; H.idx[k] = H.idx[p]; H.cost[k] = H.cost[p]; k = p; }
    H.idx[k] = i; H.cost[k] = c;
  };
  const pop = () => {
    const top = H.idx[0];
    const li = H.idx[--size], lc = H.cost[size];
    let k = 0;
    for (;;) {
      const l = 2 * k + 1, r = l + 1;
      let m = l < size && H.cost[l] < lc ? l : -1;
      if (r < size && H.cost[r] < (m < 0 ? lc : H.cost[m])) m = r;
      if (m < 0) break;
      H.idx[k] = H.idx[m]; H.cost[k] = H.cost[m]; k = m;
    }
    H.idx[k] = li; H.cost[k] = lc;
    return top;
  };
  const start = t[1] * NAV.w + t[0];
  field[start] = 0; push(start, 0);
  while (size > 0 && size < H.idx.length - 8) {
    const cur = pop(), cc = field[cur];
    const cx = cur % NAV.w, cz = (cur / NAV.w) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nx = cx + dx, nz = cz + dz;
      if (!free(nx, nz)) continue;
      if (dx && dz && (!free(cx + dx, cz) || !free(cx, cz + dz))) continue;
      const ni = nz * NAV.w + nx, nc = cc + (dx && dz ? 14 : 10);
      if (nc < field[ni]) { field[ni] = nc; push(ni, nc); }
    }
  }
  return field;
}

/**
 * Where to steer from (x, z) to go down the flow field: the centre of the
 * cheapest cell within two rings that can be walked to in a straight line.
 * Returns null at the target or where the field has no way.
 */
export function flowStep(field, x, z, out) {
  let c = cellOf(x, z);
  if (!free(c[0], c[1])) { c = nearestFree(x, z); if (!c) return null; }
  const here = field[c[1] * NAV.w + c[0]];
  if (here === 0 || here === UNREACHED) return null;
  let best = here, bx = -1, bz = -1;
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const gx = c[0] + dx, gz = c[1] + dz;
    if ((!dx && !dz) || !free(gx, gz)) continue;
    const v = field[gz * NAV.w + gx];
    if (v >= best) continue;
    const wx = NAV.minX + (gx + 0.5) * NAV.cell, wz = NAV.minZ + (gz + 0.5) * NAV.cell;
    if ((Math.abs(dx) === 2 || Math.abs(dz) === 2) && !walkable(x, z, wx, wz)) continue;
    best = v; bx = wx; bz = wz;
  }
  return best === here ? null : out.set(bx, 0, bz);
}
