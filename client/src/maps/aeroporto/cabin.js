/**
 * The A350's cabin, from the aft galley to the cockpit door, laid out like a
 * long-haul A350-900:
 *   - door 1 to door 2: business, 1-2-1 suites (shells, a flat-bed seat, a
 *     side console with a lamp, a screen in the suite ahead, an ottoman)
 *   - door 2 to the middle: premium economy, 2-3-2
 *   - the middle to door 4: economy, 3-3-3 (a gap torn out at x ≈ 0)
 *   - the aft galley (trolleys, ovens) against the aft bulkhead; two
 *     lavatories either side of the cockpit door
 * Every class leaves the two aisles (|z| 0.69..1.55) and the door zones (the
 * cross-aisles) free: they are the bots' routes. The seat groups are blocks as
 * high as their backs (crouch cover; jump over them).
 *
 * Above: side bins and centre bins (as on the A350), a curved ceiling over each
 * aisle with cove lights, and oxygen masks dropped in a few rows. The lining is
 * lofted with the skin's holes, so the windows (with rounded bezels, some
 * shades half down) look out for real.
 *
 * Lighting is the materials' own glow (cabin light); daylight comes in through
 * the windows and the open doors. At night (zombies) the cabin lights are down
 * to a quarter and flicker now and then; the seat-back screens and the EXIT
 * signs stay on.
 *
 * API: cabin(B, M), cabinNight(on), updateCabin(dt) (the flicker, at night)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { fuselageLoft } from '../../world/aircraft.js';
import { CEIL, F, HULL, INSET, TS, WINDOW_XS, cabinSegments, inHole, liningHalf, minHalf, sec } from './hull.js';
import { AC, WINDOWS } from './layout.js';

const inner = { groundY: F, cast: false, ao: false };
/** Door zones (cross-aisles): no seats within this distance of a door. */
const DOOR_ZONE = 1.2;
const nearDoor = (x, d = DOOR_ZONE) => AC.doors.some((dx) => Math.abs(x - dx) < d);
/** Height of the bins' undersides, the ceiling over the aisles. */
const BIN = F + 1.9, ROOF = F + 2.47;

let mats = null;
function materials(M) {
  if (mats) return mats;
  // (the cabin is lit by its own light: low diffuse, little of the sky's environment, most of it glow)
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, envMapIntensity: 0.15, ...o });
  const lining = liningTex();
  mats = {
    wall: std({ map: lining, emissiveMap: lining, emissive: 0xffffff, emissiveIntensity: 0.42, color: 0xb0b0b0, side: THREE.BackSide, roughness: 0.85 }),
    plastic: std({ color: 0xbdbdbd, emissive: 0x5b5a58, roughness: 0.55 }),
    ceiling: std({ color: 0x5a5a5a, emissive: 0xb9b8b4, side: THREE.DoubleSide, roughness: 0.9 }),
    led: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe4ecff, emissiveIntensity: 1.4, roughness: 1 }),
    screen: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: screenTex(), emissiveIntensity: 0.9, roughness: 0.3 }),
    galley: decal(galleyTex()),
    lav: decal(lavTex()),
    exit: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: exitTex(), emissiveIntensity: 1.1 }),
    seat: M.seat, fabric: M.fabric, dark: M.dark, alu: M.alu
  };
  ['wall', 'plastic', 'ceiling', 'led', 'galley', 'lav'].forEach((k) => lights.set(mats[k], mats[k].emissiveIntensity));
  return mats;
}

// ---- Cabin lights: down at night, and flickering now and then ----
const NIGHT = 0.26;
const lights = new Map();       // material -> its daytime emissive intensity
let night = false, flick = 0, nextFlick = 3;
const dimTo = (k) => lights.forEach((ei, m) => { m.emissiveIntensity = ei * k; });

export function cabinNight(on) {
  night = on; flick = 0; nextFlick = 2 + Math.random() * 4;
  dimTo(on ? NIGHT : 1);
}

export function updateCabin(dt) {
  if (!night || !lights.size) return;
  if (flick > 0) {
    flick -= dt;
    dimTo(flick > 0 ? NIGHT * (Math.random() < 0.45 ? 0.12 : 1.15) : NIGHT);
  } else if ((nextFlick -= dt) <= 0) {
    flick = 0.25 + Math.random() * 1.1; nextFlick = 4 + Math.random() * 9;
  }
}
const decal = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.6, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.18 });

