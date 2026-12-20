/**
 * The A350's seats, all facing +X: economy (3-3-3) and premium economy (2-3-2) in rows, and the business
 * suites (1-2-1), shells that wrap round a wide seat with a console, an ottoman and a big screen.
 * Each group is one collider block as high as its backs (crouch cover; jump over them), and every class
 * leaves the aisles (|z| 0.69..1.55) free: they are the bots' routes.
 *
 * API: rows(B, m, CLASS, x0, x1), suites(B, m, x0, x1), ECONOMY, PREMIUM, slab(...)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { seatShade } from './ground-shadows.js';
import { F, liningHalf } from './hull.js';

/** Seen from the apron (a low camera) only what stands above this shows, over the windows' sills and the floor: the rest is hidden then (`deck`). */
const LAP = F + 0.72;
const inner = { groundY: F, cast: false, ao: false, deck: LAP };

/**
 * A cushion: a rounded rectangle a x b, t thick, its edges softened. axis 'x': thin along x (a back:
 * a across, b up); 'y': lying flat (a along x, b across); 'z': thin across (a along x, b up).
 * There are hundreds of each, so the rounding follows `soft`: plain edges at 6 mm and under, fine corners
 * only on the cushions.
 */
export function slab(a, b, t, r, axis = 'x', soft = 0.018) {
  return Assets.getGeo(`slab_${a}_${b}_${t}_${r}_${axis}_${soft}`, () => {
    const bevel = soft > 0.007, e = bevel ? Math.min(soft, t * 0.4) : 0, w = a / 2 - e, h = b / 2 - e, q = Math.min(r, w, h), s = new THREE.Shape();
    s.moveTo(-w + q, -h); s.lineTo(w - q, -h); s.quadraticCurveTo(w, -h, w, -h + q); s.lineTo(w, h - q); s.quadraticCurveTo(w, h, w - q, h);
    s.lineTo(-w + q, h); s.quadraticCurveTo(-w, h, -w, h - q); s.lineTo(-w, -h + q); s.quadraticCurveTo(-w, -h, -w + q, -h);
    const g = Assets.creaseNormals(new THREE.ExtrudeGeometry(s, { depth: t - 2 * e, bevelEnabled: bevel, bevelThickness: e, bevelSize: e, bevelSegments: 1, curveSegments: soft > 0.03 ? 3 : soft > 0.015 ? 2 : 1 }).translate(0, 0, -(t - 2 * e) / 2), 80);
    return axis === 'x' ? g.rotateY(Math.PI / 2) : axis === 'y' ? g.rotateX(Math.PI / 2) : g;
  });
}

// ---------------------------------------------------------------------------
// Economy and premium economy
// ---------------------------------------------------------------------------
/** Economy: 3-3-3 at 31 in pitch; premium economy: 2-3-2 at 38 in, wider, with leg rests. */
export const ECONOMY = { name: 'eco', pitch: 0.79, mid: [-0.63, 0.63, 3], outer: [1.56, 2.78, 3], pan: 0.46, back: 0.78, recline: 0.2, fabric: 0x2f4c84, alt: 0x50699c, head: 0x22385f, shell: 0xc3c6c9, screen: [0.29, 0.18] };
export const PREMIUM = { name: 'pe', pitch: 0.97, mid: [-0.69, 0.69, 3], outer: [1.6, 2.72, 2], pan: 0.5, back: 0.86, recline: 0.24, fabric: 0x293b66, alt: 0x3a5084, head: 0x1f2e52, shell: 0xd6d3cb, screen: [0.36, 0.22], legrest: true };

/** Rows of seat groups between x0 and x1; one collider block per group. */
export function rows(B, m, c, x0, x1) {
  if (x1 - x0 < 0.8) return;
  const outerAt = (x) => Math.min(c.outer[1], liningHalf(x, F + 0.55) - 0.03);
  // Blocks: the middle group and both window groups (as wide as the narrowest row in the run)
  const o1 = Math.min(outerAt(x0), outerAt(x1));
  B.collider((x0 + x1) / 2, F + 0.58, 0, x1 - x0, 1.16, c.mid[1] - c.mid[0], 0, { surface: 'fabric', map: false });
  [-1, 1].forEach((s) => B.collider((x0 + x1) / 2, F + 0.58, s * (c.outer[0] + o1) / 2, x1 - x0, 1.16, o1 - c.outer[0], 0, { surface: 'fabric', map: false }));
  for (let x = x1 - c.pan / 2 - 0.12; x > x0 + 0.25; x -= c.pitch) {
    const outer = Math.round(outerAt(x) * 50) / 50;
    group(B, m, c, x, 0, c.mid[1] - c.mid[0], c.mid[2]);
    [-1, 1].forEach((s) => group(B, m, c, x, s * (c.outer[0] + outer) / 2, outer - c.outer[0], c.outer[2]));
  }
}

