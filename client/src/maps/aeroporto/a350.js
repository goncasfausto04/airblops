/**
 * The A350 at gate 21: an enterable airliner, nose toward +X, cabin floor at
 * AC.floor (4.15 m). The fuselage is a loft through elliptical stations with
 * holes cut where the doors stand open; inside it a lining (the same loft, a
 * little smaller, seen from inside), a flat ceiling with the overhead bins,
 * carpet, seats in a 2-3-2 layout with two 1 m aisles, business pods at the
 * front, galleys and lavatories, and a cockpit. Windows glow with daylight.
 *
 * Colliders follow the hull per segment along the cabin (floor and lower lobe,
 * side walls with the open doors left out, ceiling and upper lobe), so you can
 * walk under the nose and the rear fuselage (the belly is 2.2 m up there), and
 * the seats are blocks as high as their backs (crouch cover; jump over them).
 *
 * Outside: wings with sharklets, Trent-like engines, the main and nose gear, the
 * belly fairing (it blocks the middle underneath), the tail. The slide at the
 * left door over the wing is a stepped ramp you can walk up.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { fuselageLoft, halfWidthAt, stationAt } from '../../world/aircraft.js';
import { AC, ENGINE, OPEN_DOORS, STATIONS, WING } from './layout.js';

const F = AC.floor, CEIL = AC.ceil, DW = AC.doorW, DH = AC.doorH;
const LENGTH = AC.nose - AC.tail;
const sec = (x) => stationAt(STATIONS, x);
const halfAt = (x, y) => halfWidthAt(sec(x), y);
const metal = { surface: 'metal' };
/** Lining inset from the skin. */
const INSET = 0.16;

/** Is the loft quad at (x, angle t from the crown) inside an open door? */
function inDoor(x, t) {
  const side = t < Math.PI ? 1 : -1;
  return OPEN_DOORS.some(([i, s]) => {
    if (s !== side || Math.abs(x - AC.doors[i]) > DW / 2) return false;
    const [, hh, cy] = sec(x), y = cy + hh * Math.cos(t);
    return y > F - 0.05 && y < F + DH;
  });
}

export function a350(B, M) {
  const skin = new THREE.MeshStandardMaterial({ map: liveryTex(), roughness: 0.38, metalness: 0.2 });
  const lining = M.interior.clone(); lining.side = THREE.BackSide;
  const glow = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xcfe2f5, emissiveIntensity: 1.1, roughness: 1 });

  // Skin, with the open doors cut out
  B.vis(fuselageLoft(STATIONS, { seg: 48, x0: AC.tail, length: LENGTH, skip: inDoor }), skin, 0, 0, 0, { keepUV: true });
  hullColliders(B);
  cabin(B, M, lining, glow);
  doorways(B, M);
  wings(B, M);
  engines(B, M);
  gear(B, M);
  tail(B, M);
  slide(B, M);
}

// ---------------------------------------------------------------------------
// Hull colliders
// ---------------------------------------------------------------------------
/** The cabin cut into segments: every metre where the hull tapers, at the open doors' edges. */
function cabinSegments() {
  const cuts = new Set([AC.cabin.aft, AC.cabin.fwd]);
  for (let x = Math.ceil(AC.cabin.aft); x < AC.cabin.fwd; x += 1) if (x < -14 || x > 21.5) cuts.add(x);
  cuts.add(-14); cuts.add(21.5);
  OPEN_DOORS.forEach(([i]) => { cuts.add(AC.doors[i] - DW / 2); cuts.add(AC.doors[i] + DW / 2); });
  const xs = [...cuts].filter((x) => x >= AC.cabin.aft && x <= AC.cabin.fwd).sort((a, b) => a - b);
  return xs.slice(0, -1).map((x, k) => [x, xs[k + 1]]);
}

/** Narrowest half width over a segment at height y. */
const minHalf = (xa, xb, y) => Math.min(halfAt(xa, y), halfAt(xb, y), halfAt((xa + xb) / 2, y));

/** Inner half width of the cabin over a segment (between the floor and the ceiling). */
export const cabinHalf = (xa, xb) => Math.min(minHalf(xa, xb, F), minHalf(xa, xb, CEIL)) - INSET;

