/**
 * Signed-distance modelling for the organic first-person parts (the gloves).
 *
 * A shape is a list of primitives blended with a smooth minimum, so joints, knuckles and the webbing
 * between fingers come out as one continuous skin instead of separate capsules:
 *
 *   const s = new SDF();
 *   s.cone(a, b, r0, r1, { k, zone, flat, frame })     rounded cone (a capsule when r0 = r1)
 *   s.ellipsoid(c, radii, { k, zone, frame })
 *   s.box(c, halfSize, round, { k, zone, frame })     rounded box
 *   s.band(c, a, b, hz, round, { k, zone, frame, taper })  elliptical cylinder along z (semi-axes a, b), rounded edges;
 *                                                     taper widens it toward +z (a band, a cuff)
 *   s.dist(x, y, z)                                   signed distance (negative inside)
 *   s.nearest(x, y, z)                                the primitive closest to a point (for colouring)
 *
 * k is how far (metres) a primitive blends into what was added before it. frame (a Matrix3 whose
 * columns are the primitive's axes) orients boxes and ellipsoids, and flattens cones along its x axis
 * (flat < 1). zone is free data for the caller's colouring.
 *
 * meshSDF(sdf, min, max, h, shade) polygonises the surface with surface nets on a grid of step h. Only
 * the blocks near the surface are sampled finely. Vertices are projected onto the surface, normals are
 * the distance gradient, and ambient occlusion is measured along the normal. shade(p, n, ao, prim)
 * returns [r, g, b, roughness, bump] for each vertex (colours linear). Returns a BufferGeometry with
 * position, normal, color, uv (projected on the dominant axis, metres) and surf (roughness, bump).
 */
import * as THREE from 'three';

const CONE = 0, ELL = 1, BOX = 2, ECYL = 3;
/** Every primitive is S numbers in one Float64Array (the distance runs a million times a hand). */
const S = 32;
// layout: 0 type, 1 k, 2-4 bound centre, 5 bound radius, 6 has a matrix, 7-15 the matrix (rows), 16+ per type

export class SDF {
  constructor() { this.p = []; this.buf = null; }