function group(B, m, c, x, z, width, n) {
  seatShade(B, x, F, z, c.pitch, width);
  const sw = Math.round((width / n) * 100) / 100, k = seatKit(n, sw, c);
  const tint = Assets.hash(Math.round(x * 3), Math.round(z * 3), 7) < 0.15 ? c.alt : c.fabric;
  B.vis(k.fabric, m.seat, x, F, z, { tint, ...inner });
  B.vis(k.head, m.seat, x, F, z, { tint: c.head, ...inner });
  B.vis(k.shell, m.plastic, x, F, z, { tint: c.shell, ...inner });
  B.vis(k.cover, m.cover, x, F, z, { ...inner, keepUV: true });
  B.vis(k.metal, m.alu, x, F, z, inner);
  B.vis(k.dark, m.dark, x, F, z, { tint: 0x24272b, ...inner });
  B.vis(k.screen, m.screen, x, F, z, { cast: false, keepUV: true });
}

const coverGeo = (w, h) => Assets.getGeo(`a350Cover_${w}_${h}`, () => new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2));
const screenGeo = (w, h) => Assets.getGeo(`a350Screen_${w}_${h}`, () => new THREE.PlaneGeometry(w, h).rotateY(-Math.PI / 2));

/** One seat group's geometry per material (facing +X, centred, on y = 0), cached by size. */
function seatKit(n, sw, c) {
  const PARTS = ['fabric', 'head', 'shell', 'cover', 'metal', 'dark', 'screen'];
  let built = null;
  const build = () => {
    if (built) return built;
    const P = Object.fromEntries(PARTS.map((p) => [p, []]));
    const put = (part, geo, x, y, z, rz = 0) => P[part].push({ geo, matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)), new THREE.Vector3(1, 1, 1)) });
    const W = n * sw, th = c.recline, bh = c.back, bx = -c.pan / 2 + 0.05, by = 0.5;
    // A point h up the back and d ahead of its middle plane
    const onBack = (part, geo, h, d, z) => put(part, geo, bx - h * Math.sin(th) + d * Math.cos(th), by + h * Math.cos(th) + d * Math.sin(th), z, th);
    const [tw, ts] = c.screen;
    for (let k = 0; k < n; k++) {
      const z = -W / 2 + sw * (k + 0.5), w = +(sw - 0.06).toFixed(3);
      // The cushion (dipping to the back), the back's cushion, the headrest with its cloth
      put('fabric', slab(c.pan, w, 0.13, 0.07, 'y', 0.03), 0.03, 0.445, z, 0.06);
      onBack('fabric', slab(w, bh - 0.16, 0.11, 0.07, 'x', 0.028), (bh - 0.16) / 2, 0, z);
      onBack('head', slab(+(w - 0.03).toFixed(3), 0.23, 0.1, 0.07, 'x', 0.028), bh - 0.1, 0.02, z);
      onBack('cover', coverGeo(+(w * 0.56).toFixed(3), 0.15), bh - 0.095, 0.0725, z);
      // Behind: the pale shell with its rounded shoulders, the screen in its black frame, tray and pocket
      onBack('shell', slab(+(sw - 0.025).toFixed(3), bh + 0.03, 0.05, 0.1), bh / 2 + 0.02, -0.075, z);
      onBack('dark', slab(tw + 0.05, ts + 0.05, 0.02, 0.025, 'x', 0.004), bh - 0.2, -0.103, z);
      onBack('screen', screenGeo(tw, ts), bh - 0.2, -0.1145, z);
      onBack('shell', slab(+(w - 0.02).toFixed(3), 0.24, 0.025, 0.03, 'x', 0.006), bh - 0.5, -0.108, z);
      onBack('dark', Assets.boxGeo(0.012, 0.018, 0.07), bh - 0.39, -0.124, z);
      onBack('dark', Assets.boxGeo(0.02, 0.14, +(w - 0.06).toFixed(3)), 0.1, -0.102, z);
      if (c.legrest) put('fabric', slab(w, 0.32, 0.08, 0.05, 'x', 0.02), c.pan / 2 + 0.05, 0.29, z, -0.25);
    }
    // Armrests (a dark pad on a pale arm); the end ones closed down to the cushion
    for (let k = 0; k <= n; k++) {
      const end = k === 0 || k === n, z = -W / 2 + sw * k + (k === 0 ? 0.025 : k === n ? -0.025 : 0);
      put('shell', slab(0.42, 0.06, 0.05, 0.028, 'z', 0.006), -0.02, 0.645, z);
      put('dark', slab(0.34, 0.05, 0.016, 0.02, 'y', 0.005), -0.005, 0.68, z);
      if (end) put('shell', slab(0.3, 0.24, 0.035, 0.05, 'z', 0.006), -0.08, 0.5, z);
      else put('shell', Assets.boxGeo(0.06, 0.18, 0.035), -0.2, 0.56, z);
    }
    [-W / 2 + sw * 0.6, W / 2 - sw * 0.6].forEach((z) => {
      put('metal', Assets.boxGeo(0.04, 0.42, 0.04), 0.15, 0.21, z);
      put('metal', Assets.boxGeo(0.04, 0.46, 0.04), -0.17, 0.21, z, -0.35);
      put('metal', Assets.boxGeo(0.56, 0.03, 0.05), 0, 0.015, z);
    });
    put('metal', Assets.boxGeo(0.05, 0.05, W - 0.06), 0.08, 0.37, 0);
    put('metal', Assets.boxGeo(0.05, 0.05, W - 0.06), -0.16, 0.37, 0);
    built = P;
    return P;
  };
  return Object.fromEntries(PARTS.map((p) => [p, Assets.getGeo(`a350Seats_${c.name}_${n}_${sw}_${p}`, () => {
    const geo = Assets.mergeGeometries(build()[p]);
    if (p === 'fabric' || p === 'shell') shadeSeat(geo, n, sw);
    return geo;
  })]));
}