export function cabin(B, M) {
  const m = materials(M);
  const { aft, cockpit } = AC.cabin;
  // Lining: the skin's loft shrunk by INSET, with the same holes, from the aft bulkhead to the cockpit door
  const stations = HULL.filter(([x]) => x >= aft - 1e-3 && x <= cockpit + 1e-3);
  B.vis(fuselageLoft(stations, { ts: TS, inset: INSET, skip: inHole }), m.wall, 0, 0, 0, { ...inner, keepUV: true });

  floorAndCeiling(B, m);
  windowBezels(B, m);
  bulkheads(B, m);

  // Bins along both sides and over the middle block, stopped at the door zones
  const doors = [...AC.doors].sort((a, b) => a - b);   // aft to fwd
  binRun(B, m, aft + 1.9, doors[0] - DOOR_ZONE);
  for (let k = 0; k < doors.length - 1; k++) binRun(B, m, doors[k] + DOOR_ZONE, doors[k + 1] - DOOR_ZONE);

  // Seats: economy aft of the middle, premium economy ahead of it, business ahead of door 2
  rows(B, m, ECONOMY, AC.doors[3] + DOOR_ZONE + 0.15, AC.doors[2] - DOOR_ZONE);
  rows(B, m, ECONOMY, AC.doors[2] + DOOR_ZONE + 0.1, -1.2);
  rows(B, m, PREMIUM, 1.2, AC.doors[1] - DOOR_ZONE);
  suites(B, m, AC.doors[1] + DOOR_ZONE + 0.1, AC.doors[0] - DOOR_ZONE);

  galley(B, m);
  lavatories(B, m);
  exitSigns(B, m);
  oxygenMasks(B, m);
  debris(B, m);
}

// ---------------------------------------------------------------------------
// Floor, ceiling, windows, bulkheads
// ---------------------------------------------------------------------------
function floorAndCeiling(B, m) {
  cabinSegments().forEach(([xa, xb]) => {
    if (xa >= AC.cabin.cockpit - 1e-3) return;   // (the flight deck has its own)
    const cx = (xa + xb) / 2, len = xb - xa, w = minHalf(xa, xb, F) - 0.06;
    const door = nearDoor(cx, DOOR_ZONE);
    // (the grey door-zone carpet sits 4 mm low, so the blue runner over it and the neighbouring blue
    // segments, which overlap it by 5 mm, never share its plane)
    const g = door ? 0.004 : 0;
    B.vis(Assets.boxGeo(len + 0.01, 0.06 - g, w * 2), m.fabric, cx, F - 0.03 - g / 2, 0, { tint: door ? 0x6d7177 : 0x2c3442, ...inner });
    if (door) B.vis(Assets.boxGeo(len + 0.01, 0.06, 1.1), m.fabric, cx, F - 0.03, 0, { tint: 0x2c3442, ...inner });   // the carpet runs on across
    // Over the door zones and the galley behind the last door: a flat ceiling across, with a light
    // panel (over the galley, the fin's and the tailplane's roots run forward into the hull's crown)
    if (door || cx < AC.doors[3]) {
      const wc = Math.min(liningHalf(xa, ROOF), liningHalf(xb, ROOF));
      B.vis(Assets.boxGeo(len + 0.01, 0.04, wc * 2), m.ceiling, cx, ROOF + 0.02, 0, inner);
      if (len > 0.5) B.vis(Assets.boxGeo(Math.min(len - 0.2, 1.0), 0.02, 0.6), m.led, cx, ROOF - 0.005, 0, { cast: false });
    }
  });
}

