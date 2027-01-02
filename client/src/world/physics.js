/**
 * Physics queries against the analytic box colliders.
 *
 * resolveMovement(pos, radius, height, velY, stepH?, slide?) -> { velY, grounded, floorY, eased }   (mutates pos)
 *     stepH: the highest ledge taken as a step (default: a soldier's, lower when prone)
 *     slide: { vel, dt, rails: Map }, the motion that led here and the rails the body just came down on; with it those slide
 *         the body off instead of throwing it to one side in a single frame (eased: one did)
 * canRise(pos, radius, height), floorSurface(pos), shotSpace(source, listener?)
 * raycast(origin, dir, maxDist, shotOnly) -> { dist, point, normal, surface, collider } | null
 *     shotOnly: true (what stops bullets), false (every collider), 'move' (what stops movement), 'sun' (opaque cover),
 *         'view' (what stops a camera: shots, and what a map marks `view`)
 *     The returned object is reused: copy what you need before the next call.
 * lineClear(a, b), sunVisible(p)
 * collideSphere(pos, r, vel, bounce, contact?) -> hit?   (grenades; mutates pos and vel)
 */
import * as THREE from 'three';
import { Config } from '../core/config.js';
import { SUN_DIR, colliders } from './state.js';

const SLIDE_OFF = 3, SLIDE_TIME = 0.25;   // m/s, s: how fast a body slides off a rail it came down on, and for how long at most

export function resolveMovement(pos, radius, height, velY, stepH = height === Config.PHYS.proneHeight ? 0.28 : Config.PHYS.stepHeight, slide = null) {
  const rSq = radius * radius, n = colliders.length;
  let eased = false;
  for (let i = 0; i < n; i++) {
    const c = colliders[i];
    if (!c.move) continue;
    if (pos.y + height <= c.minY + 0.04 || pos.y >= c.maxY - stepH) continue;
    if (pos.x + radius <= c.aabbMinX || pos.x - radius >= c.aabbMaxX || pos.z + radius <= c.aabbMinZ || pos.z - radius >= c.aabbMaxZ) continue;
    // A ceiling the head rose into this frame (a jump climbs up to 13 cm a frame at 60 fps) stops the
    // rise below; pushed out sideways instead, the body went through the nearest wall
    if (velY > 0 && pos.y < c.minY && pos.y + height - c.minY < 0.04 + velY * 0.05 && footprint(c, pos, radius * 0.7)) continue;
    const dx = pos.x - c.cx, dz = pos.z - c.cz;
    let lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
    const clx = lx < -c.hx ? -c.hx : (lx > c.hx ? c.hx : lx);
    const clz = lz < -c.hz ? -c.hz : (lz > c.hz ? c.hz : lz);
    const ddx = lx - clx, ddz = lz - clz, dSq = ddx * ddx + ddz * ddz;
    if (dSq < rSq) {
      const fromX = lx, fromZ = lz;
      if (dSq > 1e-8) { const d = Math.sqrt(dSq), push = radius - d; lx += (ddx / d) * push; lz += (ddz / d) * push; }
      else {
        const px = c.hx - Math.abs(lx) + radius, pz = c.hz - Math.abs(lz) + radius;
        if (px < pz) lx += lx >= 0 ? px : -px; else lz += lz >= 0 ? pz : -pz;
      }
      // Nothing stands on a thin rail, so a body that falls past its top is suddenly up to 40 cm inside it: undo its own
      // motion, as a wall does, and slide it off. Not when it came any other way, or for long: it could squeeze into gaps
      if (slide && c.thin) {
        const { vel, dt, rails } = slide;
        if (pos.y - velY * dt >= c.maxY - stepH) rails.set(c, SLIDE_TIME);
        const left = rails.get(c) || 0, px = lx - fromX, pz = lz - fromZ, push = Math.hypot(px, pz);
        const into = -((vel.x * c.cos - vel.z * c.sin) * px + (vel.x * c.sin + vel.z * c.cos) * pz) / push, most = (Math.max(0, into) + SLIDE_OFF) * dt;
        if (left > 0 && push > most) { lx = fromX + px * most / push; lz = fromZ + pz * most / push; rails.set(c, left - dt); eased = true; }
      }
      pos.x = c.cx + lx * c.cos + lz * c.sin;
      pos.z = c.cz - lx * c.sin + lz * c.cos;
    }
  }
  // Floor: the highest top under the footprint within a step of the feet. Snapping up (a step,
  // or a ledge a few cm over the feet) only counts if the body fits there: snapping up under a low
  // roof put the head inside the roof, and the next push-out shoved the body sideways through the
  // nearest wall.
  let floorY = 0, levelY = 0;
  const fr = radius * 0.7;
  for (let i = 0; i < n; i++) {
    const c = colliders[i];
    if (!c.move || !footprint(c, pos, fr)) continue;
    if (c.maxY <= pos.y + stepH && c.maxY > floorY && !c.thin) floorY = c.maxY;
    if (c.maxY <= pos.y + 1e-3 && c.maxY > levelY && !c.thin) levelY = c.maxY;
    if (velY > 0 && pos.y + height > c.minY && pos.y < c.minY) { pos.y = c.minY - height; velY = 0; }
  }
  if (floorY > levelY && !headroom(pos, fr, floorY, height, stepH)) floorY = levelY;
  let grounded = false;
  if (pos.y <= floorY + 0.06 && velY <= 0) { pos.y = floorY; velY = 0; grounded = true; }
  return { velY, grounded, floorY, eased };
}