// Bake into each cached seat kit, before the row tint is applied. The end facing the aisle
// gets more light than the narrow gaps, and the pan darkens as it meets the reclined back.
function shadeSeat(geo, n, sw) {
  const pos = geo.attributes.position, shade = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i) + n * sw / 2;
    const seam = Math.round(z / sw);
    const gap = seam > 0 && seam < n ? Math.max(0, 1 - Math.abs(z - seam * sw) / 0.11) : 0;
    const low = THREE.MathUtils.clamp((1.17 - y) / 0.68, 0, 1);
    const crease = low * THREE.MathUtils.clamp((0.18 - x) / 0.35, 0, 1);
    shade[i] = (1 - 0.42 * gap) * (1 - 0.28 * low - 0.34 * crease);
  }
  geo.setAttribute('bakedShade', new THREE.BufferAttribute(shade, 1));
}

// ---------------------------------------------------------------------------
// Business
// ---------------------------------------------------------------------------
/** A standing panel that follows a smooth path [x, z] on the floor; height(k) along it (k 0..1). */
function wallPath(key, path, height, thick) {
  return Assets.getGeo(key, () => {
    const curve = new THREE.CatmullRomCurve3(path.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), n = 30;
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, p = curve.getPointAt(k), t = curve.getTangentAt(k), nx = -t.z * thick / 2, nz = t.x * thick / 2, h = height(k);
      // Both faces and the rounded top, each with its own vertices so only the top's edges are soft
      [[1, 0], [1, h - 0.015], [1, h - 0.015], [0.55, h], [-0.55, h], [-1, h - 0.015], [-1, h - 0.015], [-1, 0]].forEach(([s, y]) => pos.push(p.x + nx * s, y, p.z + nz * s));
    }
    const quad = (a, b, c, d) => idx.push(a, b, c, b, d, c);
    for (let i = 0; i < n; i++) for (const j of [0, 2, 3, 4, 6]) quad(i * 8 + j, i * 8 + j + 1, (i + 1) * 8 + j, (i + 1) * 8 + j + 1);
    [[0, 1], [n, -1]].forEach(([i, s]) => {
      const b = pos.length / 3; [0, 1, 6, 7].forEach((j) => pos.push(...pos.slice((i * 8 + j) * 3, (i * 8 + j) * 3 + 3)));
      if (s > 0) idx.push(b, b + 2, b + 1, b, b + 3, b + 2); else idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0.5), 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  });
}