/** A rounded bezel round every window on the lining, some shades half down. */
function windowBezels(B, m) {
  const bezel = Assets.getGeo('a350Bezel', () => {
    const rr = (s, w, h, r) => {
      s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
      s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2);
      s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
      return s;
    };
    const outer = rr(new THREE.Shape(), 0.44, 0.62, 0.14), hole = rr(new THREE.Path(), WINDOWS.w - 0.03, WINDOWS.y1 - WINDOWS.y0 - 0.03, 0.1);
    outer.holes.push(hole);
    return new THREE.ShapeGeometry(outer, 6);
  });
  const tm = Math.acos((F + (WINDOWS.y0 + WINDOWS.y1) / 2 - 5.2) / 3), hh = WINDOWS.y1 - WINDOWS.y0;
  WINDOW_XS.forEach((x, i) => {
    if (x < AC.cabin.aft + 1.3) return;   // (behind the galley)
    // (the window's height here: the holes keep their angles, so they rise with the rear fuselage)
    const [, sh, cy] = sec(x), wy = cy + (sh - INSET) * Math.cos(tm);
    [-1, 1].forEach((s) => {
      const z = s * (liningHalf(x, wy) - 0.012);
      B.vis(bezel, m.plastic, x, wy, z, { ry: s > 0 ? Math.PI : 0, tint: 0xe9e8e4, ...inner });
      // Shades: most up, some half down, a few closed
      const h = Assets.hash(i, s + 3, 17), drop = h < 0.18 ? hh : h < 0.4 ? hh * 0.5 : 0;
      if (drop > 0) B.vis(Assets.boxGeo(WINDOWS.w - 0.02, drop, 0.008), m.plastic, x, wy + hh / 2 - drop / 2, z - s * 0.018, { tint: 0xd8d6d0, ...inner });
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
  B.vis(Assets.getGeo('a350AftBulkhead', () => ellipse(AC.cabin.aft)), m.ceiling, AC.cabin.aft, 0, 0, { ry: Math.PI / 2, tint: 0xe2ded6, ...inner });
  B.vis(Assets.getGeo('a350CockpitBulkhead', () => ellipse(AC.cabin.cockpit, { w: 0.55, y0: F - 0.1, y1: F + AC.doorH })), m.ceiling, AC.cabin.cockpit + 0.012, 0, 0, { ry: Math.PI / 2, tint: 0xe6e2da, ...inner });
  B.collider(AC.cabin.cockpit, F + AC.doorH + (CEIL - F - AC.doorH) / 2, 0, 0.12, CEIL - F - AC.doorH, 1.2, 0, { surface: 'metal' });   // over the cockpit door
  // The cockpit door: armoured, swung open into the flight deck against its left side
  B.vis(Assets.chamferBox(0.86, 1.98, 0.07, 0.02), m.plastic, AC.cabin.cockpit + 0.47, F + 0.99, -0.6, { tint: 0x8d9298, ...inner });
  B.vis(Assets.boxGeo(0.06, 0.03, 0.12), m.alu, AC.cabin.cockpit + 0.82, F + 1.0, -0.54, inner);
  B.collider(AC.cabin.cockpit + 0.47, F + 0.99, -0.6, 0.86, 1.98, 0.08, 0, { surface: 'metal', map: false });
}

// ---------------------------------------------------------------------------
// Overhead bins and the ceiling over the aisles
// ---------------------------------------------------------------------------
/** Bin and ceiling cross-sections (z, y above the floor) for the constant section; mirrored for -Z. */
const SIDE_BIN = [[2.6, 1.84], [1.6, 1.9], [1.53, 2.03], [1.5, 2.22], [1.52, 2.44], [2.3, 2.56], [2.5, 2.3], [2.58, 2.05]];
const MID_BIN = [[-0.63, 2.47], [-0.65, 2.15], [-0.6, 1.99], [-0.5, 1.93], [0.5, 1.93], [0.6, 1.99], [0.65, 2.15], [0.63, 2.47]];

function binRun(B, m, x0, x1) {
  if (x1 - x0 < 0.8) return;
  const len = x1 - x0, cx = (x0 + x1) / 2, [hw, , cy] = sec(cx);
  // In the tapering aft cabin, squeeze the side bins in and lift them with the hull
  const sz = (hw - INSET) / (3 - INSET), dy = cy - 5.2;
  const profile = (key, pts) => Assets.profileGeo(key, pts.map(([z, y]) => [z, F + y]), 1, 0);
  [-1, 1].forEach((s) => {
    const geo = profile(`a350Bin${s}`, SIDE_BIN.map(([z, y]) => [s * z, y]));
    B.vis(geo, m.plastic, cx, dy, 0, { sx: len, sz, tint: 0xf3f2ee, ...inner });
    B.collider(cx, BIN + 0.3 + dy, s * 2.05 * sz, len, 0.6, 1.1 * sz, 0, { surface: 'metal', map: false });
    // Passenger service strip under the bin (reading lights) and the cove light along its top
    B.vis(Assets.boxGeo(len - 0.1, 0.025, 0.3), m.plastic, cx, BIN - 0.04 + dy, s * 1.78 * sz, { tint: 0xc9c9c6, ...inner });
    B.vis(Assets.boxGeo(len - 0.1, 0.02, 0.05), m.led, cx, F + 2.46 + dy, s * 1.56 * sz, { cast: false });
    // The ceiling over the aisle: an arch from the middle bins to the side bins
    B.vis(profile(`a350Arch${s}`, arch(s)), m.ceiling, cx, dy, 0, { sx: len, ...inner });
  });
  B.vis(profile('a350MidBin', MID_BIN), m.plastic, cx, dy, 0, { sx: len, tint: 0xf3f2ee, ...inner });
  B.collider(cx, F + 2.15 + dy, 0, len, 0.44, 1.3, 0, { surface: 'metal', map: false });
  [-1, 1].forEach((s) => B.vis(Assets.boxGeo(len - 0.1, 0.02, 0.05), m.led, cx, F + 2.45 + dy, s * 0.6, { cast: false }));
}

/** A thin curved ceiling strip between the middle bins (|z| 0.63) and the side bins (|z| 1.52), peaking over the aisle. */
function arch(s) {
  const pts = [], n = 8;
  for (let i = 0; i <= n; i++) { const u = i / n, z = 0.62 + u * 0.92; pts.push([s * z, 2.46 + Math.sin(u * Math.PI) * 0.14]); }
  for (let i = n; i >= 0; i--) { const [z, y] = pts[i]; pts.push([z, y + 0.03]); }
  return pts;
}

// ---------------------------------------------------------------------------
// Seats
// ---------------------------------------------------------------------------
/** Economy: 3-3-3 at 31 in pitch; premium economy: 2-3-2 at 38 in, wider, with leg rests. */
const ECONOMY = { name: 'eco', pitch: 0.79, mid: [-0.63, 0.63, 3], outer: [1.56, 2.78, 3], pan: 0.46, back: 0.78, recline: 0.2, fabric: 0x253a5e, alt: 0x2f4f7f, shell: 0x4a4f57 };
const PREMIUM = { name: 'pe', pitch: 0.97, mid: [-0.69, 0.69, 3], outer: [1.6, 2.72, 2], pan: 0.5, back: 0.86, recline: 0.24, fabric: 0x3a3f4a, alt: 0x4a5160, shell: 0x8d9097, legrest: true };

/** Rows of seat groups between x0 and x1 (facing +X); one collider block per group. */
function rows(B, m, c, x0, x1) {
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
  const sw = Math.round((width / n) * 100) / 100, k = seatKit(n, sw, c);
  const tint = Assets.hash(Math.round(x * 3), Math.round(z * 3), 7) < 0.15 ? c.alt : c.fabric;
  B.vis(k.fabric, m.seat, x, F, z, { tint, ...inner });
  B.vis(k.shell, m.plastic, x, F, z, { tint: c.shell, ...inner });
  B.vis(k.white, m.plastic, x, F, z, { tint: 0xf4f2ec, ...inner });
  B.vis(k.metal, m.alu, x, F, z, inner);
  B.vis(k.dark, m.dark, x, F, z, inner);
  B.vis(k.screen, m.screen, x, F, z, { cast: false });
}

/** One seat group's geometry per material (facing +X, centred, on y = 0), cached by size. */
function seatKit(n, sw, c) {
  const key = `a350Seats_${c.name}_${n}_${sw}`;
  const get = (part) => Assets.getGeo(`${key}_${part}`, () => Assets.mergeGeometries(build()[part]));
  let built = null;
  const build = () => {
    if (built) return built;
    const P = { fabric: [], shell: [], white: [], metal: [], dark: [], screen: [] };
    const put = (list, geo, x, y, z, rz = 0) => list.push({ geo, matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)), new THREE.Vector3(1, 1, 1)) });
    const W = n * sw, th = c.recline, bh = c.back, bx = -c.pan / 2 + 0.05, by = 0.5;
    const onBack = (h, d) => [bx - h * Math.sin(th) + d * Math.cos(th), by + h * Math.cos(th) + d * Math.sin(th)];
    for (let k = 0; k < n; k++) {
      const z = -W / 2 + sw * (k + 0.5);
      put(P.fabric, Assets.chamferBox(c.pan, 0.12, sw - 0.06, 0.035), 0.02, 0.44, z);
      let [px, py] = onBack(bh / 2, 0);
      put(P.fabric, Assets.chamferBox(0.11, bh, sw - 0.07, 0.035), px, py, z, th);
      [px, py] = onBack(bh - 0.14, 0.06);
      put(P.white, Assets.boxGeo(0.02, 0.22, sw - 0.12), px, py, z, th);
      [px, py] = onBack(bh / 2 + 0.01, -0.08);
      put(P.shell, Assets.chamferBox(0.05, bh + 0.04, sw - 0.04, 0.015), px, py, z, th);
      [px, py] = onBack(bh - 0.33, -0.108);
      put(P.screen, Assets.boxGeo(0.01, c.legrest ? 0.19 : 0.15, c.legrest ? 0.32 : 0.25), px, py, z, th);
      [px, py] = onBack(bh - 0.62, -0.112);
      put(P.dark, Assets.boxGeo(0.012, 0.24, sw - 0.12), px, py, z, th);   // tray table
      if (c.legrest) put(P.fabric, Assets.chamferBox(0.08, 0.3, sw - 0.1, 0.02), c.pan / 2 + 0.05, 0.3, z, -0.25);
    }
    for (let k = 0; k <= n; k++) {
      const z = -W / 2 + sw * k + (k === 0 ? 0.025 : k === n ? -0.025 : 0);
      put(P.shell, Assets.chamferBox(0.42, 0.05, 0.05, 0.015), -0.02, 0.66, z);
      put(P.shell, Assets.boxGeo(0.06, 0.2, 0.04), -0.2, 0.56, z);
    }
    [-W / 2 + sw * 0.6, W / 2 - sw * 0.6].forEach((z) => {
      put(P.metal, Assets.boxGeo(0.04, 0.42, 0.04), 0.15, 0.21, z);
      put(P.metal, Assets.boxGeo(0.04, 0.46, 0.04), -0.17, 0.21, z, -0.35);
      put(P.metal, Assets.boxGeo(0.56, 0.03, 0.05), 0, 0.015, z);
    });
    put(P.metal, Assets.boxGeo(0.05, 0.05, W - 0.06), 0.08, 0.37, 0);
    put(P.metal, Assets.boxGeo(0.05, 0.05, W - 0.06), -0.16, 0.37, 0);
    built = P;
    return P;
  };
  return { fabric: get('fabric'), shell: get('shell'), white: get('white'), metal: get('metal'), dark: get('dark'), screen: get('screen') };
}

