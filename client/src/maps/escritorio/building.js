/**
 * The shell: floor, ceiling with its beams and lights, the walls, the windows from floor to ceiling (which don't break:
 * nobody falls out of the fifth floor), the lifts' block, the meeting room (whose panes do break, and whose roof can be
 * stood on), the stepped seats, and the upper level: galleries, bridge, stairs, parapets.
 *
 * API: building(B, M)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { BRIDGE, C, CEILING, CORE, GALLERY, GLASS_FROM, HX, HZ, LOFT, ROOM, SEATS, SLAB, STAIRS } from './layout.js';
import { face, letters, officeMats, sign } from './materials.js';
import { placed } from './placed.js';

const c = { cast: false };

export function building(B, M) {
  const O = officeMats();
  floors(B, O);
  ceiling(B, M, O);
  walls(B, O);
  windows(B, O);
  core(B, M, O);
  meetingRoom(B, M, O);
  seats(B, O);
  [false, true].forEach((turn) => gallery(placed(B, { turn }), M, O));
  bridge(B, M, O);
}

/** Pale stone, with carpet only where people sit. The physics' own ground is the floor. */
function floors(B, O) {
  const flat = (P, x0, z0, x1, z1, mat, tint, y) => {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    P.vis(B.plane(x1 - x0, z1 - z0), mat, x, y, z, { ...c, tint });
    if (mat === O.carpet) P.collider(x, -0.01, z, x1 - x0, 0.02, z1 - z0, 0, { surface: 'fabric', map: false });
  };
  flat(B, -HX - 0.3, -HZ - 0.3, HX + 0.3, HZ + 0.3, O.stone, 0xcdbfa8, 0);
  [false, true].forEach((turn) => {
    const P = placed(B, { turn });
    flat(P, -HX, -11, GALLERY.x, GALLERY.z, O.carpet, 0x8f969b, 0.006);     // under the gallery
    flat(P, -15.8, 12.3, -6.4, HZ, O.carpet, 0x8f969b, 0.006);              // the desks at the windows
    flat(P, -26.6, 12.4, -22.4, 16.6, O.carpet, 0xc2a98a, 0.006);           // the corner's rug
  });
}

/** A long light: a slim dark housing, lit underneath. len along z, or along x. hung: under a high ceiling, which it lights too. */
function lamp(B, M, O, x, y, z, len = 2.4, along = 'x', hung = false) {
  const size = (a, h, b) => (along === 'x' ? Assets.boxGeo(a, h, b) : Assets.boxGeo(b, h, a));
  B.vis(size(len, 0.03, 0.09), M.lightPanel, x, y - 0.045, z, { ...c, tint: 0xfff4e4, ao: false, lampColor: 0xe4ecff, lamp: (hung ? 1.3 : 0.85) * len, ...(hung ? { lampTo: null, lampDrop: 0.35, lampSize: 2 } : {}) });
  B.vis(size(len + 0.04, 0.05, 0.13), O.plain, x, y - 0.014, z, { ...c, tint: C.white, ao: false });
}

function ceiling(B, M, O) {
  B.box(0, CEILING + 0.15, 0, HX * 2 + 0.8, 0.3, HZ * 2 + 0.8, O.plain, { tint: 0xf7f4ee, ao: false });
  for (let k = 0; k < 8; k++) {
    const x = -24.5 + k * 7;
    B.vis(Assets.boxGeo(0.26, 0.5, HZ * 2), O.oak, x, CEILING - 0.25, 0, { ...c, tint: C.oak, ao: false });
  }
  for (let x = -21; x <= 21; x += 7) [-12, 0, 12].forEach((z) => {
    if (z < 0 && Math.abs(x) <= CORE.x + 1.1) return;
    lamp(B, M, O, x, CEILING - 0.5, z, 8.4, 'z', true);
    [-3.6, 3.6].forEach((d) => B.vis(Assets.boxGeo(0.012, 0.5, 0.012), O.plain, x, CEILING - 0.25, z + d, { ...c, tint: C.dark, ao: false }));
  });
}