function hullColliders(B) {
  cabinSegments().forEach(([xa, xb]) => {
    const cx = (xa + xb) / 2, len = xb - xa, [, hh, cy] = sec(cx), w = cabinHalf(xa, xb);
    // Floor and the lower lobe (two slabs, each as wide as the hull at its lower edge)
    B.collider(cx, F - 0.175, 0, len, 0.35, minHalf(xa, xb, F - 0.35) * 2, 0, metal);
    const yb = cy - hh * 0.9, ym = (yb + F - 0.35) / 2;
    B.collider(cx, (ym + F - 0.35) / 2, 0, len, F - 0.35 - ym, minHalf(xa, xb, ym) * 2, 0, metal);
    B.collider(cx, (yb + ym) / 2, 0, len, ym - yb, minHalf(xa, xb, yb) * 2, 0, metal);
    // Side walls; an open door leaves only the header above it
    const doorHere = (side) => OPEN_DOORS.some(([i, s]) => s === side && cx > AC.doors[i] - DW / 2 && cx < AC.doors[i] + DW / 2);
    [-1, 1].forEach((side) => {
      const y0 = doorHere(side) ? F + DH : F;
      B.collider(cx, (y0 + CEIL) / 2, side * (w + 0.2), len, CEIL - y0, 0.4, 0, metal);
    });
    // Ceiling and the upper lobe
    const top = cy + hh * 0.92;
    B.collider(cx, (CEIL + top) / 2, 0, len, top - CEIL, minHalf(xa, xb, CEIL) * 2, 0, { ...metal, map: false });
  });
  // Nose ahead of the cockpit and the tail cone behind the aft bulkhead: solid
  const solid = (xa, xb) => {
    const [hwa, hha, cya] = sec(xa), [hwb, hhb, cyb] = sec(xb);
    const hwMin = Math.min(hwa, hwb), hhMin = Math.min(hha, hhb), cy = (cya + cyb) / 2;
    B.collider((xa + xb) / 2, cy, 0, xb - xa, hhMin * 1.7, hwMin * 1.7, 0, { ...metal, map: false });
  };
  for (let x = AC.cabin.fwd; x < AC.nose - 0.3; x += 0.7) solid(x, Math.min(AC.nose, x + 0.7));
  for (let x = AC.tail; x < AC.cabin.aft; x += 1.2) solid(x, Math.min(AC.cabin.aft, x + 1.2));
}

// ---------------------------------------------------------------------------
// Cabin
// ---------------------------------------------------------------------------
/** Door zones (cross-aisles): no seats within this distance of a door. */
const DOOR_ZONE = 1.2;
const nearDoor = (x, d = DOOR_ZONE) => AC.doors.some((dx) => Math.abs(x - dx) < d);

