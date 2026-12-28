/**
 * The A350's cabin, from the aft galley to the cockpit door, laid out like a long-haul A350-900:
 *   - door 1 to door 2: business, 1-2-1 suites under an open ceiling (no centre bins)
 *   - door 2 to the middle: premium economy, 2-3-2
 *   - the middle to door 4: economy, 3-3-3 (a gap torn out at x ≈ 0)
 *   - the aft galley against the aft bulkhead; two lavatories either side of the cockpit door
 * Every class leaves the two aisles (|z| 0.69..1.55) and the door zones (the cross-aisles) free: they are
 * the bots' routes.
 *
 * This file builds the shell: the lining (lofted with the skin's holes, so the windows look out for real,
 * each in a sculpted surround), the floor, the bins and the ceiling. The bins, ceiling and service strips
 * are smooth profiles swept along x (sweep). The seats are in seats.js, the galley, lavatories and signs
 * in monuments.js, the materials and the lights in cabin-materials.js.
 *
 * API: cabin(B, M); cabinNight, updateCabin (re-exported)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { fuselageLoft } from '../../world/aircraft.js';
import { BIN_DOOR, PANEL, PSU, cabinMaterials } from './cabin-materials.js';
import { CEIL, F, HULL, INSET, TS, WINDOW_XS, cabinSegments, inHole, liningHalf, minHalf, sec } from './hull.js';
import { AC, WINDOWS } from './layout.js';
import { monuments } from './monuments.js';
import { ECONOMY, PREMIUM, rows, suites } from './seats.js';

export { cabinNight, updateCabin } from './cabin-materials.js';

const inner = { groundY: F, cast: false, ao: false };
/** The lining under the cabin's floor, where nobody gets to: left out. */
const underFloor = (x, t) => { const [, hh, cy] = sec(x); return cy + (hh - INSET) * Math.cos(t) < F - 0.35; };
/** Door zones (cross-aisles): no seats within this distance of a door. */
const DOOR_ZONE = 1.2;
const nearDoor = (x, d = DOOR_ZONE) => AC.doors.some((dx) => Math.abs(x - dx) < d);
/** Height of the bins' undersides, the flat ceiling over the door zones. */
const BIN = F + 1.9, ROOF = F + 2.47;

export function* cabin(B, M) {
  const m = cabinMaterials(M);
  const { aft, cockpit } = AC.cabin;
  // Lining: the skin's loft shrunk by INSET, with the same holes, from the aft bulkhead to the cockpit
  // door; u counts wall panels (two windows each, their joints midway between windows)
  const lining = fuselageLoft(HULL.filter(([x]) => x >= aft - 1e-3 && x <= cockpit + 1e-3), { ts: TS, inset: INSET, skip: (x, t) => inHole(x, t) || underFloor(x, t) });
  const p = lining.attributes.position, uv = lining.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (p.getX(i) - WINDOWS.from + WINDOWS.pitch / 2) / PANEL);
  B.vis(lining, m.wall, 0, 0, 0, { ...inner, keepUV: true });

  yield;
  floorAndCeiling(B, m);
  windowSurrounds(B, m); yield;
  bulkheads(B, m);

  // Bins along both sides and over the middle block (not over business), stopped at the door zones
  const doors = [...AC.doors].sort((a, b) => a - b);   // aft to fwd
  binRun(B, m, aft + 1.9, doors[0] - DOOR_ZONE, true);
  for (let k = 0; k < doors.length - 1; k++) binRun(B, m, doors[k] + DOOR_ZONE, doors[k + 1] - DOOR_ZONE, k < doors.length - 2);
  yield;

  // Seats: economy aft of the middle, premium economy ahead of it, business ahead of door 2
  rows(B, m, ECONOMY, AC.doors[3] + DOOR_ZONE + 0.15, AC.doors[2] - DOOR_ZONE);
  rows(B, m, ECONOMY, AC.doors[2] + DOOR_ZONE + 0.1, -1.2); yield;
  rows(B, m, PREMIUM, 1.2, AC.doors[1] - DOOR_ZONE);
  suites(B, m, AC.doors[1] + DOOR_ZONE + 0.1, AC.doors[0] - DOOR_ZONE);

  yield;
  monuments(B, m);
  oxygenMasks(B, m);
  debris(B, m); yield;
}