/**
 * Business: 1-2-1 suites between x0 and x1 (a window suite each side, a pair in the middle).
 * Each suite: a shell (the aisle-side wall, open beside the seat, the front wall with the screen,
 * a back wall on the last row), a seat on a pedestal (cushion, a reclined back with a headrest
 * cover laid on it), an ottoman; window suites have a console against the wall, the middle pair
 * a full-height divider between them with a raised privacy panel on top.
 */
function suites(B, m, x0, x1) {
  const cols = [[-2.76, -1.6], [-0.66, 0], [0, 0.66], [1.6, 2.76]];
  [[-2.76, -1.6], [-0.66, 0.66], [1.6, 2.76]].forEach(([z0, z1]) => B.collider((x0 + x1) / 2, F + 0.6, (z0 + z1) / 2, x1 - x0, 1.2, z1 - z0, 0, { surface: 'fabric', map: false }));
  const L = 2.2, last = x0 + L / 2 - 0.3, SH = 1.14;
  const shell = { tint: 0xe4e1da, ...inner }, seat = { tint: 0x2a2f3a, ...inner };
  const RECLINE = 0.22, BACK = 0.78, ca = Math.cos(RECLINE), sa = Math.sin(RECLINE);
  for (let x = x1 - L / 2; x > last; x -= L) {
    const lastRow = x - L < last;
    cols.forEach(([z0, z1], i) => {
      const wall = liningHalf(x, F + 0.6) - 0.04;
      const za = Math.max(z0, -wall), zb = Math.min(z1, wall), w = zb - za;
      const aisle = i === 0 || i === 2 ? 1 : -1;   // which side of the suite faces the aisle (+Z or -Z)
      const zAisle = aisle > 0 ? zb : za, zOut = aisle > 0 ? za : zb;
      const middle = i === 1 || i === 2;
      // Shell
      B.vis(Assets.chamferBox(L - 0.8, SH, 0.06, 0.02), m.plastic, x + 0.35, F + SH / 2, zAisle - aisle * 0.03, shell);
      B.vis(Assets.chamferBox(0.08, SH, w, 0.02), m.plastic, x + L / 2 - 0.04, F + SH / 2, (za + zb) / 2, shell);
      if (lastRow) B.vis(Assets.chamferBox(0.08, SH, w, 0.02), m.plastic, x - L / 2 + 0.06, F + SH / 2, (za + zb) / 2, shell);
      if (i === 1) {
        B.vis(Assets.chamferBox(L - 0.3, SH, 0.05, 0.02), m.plastic, x + 0.07, F + SH / 2, 0, shell);
        B.vis(Assets.boxGeo(L - 0.9, 0.3, 0.04), m.plastic, x + 0.2, F + SH + 0.15, 0, { tint: 0xbdb7ab, ...inner });
        B.collider(x + 0.2, F + SH + 0.15, 0, L - 0.9, 0.3, 0.06, 0, { surface: 'fabric', map: false });   // (it rises over the suites' block)
      }
      // The seat: beside the console (window suites) or in the middle of the suite (the pair)
      const consoleW = middle ? 0 : 0.3;
      const sw = Math.min(0.6, w - consoleW - 0.16);
      const zs = middle ? (za + zb) / 2 : zOut + aisle * (consoleW + 0.06 + sw / 2);
      const px = x - 0.72, py = F + 0.48;   // the seat back's pivot: rear of the cushion
      B.vis(Assets.boxGeo(0.42, 0.34, sw - 0.12), m.dark, x - 0.45, F + 0.17, zs, { tint: 0x30343b, ...inner });
      B.vis(Assets.chamferBox(0.64, 0.14, sw, 0.04), m.seat, px + 0.32, py - 0.07, zs, seat);
      B.vis(Assets.chamferBox(0.12, BACK, sw, 0.04), m.seat, px - sa * BACK / 2 - ca * 0.06, py + ca * BACK / 2 - sa * 0.06, zs, { ...seat, rz: RECLINE });
      const hr = BACK - 0.16;
      B.vis(Assets.boxGeo(0.015, 0.22, sw - 0.12), m.plastic, px - sa * hr + ca * 0.008, py + ca * hr + sa * 0.008, zs, { rz: RECLINE, tint: 0xf1efe9, ...inner });
      // Ottoman, the screen on the wall ahead
      B.vis(Assets.chamferBox(0.46, 0.4, sw - 0.06, 0.04), m.seat, x + 0.66, F + 0.2, zs, { tint: 0x3a404d, ...inner });
      B.vis(Assets.boxGeo(0.02, 0.3, 0.48), m.dark, x + L / 2 - 0.09, F + 0.86, zs, inner);
      B.vis(Assets.boxGeo(0.01, 0.26, 0.44), m.screen, x + L / 2 - 0.105, F + 0.86, zs, { cast: false });
      // Console against the wall, with a reading lamp
      if (!middle) {
        const zc = zOut + aisle * 0.17;
        B.vis(Assets.chamferBox(1.1, 0.62, 0.28, 0.03), m.plastic, x - 0.25, F + 0.31, zc, { tint: 0x6b5a46, ...inner });
        B.vis(Assets.boxGeo(0.12, 0.05, 0.12), m.led, x - 0.6, F + 0.645, zc, { cast: false });
      }
    });
  }
}

