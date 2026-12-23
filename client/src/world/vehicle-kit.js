/**
 * Parts for vehicles, shared by both maps. A vehicle is a side silhouette with its wheel arches cut out
 * (`bodyGeo`) and parts laid on it. Looks only: the caller places the colliders (`f.col`).
 *
 * Every part is placed in a local frame `f` (B.frame, or `groupFrame` for a vehicle posed as a three.js
 * group): the front faces -Z, X is across, heights are from the ground. `s` is the side (-1 or 1).
 *
 * API: kitMats() -> { paint, glass, gloss (a car's lacquer), lens } (plain paint: the world's `paint` texture looks like concrete on big
 *        panels; dark glass that mirrors the sky),
 *      bodyGeo(key, w, top, yb, arches, o), skirts(f, w, y0, y1, z0, z1, arches, tint),
 *      wheel(f, M, x, z, r, w, o), axle(f, M, z, o) (a pair of wheels and the dark well between them),
 *      cab(f, M, o) (a cab-over truck's cab), screen(f, M, a, b, w, o), slab(f, key, pts, w, mat, o),
 *      bar(f, a, b, t, mat, o), rails(f, M, pts, o), lamp(f, M, x, y, z, w, h, kind, o), beacon, mirror,
 *      louvres, shutter, seam(f, x, y, z, sx, sy, sz), plate(f, M, y, z, dir), genset(f, M, o) (a canopied
 *      generator), groupFrame(group)
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';

const c0 = { cast: false };
const BLACK = 0x17191c, SEAM = 0x2a2d31;

let shared = null;
export function kitMats() {
  if (shared) return shared;
  shared = {
    paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08 }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x1b242c, roughness: 0.1, metalness: 0.65 }),
    gloss: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.18 }),
    lens: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, metalness: 0.5 })
  };
  shared.paint.envMapIntensity = 0.6;
  shared.glass.envMapIntensity = 1.1;
  return shared;
}

/** A frame over a three.js group (for a vehicle that lies on its side): same `vis` as B.frame's. */
export function groupFrame(group) {
  return {
    vis(geo, mat, x, y, z, o = {}) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
      m.scale.set(o.sx || 1, o.sy || 1, o.sz || 1);
      m.userData = { tint: o.tint, cast: o.cast, uv: o.uv, keepUV: o.keepUV, ao: o.ao };
      group.add(m);
    }
  };
}

const BEVEL = 0.04;
/**
 * A body from its side: `top` is the outline [[z, y], ...] from the front's lower corner over the roof to the
 * rear's lower corner (z rising), closed along y = yb with an arch at each [z, r, cy]. w: the width.
 * o: bevel, taper [y0, y1, k] (the sides lean in by k of the width between two heights), ends [from, k]
 * (they close in by k toward both ends, from |z - middle| = from), crease (degrees).
 */
export function bodyGeo(key, w, top, yb, arches = [], o = {}) {
  return Assets.getGeo(`vb_${key}`, () => {
    const pts = top.map((p) => [...p]), z0 = top[0][0], z1 = top[top.length - 1][0];
    [...arches].sort((a, b) => b[0] - a[0]).forEach(([z, r, cy]) => {
      const a0 = Math.asin(Math.max(-1, Math.min(1, (yb - cy) / r))), n = 8;
      for (let i = 0; i <= n; i++) {
        const a = a0 + (Math.PI - 2 * a0) * (i / n);
        pts.push([Math.max(z0, Math.min(z1, z + Math.cos(a) * r)), cy + Math.sin(a) * r]);
      }
    });
    // (extruded along X, its outline grown by three quarters of the bevel; one bevel step, its normals smoothed)
    const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), b = o.bevel ?? BEVEL, depth = w - 2 * b;
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b * 0.75, bevelSegments: 1 });
    g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2);
    const P = g.attributes.position;
    const mid = (z0 + z1) / 2, half = (z1 - z0) / 2;
    for (let i = 0; i < P.count; i++) {
      let x = P.getX(i); const y = P.getY(i), z = P.getZ(i);
      x *= lean(y, o.taper);
      if (o.ends) { const t = Math.max(0, (Math.abs(z - mid) - o.ends[0]) / (half - o.ends[0])); x *= 1 - o.ends[1] * t * t; }
      P.setX(i, x);
    }
    return Assets.creaseNormals(g, o.crease ?? 35);
  });
}
const lean = (y, t) => (t ? 1 - t[2] * Math.min(1, Math.max(0, (y - t[0]) / (t[1] - t[0]))) : 1);