  add(type, f, o, bc, br) {
    const q = { type, k: o.k ?? 0, zone: o.zone ?? 0, i: this.p.length, bound: { c: bc, r: br }, bx: bc.x, by: bc.y, bz: bc.z, br, f, mat: null, ...o.extra };
    if (o.frame) {
      const F = o.frame.elements;   // columns: the primitive's axes
      if (type === CONE) {
        // flatten across the frame's x axis: F * diag(1 / flat, 1, 1) * F^T, applied about a
        const s = 1 / (o.flat ?? 1), M = [];
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) M.push(F[r] * F[c] * s + F[3 + r] * F[3 + c] + F[6 + r] * F[6 + c]);
        q.mat = M; f.push(o.flat ?? 1);
      } else q.mat = [F[0], F[1], F[2], F[3], F[4], F[5], F[6], F[7], F[8]];   // world -> local (rows = the axes)
    } else if (type === CONE) f.push(1);
    this.p.push(q);
    this.buf = null;
    return q;
  }

  cone(a, b, r0, r1, o = {}) {
    const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, l2 = bx * bx + by * by + bz * bz, rr = r0 - r1;
    const f = [a.x, a.y, a.z, bx, by, bz, r0, r1, l2, rr, l2 - rr * rr, 1 / l2, Math.sign(rr) * rr * rr];
    return this.add(CONE, f, o, a.clone().add(b).multiplyScalar(0.5), a.distanceTo(b) / 2 + Math.max(r0, r1));
  }
  ellipsoid(c, r, o = {}) {
    return this.add(ELL, [c.x, c.y, c.z, 1 / r.x, 1 / r.y, 1 / r.z, Math.min(r.x, r.y, r.z)], o, c.clone(), Math.max(r.x, r.y, r.z));
  }
  box(c, h, round, o = {}) {
    return this.add(BOX, [c.x, c.y, c.z, h.x - round, h.y - round, h.z - round, round], o, c.clone(), h.length());
  }
  band(c, a, b, hz, round, o = {}) {
    const t = o.taper || 0;
    return this.add(ECYL, [c.x, c.y, c.z, a, b, hz, round, t], o, c.clone(), Math.sqrt((Math.max(a, b) * (1 + Math.abs(t))) ** 2 + hz * hz));
  }

  compile() {
    if (this.buf) return this.buf;
    const B = this.buf = new Float64Array(this.p.length * S);
    this.p.forEach((q, i) => {
      const o = i * S;
      B[o] = q.type; B[o + 1] = q.k; B[o + 2] = q.bx; B[o + 3] = q.by; B[o + 4] = q.bz; B[o + 5] = q.br;
      if (q.mat) { B[o + 6] = 1; q.mat.forEach((v, j) => { B[o + 7 + j] = v; }); }
      q.f.forEach((v, j) => { B[o + 16 + j] = v; });
    });
    this.all = Int32Array.from(this.p.map((q) => q.i));
    return B;
  }

  /** Distance from primitive i. */
  one(i, x, y, z) {
    const B = this.buf, o = i * S, type = B[o];
    if (type === CONE) {
      let px = x - B[o + 16], py = y - B[o + 17], pz = z - B[o + 18];
      const m = B[o + 6] === 1;
      if (m) {
        const lx = B[o + 7] * px + B[o + 8] * py + B[o + 9] * pz, ly = B[o + 10] * px + B[o + 11] * py + B[o + 12] * pz;
        pz = B[o + 13] * px + B[o + 14] * py + B[o + 15] * pz; px = lx; py = ly;
      }
      // iq's round cone
      const vx = B[o + 19], vy = B[o + 20], vz = B[o + 21], l2 = B[o + 24], a2 = B[o + 26], il2 = B[o + 27];
      const yy = px * vx + py * vy + pz * vz, zz = yy - l2;
      const qx = px * l2 - vx * yy, qy = py * l2 - vy * yy, qz = pz * l2 - vz * yy;
      const x2 = qx * qx + qy * qy + qz * qz, k = B[o + 28] * x2;
      let d;
      if ((zz > 0 ? 1 : zz < 0 ? -1 : 0) * a2 * zz * zz * l2 > k) d = Math.sqrt(x2 + zz * zz * l2) * il2 - B[o + 23];
      else if ((yy > 0 ? 1 : yy < 0 ? -1 : 0) * a2 * yy * yy * l2 < k) d = Math.sqrt(x2 + yy * yy * l2) * il2 - B[o + 22];
      else d = (Math.sqrt(x2 * a2 * il2) + yy * B[o + 25]) * il2 - B[o + 22];
      return d * B[o + 29];
    }
    let px = x - B[o + 16], py = y - B[o + 17], pz = z - B[o + 18];
    if (B[o + 6] === 1) {
      const lx = B[o + 7] * px + B[o + 8] * py + B[o + 9] * pz, ly = B[o + 10] * px + B[o + 11] * py + B[o + 12] * pz;
      pz = B[o + 13] * px + B[o + 14] * py + B[o + 15] * pz; px = lx; py = ly;
    }
    if (type === ELL) {
      const ix = B[o + 19], iy = B[o + 20], iz = B[o + 21];
      const ux = px * ix, uy = py * iy, uz = pz * iz;
      const k0 = Math.sqrt(ux * ux + uy * uy + uz * uz), wx = ux * ix, wy = uy * iy, wz = uz * iz;
      const k1 = Math.sqrt(wx * wx + wy * wy + wz * wz);
      return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -B[o + 22];
    }
    if (type === ECYL) {
      const hz = B[o + 21], rr = B[o + 22], s = 1 + B[o + 23] * pz / hz;
      const a = B[o + 19] * s - rr, b = B[o + 20] * s - rr, ex = px / a, ey = py / b;
      const e = (Math.sqrt(ex * ex + ey * ey) - 1) * (a < b ? a : b);
      const w = (pz < 0 ? -pz : pz) - hz + rr;
      const oe = e > 0 ? e : 0, ow = w > 0 ? w : 0, mx = e > w ? e : w;
      return Math.sqrt(oe * oe + ow * ow) + (mx < 0 ? mx : 0) - rr;
    }
    const qx = (px < 0 ? -px : px) - B[o + 19], qy = (py < 0 ? -py : py) - B[o + 20], qz = (pz < 0 ? -pz : pz) - B[o + 21];
    const ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0, oz = qz > 0 ? qz : 0;
    const mx = qx > qy ? (qx > qz ? qx : qz) : (qy > qz ? qy : qz);
    return Math.sqrt(ox * ox + oy * oy + oz * oz) + (mx < 0 ? mx : 0) - B[o + 22];
  }

  /** Smooth union of primitives (an Int32Array of indices), skipping any too far away to change it. */
  union(list, x, y, z) {
    const B = this.buf;
    let d = 1e9;
    for (let n = 0; n < list.length; n++) {
      const i = list[n], o = i * S, k = B[o + 1];
      if (d < 1e8) {
        const dx = x - B[o + 2], dy = y - B[o + 3], dz = z - B[o + 4];
        if (Math.sqrt(dx * dx + dy * dy + dz * dz) - B[o + 5] > d + k) continue;
      }
      const di = this.one(i, x, y, z);
      if (k > 0 && d < 1e8) {
        const hh = k - (d > di ? d - di : di - d);
        d = (d < di ? d : di) - (hh > 0 ? hh * hh / k * 0.25 : 0);
      } else if (di < d) d = di;
    }
    return d;
  }

  dist(x, y, z) { this.compile(); return this.union(this.all, x, y, z); }

  /** The primitive (its record) closest to a point. */
  nearest(x, y, z) {
    this.compile();
    let best = 0, bd = 1e9;
    for (let i = 0; i < this.p.length; i++) { const di = this.one(i, x, y, z); if (di < bd) { bd = di; best = i; } }
    return this.p[best];
  }
}