// ---------------------------------------------------------------------------
// Floor, the door zones' ceiling, windows, bulkheads
// ---------------------------------------------------------------------------
function floorAndCeiling(B, m) {
  cabinSegments().forEach(([xa, xb]) => {
    if (xa >= AC.cabin.cockpit - 1e-3) return;   // (the flight deck has its own)
    const cx = (xa + xb) / 2, len = xb - xa, w = minHalf(xa, xb, F) - 0.06;
    const door = nearDoor(cx, DOOR_ZONE);
    // (the grey door-zone carpet sits 4 mm low, so the blue runner over it and the neighbouring blue
    // segments, which overlap it by 5 mm, never share its plane)
    const g = door ? 0.004 : 0;
    B.vis(Assets.boxGeo(len + 0.01, 0.06 - g, w * 2), m.fabric, cx, F - 0.03 - g / 2, 0, { tint: door ? 0x77726b : 0x2c3856, ...inner });
    if (door) B.vis(Assets.boxGeo(len + 0.01, 0.06, 1.1), m.fabric, cx, F - 0.03, 0, { tint: 0x2c3856, ...inner });   // the carpet runs on across
    // Over the door zones and the galley behind the last door: a flat ceiling across, with two light
    // strips (over the galley, the fin's and the tailplane's roots run forward into the hull's crown)
    if (door || cx < AC.doors[3]) {
      const wc = Math.min(liningHalf(xa, ROOF), liningHalf(xb, ROOF));
      B.vis(Assets.boxGeo(len + 0.01, 0.04, wc * 2), m.plain, cx, ROOF + 0.02, 0, inner);
      if (len > 0.5) [-0.62, 0.62].forEach((z) => B.vis(Assets.boxGeo(len - 0.16, 0.02, 0.07), m.warm, cx, ROOF - 0.005, z, { cast: false }));
    }
  });
}

/** The path lights: thin blue lines along both edges of both aisles, 3 mm over the carpet. */
function pathLights(B, m, x0, x1) {
  [-1.535, -0.705, 0.705, 1.535].forEach((z) => B.vis(Assets.boxGeo(1, 0.006, 0.014), m.path, (x0 + x1) / 2, F, z, { sx: x1 - x0, cast: false }));
}

/**
 * Every window's surround: a wide, soft-edged plate on the lining that runs down into the opening (it
 * rounds the hole's square corners), and the shade behind it, up, half down or closed.
 */
function windowSurrounds(B, m) {
  const hh = WINDOWS.y1 - WINDOWS.y0, R = 3 - INSET;
  const surround = Assets.getGeo('a350Surround', () => {
    // Loops from the outside in: [half width, half height, corner radius, how far proud of the lining]
    const loops = [[0.275, 0.37, 0.2, -0.004], [0.265, 0.36, 0.195, 0.01], [0.215, 0.3, 0.17, 0.016], [0.16, 0.235, 0.14, 0.004], [0.137, 0.207, 0.125, -0.06]], arc = 5;
    const pos = [], idx = [], row = (arc + 1) * 4;
    loops.forEach(([w, h, r, d]) => [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sy, q]) => {
      for (let i = 0; i <= arc; i++) {
        const a = (q + i / arc) * (Math.PI / 2), x = sx * (w - r) + r * Math.cos(a), y = sy * (h - r) + r * Math.sin(a);
        pos.push(x, y, d + (y * y) / (2 * R));   // (the lining curves in above and below the window)
      }
    }));
    for (let k = 0; k < loops.length - 1; k++) for (let i = 0; i < row; i++) { const j = (i + 1) % row, a = k * row, b = a + row; idx.push(a + i, a + j, b + i, b + i, a + j, b + j); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0.5), 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  });
  const tm = Math.acos((F + (WINDOWS.y0 + WINDOWS.y1) / 2 - 5.2) / 3);
  WINDOW_XS.forEach((x, i) => {
    if (x < AC.cabin.aft + 1.3) return;   // (behind the galley)
    // (the window's height here: the holes keep their angles, so they rise with the rear fuselage)
    const [, sh, cy] = sec(x), wy = cy + (sh - INSET) * Math.cos(tm);
    [-1, 1].forEach((s) => {
      const z = s * liningHalf(x, wy);
      B.vis(surround, m.bezel, x, wy, z, { ry: s > 0 ? Math.PI : 0, tint: 0xf0eee8, ...inner });
      // Shades: most up, some half down, a few closed (they run between the surround and the glass)
      const h = Assets.hash(i, s + 3, 17), drop = h < 0.18 ? hh : h < 0.4 ? hh * 0.5 : 0;
      if (!drop) return;
      B.vis(Assets.boxGeo(WINDOWS.w - 0.004, drop, 0.008), m.plastic, x, wy + hh / 2 - drop / 2, z + s * 0.075, { tint: 0xd8d6d0, ...inner });
      if (drop < hh) B.vis(Assets.boxGeo(0.12, 0.018, 0.014), m.plastic, x, wy + hh / 2 - drop + 0.02, z + s * 0.067, { tint: 0xb9b7b1, ...inner });
    });
  });
}