/** A slab of outline `pts` through the whole width: one piece shows on both sides (side windows, stripes). */
export function slab(f, key, pts, w, mat, o = {}) {
  const geo = bodyGeo(`s_${key}`, w, pts, pts[0][1], [], { bevel: 0, taper: o.taper, crease: 10 });
  f.vis(geo, mat, 0, 0, 0, { ...c0, ...o });
}

/** Darker lower panels between the wheel arches, 12 mm proud of the sides. */
export function skirts(f, w, y0, y1, z0, z1, arches, tint) {
  let z = z0;
  const piece = (a, b) => { if (b - a > 0.08) [-1, 1].forEach((s) => f.vis(Assets.boxGeo(0.03, y1 - y0, +(b - a).toFixed(3)), kitMats().paint, s * (w / 2 - 0.003), (y0 + y1) / 2, (a + b) / 2, { ...c0, tint })); };
  [...arches].sort((a, b) => a[0] - b[0]).forEach(([az, r]) => { piece(z, az - r - 0.03); z = az + r + 0.03; });
  piece(z, z1);
}

export const seam = (f, x, y, z, sx, sy, sz, tint = SEAM) => f.vis(Assets.boxGeo(sx, sy, sz), kitMats().paint, x, y, z, { ...c0, tint });

/** A straight bar from a to b, t thick. */
export function bar(f, a, b, t, mat, o = {}) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
  f.vis(Assets.boxGeo(t, o.h || t, +L.toFixed(3)), mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2,
    { ...o, ry: Math.atan2(d[0], d[2]), rx: -Math.asin(d[1] / L) });
}
/** A handrail through points: posts from o.y0 up to each point, a top and a middle rail between them. */
export function rails(f, M, pts, o = {}) {
  const tint = { tint: o.tint ?? 0xd9a520 }, t = o.t || 0.035, y0 = o.y0;
  pts.forEach((p) => f.vis(Assets.boxGeo(t, +(p[1] - y0).toFixed(3), t), kitMats().paint, p[0], (p[1] + y0) / 2, p[2], { ...c0, ...tint }));
  for (let i = 1; i < pts.length; i++) {
    bar(f, pts[i - 1], pts[i], t, kitMats().paint, tint);
    const half = ([x, y, z]) => [x, (y + y0) / 2, z];
    bar(f, half(pts[i - 1]), half(pts[i]), t * 0.8, kitMats().paint, { ...c0, ...tint });
  }
}

// ---------------------------------------------------------------------------
// Wheels
// ---------------------------------------------------------------------------
const spun = (key, pts, seg) => Assets.getGeo(key, () => Assets.creaseNormals(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg).toNonIndexed(), 40));
/** A wheel centred at (x, z), its hub facing away from the middle: tyre, dished rim, hub and its nuts (about 300 triangles at most). */
export function wheel(f, M, x, z, r, w, o = {}) {
  const s = o.s || (x < 0 ? -1 : 1), seg = r < 0.28 ? 10 : r < 0.4 ? 14 : 18, k = `${r}_${w}`, h = w / 2, turn = { rz: -s * Math.PI / 2 }, y = o.y ?? r;
  f.vis(spun(`vt_${k}`, [[r * 0.55, -h], [r, -h * 0.75], [r, h * 0.75], [r * 0.92, h], [r * 0.6, h * 0.95]], seg), M.rubber, x, y, z, turn);
  if (o.bare) { f.vis(Assets.cylGeo(r * 0.55, r * 0.55, w * 0.7, 10), M.steel, x, y, z, { ...turn, tint: 0x3a332d }); return; }
  f.vis(spun(`vr_${k}`, [[r * 0.61, h * 0.88], [r * 0.5, h * 0.3], [r * 0.24, h * 0.42], [r * 0.2, h * 0.85], [0.001, h * 0.9]], seg), kitMats().paint, x, y, z, { ...turn, ...c0, tint: o.spokes ? 0x33373b : o.rim ?? 0xaeb4ba });
  for (let i = 0; i < (o.spokes || 0); i++) {   // (dark between them)
    const a = i * Math.PI * 2 / o.spokes + 0.3;
    f.vis(Assets.chamferBox(0.03, r * 0.34, r * 0.17, 0.008), kitMats().paint, x + s * h * 0.6, y + Math.cos(a) * r * 0.36, z + Math.sin(a) * r * 0.36, { ...c0, rx: a, tint: o.rim ?? 0xaeb4ba });
  }
  if (r >= 0.4) for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + 0.3;
    f.vis(Assets.boxGeo(0.03, r * 0.07, r * 0.07), kitMats().paint, x + s * h * 0.42, y + Math.sin(a) * r * 0.34, z + Math.cos(a) * r * 0.34, { ...c0, tint: 0x4b5056 });
  }
}
/** Both wheels of an axle at z, their outer faces at o.x from the middle, and the dark well that fills the arch between them. */
export function axle(f, M, z, o) {
  const { x, r, w } = o;
  [-1, 1].forEach((s) => wheel(f, M, s * (x - w / 2), z, r, w, o));
  if (o.arch) {
    const inner = 2 * (x - w) - 0.06, top = r + o.arch + 0.03;
    f.vis(Assets.boxGeo(+inner.toFixed(3), +(top - o.yb).toFixed(3), +(2 * o.arch + 0.1).toFixed(3)), M.dark, 0, (top + o.yb) / 2, z, c0);
  }
  f.vis(Assets.cylGeo(0.05, 0.05, +(2 * x - w).toFixed(3), 6), M.dark, 0, o.y ?? r, z, { rz: Math.PI / 2, ...c0 });
}