/** Does collider c lie under a footprint of half-size fr round pos? */
function footprint(c, pos, fr) {
  if (pos.x + fr <= c.aabbMinX || pos.x - fr >= c.aabbMaxX || pos.z + fr <= c.aabbMinZ || pos.z - fr >= c.aabbMaxZ) return false;
  const dx = pos.x - c.cx, dz = pos.z - c.cz;
  return Math.abs(dx * c.cos - dz * c.sin) < c.hx + fr && Math.abs(dx * c.sin + dz * c.cos) < c.hz + fr;
}

/** Room for a body of this height standing at y? (Anything it could step onto from there is no obstacle.) */
function headroom(pos, fr, y, height, stepH) {
  for (let i = 0, n = colliders.length; i < n; i++) {
    const c = colliders[i];
    if (c.move && c.maxY > y + stepH && c.minY < y + height - 0.04 && footprint(c, pos, fr)) return false;
  }
  return true;
}

/** Test the whole body before rising, including a roof below crouch height. */
export function canRise(pos, radius, height) {
  // Match the round collision body. A square footprint catches outside corners
  // even when the player is clear of the wall.
  for (const c of colliders) {
    if (!c.move || c.maxY <= pos.y + Config.PHYS.stepHeight || c.minY >= pos.y + height - 0.04) continue;
    if (!footprint(c, pos, radius)) continue;
    const dx = pos.x - c.cx, dz = pos.z - c.cz;
    const x = Math.max(0, Math.abs(dx * c.cos - dz * c.sin) - c.hx);
    const z = Math.max(0, Math.abs(dx * c.sin + dz * c.cos) - c.hz);
    if (x * x + z * z < radius * radius - 1e-8) return false;
  }
  return true;
}

/** Sample only on contact sounds. A foot can be supported at the edge of a slab. */
export function floorSurface(pos) {
  let nearest = 0.09, surface = Math.abs(pos.y) < 0.09 ? 'concrete' : null;
  for (const c of colliders) {
    const gap = Math.abs(c.maxY - pos.y);
    if (gap < nearest && c.move && !c.thin && footprint(c, pos, 0.26)) {
      nearest = gap;
      surface = c.topSurface || c.surface;
    }
  }
  return surface;
}

// Ray vs all colliders + ground plane. Returns {dist, point, normal, surface} or null
const _hit = { dist: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), surface: 'concrete', collider: null };
export function raycast(o, d, maxDist = 200, shotOnly = true, testOnly = false) {
  let best = maxDist, bc = null, bnx = 0, bny = 0, bnz = 0;
  const moveOnly = shotOnly === 'move', sunlight = shotOnly === 'sun', camera = shotOnly === 'view';
  for (let i = 0, n = colliders.length; i < n; i++) {
    const c = colliders[i];
    if (moveOnly ? !c.move : shotOnly && !c.shot && !(camera && c.view)) continue;
    if (sunlight && c.surface === 'glass') continue;
    const ox = o.x - c.cx, oz = o.z - c.cz;
    const lox = ox * c.cos - oz * c.sin, loz = ox * c.sin + oz * c.cos, loy = o.y - c.cy;
    const ldx = d.x * c.cos - d.z * c.sin, ldz = d.x * c.sin + d.z * c.cos, ldy = d.y;
    let tmin = -Infinity, tmax = Infinity, ax = -1, sg = 0;
    // X slab
    if (Math.abs(ldx) < 1e-9) { if (lox < -c.hx || lox > c.hx) continue; }
    else {
      let t1 = (-c.hx - lox) / ldx, t2 = (c.hx - lox) / ldx;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      if (t1 > tmin) { tmin = t1; ax = 0; sg = ldx > 0 ? -1 : 1; }
      if (t2 < tmax) tmax = t2;
    }
    if (Math.abs(ldy) < 1e-9) { if (loy < -c.hy || loy > c.hy) continue; }
    else {
      let t1 = (-c.hy - loy) / ldy, t2 = (c.hy - loy) / ldy;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      if (t1 > tmin) { tmin = t1; ax = 1; sg = ldy > 0 ? -1 : 1; }
      if (t2 < tmax) tmax = t2;
    }
    if (Math.abs(ldz) < 1e-9) { if (loz < -c.hz || loz > c.hz) continue; }
    else {
      let t1 = (-c.hz - loz) / ldz, t2 = (c.hz - loz) / ldz;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      if (t1 > tmin) { tmin = t1; ax = 2; sg = ldz > 0 ? -1 : 1; }
      if (t2 < tmax) tmax = t2;
    }
    if (tmin > tmax || tmax < 0 || tmin < 0) continue;
    if (tmin < best && testOnly) return true;
    if (tmin < best) {
      best = tmin; bc = c;
      const lnx = ax === 0 ? sg : 0, lnz = ax === 2 ? sg : 0;
      bnx = lnx * c.cos + lnz * c.sin; bnz = -lnx * c.sin + lnz * c.cos; bny = ax === 1 ? sg : 0;
    }
  }
  if (d.y < -1e-6) {
    const tg = -o.y / d.y;
    if (tg > 0 && tg < best) { best = tg; bc = null; bnx = 0; bny = 1; bnz = 0; }
  }
  if (best >= maxDist) return null;
  if (testOnly) return true;
  _hit.dist = best;
  _hit.point.copy(o).addScaledVector(d, best);
  _hit.normal.set(bnx, bny, bnz);
  _hit.surface = bc ? (bny === 1 && bc.topSurface) || bc.surface : 'concrete';
  _hit.collider = bc;
  return _hit;
}