function cabin(B, M, lining, glow) {
  const { aft, fwd, cockpit } = AC.cabin;
  const cabinStations = [[aft, ...sec(aft)], ...STATIONS.filter(([x]) => x > aft && x < fwd), [fwd, ...sec(fwd)]];
  B.vis(fuselageLoft(cabinStations, { seg: 48, inset: INSET, skip: inDoor }), lining, 0, 0, 0, { ao: false, cast: false });
  const inner = { groundY: F, cast: false };

  // Carpet, ceiling panels and light strips, per segment
  cabinSegments().forEach(([xa, xb]) => {
    const cx = (xa + xb) / 2, len = xb - xa;
    B.vis(Assets.boxGeo(len + 0.01, 0.06, minHalf(xa, xb, F) * 2 - 0.1), M.fabric, cx, F - 0.03, 0, { tint: 0x3a4150, ...inner });
    const wc = minHalf(xa, xb, CEIL) - INSET;
    B.vis(Assets.boxGeo(len + 0.01, 0.05, wc * 2), M.interior, cx, CEIL + 0.025, 0, { tint: 0xf1efe9, ...inner, ao: false });   // (no underside darkening: it's lit from below)
    if (cx < cockpit - 0.5) [-1, 1].forEach((s) => B.vis(Assets.boxGeo(len, 0.02, 0.14), M.lightPanel, cx, CEIL - 0.005, s * AC.aisle, { cast: false }));
  });

  // Bulkheads: aft (galley wall) and the cockpit's front (instrument panel side), filling the whole section
  const disc = Assets.getGeo('a350Disc', () => new THREE.CircleGeometry(1, 40));
  [[aft, Math.PI / 2], [fwd, -Math.PI / 2]].forEach(([x, ry]) => {
    const [hw, hh, cy] = sec(x);
    B.vis(disc, M.interior, x, cy, 0, { sx: hw - INSET + 0.02, sy: hh - INSET + 0.02, ry, tint: 0xe2ddd3, ...inner });
  });

  // Windows: soft daylight panes on the lining, every metre (none at the doors or in the cockpit)
  for (let x = aft + 1.2; x < cockpit - 0.6; x += 0.98) {
    if (nearDoor(x, 0.9)) continue;
    const w = halfAt(x, F + 1.2) - INSET - 0.01;
    [-1, 1].forEach((s) => B.vis(Assets.boxGeo(0.25, 0.36, 0.02), glow, x, F + 1.2, s * w, { cast: false }));
  }

  // Overhead bins along both sides (stopped at the doors), with colliders
  binRun(B, M, aft + 2.6, AC.doors[3] - DOOR_ZONE);
  binRun(B, M, AC.doors[3] + DOOR_ZONE, AC.doors[2] - DOOR_ZONE);
  binRun(B, M, AC.doors[2] + DOOR_ZONE, AC.doors[1] - DOOR_ZONE);
  binRun(B, M, AC.doors[1] + DOOR_ZONE, AC.doors[0] - DOOR_ZONE);

  // Seats: economy behind door 2 (with a gap torn out in the middle), business pods ahead of it
  seats(B, M, AC.doors[3] + DOOR_ZONE + 0.2, AC.doors[2] - DOOR_ZONE);
  seats(B, M, AC.doors[2] + DOOR_ZONE, -1.0);
  seats(B, M, 1.0, AC.doors[1] - DOOR_ZONE - 0.1);
  pods(B, M, AC.doors[1] + DOOR_ZONE + 0.2, AC.doors[0] - DOOR_ZONE - 0.2);

  // Galleys and lavatories: aft galley against the bulkhead, lavatories either side of the cockpit door
  const wAft = cabinHalf(aft, aft + 1.4);
  B.box(aft + 0.55, F + 1.0, 0, 1.1, 2.0, wAft * 2 - 0.5, M.interior, { tint: 0xd9d6cf, ...inner, surface: 'metal' });
  for (let i = 0; i < 4; i++) B.vis(Assets.boxGeo(0.04, 0.95, 0.3), M.alu, aft + 1.12, F + 0.5, -1.0 + i * 0.66, { ...inner });
  B.box(aft + 2.0, F + 0.5, -0.6, 0.4, 1.0, 0.3, M.alu, { ...inner, surface: 'metal' });   // a trolley left out
  const wFwd = cabinHalf(AC.doors[0] + 1.4, cockpit);
  [-1, 1].forEach((s) => {
    const z0 = 0.6, z1 = wFwd;
    B.box((AC.doors[0] + 1.4 + cockpit) / 2, (F + CEIL) / 2, s * (z0 + z1) / 2, cockpit - AC.doors[0] - 1.4, CEIL - F, z1 - z0, M.interior, { tint: 0xe6e2da, ...inner, surface: 'metal' });
    B.vis(Assets.boxGeo(0.03, 1.9, 0.75), M.panel, AC.doors[0] + 1.38, F + 0.98, s * 1.4, { tint: 0xc8c4bc, ...inner });   // lavatory door
  });
  B.collider(cockpit, F + DH + (CEIL - F - DH) / 2, 0, 0.12, CEIL - F - DH, 1.2, 0, metal);   // over the cockpit door
  B.vis(Assets.boxGeo(0.1, CEIL - F - DH, 1.2), M.interior, cockpit, F + DH + (CEIL - F - DH) / 2, 0, { tint: 0xe6e2da, ...inner });
  flightDeck(B, M, glow);
  luggage(B, M);
}

function binRun(B, M, x0, x1) {
  if (x1 - x0 < 0.8) return;
  const len = x1 - x0, cx = (x0 + x1) / 2;
  [-1, 1].forEach((s) => {
    const w = cabinHalf(x0, x1);
    B.box(cx, CEIL - 0.3, s * (w - 0.38), len, 0.56, 0.72, M.interior, { tint: 0xf3f1ec, groundY: F, cast: false, surface: 'metal' });
    B.vis(Assets.boxGeo(len - 0.04, 0.03, 0.02), M.dark, cx, CEIL - 0.55, s * (w - 0.75), { cast: false });   // handrail line
  });
}