// ---------------------------------------------------------------------------
// Glass, lamps, fittings
// ---------------------------------------------------------------------------
/** A window on a slope from a = [z, y] up to b, w wide; o.dir: -1 faces the front, 1 the rear; o.split: a centre post. */
export function screen(f, M, a, b, w, o = {}) {
  const dir = o.dir || -1, dz = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dz, dy), rx = Math.atan2(dz, dy), out = o.out ?? BEVEL * 0.75;
  const ny = -dir * Math.sin(rx), nz = dir * Math.cos(rx), cz = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
  const put = (ww, h, mat, d, x = 0, opt = {}) => f.vis(Assets.boxGeo(+ww.toFixed(3), +h.toFixed(3), 0.03), mat, x, cy + ny * (out + d - 0.015), cz + nz * (out + d - 0.015), { ...c0, rx, ...opt });
  put(w, L, kitMats().paint, 0.006, 0, { tint: BLACK });
  put(w - 0.09, L - 0.09, o.burnt ? M.dark : kitMats().glass, 0.014);
  if (o.split) put(0.05, L - 0.09, kitMats().paint, 0.022, 0, { tint: BLACK });
  if (o.wipers) [-1, 1].forEach((s) => f.vis(Assets.boxGeo(+(w * 0.3).toFixed(3), 0.018, 0.02), M.dark, s * w * 0.2, a[1] + 0.09 + ny * (out + 0.025), a[0] + dz * 0.09 / dy + nz * (out + 0.025), { ...c0, rz: s * 0.16 }));
}