// Pull the first and last subdivisions close to the joints. Shade the corners
// without darkening a whole eight-metre wall or adding a decal over the paint.
function wall(B, O, x, z, width, angle) {
  const geo = new THREE.BoxGeometry(width, CEILING, 0.4, 3, 3, 1), p = geo.attributes.position;
  const shade = new THREE.BufferAttribute(new Float32Array(p.count), 1);
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getY(i);
    const end = Math.abs(a) > width * 0.4, edge = Math.abs(b) > CEILING * 0.4;
    if (!end) p.setX(i, Math.sign(a) * (width / 2 - 0.65));
    if (!edge) p.setY(i, Math.sign(b) * (CEILING / 2 - 0.65));
    shade.setX(i, (end ? 0.9 : 1) * (edge ? 0.88 : 1));
  }
  geo.setAttribute('bakedShade', shade);
  B.vis(geo, O.plain, x, CEILING / 2, z, { tint: C.white, ry: angle, ao: false });
  B.collider(x, CEILING / 2, z, angle ? 0.4 : width, CEILING, angle ? width : 0.4);
}

function walls(B, O) {
  const T = 0.4;
  wall(B, O, 0, -HZ - T / 2, 2 * (HX + T), 0);
  const name = letters([{ text: 'AIRBUS', y: 0.4, size: 0.5, weight: 800, color: '#1d3557' }, { text: 'Lisboa', y: 0.82, size: 0.2, weight: 400, color: '#34699a' }], 1024, 400);
  // The ends: solid beside the kitchen and the archive, glazed along the desks (windows())
  [-1, 1].forEach((s) => {
    wall(B, O, s * (HX + T / 2), (GLASS_FROM - HZ) / 2, HZ + GLASS_FROM, Math.PI / 2);
    // the company's name in plain letters (no logo), on both ends
    B.vis(new THREE.PlaneGeometry(4.8, 1.875), name, s * (HX - 0.006), 6.5, -14.2, { cast: false, keepUV: true, ry: -s * Math.PI / 2 });
    // prints on the north wall, over the galleries' ends and beside the lifts (the hall's are large)
    [[20.2, 5.3, 1.0], [24.6, 5.3, 1.0], [9.4, 4.4, 2.3], [13.6, 4.4, 2.3]].forEach(([x, y, w], k) => print(B, O, s * x, y, -HZ, 0, w, (k + (s > 0 ? 2 : 0)) % 4));
  });
  // a skirting board along the solid wall
  [[-HX, -CORE.x], [CORE.x, HX]].forEach(([a, b]) => B.vis(Assets.boxGeo(b - a, 0.12, 0.03), O.plain, (a + b) / 2, 0.06, -HZ + 0.015, { ...c, tint: C.stone }));
}

/** A framed print w metres wide, its back at (x, z) and facing +Z turned by ry. */
export function print(P, O, x, y, z, ry, w, k) {
  const h = w * 1.5, nx = Math.sin(ry), nz = Math.cos(ry);
  P.vis(Assets.boxGeo(w + 0.08, h + 0.08, 0.04), O.oak, x + nx * 0.02, y, z + nz * 0.02, { ...c, ry, tint: C.oak });
  P.vis(face(w, h, k / 4, 0, (k + 1) / 4, 1), O.art, x + nx * 0.044, y, z + nz * 0.044, { ...c, keepUV: true, ry, tint: 0xffffff, ao: false });
}

/**
 * A facade two storeys high: a low sill, one line at the upper floor's height, a slim post every few metres, and clear
 * glass from end to end that stops everything.
 */