/** The aft pressure bulkhead (behind the galley) and the cockpit bulkhead (round the cockpit door). */
function bulkheads(B, m) {
  const ellipse = (x, hole) => {
    const [hw, hh, cy] = sec(x), s = new THREE.Shape();
    s.absellipse(0, cy, hw - INSET + 0.02, hh - INSET + 0.02, 0, Math.PI * 2, false, 0);
    if (hole) { const p = new THREE.Path(); p.moveTo(-hole.w, hole.y0); p.lineTo(hole.w, hole.y0); p.lineTo(hole.w, hole.y1); p.lineTo(-hole.w, hole.y1); p.closePath(); s.holes.push(p); }
    return new THREE.ShapeGeometry(s, 40);
  };
  // (ShapeGeometry lies in XY: turned a quarter so its X runs along Z)
  B.vis(Assets.getGeo('a350AftBulkhead', () => ellipse(AC.cabin.aft)), m.plain, AC.cabin.aft, 0, 0, { ry: Math.PI / 2, tint: 0xe2ded6, ...inner });
  B.vis(Assets.getGeo('a350CockpitBulkhead', () => ellipse(AC.cabin.cockpit, { w: 0.55, y0: F - 0.1, y1: F + AC.doorH })), m.plain, AC.cabin.cockpit + 0.012, 0, 0, { ry: Math.PI / 2, tint: 0xe6e2da, ...inner });
  B.collider(AC.cabin.cockpit, F + AC.doorH + (CEIL - F - AC.doorH) / 2, 0, 0.12, CEIL - F - AC.doorH, 1.2, 0, { surface: 'metal' });   // over the cockpit door
  // The cockpit door: armoured, swung open into the flight deck against its left side
  B.vis(Assets.chamferBox(0.86, 1.98, 0.07, 0.02), m.plastic, AC.cabin.cockpit + 0.47, F + 0.99, -0.6, { tint: 0x8d9298, ...inner });
  B.vis(Assets.boxGeo(0.06, 0.03, 0.12), m.alu, AC.cabin.cockpit + 0.82, F + 1.0, -0.54, inner);
  B.collider(AC.cabin.cockpit + 0.47, F + 0.99, -0.6, 0.86, 1.98, 0.08, 0, { surface: 'metal', map: false });
}

// ---------------------------------------------------------------------------
// Overhead bins, service strips and the ceiling
// ---------------------------------------------------------------------------
/**
 * Profiles [z, y above the floor] on the +Z side of the constant section, as a smooth curve: the side
 * bins' bulging doors from the lower lip up to the cove, the service strip under them running to the
 * wall, the centre bins' side; the ceilings between them.
 */