const LAMPS = { head: 0xf2f4f5, amber: 0xf08a1c, red: 0xc4241c, white: 0xe8ebee };
/** A lamp in a dark bezel, facing dir (-1 front, 1 rear), or sideways with o.side. */
export function lamp(f, M, x, y, z, w, h, kind, o = {}) {
  const d = o.dir || -1;
  f.vis(Assets.boxGeo(w + 0.03, h + 0.03, 0.03), M.dark, x, y, z, c0);
  f.vis(Assets.boxGeo(w, h, 0.03), o.dead ? M.deadLamp : kitMats().paint, x, y, z + d * 0.01, { ...c0, tint: o.dead ? undefined : LAMPS[kind] });
}
/** A warning beacon on a roof at y. */
export function beacon(f, M, x, y, z, tint = 0xf08a1c) {
  f.vis(Assets.cylGeo(0.075, 0.085, 0.04, 10), M.dark, x, y + 0.02, z, c0);
  f.vis(Assets.cylGeo(0.05, 0.065, 0.12, 10), kitMats().paint, x, y + 0.1, z, { ...c0, tint });
}
/** A door mirror on its arm, out from x on side s. */
export function mirror(f, M, x, y, z, s, h = 0.34) {
  bar(f, [x, y + h * 0.3, z], [x + s * 0.16, y + h * 0.3, z - 0.06], 0.025, M.dark, c0);
  f.vis(Assets.chamferBox(0.15, h, 0.07, 0.02), M.dark, x + s * 0.2, y, z - 0.06, c0);
  f.vis(Assets.boxGeo(0.12, h - 0.06, 0.01), M.chrome, x + s * 0.2, y, z - 0.021, c0);
}
/** A dark grille with n slats, w wide and h high; ry turns it (0 faces +Z and -Z alike). */
export function louvres(f, M, x, y, z, w, h, n = 5, o = {}) {
  const ry = o.ry || 0;
  f.vis(Assets.boxGeo(w, h, 0.02), M.dark, x, y, z, { ...c0, ry });
  for (let i = 0; i < n; i++) f.vis(Assets.boxGeo(w - 0.04, +(h / n * 0.42).toFixed(3), 0.035), kitMats().paint, x, y - h / 2 + (i + 0.5) * h / n, z, { ...c0, ry, tint: o.tint ?? 0x565c63 });
}
/** A roller shutter on a side (its slats as thin lines), x: the side's face. */
export function shutter(f, M, x, y, z, w, h, tint = 0xb4b9be) {
  f.vis(Assets.boxGeo(0.024, h + 0.06, w + 0.06), kitMats().paint, x, y, z, { ...c0, tint: 0x3a3f45 });
  f.vis(Assets.boxGeo(0.034, h, w), kitMats().paint, x, y, z, { ...c0, tint });
  const n = Math.round(h / 0.16);
  for (let i = 1; i < n; i++) f.vis(Assets.boxGeo(0.04, 0.012, w - 0.02), kitMats().paint, x, y - h / 2 + i * h / n, z, { ...c0, tint: 0x6b7178 });
  f.vis(Assets.boxGeo(0.06, 0.03, 0.22), M.dark, x, y - h / 2 + 0.07, z, c0);
}
/** A number plate (blank) facing dir. */
export function plate(f, M, y, z, dir = -1) {
  f.vis(Assets.boxGeo(0.54, 0.13, 0.02), M.dark, 0, y, z, c0);
  f.vis(Assets.boxGeo(0.5, 0.1, 0.02), kitMats().paint, 0, y, z + dir * 0.005, { ...c0, tint: 0xd9dbd6 });
}

// ---------------------------------------------------------------------------
// The cab of a truck
// ---------------------------------------------------------------------------
/**
 * A cab-over cab from z0 (front) to z1, y0 to y1, w wide: raked windscreen, side windows, door seams, grille,
 * bumper with lamps, steps and mirrors. o: key (one per shape), tint, rake, belt (the windows' foot), arches,
 * trim (the bumper's and grille's colour), flat (army: flat split windscreen, round lamps, no chrome), beacon.
 */
export function cab(f, M, o) {
  const { key, z0, z1, y0, y1, w, tint } = o, rake = o.rake ?? 0.2, belt = o.belt ?? y0 + (y1 - y0) * 0.54, P = kitMats().paint;
  const trim = o.trim ?? 0x34393f, face = z0 - 0.03, zr = z1 - 0.2;
  f.vis(bodyGeo(`cab_${key}`, w, [[z0 + 0.04, y0], [z0, y0 + 0.2], [z0, belt], [z0 + rake, y1 - 0.1], [z0 + rake + 0.14, y1], [z1 - 0.05, y1], [z1, y1 - 0.05], [z1, y0]], y0, o.arches), P, 0, 0, 0, { tint });
  const at = (y, d) => z0 + rake * (y - belt) / (y1 - 0.1 - belt) + d;   // (the slope of the front at height y)
  screen(f, M, [at(belt + 0.02, 0), belt + 0.02], [at(y1 - 0.12, 0), y1 - 0.12], w - 0.16, { split: o.flat, wipers: true });
  // Side windows in their frames, the door's seams, handle and step
  const wy = y1 - 0.16;
  const win = (d) => [[at(belt, 0.16 - d), belt + 0.05 - d], [at(wy, 0.16 - d), wy + d], [zr + d, wy + d], [zr + d, belt + 0.05 - d]];
  slab(f, `cabf_${key}`, win(0.035), w + 0.012, P, { tint: BLACK });
  slab(f, `cabg_${key}`, win(0), w + 0.024, kitMats().glass);
  [-1, 1].forEach((s) => {
    const sx = s * (w / 2 + 0.002), fz = z0 + 0.09;
    const foot = o.sill ?? y0 + 0.08;
    [[fz, belt], [zr + 0.09, y1 - 0.1]].forEach(([z, t]) => seam(f, sx, (foot + t) / 2, z, 0.012, +(t - foot).toFixed(3), 0.014));
    seam(f, sx, foot, (fz + zr + 0.09) / 2, 0.012, 0.014, +(zr + 0.09 - fz).toFixed(3));
    f.vis(Assets.boxGeo(0.035, 0.035, 0.16), M.dark, sx + s * 0.012, belt - 0.1, zr - 0.06, c0);
    mirror(f, M, s * (w / 2), belt + 0.34, at(belt + 0.4, 0.12), s, o.mirror || 0.36);
    lamp(f, M, s * (w / 2 - 0.3), y0 + (o.lampY ?? 0.3), face - 0.02, o.flat ? 0.2 : 0.34, 0.18, 'head', { dead: o.flat });
    lamp(f, M, s * (w / 2 - 0.06), y0 + (o.lampY ?? 0.3), face - 0.02, 0.07, 0.16, 'amber');
  });
  // Grille and bumper
  const gy = (y0 + 0.42 + belt - 0.06) / 2, gh = +(belt - 0.06 - y0 - 0.42).toFixed(3);
  if (gh > 0.12) louvres(f, M, 0, gy, face - 0.004, w * 0.62, gh, Math.max(3, Math.round(gh / 0.09)), { tint: trim });
  f.vis(Assets.chamferBox(w + 0.02, 0.26, 0.2, 0.04), P, 0, y0 + 0.07, z0 + 0.02, { tint: trim });
  plate(f, M, y0 + 0.07, z0 - 0.09);
  if (o.beacon !== false) beacon(f, M, w * 0.28, y1 + 0.03, z0 + rake + 0.4);
}