const ease = (a, b, k) => { const t = Math.min(1, Math.max(0, (k - a) / (b - a))); return t * t * (3 - 2 * t); };
const SUITE = 2.2, SH = 1.19;   // pitch, the shells' height (the collider block is 1.2)

/**
 * Business: 1-2-1 suites between x0 and x1 (a window suite each side, a pair in the middle). Each: a shell
 * wrapping round the seat's back and shoulder on the aisle side, dipping toward the way in; a lower panel
 * ahead of it; the seat and its ottoman; the screen on the shell ahead (a partition, ahead of the first
 * row). Window suites have a console along the wall; a raised privacy panel parts the middle pair.
 */
export function suites(B, m, x0, x1) {
  const cols = [[-2.76, -1.6], [-0.66, 0], [0, 0.66], [1.6, 2.76]];
  [[-2.76, -1.6], [-0.66, 0.66], [1.6, 2.76]].forEach(([z0, z1]) => B.collider((x0 + x1) / 2, F + 0.6, (z0 + z1) / 2, x1 - x0, 1.2, z1 - z0, 0, { surface: 'fabric', map: false }));
  const last = x0 + SUITE / 2 - 0.3;
  for (let x = x1 - SUITE / 2, first = true; x > last; x -= SUITE, first = false) {
    cols.forEach(([z0, z1], i) => {
      const wall = liningHalf(x, F + 0.6) - 0.04, za = Math.max(z0, -wall), zb = Math.min(z1, wall);
      const aisle = i === 0 || i === 2 ? 1 : -1;   // which side of the suite faces the aisle (+Z or -Z)
      seatShade(B, x, F, (za + zb) / 2, SUITE, zb - za);
      suite(B, m, x, aisle > 0 ? za : zb, aisle, Math.round((zb - za) * 50) / 50, i === 1 || i === 2, first);
    });
    // The divider between the middle pair, raised beside the seats
    B.vis(wallPath('a350Divider', [[-1.04, 0], [-0.3, 0], [0.5, 0], [1.06, 0]], (k) => SH + 0.25 * ease(0, 0.16, k) * (1 - ease(0.84, 1, k)), 0.05), m.plastic, x, F, 0, { tint: 0xcfccc4, ...inner });
    B.collider(x + 0.2, F + SH + 0.15, 0, SUITE - 0.9, 0.3, 0.06, 0, { surface: 'fabric', map: false });   // (it rises over the suites' block)
  }
}