const SIDE_DOOR = [[1.66, 1.885], [1.55, 1.95], [1.485, 2.08], [1.475, 2.24], [1.53, 2.4], [1.64, 2.5]];
const SIDE_UNDER = [[1.66, 1.885], [1.78, 1.865], [2.2, 1.865], [2.66, 1.885]];
const MID_DOOR = [[0.45, 1.93], [0.57, 1.97], [0.645, 2.08], [0.655, 2.22], [0.61, 2.38], [0.52, 2.49]];
const MID_UNDER = [[-0.45, 1.93], [0, 1.925], [0.45, 1.93]];
const AISLE_CEILING = [[0.52, 2.5], [0.66, 2.6], [1.08, 2.65], [1.5, 2.6], [1.64, 2.51]];
const OPEN_CEILING = [[-1.64, 2.51], [-1.45, 2.61], [-0.7, 2.67], [0, 2.68], [0.7, 2.67], [1.45, 2.61], [1.64, 2.51]];

/**
 * A profile swept `len` metres along x, centred on 0, seen from the point `eye` [z, y]: smooth normals
 * across it, u = metres / repeat, v from 0 to 1 along the profile (from its first point).
 */
function sweep(key, pts, side, len, repeat, eye) {
  return Assets.getGeo(`a350Sweep_${key}_${side}_${len.toFixed(3)}`, () => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([z, y]) => new THREE.Vector3(z, y, 0)), false, 'centripetal'), n = (pts.length - 1) * 3;
    const pos = [], nor = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n);
      let nz = -t.y, ny = t.x;
      if (nz * (eye[0] - p.x) + ny * (eye[1] - p.y) < 0) { nz = -nz; ny = -ny; }
      [-1, 1].forEach((e) => { pos.push(e * len / 2, F + p.y, side * p.x); nor.push(0, ny, side * nz); uv.push((e * len / 2) / repeat + 0.5, i / n); });
    }
    // The winding that faces the normal
    const cross = (pos[7] - pos[1]) * nor[2] - (pos[8] - pos[2]) * nor[1];   // x of (next point - point) x normal
    for (let i = 0; i < n; i++) { const a = i * 2; if (cross < 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  });
}

/** The end of a run of bins, closed flat: the polygon of the given profile points. */
function endCap(key, pts) {
  return Assets.getGeo(key, () => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, F + y)))).rotateY(-Math.PI / 2));
}

function binRun(B, m, x0, x1, middle) {
  if (x1 - x0 < 0.8) return;
  const len = x1 - x0, cx = (x0 + x1) / 2, [hw, , cy] = sec(cx), AISLE = [1.1, 1.5];
  // In the tapering aft cabin, squeeze the side bins in and lift them with the hull
  const sz = (hw - INSET) / (3 - INSET), dy = cy - 5.2, at = { ...inner, keepUV: true };
  pathLights(B, m, x0, x1);
  [-1, 1].forEach((s) => {
    B.vis(sweep('side', SIDE_DOOR, s, len, BIN_DOOR, AISLE), m.bin, cx, dy, 0, { sz, ...at });
    B.vis(sweep('sideUnder', SIDE_UNDER, s, len, PSU, AISLE), m.psu, cx, dy, 0, { sz, ...at });
    B.collider(cx, BIN + 0.3 + dy, s * 2.05 * sz, len, 0.6, 1.1 * sz, 0, { surface: 'metal', map: false });
    [x0, x1].forEach((x, e) => B.vis(endCap(`a350SideCap${s}`, [...SIDE_DOOR, [2.4, 2.5], [2.66, 1.885]].map(([z, y]) => [s * z, y])), m.cap, x + (e ? 0.002 : -0.002), dy, 0, { sz, tint: 0xe4e2dc, ...inner }));
    // Light out of the cove over the bins, and warm light down the wall from under them
    B.vis(Assets.boxGeo(len - 0.04, 0.02, 0.04), m.cool, cx, F + 2.505 + dy, s * 1.64 * sz, { cast: false });
    B.vis(Assets.boxGeo(len - 0.04, 0.02, 0.05), m.warm, cx, F + 1.872 + dy, s * 2.6 * sz, { cast: false });
    if (middle) B.vis(sweep('aisle', AISLE_CEILING, s, len, BIN_DOOR, AISLE), m.ceiling, cx, dy, 0, { sz, ...at });
  });
  if (middle) {
    [-1, 1].forEach((s) => {
      B.vis(sweep('mid', MID_DOOR, s, len, BIN_DOOR, AISLE), m.bin, cx, dy, 0, at);
      B.vis(Assets.boxGeo(len - 0.04, 0.02, 0.04), m.cool, cx, F + 2.495 + dy, s * 0.53, { cast: false });
    });
    B.vis(sweep('midUnder', MID_UNDER, 1, len, PSU, [0, 1]), m.psu, cx, dy, 0, at);
    const cap = [...MID_DOOR, ...[...MID_DOOR].reverse().map(([z, y]) => [-z, y])];
    [x0, x1].forEach((x, e) => B.vis(endCap('a350MidCap', cap), m.cap, x + (e ? 0.002 : -0.002), dy, 0, { tint: 0xe4e2dc, ...inner }));
    B.collider(cx, F + 2.15 + dy, 0, len, 0.44, 1.3, 0, { surface: 'metal', map: false });
  } else {
    B.vis(sweep('open', OPEN_CEILING, 1, len, BIN_DOOR, [0, 1]), m.ceiling, cx, dy, 0, { sz, ...at });
    // Two slim lights down its middle
    [-0.6, 0.6].forEach((z) => B.vis(Assets.boxGeo(len - 0.3, 0.012, 0.035), m.warm, cx, F + 2.666 + dy, z * sz, { cast: false }));
  }
  // The step from the arched ceiling down to the door zones' flat one
  [x0, x1].forEach((x, e) => B.vis(Assets.boxGeo(0.03, 0.26, 3.3 * sz), m.plain, x + (e ? 0.02 : -0.02), ROOF + 0.135 + dy, 0, inner));
}