/**
 * A generator under its canopy, len long and w wide from y0 to y1: sloped shoulders, louvred doors, a control
 * panel on the +X side, the exhaust and a lifting eye. o: key, tint, band (a coloured stripe).
 */
export function genset(f, M, o) {
  const { key, w, len, y0, y1, tint } = o, P = kitMats().paint, h = len / 2, H = y1 - y0;
  f.vis(Assets.boxGeo(w, 0.12, len + 0.02), P, 0, y0 + 0.03, 0, { tint: 0x3b4046 });   // (1 cm past the body's ends)
  f.vis(bodyGeo(`gen_${key}`, w - 0.04, [[-h + 0.03, y0 + 0.08], [-h + 0.03, y1 - H * 0.22], [-h + 0.2, y1], [h - 0.2, y1], [h - 0.03, y1 - H * 0.22], [h - 0.03, y0 + 0.08]], y0 + 0.08, [], { taper: [y1 - H * 0.2, y1, 0.14] }), P, 0, 0, 0, { tint });
  [-1, 1].forEach((s) => {
    const x = s * (w / 2 - 0.018);
    if (o.band) f.vis(Assets.boxGeo(0.014, 0.1, len - 0.14), P, x, y0 + 0.2, 0, { ...c0, tint: o.band });
    louvres(f, M, x, y0 + H * 0.52, -len * 0.26, len * 0.34, H * 0.36, 5, { ry: Math.PI / 2 });
    [-0.02, 0.3].forEach((k) => seam(f, x, y0 + H * 0.5, len * k, 0.014, H * 0.52, 0.014));
    f.vis(Assets.boxGeo(0.04, 0.12, 0.04), M.dark, x, y0 + H * 0.5, len * 0.26, c0);
  });
  const px = w / 2 - 0.012, pz = len * 0.13;
  f.vis(Assets.boxGeo(0.02, H * 0.36, len * 0.2), M.dark, px, y0 + H * 0.54, pz, c0);
  [0xe4e6e4, 0xe4e6e4, 0x2f9e4f, 0xc4241c].forEach((t, i) => f.vis(Assets.cylGeo(0.035, 0.035, 0.02, 10), P, px + 0.012, y0 + H * (i < 2 ? 0.62 : 0.46), pz + (i % 2 ? 1 : -1) * len * 0.045, { ...c0, rz: Math.PI / 2, tint: t }));
  f.vis(Assets.cylGeo(0.045, 0.045, 0.22, 10), M.steel, w * 0.22, y1 + 0.08, -len * 0.3, { tint: 0x6b5a4c });
  f.vis(Assets.boxGeo(0.05, 0.06, 0.3), M.steel, 0, y1 + 0.03, 0, { tint: 0x8d939a });
}