/** One suite centred on x; zOut its side away from the aisle, dir toward the aisle, w its width. */
function suite(B, m, x, zOut, dir, w, middle, first) {
  const WHITE = { tint: 0xe9e7e1, ...inner }, CLOTH = { tint: 0x4b5a7c, ...inner }, DEEP = { tint: 0x364262, ...inner }, key = `${w}_${dir}_${middle ? 'm' : 'w'}`;
  const at = (g, mat, px, py, d, o) => B.vis(g, mat, x + px, F + py, zOut + dir * d, o);
  const path = (pts) => pts.map(([px, d]) => [px, dir * d]);
  // The shell, its trim line, and the panel ahead of the way in
  const a = w - 0.035, back = [[-1.05, 0.04], [-1.06, w * 0.35], [-1.05, a - 0.2], [-0.97, a - 0.05], [-0.78, a], [-0.42, a], [-0.08, a]];
  at(wallPath(`a350Shell_${key}`, path(back), (k) => SH - 0.26 * ease(0.62, 0.98, k), 0.05), m.plastic, 0, 0, 0, WHITE);
  at(wallPath(`a350ShellIn_${key}`, path(back.map(([px, d], i) => [px + (i < 5 ? 0.05 : 0), i < 2 ? d : d - 0.05])), (k) => SH - 0.05 - 0.26 * ease(0.62, 0.98, k), 0.03), m.seat, 0, 0, 0, { tint: 0xa58a5e, ...inner });
  at(wallPath(`a350Front_${key}`, path([[0.36, a], [0.6, a], [0.85, a], [1.02, a - 0.02]]), (k) => 0.86 + 0.2 * ease(0, 0.9, k), 0.05), m.plastic, 0, 0, 0, WHITE);
  if (first) at(slab(w, SH, 0.06, 0.06), m.plastic, SUITE / 2 + 0.02, SH / 2, w / 2, WHITE);

  // The seat: beside the console (window suites) or in the middle of the suite (the pair)
  const consoleW = middle ? 0.04 : 0.34, sw = middle ? 0.46 : 0.56, zs = consoleW + (w - consoleW - 0.15) / 2, lean = 0.22;
  const bx = -0.76, by = 0.46, onBack = (g, mat, h, d, o) => at(g, mat, bx - h * Math.sin(lean) + d * Math.cos(lean), by + h * Math.cos(lean) + d * Math.sin(lean), zs, { rz: lean, ...o });
  at(Assets.boxGeo(0.5, 0.32, sw - 0.1), m.dark, -0.44, 0.16, zs, { tint: 0x2c2f34, ...inner });
  at(slab(0.66, sw, 0.15, 0.09, 'y', 0.04), m.seat, -0.4, 0.42, zs, CLOTH);
  onBack(slab(sw, 0.36, 0.14, 0.08, 'x', 0.04), m.seat, 0.17, 0, CLOTH);
  onBack(slab(sw, 0.3, 0.13, 0.08, 'x', 0.04), m.seat, 0.48, -0.005, CLOTH);
  onBack(slab(sw - 0.04, 0.17, 0.12, 0.07, 'x', 0.035), m.seat, 0.66, 0.02, DEEP);
  onBack(coverGeo(0.24, 0.12), m.cover, 0.66, 0.083, { ...inner, keepUV: true });
  at(slab(0.5, 0.07, 0.07, 0.03, 'z', 0.01), m.plastic, -0.46, 0.6, zs + sw / 2 + 0.03, { tint: 0x4a4038, ...inner });   // the aisle armrest
  at(slab(0.32, 0.24, 0.1, 0.06, 'y', 0.04), m.seat, -0.5, 0.53, zs - 0.02, { tint: 0xd9d6cc, ...inner, ry: dir * 0.5 });   // a pillow
  // The ottoman in its niche, and the screen on the shell ahead
  at(slab(0.44, sw - 0.06, 0.12, 0.07, 'y', 0.035), m.seat, 0.78, 0.4, zs, CLOTH);
  at(Assets.boxGeo(0.42, 0.34, sw - 0.1), m.plastic, 0.78, 0.17, zs, { tint: 0xd5d2ca, ...inner });
  const sx = first ? SUITE / 2 - 0.03 : SUITE / 2 - 0.0;
  at(slab(0.52, 0.34, 0.035, 0.03, 'x', 0.006), m.dark, sx, 0.9, zs, { tint: 0x15171a, ...inner });
  at(screenGeo(0.46, 0.28), m.screen, sx - 0.0195, 0.9, zs, { cast: false, keepUV: true });
  at(slab(0.3, 0.42, 0.025, 0.04, 'y', 0.006), m.plastic, sx - 0.18, 0.66, zs, { tint: 0x9a7450, ...inner });   // the table, folded under it
  // The console: pale cabinet, wooden top, the control unit, a reading lamp on its stalk
  if (!middle) {
    at(slab(1.5, 0.64, 0.28, 0.05, 'z', 0.015), m.plastic, -0.2, 0.32, 0.16, WHITE);
    at(slab(1.4, 0.25, 0.02, 0.05, 'y', 0.005), m.plastic, -0.2, 0.652, 0.16, { tint: 0x9a7450, ...inner });
    at(slab(0.34, 0.2, 0.26, 0.04, 'z', 0.015), m.plastic, -0.76, 0.75, 0.16, WHITE);
    at(Assets.boxGeo(0.16, 0.1, 0.012), m.dark, -0.74, 0.76, 0.296, { tint: 0x15171a, ...inner });
    at(Assets.cylGeo(0.008, 0.008, 0.24, 6), m.alu, -0.64, 0.95, 0.16, inner);
    at(Assets.cylGeo(0.02, 0.035, 0.05, 10), m.warm, -0.62, 1.07, 0.17, { cast: false });
  }
}