// ---------------------------------------------------------------------------
// Galley, lavatories, signs, masks, debris
// ---------------------------------------------------------------------------
function galley(B, m) {
  const x = AC.cabin.aft, d = 1.05, w = Math.min(liningHalf(x + d, F + 0.1), 1.95), h = 2.2;
  B.box(x + d / 2, F + h / 2, 0, d, h, w * 2, m.plastic, { tint: 0xd6d4cf, ...inner, surface: 'metal' });
  B.vis(Assets.boxGeo(0.01, h - 0.02, w * 2 - 0.04), m.galley, x + d + 0.006, F + h / 2, 0, { ...inner, keepUV: true, ry: Math.PI });
  B.vis(Assets.boxGeo(0.14, 0.04, w * 2), m.alu, x + d + 0.05, F + 1.03, 0, inner);   // worktop lip
  // A trolley left out, and one tipped over in the aisle
  B.box(x + d + 0.45, F + 0.52, -0.7, 0.8, 1.03, 0.3, m.alu, { ...inner, surface: 'metal' });
  B.vis(Assets.boxGeo(0.8, 0.3, 1.03), m.alu, x + d + 2.3, F + 0.15, 0.9, { ry: 0.4, ...inner });
}

function lavatories(B, m) {
  const x0 = AC.doors[0] + DOOR_ZONE + 0.2, x1 = AC.cabin.cockpit;
  [-1, 1].forEach((s) => {
    const z0 = 0.55, z1 = Math.min(liningHalf(x1, ROOF), liningHalf(x0, F + 0.2)) - 0.02;
    B.box((x0 + x1) / 2, F + 1.24, s * (z0 + z1) / 2, x1 - x0, 2.48, z1 - z0, m.plastic, { tint: 0xe9e6df, ...inner, surface: 'metal' });
    B.vis(Assets.boxGeo(0.01, 1.92, 0.72), m.lav, x0 - 0.006, F + 0.97, s * 1.25, { ...inner, keepUV: true, ry: Math.PI });
  });
}