/** 2-3-2 seat rows between x0 and x1 (facing +X); one collider block per seat group. */
function seats(B, M, x0, x1) {
  if (x1 - x0 < 0.8) return;
  const [o0, o1] = AC.seatOuter, m = AC.seatMid;
  const groups = [[-o1, -o0, 2], [-m, m, 3], [o0, o1, 2]];
  groups.forEach(([z0, z1, n]) => B.collider((x0 + x1) / 2, F + 0.55, (z0 + z1) / 2, x1 - x0, 1.1, z1 - z0, 0, { surface: 'fabric', map: false }));
  for (let x = x1 - 0.42; x > x0 + 0.3; x -= 0.9) {
    groups.forEach(([z0, z1, n], g) => {
      const w = (z1 - z0) / n;
      for (let k = 0; k < n; k++) {
        const z = z0 + w * (k + 0.5), tint = Assets.hash(Math.round(x * 3), k + g * 4, 7) < 0.12 ? 0x3d4c66 : 0x23467e;
        B.vis(Assets.boxGeo(0.48, 0.14, w - 0.05), M.seat, x + 0.02, F + 0.45, z, { tint, groundY: F, cast: false });
        B.vis(Assets.boxGeo(0.1, 0.72, w - 0.06), M.seat, x - 0.25, F + 0.78, z, { rz: -0.12, tint, groundY: F, cast: false });
        B.vis(Assets.boxGeo(0.08, 0.16, w - 0.1), M.fabric, x - 0.27, F + 1.06, z, { rz: -0.12, tint: 0xe9e6de, groundY: F, cast: false });
      }
      [z0, z1].forEach((z) => B.vis(Assets.boxGeo(0.42, 0.06, 0.05), M.dark, x, F + 0.62, z, { cast: false }));
      B.vis(Assets.boxGeo(0.5, 0.4, z1 - z0 - 0.1), M.dark, x, F + 0.2, (z0 + z1) / 2, { cast: false });
    });
  }
}

/** Business class: rows of pods (window singles, middle pairs) between x0 and x1. */
function pods(B, M, x0, x1) {
  const [o0, o1] = AC.seatOuter, m = AC.seatMid, shell = { tint: 0xd9d5cc, groundY: F, cast: false };
  [[-o1, -o0], [-m, m], [o0, o1]].forEach(([z0, z1]) => B.collider((x0 + x1) / 2, F + 0.6, (z0 + z1) / 2, x1 - x0, 1.2, z1 - z0, 0, { surface: 'fabric', map: false }));
  for (let x = x1 - 1.1; x > x0 + 0.9; x -= 2.3) {
    [[-o1, -o0], [-m, 0], [0, m], [o0, o1]].forEach(([z0, z1]) => {
      const z = (z0 + z1) / 2, w = z1 - z0;
      B.vis(Assets.boxGeo(2.1, 1.2, 0.06), M.interior, x, F + 0.6, z0 + 0.03, shell);
      B.vis(Assets.boxGeo(2.1, 1.2, 0.06), M.interior, x, F + 0.6, z1 - 0.03, shell);
      B.vis(Assets.boxGeo(0.06, 1.2, w), M.interior, x - 1.02, F + 0.6, z, shell);
      B.vis(Assets.boxGeo(0.7, 0.18, w - 0.2), M.seat, x - 0.45, F + 0.5, z, { tint: 0x1f2f55, groundY: F, cast: false });
      B.vis(Assets.boxGeo(0.12, 0.8, w - 0.24), M.seat, x - 0.82, F + 0.9, z, { rz: -0.18, tint: 0x1f2f55, groundY: F, cast: false });
      B.vis(Assets.boxGeo(0.75, 0.42, w - 0.2), M.seat, x + 0.55, F + 0.32, z, { tint: 0x2b3b62, groundY: F, cast: false });   // ottoman
      B.vis(Assets.boxGeo(0.04, 0.32, 0.5), M.dark, x + 0.98, F + 0.95, z, { cast: false });   // screen
    });
  }
}

/** Cockpit: two seats, the pedestal, the instrument panel, and the windscreen's daylight. */
function flightDeck(B, M, glow) {
  const x = AC.cabin.cockpit, fwd = AC.cabin.fwd, inner = { groundY: F, cast: false };
  [-0.62, 0.62].forEach((z) => {
    B.box(x + 0.75, F + 0.3, z, 0.6, 0.6, 0.55, M.seat, { tint: 0x2f2f33, ...inner, surface: 'fabric' });
    B.vis(Assets.boxGeo(0.12, 0.85, 0.52), M.seat, x + 0.42, F + 0.95, z, { rz: -0.15, tint: 0x2f2f33, ...inner });
  });
  B.box(fwd - 0.6, F + 0.45, 0, 0.9, 0.9, 0.42, M.dark, { ...inner, surface: 'metal' });
  B.box(fwd - 0.18, F + 0.95, 0, 0.36, 0.5, cabinHalf(fwd - 0.4, fwd) * 2 - 0.2, M.dark, { ...inner, surface: 'metal' });
  const screens = new THREE.MeshStandardMaterial({ color: 0x0b1320, emissive: 0x2a6a9a, emissiveIntensity: 0.7, roughness: 0.4 });
  [-1.05, -0.45, 0.45, 1.05].forEach((z) => B.vis(Assets.boxGeo(0.02, 0.26, 0.34), screens, fwd - 0.37, F + 1.0, z, { cast: false }));
  // Windscreen and side windows: daylight panes on the front wall above the glareshield
  [-0.95, -0.35, 0.35, 0.95].forEach((z) => B.vis(Assets.boxGeo(0.02, 0.5, 0.52), glow, fwd - 0.03, F + 1.55, z, { cast: false }));
}