function glazed(B, O, axis, at, from, to, out) {
  const T = 0.4, o = at + out * T, lo = Math.min(at, o), hi = Math.max(at, o), mid = (from + to) / 2, len = to - from;
  const y0 = 0.4, y1 = CEILING - 0.5;
  const slab = (a, b, v0, v1, p0, p1, mat, opt) => (axis === 'x' ? B.boxMM(a, v0, p0, b, v1, p1, mat, opt) : B.boxMM(p0, v0, a, p1, v1, b, mat, opt));
  slab(from, to, 0, y0, lo, hi, O.plain, { tint: C.white });
  slab(from, to, y1, CEILING, lo, hi, O.plain, { tint: C.white });
  const c0 = at + out * 0.14, c1 = at + out * 0.26, p0 = Math.min(c0, c1), p1 = Math.max(c0, c1), n = Math.round(len / 3.5);
  for (let i = 0; i <= n; i++) { const a = from + (len * i) / n; slab(Math.max(from, a - 0.035), Math.min(to, a + 0.035), y0, y1, p0, p1, O.steel, { noCol: true, tint: C.dark }); }
  slab(from, to, LOFT - SLAB, LOFT - 0.02, Math.min(at + out * 0.12, at + out * 0.28), Math.max(at + out * 0.12, at + out * 0.28), O.steel, { noCol: true, tint: C.dark, ao: false });
  const g = at + out * 0.2, h = y1 - y0, y = (y0 + y1) / 2;
  // (one sheet the whole length, and hardly any colour, or the city goes grey)
  const sheet = axis === 'x' ? B.vis(Assets.boxGeo(len, h, 0.02), facadeGlass(), mid, y, g, { ...c, keepUV: true }) : B.vis(Assets.boxGeo(0.02, h, len), facadeGlass(), g, y, mid, { ...c, keepUV: true });
  const f = at + out * 0.2;   // the collider starts just behind the sill's edge, so nobody stands in the window
  if (axis === 'x') B.collider(mid, y, f, len, h, 0.2, 0, { surface: 'glass' }); else B.collider(f, y, mid, 0.2, h, len, 0, { surface: 'glass' });
  return sheet;
}

// (unlit: it lies over most of the picture, so a lit material here would cost more than the whole city)
let glass = null;
function facadeGlass() {
  if (glass) return glass;
  // A cool sky reflection at grazing angles. Keep the view straight out clear.
  glass = new THREE.MeshBasicMaterial({ color: 0xc3e1ef, transparent: true, opacity: 0.035, depthWrite: false });
  glass.onBeforeCompile = (shader) => {
    const vars = 'varying vec3 eyeRay; varying vec3 paneNormal;\n';
    shader.vertexShader = vars + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      eyeRay = mvPosition.xyz;
      paneNormal = normalMatrix * normal;`);
    shader.fragmentShader = vars + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float grazing = 1.0 - abs(dot(normalize(eyeRay), paneNormal));
      diffuseColor.a += 0.24 * grazing * grazing;`);
  };
  return glass;
}

function windows(B, O) {
  glazed(B, O, 'x', HZ, -HX, HX, 1);
  glazed(B, O, 'z', -HX, GLASS_FROM, HZ, -1);
  glazed(B, O, 'z', HX, GLASS_FROM, HZ, 1);
}

/** The lifts: a block clad in oak slats with two steel doors, the floor number, and plants growing down one side of it. */
function core(B, M, O) {
  const z = CORE.z, X = CORE.x, cut = 2.75;
  B.boxMM(-X, 0, -HZ, X, CEILING, z, O.plain, { tint: C.pale });
  B.vis(face(X * 2, CEILING - cut, 0, 0, (X * 2) / 0.8, 3), O.slats, 0, (CEILING + cut) / 2, z + 0.012, { ...c, keepUV: true, tint: 0xffffff });
  B.vis(Assets.boxGeo(X * 2, 0.08, 0.06), O.plain, 0, cut, z + 0.03, { ...c, tint: C.dark });
  [-1, 1].forEach((s) => B.vis(face(HZ + z, CEILING, 0, 0, (HZ + z) / 0.8, 3), O.slats, s * (X + 0.012), CEILING / 2, (z - HZ) / 2, { ...c, keepUV: true, ry: s * Math.PI / 2, tint: 0xffffff }));
  [-3.9, -1.7].forEach((x) => {
    B.vis(Assets.boxGeo(1.5, 2.36, 0.05), O.plain, x, 1.18, z + 0.012, { cast: false, tint: C.dark });
    [-1, 1].forEach((s) => B.vis(Assets.boxGeo(0.62, 2.22, 0.05), O.steel, x + s * 0.315, 1.11, z + 0.025, { cast: false, tint: 0xc4c5c4 }));
    B.vis(Assets.boxGeo(0.3, 0.1, 0.03), M.lightPanel, x, 2.5, z + 0.01, { cast: false, tint: 0xfff0d8 });
  });
  B.vis(Assets.boxGeo(0.12, 0.24, 0.03), O.steel, -2.8, 1.15, z + 0.01, { cast: false, tint: 0xd0d5da });
  const write = (lines, w, h, x, y, W, off = 0.006) => B.vis(new THREE.PlaneGeometry(W, (W * h) / w), letters(lines, w, h), x, y, z + off, { cast: false, keepUV: true });
  write([{ text: '5', y: 0.54, size: 1.05, weight: 800, color: '#1d3557' }], 512, 512, 0.9, 1.5, 2.0);
  write([{ text: '5.º PISO', y: 0.34, size: 0.4, color: '#1d3557' }, { text: 'Elevadores · Lifts', y: 0.74, size: 0.22, weight: 400, color: '#34699a' }], 512, 256, 2.7, 1.7, 1.6);
  write([{ text: 'AIRBUS', y: 0.42, size: 0.62, weight: 800 }, { text: 'Lisboa', y: 0.86, size: 0.2, weight: 400 }], 1024, 400, 0, 5.4, 5.4, 0.02);
  // the way out (Europe's green sign)
  const exit = sign([{ text: 'SAÍDA  →', y: 0.52, size: 0.6 }], { w: 512, h: 170, bg: '#0b7a3e', lit: true });
  B.vis(new THREE.PlaneGeometry(0.75, 0.25), exit, 2.7, 2.45, z + 0.014, { cast: false, keepUV: true });
  // the green wall: a moss panel with sprays of leaves over it
  B.vis(Assets.boxGeo(1.7, 2.5, 0.06), O.plain, 4.95, 1.35, z + 0.03, { ...c, tint: 0x4d6a3c });
  for (let k = 0; k < 35; k++) { const r = (q) => Assets.hash(k, q, 41); B.vis(face(0.75, 0.75, 0, 0, 1, 1), O.plant, 4.4 + (k % 5) * 0.275 + (r(1) - 0.5) * 0.12, 0.42 + Math.floor(k / 5) * 0.31 + (r(2) - 0.5) * 0.12, z + 0.08 + r(3) * 0.05, { ...c, keepUV: true, ry: (r(4) - 0.5) * 0.3, rx: (r(5) - 0.5) * 0.3, rz: r(4) * 6, tint: [C.green, 0x8aae62, 0x5b8046][k % 3], ao: false }); }
}