function exitSigns(B, m) {
  // Lit faces fore and aft on a plain box (the text squashed onto a textured box's narrow ends)
  const face = Assets.getGeo('a350Exit', () => new THREE.PlaneGeometry(0.42, 0.13));
  AC.doors.forEach((x) => [-1, 1].forEach((s) => {
    B.vis(Assets.boxGeo(0.05, 0.15, 0.44), m.plastic, x, ROOF - 0.1, s * 1.1, { tint: 0xd8d6d0, ...inner });
    [-1, 1].forEach((f) => B.vis(face, m.exit, x + f * 0.028, ROOF - 0.1, s * 1.1, { ry: f * Math.PI / 2, keepUV: true, cast: false }));
  }));
}

/** Oxygen masks hanging out of the service strips in a few rows. */
function oxygenMasks(B, m) {
  const cup = Assets.cylGeo(0.055, 0.065, 0.07, 8), tube = Assets.boxGeo(0.006, 0.5, 0.006);
  for (let x = -18; x < 7.5; x += 0.79) {
    if (nearDoor(x, 1.4) || Assets.hash(Math.round(x * 5), 3, 9) > 0.35) continue;
    [-2.15, -1.95, -1.75, 1.75, 1.95, 2.15, -0.35, 0, 0.35].forEach((z, i) => {
      const drop = 0.35 + Assets.hash(i, Math.round(x * 5), 4) * 0.25, top = Math.abs(z) > 1 ? BIN - 0.06 : BIN - 0.02;
      B.vis(tube, m.plastic, x + 0.1, top - drop / 2, z, { sy: drop / 0.5, tint: 0xf0f0f0, ...inner });
      B.vis(cup, m.plastic, x + 0.1, top - drop - 0.03, z, { tint: 0xf2c418, ...inner });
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

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------
/** The lining's bands round the section (v = 1 - t / 2π): sidewall, the dado below it, mirrored. */
function liningTex() {
  return Assets.canvasTex(8, (ctx, w, h) => {
    ctx.fillStyle = '#ecebe7'; ctx.fillRect(0, 0, w, h);
    const band = (t0, t1, color) => {
      ctx.fillStyle = color;
      [[1 - t1 / (2 * Math.PI), 1 - t0 / (2 * Math.PI)], [t0 / (2 * Math.PI), t1 / (2 * Math.PI)]].forEach(([a, b]) => ctx.fillRect(0, (1 - b) * h, w, (b - a) * h));
    };
    band(1.74, 2.4, '#a9a8a3');     // dado panels from the armrests down
    band(1.72, 1.74, '#6f6e6a');    // their top edge
  }, { height: 1024 });
}

/** Seat-back screens: a moving map at dusk. */
function screenTex() {
  return Assets.canvasTex(128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0d2140'); g.addColorStop(1, '#1d4a6e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2f5d3a'; ctx.beginPath(); ctx.ellipse(w * 0.35, h * 0.7, w * 0.4, h * 0.25, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(w * 0.15, h * 0.75); ctx.quadraticCurveTo(w * 0.5, h * 0.3, w * 0.85, h * 0.4); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(w * 0.55, h * 0.42, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, h * 0.84, w, h * 0.16);
    ctx.fillStyle = '#dfe7ef'; ctx.font = '11px sans-serif'; ctx.fillText('LIS  02:14', 6, h * 0.95);
  });
}

/** The aft galley's face: trolley bays below the worktop, ovens, boilers and standard units above. */
function galleyTex() {
  return Assets.canvasTex(512, (ctx, w, h) => {
    ctx.fillStyle = '#d9d7d2'; ctx.fillRect(0, 0, w, h);
    const work = h * (1 - 1.03 / 2.2);
    // Trolleys: aluminium fronts with a red latch and a placard each
    for (let i = 0; i < 5; i++) {
      const x = w * (0.03 + i * 0.19), tw = w * 0.17;
      const g = ctx.createLinearGradient(x, 0, x + tw, 0); g.addColorStop(0, '#9ea4aa'); g.addColorStop(0.5, '#c9ced3'); g.addColorStop(1, '#9ea4aa');
      ctx.fillStyle = g; ctx.fillRect(x, work + 8, tw, h - work - 12);
      ctx.strokeStyle = '#6b7178'; ctx.lineWidth = 2; ctx.strokeRect(x + 6, work + 18, tw - 12, h - work - 34);
      ctx.fillStyle = '#c62828'; ctx.fillRect(x + tw / 2 - 10, work + 12, 20, 8);
      ctx.fillStyle = '#f5f5f5'; ctx.fillRect(x + tw / 2 - 18, work + 40, 36, 16);
    }
    ctx.fillStyle = '#8a9097'; ctx.fillRect(0, work - 6, w, 10);   // worktop
    // Ovens and boilers above the worktop, standard units at the top
    for (let i = 0; i < 3; i++) {
      const x = w * (0.05 + i * 0.32);
      ctx.fillStyle = '#5d6268'; ctx.fillRect(x, work - 150, w * 0.26, 120);
      ctx.fillStyle = '#1b1e22'; ctx.fillRect(x + 10, work - 140, w * 0.26 - 20, 80);
      ctx.fillStyle = '#c0c4c8'; ctx.fillRect(x + 10, work - 50, w * 0.26 - 20, 6);
      ctx.fillStyle = '#e65100'; ctx.fillRect(x + w * 0.26 - 26, work - 42, 8, 8);
    }
    for (let i = 0; i < 6; i++) {
      const x = w * (0.03 + i * 0.16);
      ctx.fillStyle = '#cfcdc8'; ctx.fillRect(x, 18, w * 0.14, work - 190);
      ctx.strokeStyle = '#9b9994'; ctx.strokeRect(x, 18, w * 0.14, work - 190);
      ctx.fillStyle = '#f2b33d'; ctx.fillRect(x + w * 0.07 - 6, 24, 12, 8);
    }
  });
}

/** A lavatory door: bi-fold panel, the "occupied" indicator, the no-smoking placard. */
function lavTex() {
  return Assets.canvasTex(256, (ctx, w, h) => {
    ctx.fillStyle = '#e7e4dd'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b9b5ad'; ctx.lineWidth = 3; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.beginPath(); ctx.moveTo(w / 2, 10); ctx.lineTo(w / 2, h - 10); ctx.stroke();
    ctx.fillStyle = '#2e7d32'; ctx.fillRect(w * 0.62, h * 0.46, 40, 14);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.fillText('VACANT', w * 0.63, h * 0.46 + 11);
    ctx.fillStyle = '#8c8f93'; ctx.fillRect(w * 0.56, h * 0.5, 22, 8);
    ctx.fillStyle = '#c62828'; ctx.beginPath(); ctx.arc(w / 2, h * 0.2, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e7e4dd'; ctx.beginPath(); ctx.arc(w / 2, h * 0.2, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#333'; ctx.fillRect(w / 2 - 9, h * 0.2 - 2, 18, 4);
  }, { height: 512 });
}

function exitTex() {
  return Assets.canvasTex(256, (ctx, w, h) => {
    ctx.fillStyle = '#f4f4f0'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d0141e'; ctx.font = 'bold 54px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', w / 2, h / 2 + 2);
  }, { height: 80 });
}