/** Bags dropped in the aisles and the door zones (low: they don't block). */
function luggage(B, M) {
  [[-15.3, -1.1, 0x2b2f36], [-4.6, 1.2, 0x7a2c2c], [3.8, -1.2, 0x34465a], [9.6, 0.3, 0x5a4a32], [-20.1, -0.6, 0x23262b], [14.2, 1.1, 0x6b6f75]].forEach(([x, z, tint], i) => {
    B.vis(Assets.chamferBox(0.55, 0.36, 0.38, 0.04), M.fabric, x, F + 0.18, z, { ry: i * 0.9, tint, groundY: F, cast: false });
  });
}

// ---------------------------------------------------------------------------
// Door openings, door panels
// ---------------------------------------------------------------------------
function doorways(B, M) {
  OPEN_DOORS.forEach(([i, side]) => {
    const xd = AC.doors[i], frame = { tint: 0x9aa0a8, cast: false };
    // A frame round the hole closes the gap between the skin and the lining
    [F, F + DH].forEach((y) => B.vis(Assets.boxGeo(DW + 0.2, 0.08, 0.36), M.paint, xd, y, side * (halfAt(xd, y) - 0.08), frame));
    [-1, 1].forEach((e) => B.vis(Assets.boxGeo(0.08, DH, 0.36), M.paint, xd + e * DW / 2, F + DH / 2, side * (halfAt(xd, F + 1) - 0.08), frame));
    // The door itself, swung forward along the skin (clear of the jet bridge at door 1)
    const off = i === 0 ? 2.35 : 1.6;
    B.vis(Assets.chamferBox(DW, DH, 0.2, 0.05), M.white, xd + off, F + DH / 2 + 0.05, side * (halfAt(xd, F + 1) + 0.42), { tint: 0xe4e6ea });
    B.vis(Assets.boxGeo(0.5, 0.08, 0.08), M.steel, xd + off - DW / 2 - 0.2, F + 1.3, side * (halfAt(xd, F + 1) + 0.22), { tint: 0x8a9097 });
  });
}

// ---------------------------------------------------------------------------
// Wings, engines, gear, tail
// ---------------------------------------------------------------------------
function wings(B, M) {
  const [root, kink, tip] = WING;
  [-1, 1].forEach((s) => {
    const at = (p) => ({ ...p, z: p.z * s });
    B.vis(B.aircraft.airfoilLoft(at(root), at(kink), 12), M.wing, 0, 0, 0, { keepUV: true });
    B.vis(B.aircraft.airfoilLoft(at(kink), at(tip), 12), M.wing, 0, 0, 0, { keepUV: true });
    // Curved sharklet: two vertical pieces
    const w1 = { le: tip.le - 0.2, te: tip.te, y: tip.y, z: s * tip.z, h: 0.26 }, w2 = { le: tip.te + 0.4, te: tip.te - 1.0, y: tip.y + 1.3, z: s * (tip.z + 0.55), h: 0.2 };
    const w3 = { le: tip.te - 0.7, te: tip.te - 1.4, y: tip.y + 3.1, z: s * (tip.z + 0.75), h: 0.12 };
    B.vis(B.aircraft.airfoilLoft(w1, w2, 8, true), M.wing, 0, 0, 0, { keepUV: true });
    B.vis(B.aircraft.airfoilLoft(w2, w3, 8, true), M.wing, 0, 0, 0, { keepUV: true });
    // Flap track fairings under the trailing edge
    // (the inboard one clears the slide at door 3 left)
    [8.6, 14, 20].forEach((z) => {
      const p = wingAt(z);
      B.vis(Assets.getGeo('a350Fairing', () => new THREE.SphereGeometry(1, 10, 6)), M.wing, p.te + 0.6, p.y - p.h * 0.5, s * z, { sx: 1.9, sy: 0.32, sz: 0.28 });
    });
    // Colliders: slabs along the span
    for (let z = root.z; z < tip.z; z += 2.0) {
      const p = wingAt(z + 1.0);
      B.collider((p.le + p.te) / 2, p.y, s * (z + 1.0), p.le - p.te, Math.max(0.35, p.h), 2.1, 0, { ...metal, map: false });
    }
  });
  // Wing-to-body fairing: the belly bulge under the wing box blocks the middle underneath
  B.vis(Assets.getGeo('a350Belly', () => new THREE.SphereGeometry(1, 24, 12)), M.white, -0.6, 3.05, 0, { sx: 9.6, sy: 1.35, sz: 2.75, tint: 0xd6d9dd });
  B.collider(-0.6, 2.55, 0, 16.5, 1.6, 4.4, 0, metal);
}