/**
 * The meeting room: glass on all four sides in a slim frame, a door gap at each end, and one solid panel on each
 * long side (opposite corners), so the room is both a window across the floor and a place to hide.
 */
function meetingRoom(B, M, O) {
  const { x: X, z: Z } = ROOM, H = ROOM.h - 0.1, t = 0.1, post = (x, z) => B.box(x, H / 2, z, t, H, t, O.steel, { tint: C.dark, surface: 'metal' });
  const rail = (x0, z0, x1, z1, y0, y1) => B.boxMM(Math.min(x0, x1) - t / 2, y0, Math.min(z0, z1) - t / 2, Math.max(x0, x1) + t / 2, y1, Math.max(z0, z1) + t / 2, O.steel, { noCol: true, tint: C.dark });
  const pane = (x, z, len, axis) => (axis === 'x' ? B.pane(x, 1.2, z, len, 2.24, 0.03) : B.pane(x, 1.2, z, 0.03, 2.24, len));
  [-1, 1].forEach((s) => {
    // long side: the solid panel at one end, slatted outside, and three panes
    const z = s * Z, edge = s * X, inner = s * 1.7, w = X - 1.7 - 0.06;
    B.collider((edge + inner) / 2, H / 2, z, Math.abs(edge - inner), H, t - 1e-6);   // (a hair under 10 cm: nobody stands on it)
    B.vis(Assets.boxGeo(Math.abs(edge - inner), H, t - 0.008), O.plain, (edge + inner) / 2, H / 2, z, { tint: C.felt });   // (4 mm inside its posts and rails)
    B.vis(face(w, H, 0, 0, w / 0.8, 1), O.slats, (edge + inner) / 2, H / 2, z + s * (t / 2 + 0.008), { ...c, keepUV: true, ry: s > 0 ? 0 : Math.PI, tint: 0xffffff });
    const a = -s * X, n = 3, len = (X + 1.7) / n;
    for (let i = 0; i < n; i++) pane(a + s * len * (i + 0.5), z, len - t, 'x');
    for (let i = 0; i < n; i++) post(a + s * len * i, z);
    rail(a, z, inner, z, 0, 0.08); rail(-X, z, X, z, H, H + 0.1);
    // short side: a pane, then the door gap (1.4 m)
    const x = s * X, gap0 = -s * 0.6, gap1 = -s * 2.0;
    rail(x, -Z, x, Z, H, H + 0.1);
    [[s * Z, gap0], [gap1, -s * Z]].forEach(([p, q]) => {
      const L = Math.abs(p - q) - t;
      if (L > 0.5) pane(x, (p + q) / 2, L, 'z'); else B.boxMM(x - t / 2, 0, Math.min(p, q), x + t / 2, H, Math.max(p, q), O.plain, { tint: C.dark });
      rail(x, p, x, q, 0, 0.08);
    });
    post(x, gap0); post(x, gap1); post(s * X, s * Z);
  });
  // The roof: somewhere to stand, down from the bridge or up from a planter beside it
  B.box(0, H + 0.1 + 0.06, 0, X * 2 + 0.3, 0.12, Z * 2 + 0.3, O.plain, { tint: C.white });
  [-2.4, 2.4].forEach((z) => lamp(B, M, O, 0, H + 0.1, z, 6));
  B.vis(B.plane(X * 2 - 0.2, Z * 2 - 0.2), O.carpet, 0, 0.004, 0, { cast: false, tint: 0x6f7c88 });
}