// tetrahedral gradient taps
const TET = [1, -1, -1, -1, -1, 1, -1, 1, -1, 1, 1, 1];
function gradient(f, x, y, z, e, out) {
  let gx = 0, gy = 0, gz = 0;
  for (let t = 0; t < 12; t += 3) { const v = f(x + TET[t] * e, y + TET[t + 1] * e, z + TET[t + 2] * e); gx += TET[t] * v; gy += TET[t + 1] * v; gz += TET[t + 2] * v; }
  return out.set(gx, gy, gz).normalize();
}

/** meshSDF, run to the end at once. */
export function meshSDF(sdf, min, max, h, shade) {
  const it = meshSDFSteps(sdf, min, max, h, shade);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}

/**
 * meshSDF as a generator: it yields every few thousand samples or vertices (a caller can spread the
 * work over idle time) and returns the geometry.
 */
export function* meshSDFSteps(sdf, min, max, h, shade) {
  sdf.compile();
  const f = (x, y, z) => sdf.dist(x, y, z);
  const nx = Math.ceil((max.x - min.x) / h) + 1, ny = Math.ceil((max.y - min.y) / h) + 1, nz = Math.ceil((max.z - min.z) / h) + 1;
  const sy = nx, sz = nx * ny;
  const val = new Float32Array(nx * ny * nz), exact = new Uint8Array(nx * ny * nz);
  const x0 = min.x, y0 = min.y, z0 = min.z;
  // Narrow band: a block whose centre is further from the surface than its half-diagonal (with a margin)
  // can't hold any of it, and takes the centre's value
  const B = 4, half = B * h * Math.sqrt(3) / 2 * 1.1 + h * 0.5;
  let work = 0;
  for (let bk = 0; bk < nz - 1; bk += B) {
    for (let bj = 0; bj < ny - 1; bj += B) for (let bi = 0; bi < nx - 1; bi += B) {
      const i1 = Math.min(bi + B, nx - 1), j1 = Math.min(bj + B, ny - 1), k1 = Math.min(bk + B, nz - 1);
      const c = f(x0 + (bi + i1) / 2 * h, y0 + (bj + j1) / 2 * h, z0 + (bk + k1) / 2 * h);
      const near = (c < 0 ? -c : c) < half;
      for (let k = bk; k <= k1; k++) for (let j = bj; j <= j1; j++) for (let i = bi; i <= i1; i++) {
        const n = i + j * sy + k * sz;
        if (exact[n]) continue;
        if (near) { val[n] = f(x0 + i * h, y0 + j * h, z0 + k * h); exact[n] = 1; work++; } else val[n] = c;
      }
    }
    if (work > 2500) { work = 0; yield; }
  }
  // Surface nets: one vertex per cell the surface crosses, at the mean of its edge crossings
  const cx = nx - 1, cy = ny - 1, cxy = cx * cy;
  const cvx = new Int32Array(cx * cy * (nz - 1)).fill(-1);
  const pos = [];
  const CO = [0, 1, sy, 1 + sy, sz, 1 + sz, sy + sz, 1 + sy + sz];
  const CX = [0, 1, 0, 1, 0, 1, 0, 1], CY = [0, 0, 1, 1, 0, 0, 1, 1], CZ = [0, 0, 0, 0, 1, 1, 1, 1];
  const E0 = [0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3], E1 = [1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const n0 = i + j * sy + k * sz;
      let neg = 0;
      for (let c = 0; c < 8; c++) { const v = cv[c] = val[n0 + CO[c]]; if (v < 0) neg++; }
      if (neg === 0 || neg === 8) continue;
      let ax = 0, ay = 0, az = 0, cnt = 0;
      for (let e = 0; e < 12; e++) {
        const a = E0[e], b = E1[e], v0 = cv[a], v1 = cv[b];
        if ((v0 < 0) === (v1 < 0)) continue;
        const t = v0 / (v0 - v1);
        ax += CX[a] + (CX[b] - CX[a]) * t; ay += CY[a] + (CY[b] - CY[a]) * t; az += CZ[a] + (CZ[b] - CZ[a]) * t; cnt++;
      }
      cvx[i + j * cx + k * cxy] = pos.length / 3;
      pos.push(x0 + (i + ax / cnt) * h, y0 + (j + ay / cnt) * h, z0 + (k + az / cnt) * h);
    }
  }
  yield;
  // Faces: a quad round every grid edge the surface crosses (the four cells sharing that edge)
  const idx = [];
  const d2 = (a, b) => { const dx = pos[a * 3] - pos[b * 3], dy = pos[a * 3 + 1] - pos[b * 3 + 1], dz = pos[a * 3 + 2] - pos[b * 3 + 2]; return dx * dx + dy * dy + dz * dz; };
  const quad = (a, b, c, d) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (d2(a, c) < d2(b, d)) idx.push(a, b, c, a, c, d); else idx.push(a, b, d, b, c, d);
  };
  // per axis: the sample step along it, and the cell steps along the two others
  const AX = [[1, cx, cxy, nx - 1, ny, nz], [sy, cxy, 1, ny - 1, nz, nx], [sz, 1, cx, nz - 1, nx, ny]];
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const n = i + j * sy + k * sz, v = val[n], P = [i, j, k];
      for (let a = 0; a < 3; a++) {
        const pa = P[a], pb = P[(a + 1) % 3], pc = P[(a + 2) % 3];
        if (pa >= AX[a][3] || pb < 1 || pc < 1 || pb >= AX[a][4] - 1 || pc >= AX[a][5] - 1) continue;
        const w = val[n + AX[a][0]];
        if ((v < 0) === (w < 0)) continue;
        const db = AX[a][1], dc = AX[a][2];
        const c11 = i + j * cx + k * cxy;
        const c10 = c11 - dc, c01 = c11 - db, c00 = c11 - db - dc;
        if (v < 0) quad(cvx[c00], cvx[c10], cvx[c11], cvx[c01]); else quad(cvx[c01], cvx[c11], cvx[c10], cvx[c00]);
      }
    }
    if (k % 8 === 7) yield;
  }
  // Project onto the surface (gradient from the grid), normals from the exact gradient, occlusion
  // along the normal, then the caller's shading
  const n = pos.length / 3;
  const nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), surf = new Float32Array(n * 2);
  const g = new THREE.Vector3(), pv = new THREE.Vector3();
  const e = h * 0.2;
  const at = (i, j, k) => val[Math.min(nx - 1, Math.max(0, i)) + Math.min(ny - 1, Math.max(0, j)) * sy + Math.min(nz - 1, Math.max(0, k)) * sz];
  for (let v = 0; v < n; v++) {
    let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    {
      const i = Math.round((x - x0) / h), j = Math.round((y - y0) / h), k = Math.round((z - z0) / h);
      g.set(at(i + 1, j, k) - at(i - 1, j, k), at(i, j + 1, k) - at(i, j - 1, k), at(i, j, k + 1) - at(i, j, k - 1)).normalize();
      const d = f(x, y, z), s = Math.max(-h, Math.min(h, d));
      x -= g.x * s; y -= g.y * s; z -= g.z * s;
    }
    gradient(f, x, y, z, e, g);
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
    nor[v * 3] = g.x; nor[v * 3 + 1] = g.y; nor[v * 3 + 2] = g.z;
    let occ = 0;
    for (let s = 1; s <= 3; s++) {
      const t = s * 0.0045;
      occ += (t - f(x + g.x * t, y + g.y * t, z + g.z * t)) / (1 << s);
    }
    const ao = Math.max(0.3, Math.min(1, 1 - occ * 95));
    pv.set(x, y, z);
    const [r, gg, b, rough, bump] = shade(pv, g, ao, sdf.nearest(x, y, z));
    col[v * 3] = r; col[v * 3 + 1] = gg; col[v * 3 + 2] = b;
    surf[v * 2] = rough; surf[v * 2 + 1] = bump;
    const ax = Math.abs(g.x), ay = Math.abs(g.y), az = Math.abs(g.z);
    if (ax >= ay && ax >= az) { uv[v * 2] = z; uv[v * 2 + 1] = y; } else if (ay >= az) { uv[v * 2] = x; uv[v * 2 + 1] = z; } else { uv[v * 2] = x; uv[v * 2 + 1] = y; }
    if (v % 700 === 699) yield;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('surf', new THREE.BufferAttribute(surf, 2));
  geo.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
  geo.computeBoundingSphere();
  return geo;
}

/**
 * A MeshStandardMaterial that reads a per-vertex `surf` attribute: x scales the roughness, y the bump
 * (leather patches are smoother and flatter than the fabric round them, in the same mesh).
 */
export function surfMaterial(params) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...params });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 surf;\nvarying vec2 vSurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSurf;')
      .replace('#include <bumpmap_pars_fragment>', THREE.ShaderChunk.bumpmap_pars_fragment.replace(/bumpScale \*/g, 'bumpScale * vSurf.y *'))
      .replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment.replace('float roughnessFactor = roughness;', 'float roughnessFactor = roughness * vSurf.x;'));
  };
  m.customProgramCacheKey = () => 'surf';
  return m;
}