// ---------------------------------------------------------------------------
// The boarding cut short: masks, bags
// ---------------------------------------------------------------------------
/** Oxygen masks hanging out of the service strips in a few rows: cup, reservoir bag, tube. */
function oxygenMasks(B, m) {
  const cup = Assets.cylGeo(0.03, 0.024, 0.045, 10), tube = Assets.boxGeo(0.004, 0.5, 0.004), bag = Assets.chamferBox(0.045, 0.1, 0.014, 0.006);
  for (let x = -18; x < 7.5; x += 0.79) {
    if (nearDoor(x, 1.4) || Assets.hash(Math.round(x * 5), 3, 9) > 0.22) continue;
    [-2.15, -1.95, -1.75, 1.75, 1.95, 2.15, -0.3, 0, 0.3].forEach((z, i) => {
      const drop = 0.28 + Assets.hash(i, Math.round(x * 5), 4) * 0.25, top = Math.abs(z) > 1 ? BIN - 0.03 : BIN + 0.025;
      B.vis(tube, m.plastic, x + 0.1, top - drop / 2, z, { sy: drop / 0.5, tint: 0xf0f0f0, ...inner });
      B.vis(cup, m.plastic, x + 0.1, top - drop - 0.02, z, { tint: 0xd9b63a, ...inner });
      B.vis(bag, m.plastic, x + 0.1, top - drop - 0.09, z, { tint: 0xc9d0d6, ...inner });
    });
  }
}

/** Bags dropped in the aisles and cross-aisles (low: they don't block), a seat cushion, a blanket. */
function debris(B, m) {
  [[-15.3, -1.1, 0x2b2f36], [-4.6, 1.2, 0x7a2c2c], [3.8, -1.2, 0x34465a], [9.6, 0.3, 0x5a4a32], [-20.1, -0.6, 0x23262b], [14.2, 1.1, 0x6b6f75], [0.2, -0.4, 0x1f2a3a], [-0.6, 0.9, 0x5b3f2a]].forEach(([x, z, tint], i) => {
    B.vis(Assets.chamferBox(0.55, 0.36, 0.38, 0.04), m.fabric, x, F + 0.18, z, { ry: i * 0.9, tint, ...inner });
  });
  B.vis(Assets.chamferBox(0.46, 0.1, 0.42, 0.03), m.seat, -6.9, F + 0.05, -1.05, { ry: 0.5, tint: ECONOMY.fabric, ...inner });
  B.vis(Assets.boxGeo(0.9, 0.02, 0.6), m.fabric, 5.2, F + 0.01, 1.2, { ry: -0.3, tint: 0x3f5f8f, ...inner });
}