/** Wing section at span |z| (interpolated root -> kink -> tip). */
export function wingAt(z) {
  const [a, b] = z <= WING[1].z ? [WING[0], WING[1]] : [WING[1], WING[2]];
  const t = Math.min(1, Math.max(0, (z - a.z) / (b.z - a.z)));
  const l = (k) => a[k] + (b[k] - a[k]) * t;
  return { le: l('le'), te: l('te'), y: l('y'), h: l('h') };
}

function engines(B, M) {
  const E = ENGINE;
  const nacelle = Assets.getGeo('a350Nacelle', () => B.aircraft.latheX([[1.28, 0], [1.48, 0.15], [1.55, 0.9], [1.52, 3.4], [1.32, 5.0], [1.0, 6.0], [0.72, E.len]], 28, -1));
  const plug = Assets.getGeo('a350Plug', () => new THREE.ConeGeometry(0.62, 1.4, 16).rotateZ(Math.PI / 2));
  const spinner = Assets.getGeo('a350Spinner', () => new THREE.ConeGeometry(0.42, 0.75, 16).rotateZ(-Math.PI / 2));
  [-1, 1].forEach((s) => {
    const z = s * E.z, p = wingAt(E.z);
    B.vis(nacelle, M.paint, E.intake, E.y, z, { tint: 0xe9ebee, keepUV: true });
    B.vis(Assets.getGeo('a350Lip', () => new THREE.TorusGeometry(1.38, 0.1, 8, 28).rotateY(Math.PI / 2)), M.chrome, E.intake + 0.02, E.y, z, { tint: 0xc9ced4 });
    B.vis(Assets.cylGeo(1.3, 1.3, 0.05, 28), M.dark, E.intake - 0.45, E.y, z, { rz: Math.PI / 2 });
    B.vis(spinner, M.dark, E.intake - 0.6, E.y, z, { tint: 0x2a2d31 });
    B.vis(plug, M.steel, E.intake - E.len - 0.45, E.y, z, { tint: 0x6a6460 });
    const pyX = E.intake - 2.9, pyY = E.y + E.r + 0.32;
    B.vis(Assets.chamferBox(6.4, 0.72, 0.42, 0.12), M.white, pyX, pyY, z, { tint: 0xe2e4e8 });   // pylon
    B.vis(Assets.boxGeo(3.2, Math.max(0.2, p.y - pyY), 0.36), M.white, pyX - 1.6, (p.y + pyY) / 2, z, { tint: 0xe2e4e8 });
    // (two boxes follow the round nacelle: a full one round the middle, a narrower one under it)
    B.collider(E.intake - E.len / 2, E.y + 0.25, z, E.len, E.r * 2 - 0.5, E.r * 2, 0, metal);
    B.collider(E.intake - E.len / 2, E.y - E.r + 0.25, z, E.len - 1.0, 0.5, E.r * 1.3, 0, metal);
    B.collider(pyX, pyY, z, 6.4, 0.72, 0.45, 0, { ...metal, map: false });
  });
}