const _rd = new THREE.Vector3();
// Boolean probes leave the shared bullet hit intact, including for mirrored bot shots.
const up = new THREE.Vector3(0, 1, 0);
export function shotSpace(source, listener) {
  const indoor = !!raycast(source, up, 8, true, true);
  const d = listener ? _rd.subVectors(listener, source).length() : 0;
  const muffled = d > 0.5 && !!raycast(source, _rd.multiplyScalar(1 / d), d - 0.05, true, true);
  return { indoor, muffled };
}

export function lineClear(a, b) {
  _rd.subVectors(b, a);
  const dist = _rd.length();
  if (dist < 1e-4) return true;
  _rd.multiplyScalar(1 / dist);
  return !raycast(a, _rd, dist - 0.05, true);
}
export function sunVisible(p) {
  // The office's fixed windows stop shots but transmit light.
  return !raycast(p, SUN_DIR, 120, 'sun', true);
}

// The caller can accumulate the strongest inward contact over several
// substeps in { speed: 0, surface: null }. Tangential travel is silent.
export function collideSphere(pos, r, vel, bounce = 0.4, contact) {
  let hit = false;
  for (let i = 0, n = colliders.length; i < n; i++) {
    const c = colliders[i];
    if (!c.move && !c.shot) continue;
    if (pos.y + r < c.minY || pos.y - r > c.maxY) continue;
    if (pos.x + r < c.aabbMinX || pos.x - r > c.aabbMaxX || pos.z + r < c.aabbMinZ || pos.z - r > c.aabbMaxZ) continue;
    const dx = pos.x - c.cx, dz = pos.z - c.cz, dy = pos.y - c.cy;
    const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
    const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qy = Math.max(-c.hy, Math.min(c.hy, dy)), qz = Math.max(-c.hz, Math.min(c.hz, lz));
    let nx = lx - qx, ny = dy - qy, nz = lz - qz;
    const d2 = nx * nx + ny * ny + nz * nz;
    if (d2 >= r * r) continue;
    let d = Math.sqrt(d2);
    if (d < 1e-5) {
      const px = c.hx - Math.abs(lx), py = c.hy - Math.abs(dy), pz = c.hz - Math.abs(lz);
      if (py <= px && py <= pz) { nx = 0; ny = Math.sign(dy) || 1; nz = 0; d = -py; }
      else if (px <= pz) { nx = Math.sign(lx) || 1; ny = 0; nz = 0; d = -px; }
      else { nx = 0; ny = 0; nz = Math.sign(lz) || 1; d = -pz; }
    } else { nx /= d; ny /= d; nz /= d; }
    const push = r - d;
    const wnx = nx * c.cos + nz * c.sin, wnz = -nx * c.sin + nz * c.cos;
    pos.x += wnx * push; pos.y += ny * push; pos.z += wnz * push;
    const vn = vel.x * wnx + vel.y * ny + vel.z * wnz;
    if (vn < 0) {
      if (contact && -vn > contact.speed) {
        contact.speed = -vn;
        contact.surface = (ny > 0.7 && c.topSurface) || c.surface;
      }
      vel.x -= (1 + bounce) * vn * wnx; vel.y -= (1 + bounce) * vn * ny; vel.z -= (1 + bounce) * vn * wnz;
      vel.multiplyScalar(0.8);
      hit = true;
    }
  }
  if (pos.y < r) {
    pos.y = r;
    if (vel.y < 0) {
      if (contact && -vel.y > contact.speed) { contact.speed = -vel.y; contact.surface = 'concrete'; }
      vel.y *= -bounce; vel.x *= 0.72; vel.z *= 0.72; hit = true;
    }
  }
  return hit;
}