/** Four deep steps of seats facing the hall, with the windows behind. */
function seats(B, O) {
  for (let i = 0; i < SEATS.n; i++) {
    const z0 = SEATS.z0 + i * SEATS.depth, h = (i + 1) * SEATS.rise;
    B.boxMM(-SEATS.x, 0, z0, SEATS.x, h, i === SEATS.n - 1 ? HZ : z0 + SEATS.depth, O.oak, { tint: C.oak, surface: 'wood' });
    B.vis(Assets.boxGeo(SEATS.x * 2, 0.04, 0.02), O.plain, 0, h - 0.05, z0 - 0.008, { ...c, tint: 0x8f6f48 });        // each step's edge, so they read apart
    for (let k = -3; k <= 3; k++) if ((k * 5 + i * 3) % 4 === 1) B.vis(Assets.chamferBox(0.9, 0.07, 0.6, 0.02), O.plain, k * 1.4, h + 0.035, z0 + 0.62, { ...c, tint: [C.felt, C.clay, C.pale][(k + i + 9) % 3] });
  }
}

/** A parapet along an edge: white panels, every third one glass, under one oak rail (solid: a broken pane is no way out but a jump). */
function parapet(P, O, axis, at, from, to) {
  const n = Math.max(1, Math.round((to - from) / 2.2)), len = (to - from) / n, t = 0.08;
  const bar = (a, b, y0, y1, w, o, mat = O.plain) => (axis === 'z' ? P.boxMM(at - w / 2, LOFT + y0, a, at + w / 2, LOFT + y1, b, mat, o) : P.boxMM(a, LOFT + y0, at - w / 2, b, LOFT + y1, at + w / 2, mat, o));
  for (let i = 0; i < n; i++) {
    const a = from + i * len, b = a + len, mid = (a + b) / 2;
    if (i % 3 === 1) {
      if (axis === 'z') P.pane(at, LOFT + 0.5, mid, 0.03, 0.9, len); else P.pane(mid, LOFT + 0.5, at, len, 0.9, 0.03);
      bar(a, b, 0, 0.05, t, { noCol: true, tint: C.white, map: false });
    } else bar(a, b, 0, 0.98, t, { tint: C.white, map: false });
  }
  bar(from, to, 0.98, 1.04, t + 0.05, { tint: C.oak, surface: 'wood', map: false }, O.oak);
}

/** A floor up there: carpet on top, plain underneath. */
function slab(P, O, x0, z0, x1, z1) {
  P.boxMM(x0, LOFT - SLAB, z0, x1, LOFT, z1, O.plain, { tint: C.white, topSurface: 'fabric', map: false });
  P.vis(P.plane(x1 - x0, z1 - z0), O.carpet, (x0 + x1) / 2, LOFT + 0.005, (z0 + z1) / 2, { ...c, tint: 0x9a9c99, groundY: LOFT });
}

/**
 * A light stair: oak treads, white strings, glass at the sides under an oak rail. The same solids as world/builders.js
 * stairs (each step a slab as deep as its riser, side guards that shots pass), so it plays and is climbed the same.
 */