function gear(B, M) {
  const steel = { tint: 0xb9bec4 }, wheel = Assets.cylGeo(0.62, 0.62, 0.4, 18), hub = Assets.cylGeo(0.3, 0.3, 0.42, 12);
  // Main gear: a six-wheel bogie each side under the wing root
  [-1, 1].forEach((s) => {
    const x = -2.5, z = s * 4.9, top = wingAt(4.9).y - 0.45;
    [-0.95, 0, 0.95].forEach((dx) => [-0.38, 0.38].forEach((dz) => {
      B.vis(wheel, M.rubber, x + dx, 0.62, z + dz, { rx: Math.PI / 2 });
      B.vis(hub, M.steel, x + dx, 0.62, z + dz, { rx: Math.PI / 2, tint: 0x9aa0a6 });
    }));
    B.vis(Assets.boxGeo(2.6, 0.22, 0.22), M.steel, x, 0.82, z, steel);
    B.vis(Assets.cylGeo(0.2, 0.24, top - 0.8, 12), M.chrome, x, (top + 0.8) / 2, z, steel);
    B.vis(Assets.boxGeo(0.12, top - 1.2, 0.12), M.steel, x + 1.0, (top + 1.2) / 2, z - s * 0.3, { rz: 0.4, ...steel });
    B.collider(x, 0.65, z, 2.9, 1.3, 1.55, 0, metal);
    B.collider(x, (top + 1.3) / 2, z, 0.5, top - 1.3, 0.5, 0, metal);
  });
  // Nose gear
  const nx = 23.6, bottom = 5.18 - 2.94;
  [-0.3, 0.3].forEach((dz) => B.vis(Assets.cylGeo(0.5, 0.5, 0.3, 16), M.rubber, nx, 0.5, dz, { rx: Math.PI / 2 }));
  B.vis(Assets.cylGeo(0.14, 0.17, bottom - 0.4, 10), M.chrome, nx, (bottom + 0.4) / 2 + 0.1, 0, steel);
  B.vis(Assets.boxGeo(0.12, 1.4, 0.12), M.steel, nx - 0.6, 1.4, 0, { rz: -0.5, ...steel });
  B.collider(nx, 0.5, 0, 1.0, 1.0, 1.0, 0, metal);
  B.collider(nx, (bottom + 1.0) / 2, 0, 0.36, bottom - 1.0, 0.36, 0, metal);
}

function tail(B, M) {
  const finTex = finMaterial();
  [-1, 1].forEach((s) => B.vis(B.aircraft.airfoilLoft({ le: -23.4, te: -29.0, z: s * 1.4, y: 7.25, h: 0.55 }, { le: -27.9, te: -30.3, z: s * 9.2, y: 7.95, h: 0.18 }, 10), M.wing, 0, 0, 0, { keepUV: true }));
  B.vis(B.aircraft.airfoilLoft({ le: -20.4, te: -29.6, y: 7.6, z: 0, h: 0.9 }, { le: -27.6, te: -31.0, y: 17.0, z: 0, h: 0.3 }, 12, true), finTex, 0, 0, 0, { keepUV: true });
  B.collider(-26.5, 7.6, 0, 6.5, 0.4, 16, 0, { ...metal, map: false });
  [[-25.5, 10], [-27.5, 13.5], [-29, 16]].forEach(([x, y]) => B.collider(x, y, 0, 4.5, 3.4, 0.6, 0, { ...metal, map: false }));
  B.vis(Assets.cylGeo(0.18, 0.18, 0.3, 10), M.dark, AC.tail - 0.05, 7.1, 0, { rz: Math.PI / 2 });   // APU exhaust
  B.vis(Assets.boxGeo(0.2, 0.1, 0.1), M.paint, 4, 8.25, 0, { tint: 0xd02a2a });   // beacon
}

// ---------------------------------------------------------------------------
// The evacuation slide at door 3 left: a stepped ramp from the apron up to the sill
// ---------------------------------------------------------------------------
export const SLIDE = { steps: 16, run: 0.49, width: 1.5 };