function stairs(P, O, x, z, dx, dz) {
  const { width: W, steps, run } = STAIRS, f = P.frame(x, z, Math.atan2(dx, dz)), h = LOFT / steps, len = Math.hypot(steps * run, LOFT), rx = -Math.atan2(LOFT, steps * run), mid = steps * run / 2;
  for (let i = 0; i < steps; i++) {
    const top = h * (i + 1), lz = (i + 0.5) * run;
    f.col(0, top - h / 2, lz, W, h, run, { surface: 'wood' });
    f.vis(Assets.boxGeo(W, 0.05, run + 0.03), O.oak, 0, top - 0.025, lz - 0.015, { tint: C.oak });
    f.vis(Assets.boxGeo(W, h - 0.05, 0.02), O.plain, 0, top - h / 2 - 0.025, lz - run / 2 + 0.012, { tint: C.pale });
    [-1, 1].forEach((s) => f.col(s * (W / 2 + 0.06), top - h + (h + 1.2) / 2, lz, 0.06, h + 1.2, run, { shot: false, surface: 'glass', map: false }));
  }
  [-1, 1].forEach((s) => {
    const X = s * (W / 2 + 0.05);
    f.vis(Assets.boxGeo(0.07, 0.3, len), O.plain, X, LOFT / 2 - 0.05, mid, { rx, tint: C.white });
    f.vis(Assets.boxGeo(0.07, 0.05, len), O.oak, X, LOFT / 2 + 0.98, mid, { rx, tint: C.oak });
    f.vis(Assets.boxGeo(0.014, 0.86, len), stairGlass(), X, LOFT / 2 + 0.53, mid, { ...c, rx, keepUV: true });
    [0.03, 0.97].forEach((t) => f.vis(Assets.boxGeo(0.05, 1.0, 0.05), O.steel, X, LOFT * t + 0.5, steps * run * t, { ...c, tint: C.dark }));
  });
}
let guard = null;
const stairGlass = () => (guard ||= new THREE.MeshStandardMaterial({ color: 0xa9ccd8, roughness: 0.05, transparent: true, opacity: 0.2, depthWrite: false }));

/** The west gallery with its two stairs (P: turned, the east one). */
function gallery(P, M, O) {
  const { x: X, z: Z } = GALLERY, { width, side, end } = STAIRS, under = LOFT - SLAB - 0.004, e = 0.05;
  slab(P, O, -HX, -HZ, X, Z);
  [-24.6, -19.4].forEach((x) => [-14.4, -7.6, 2.6].forEach((z) => lamp(P, M, O, x, under, z, 4.4, 'z')));
  stairs(P, O, side.x, side.z, -1, 0);
  stairs(P, O, end.x, end.z, 0, -1);
  const g = width / 2 + 0.1;
  [[-HZ, side.z - g], [side.z + g, -BRIDGE], [BRIDGE, Z]].forEach(([a, b]) => parapet(P, O, 'z', X - e, a, b));
  [[-HX, end.x - g], [end.x + g, X]].forEach(([a, b]) => parapet(P, O, 'x', Z - e, a, b));
  // posts under the edge, and one of the hall's columns up to the ceiling, oak round its foot
  [[X - 0.35, -11.2], [X - 0.35, Z - 0.35]].forEach(([x, z]) => P.box(x, (LOFT - SLAB) / 2, z, 0.4, LOFT - SLAB, 0.4, O.plain, { tint: C.white }));
  P.box(-14.2, CEILING / 2, 7.4, 0.6, CEILING, 0.6, O.plain, { tint: C.white });
  [0, 1, 2, 3].forEach((k) => P.vis(face(0.62, 2.4, 0, 0, 0.625, 1), O.slats, -14.2 + Math.sin(k * Math.PI / 2) * 0.31, 1.2, 7.4 + Math.cos(k * Math.PI / 2) * 0.31, { ...c, keepUV: true, ry: k * Math.PI / 2, tint: 0xffffff }));
}

/** The bridge between the galleries, over the meeting room. */
function bridge(B, M, O) {
  slab(B, O, GALLERY.x, -BRIDGE, -GALLERY.x, BRIDGE);
  [-11, 11].forEach((x) => lamp(B, M, O, x, LOFT - SLAB - 0.004, 0, 8));
  [-1, 1].forEach((s) => parapet(B, O, 'x', s * (BRIDGE - 0.05), GALLERY.x, -GALLERY.x));
}