function slide(B, M) {
  const x = AC.doors[2], side = -1, top = halfAt(x, F) + 0.25, { steps, run, width } = SLIDE;
  const rise = F / steps, len = steps * run, footZ = side * (top + len);
  const f = B.frame(x, footZ, side < 0 ? 0 : Math.PI);   // local +Z climbs toward the door
  for (let i = 0; i < steps; i++) f.col(0, rise * (i + 0.5), (i + 0.5) * run, width, rise, run, { surface: 'fabric', map: i > steps / 2 });
  const pitch = Math.atan2(F, len), slope = Math.hypot(F, len), yellow = 0xe2b636;
  // Bed and the two inflated side tubes (the bed rides along the steps' front corners)
  f.vis(Assets.boxGeo(width - 0.3, 0.12, slope), M.fabric, 0, F / 2 + rise * 0.55, len / 2, { rx: -pitch, tint: 0xc9a43a });
  const tube = Assets.cylGeo(0.24, 0.24, slope + 0.4, 12);
  [-1, 1].forEach((sx) => f.vis(tube, M.fabric, sx * (width / 2 - 0.1), F / 2 + rise * 0.55 + 0.2, len / 2, { rx: Math.PI / 2 - pitch, tint: yellow }));
  f.vis(Assets.cylGeo(0.26, 0.26, width + 0.2, 12), M.fabric, 0, F + 0.15, len - 0.1, { rz: Math.PI / 2, tint: yellow });       // the girt at the sill
  f.vis(Assets.cylGeo(0.3, 0.3, width + 0.3, 12), M.fabric, 0, 0.3, -0.05, { rz: Math.PI / 2, tint: yellow });             // toe end on the apron
}

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------
/** White fuselage with a grey belly, window rows, door outlines, the black cockpit mask and titles. */
function liveryTex() {
  const W = 2048, H = 512, px = (x) => ((x - AC.tail) / LENGTH) * W, py = (t) => (t / (Math.PI * 2)) * H;
  return Assets.canvasTex(W, (ctx) => {
    ctx.fillStyle = '#eceef1'; ctx.fillRect(0, 0, W, H);
    const belly = ctx.createLinearGradient(0, py(Math.PI - 1.1), 0, py(Math.PI + 1.1));
    belly.addColorStop(0, 'rgba(190,196,204,0)'); belly.addColorStop(0.35, '#bfc5cc'); belly.addColorStop(0.65, '#bfc5cc'); belly.addColorStop(1, 'rgba(190,196,204,0)');
    ctx.fillStyle = belly; ctx.fillRect(0, py(Math.PI - 1.1), W, py(2.2));
    [1, -1].forEach((side) => {
      const ty = (t) => py(side > 0 ? t : Math.PI * 2 - t);
      ctx.fillStyle = '#1a1f26';
      for (let x = AC.cabin.aft + 1.2; x < AC.cabin.cockpit - 0.6; x += 0.98) {
        if (AC.doors.some((d) => Math.abs(x - d) < 0.9)) continue;
        ctx.fillRect(px(x) - 3, ty(1.55) - 6, 7, 11);
      }
      ctx.strokeStyle = '#8f959c'; ctx.lineWidth = 2;
      AC.doors.forEach((x) => ctx.strokeRect(px(x) - 22, ty(1.92) - 2, 44, py(0.68)));
      // The A350's black mask round the cockpit windows
      ctx.fillStyle = '#121418';
      ctx.beginPath();
      [[25.4, 1.08], [25.8, 0.8], [26.6, 0.62], [27.3, 0.68], [27.6, 0.9], [27.2, 1.1], [26.1, 1.16]].forEach(([x, t], k) => (k ? ctx.lineTo(px(x), ty(t)) : ctx.moveTo(px(x), ty(t))));
      ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(px(9.5), ty(0.98)); if (side < 0) ctx.scale(-1, -1);
      ctx.fillStyle = '#00205b'; ctx.font = 'bold 44px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('AIRBUS', 0, 0);
      ctx.restore();
      ctx.save(); ctx.translate(px(-15.5), ty(0.98)); if (side < 0) ctx.scale(-1, -1);
      ctx.fillStyle = '#2b6cb0'; ctx.font = 'bold 30px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('A350 XWB', 0, 0);
      ctx.restore();
    });
    // Light grime and a few scorch marks on the aft fuselage
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = 'rgba(90,90,90,0.06)';
      ctx.fillRect(Assets.hash(i, 1, 5) * W, Assets.hash(i, 2, 5) * H, 3, 14 + Assets.hash(i, 3, 5) * 30);
    }
    for (let i = 0; i < 4; i++) {
      const x = (0.12 + Assets.hash(i, 4, 5) * 0.3) * W, y = (0.25 + Assets.hash(i, 5, 5) * 0.5) * H, r = 30 + Assets.hash(i, 6, 5) * 50;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(20,18,16,0.45)'); g.addColorStop(1, 'rgba(20,18,16,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, { height: H });
}

/** Fin: deep blue with a lighter sweep and the type name. */
function finMaterial() {
  const tex = Assets.canvasTex(512, (ctx, w) => {
    const g = ctx.createLinearGradient(0, 0, w, w);
    g.addColorStop(0, '#0b2a6b'); g.addColorStop(1, '#00205b');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#3d8fd6'; ctx.beginPath(); ctx.moveTo(0, w * 0.78); ctx.quadraticCurveTo(w * 0.5, w * 0.6, w, w * 0.7); ctx.lineTo(w, w * 0.76); ctx.quadraticCurveTo(w * 0.5, w * 0.68, 0, w * 0.86); ctx.fill();
    ctx.fillStyle = '#f1f3f6'; ctx.font = 'bold 70px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    [0.25, 0.75].forEach((u) => { ctx.save(); ctx.translate(w * u, w * 0.42); ctx.scale(-1, 1); ctx.fillText('A350', 0, 0); ctx.restore(); });   // mirrored: see a321.js finTex
  });
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.15, side: THREE.DoubleSide });
}
