/**
 * The A350 at gate 21: an enterable airliner, nose toward +X, cabin floor at
 * AC.floor (4.15 m). The fuselage is a loft through elliptical stations (see
 * hull.js) with real holes: the open doors, a window at every frame along the
 * cabin and the flight deck's six windows, glazed, so you can see in and out.
 * The cabin (cabin.js) and the flight deck (cockpit.js) sit inside it.
 *
 * Colliders follow the hull per segment along the cabin (floor and lower lobe,
 * side walls with the open doors left out, ceiling and upper lobe), so you can
 * walk under the nose and the rear fuselage (the belly is 2.2 m up there).
 *
 * Outside: wings with sharklets and flap track fairings, Trent XWB-like
 * engines, the main and nose gear, the belly fairing (it blocks the middle
 * underneath), the tail. The slide at the left door over the wing is a stepped
 * ramp you can walk up.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { fuselageLoft, holeReveals, loftPatch, offsetOutline, outlineReveal } from '../../world/aircraft.js';
import { cabin } from './cabin.js';
import { flightDeck } from './cockpit.js';
import { CEIL, COCKPIT_OUTLINES, F, HOLES, HULL, HULL_XS, INSET, TS, cabinHalf, cabinSegments, halfAt, inHole, inWindowHole, liningHalf, minHalf, sec } from './hull.js';
import { AC, COCKPIT_PATCH, ENGINE, OPEN_DOORS, WING } from './layout.js';

export { cabinHalf };
const DW = AC.doorW, DH = AC.doorH;
const LENGTH = AC.nose - AC.tail;
const metal = { surface: 'metal' };

let mats = null;
/** The airliner's own materials (no vertex colours: the skin and glass are not tinted). */
function materials() {
  if (mats) return mats;
  mats = {
    skin: new THREE.MeshStandardMaterial({ map: liveryTex(), roughness: 0.36, metalness: 0.2 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x1d2a36, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 }),
    // (the flight deck's glass is darker and more reflective from outside, as on the real thing)
    windscreen: new THREE.MeshStandardMaterial({ color: 0x14202c, roughness: 0.03, metalness: 0.85, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.FrontSide, envMapIntensity: 2.4 }),
    frame: new THREE.MeshStandardMaterial({ color: 0xc4c8cc, roughness: 0.3, metalness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    deckReveal: new THREE.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x0e0f11 }),
    mask: new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.25, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    reveal: new THREE.MeshStandardMaterial({ color: 0xd9d8d3, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x2c2b29 }),
    nacelle: new THREE.MeshStandardMaterial({ color: 0xedeff2, roughness: 0.3, metalness: 0.15 }),
    inlet: new THREE.MeshStandardMaterial({ color: 0xb4b9bf, roughness: 0.45, metalness: 0.35 }),
    exhaust: new THREE.MeshStandardMaterial({ color: 0x77716b, roughness: 0.5, metalness: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1c1e21, roughness: 0.6, metalness: 0.3 }),
    fan: new THREE.MeshStandardMaterial({ map: fanTex(), roughness: 0.45, metalness: 0.5 }),
    wing: new THREE.MeshStandardMaterial({ color: 0xd5d9de, roughness: 0.42, metalness: 0.3, side: THREE.DoubleSide })
  };
  return mats;
}

export function a350(B, M) {
  const m = materials();
  // Skin with every hole cut, the glass in the windows, and the reveals joining the skin to the linings
  B.vis(fuselageLoft(HULL, { ts: TS, x0: AC.tail, length: LENGTH, skip: inHole }), m.skin, 0, 0, 0, { keepUV: true });
  B.vis(fuselageLoft(HULL.filter(([x]) => x >= AC.cabin.aft - 1 && x <= AC.cabin.cockpit), { ts: TS, inset: 0.03, skip: (x, t) => !inWindowHole(x, t) }), m.glass, 0, 0, 0, { cast: false });
  B.vis(holeReveals(HULL, HOLES.filter((h) => h.kind !== 'cockpit'), INSET, HULL_XS, TS), m.reveal, 0, 0, 0, { cast: false });
  flightDeckWindows(B, m);
  hullColliders(B);
  cabin(B, M);
  flightDeck(B, M);
  doorways(B, M);
  wings(B, M, m);
  engines(B, M, m);
  gear(B, M);
  tail(B, M, m);
  slide(B, M);
}

// ---------------------------------------------------------------------------
// The flight deck's windows
// ---------------------------------------------------------------------------
/**
 * The skin round the flight deck's windows is a patch cut out of the loft (hull.js), rebuilt finer
 * with the windows' rounded outlines as real openings: the patch itself (the livery's black mask is
 * painted on it), dark glass, a reveal to the flight deck's lining, and a thin bright frame round
 * each pane, as on the real one.
 */
function cockpitPatchOutline(side) {
  const { x0, x1, t1 } = COCKPIT_PATCH, out = [];
  // The rectangle's edges on the loft's own stations and angles, so it meets the skin without cracks
  const xs = HULL_XS.filter((x) => x > x0 + 1e-4 && x < x1 - 1e-4), ts = TS.filter((t) => t > 1e-4 && t < t1 - 1e-4);
  const edge = [[x0, 0], ...xs.map((x) => [x, 0]), [x1, 0], ...ts.map((t) => [x1, t]), [x1, t1], ...xs.reverse().map((x) => [x, t1]), [x0, t1], ...ts.reverse().map((t) => [x0, t])];
  edge.forEach(([x, t]) => out.push([x, side > 0 ? t : Math.PI * 2 - t]));
  return out;
}

function flightDeckWindows(B, m) {
  [1, -1].forEach((side) => {
    const outlines = COCKPIT_OUTLINES.slice(side > 0 ? 0 : 3, side > 0 ? 3 : 6);
    B.vis(loftPatch(HULL, cockpitPatchOutline(side), outlines, { x0: AC.tail, length: LENGTH, max: 0.1 }), m.skin, 0, 0, 0, { keepUV: true });
    // The black mask: a band round each window, 9 cm wide (the bands meet over the posts between
    // them), 6 mm proud of the skin. Built on the +Z side's outlines and mirrored, so both sides match.
    COCKPIT_OUTLINES.slice(0, 3).forEach((o) => {
      const flip = (poly) => (side > 0 ? poly : poly.map(([x, t]) => [x, Math.PI * 2 - t]).reverse());
      B.vis(loftPatch(HULL, flip(offsetOutline(HULL, o, 0.09)), [flip(o)], { inset: -0.006, max: 0.1 }), m.mask, 0, 0, 0, { cast: false });
    });
    outlines.forEach((o) => {
      B.vis(loftPatch(HULL, o, [], { inset: 0.025, max: 0.12 }), m.windscreen, 0, 0, 0, { cast: false });
      B.vis(outlineReveal(HULL, o, 0, INSET), m.deckReveal, 0, 0, 0, { cast: false });
      B.vis(loftPatch(HULL, offsetOutline(HULL, o, 0.028), [o], { inset: -0.01, max: 0.1 }), m.frame, 0, 0, 0, { cast: false });
    });
  });
}

// ---------------------------------------------------------------------------
// Hull colliders
// ---------------------------------------------------------------------------
function hullColliders(B) {
  // Every box is collected per cabin segment, then runs of identical boxes along the constant
  // section are merged into one (the hull has few holes above the windows, so few boxes remain)
  const specs = [];
  const put = (xa, xb, y0, y1, z0, z1, o = metal) => specs.push({ xa, xb, y0, y1, z0, z1, o });
  cabinSegments().forEach(([xa, xb]) => {
    const cx = (xa + xb) / 2, [, hh, cy] = sec(cx);
    // Floor and the lower lobe (two slabs, each as wide as the hull at its lower edge)
    const half = (y) => minHalf(xa, xb, y);
    put(xa, xb, F - 0.35, F, -half(F - 0.35), half(F - 0.35));
    const yb = cy - hh * 0.9, ym = (yb + F - 0.35) / 2;
    put(xa, xb, ym, F - 0.35, -half(ym), half(ym));
    put(xa, xb, yb, ym, -half(yb), half(yb));
    // Side walls: one flush box each side from the floor to the ceiling (an open door leaves only
    // the header above it), out to the skin where the skin is narrowest below the ceiling's edge.
    // No steps on the outside: the physics climbs any ledge within 0.56 m of the feet, so a stack
    // of slices following the round skin was a staircase up the hull. The top edge stands up to
    // 10 cm proud of the skin at 6.5 m, out of anyone's reach.
    const doorHere = (side) => OPEN_DOORS.some(([i, s]) => s === side && cx > AC.doors[i] - DW / 2 && cx < AC.doors[i] + DW / 2);
    const wall = Math.min(...[xa, xb].flatMap((x) => [F + 0.5, F + 1.2, F + 1.6].map((y) => liningHalf(x, y))));
    const outer = Math.min(half(F), half(CEIL - 0.25)) - 0.01, inner = Math.min(wall, outer - 0.12);
    [-1, 1].forEach((side) => {
      const y0 = doorHere(side) ? F + DH : F;
      put(xa, xb, y0, CEIL, side > 0 ? inner : -outer, side > 0 ? outer : -inner);
    });
    // Ceiling and the upper lobe, in slices as wide as the skin at their tops; the first one runs
    // out over the side walls, so there is no gap above the bins to climb into
    const top = cy + hh * 0.92, lobe = [CEIL, CEIL + (top - CEIL) * 0.45, CEIL + (top - CEIL) * 0.8, top];
    for (let k = 0; k < 3; k++) {
      const w = k === 0 ? Math.max(outer, half(lobe[1]) - 0.01) : half(lobe[k + 1]) - 0.01;
      put(xa, xb, lobe[k], lobe[k + 1], -w, w, { ...metal, map: false });
    }
  });
  // Merge each box with the same box on the next segment
  const key = (b) => [b.y0, b.y1, b.z0, b.z1].map((v) => v.toFixed(4)).join() + (b.o.map === false ? 'n' : 'm');
  const runs = new Map();
  specs.sort((a, b) => a.xa - b.xa).forEach((b) => {
    const k = key(b), r = runs.get(k);
    const last = r && r[r.length - 1];
    if (last && Math.abs(last.xb - b.xa) < 1e-6) last.xb = b.xb;
    else if (r) r.push({ ...b }); else runs.set(k, [{ ...b }]);
  });
  runs.forEach((r) => r.forEach((b) => B.collider((b.xa + b.xb) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2, b.xb - b.xa, b.y1 - b.y0, b.z1 - b.z0, 0, b.o)));
  // Nose ahead of the instrument panel and the tail cone behind the aft bulkhead: solid (over the
  // glareshield the nose's blocks only keep you off the windscreen: shots go through the glass)
  // (each section is a cross of two boxes inscribed in the ellipse: no corner pokes out of the skin)
  // Over the glareshield the nose is one box per slice, from the cut out to the skin (its top
  // corners stand outside the skin, out of reach): the cross left pockets under the windscreen
  // that a jump over the panel reached, and from them the crown.
  const solid = (xa, xb) => {
    const [hwa, hha, cya] = sec(xa), [hwb, hhb, cyb] = sec(xb);
    const hwMin = Math.min(hwa, hwb), hhMin = Math.min(hha, hhb), cy = (cya + cyb) / 2, cut = F + 0.98;
    const nose = xa >= AC.cabin.fwd - 1e-3, top = Math.max(cya + hha, cyb + hhb) + 0.02;
    [[0.88, 0.45], [0.45, 0.88]].forEach(([kw, kh]) => {
      const y0 = cy - hhMin * kh, y1 = nose ? Math.min(cut, cy + hhMin * kh) : cy + hhMin * kh, w = hwMin * kw * 2;
      if (y1 > y0) B.collider((xa + xb) / 2, (y0 + y1) / 2, 0, xb - xa, y1 - y0, w, 0, { ...metal, map: false });
    });
    if (nose && top > cut) {
      const hw = Math.max(hwa, hwb), hh = Math.max(hha, hhb), cyMax = Math.max(cya, cyb), u = Math.max(0, cut - cyMax) / hh;
      const w = 2 * hw * Math.sqrt(Math.max(0, 1 - Math.min(1, u) ** 2)) + 0.04;
      B.collider((xa + xb) / 2, (cut + top) / 2, 0, xb - xa, top - cut, w, 0, { ...metal, map: false, shot: false });
    }
  };
  for (let x = AC.cabin.fwd; x < AC.nose - 0.3; x += 0.5) solid(x, Math.min(AC.nose, x + 0.5));
  for (let x = AC.tail; x < AC.cabin.aft; x += 1.2) solid(x, Math.min(AC.cabin.aft, x + 1.2));
}

// ---------------------------------------------------------------------------
// Door openings, door panels
// ---------------------------------------------------------------------------
function doorways(B, M) {
  OPEN_DOORS.forEach(([i, side]) => {
    const xd = AC.doors[i];
    // The sill: a metal threshold over the hole's bottom edge
    B.vis(Assets.boxGeo(DW, 0.03, INSET + 0.12), M.alu, xd, F - 0.01, side * (halfAt(xd, F) - INSET / 2 + 0.02), { cast: false });
    // The door itself, swung forward along the skin (clear of the jet bridge at door 1)
    const off = i === 0 ? 2.35 : 1.6;
    B.vis(Assets.chamferBox(DW, DH, 0.2, 0.05), M.white, xd + off, F + DH / 2 + 0.05, side * (halfAt(xd, F + 1) + 0.42), { tint: 0xe4e6ea });
    B.vis(Assets.boxGeo(0.5, 0.08, 0.08), M.steel, xd + off - DW / 2 - 0.2, F + 1.3, side * (halfAt(xd, F + 1) + 0.22), { tint: 0x8a9097 });
  });
}

// ---------------------------------------------------------------------------
// Wings, engines, gear, tail
// ---------------------------------------------------------------------------
function wings(B, M, m) {
  const [root, kink, tip] = WING;
  [-1, 1].forEach((s) => {
    const at = (p) => ({ ...p, z: p.z * s });
    B.vis(B.aircraft.airfoilLoft(at(root), at(kink), 12), m.wing, 0, 0, 0, { keepUV: true });
    B.vis(B.aircraft.airfoilLoft(at(kink), at(tip), 12), m.wing, 0, 0, 0, { keepUV: true });
    // Curved sharklet: two vertical pieces
    const w1 = { le: tip.le - 0.2, te: tip.te, y: tip.y, z: s * tip.z, h: 0.26 }, w2 = { le: tip.te + 0.4, te: tip.te - 1.0, y: tip.y + 1.3, z: s * (tip.z + 0.55), h: 0.2 };
    const w3 = { le: tip.te - 0.7, te: tip.te - 1.4, y: tip.y + 3.1, z: s * (tip.z + 0.75), h: 0.12 };
    B.vis(B.aircraft.airfoilLoft(w1, w2, 8, true), m.wing, 0, 0, 0, { keepUV: true });
    B.vis(B.aircraft.airfoilLoft(w2, w3, 8, true), m.wing, 0, 0, 0, { keepUV: true });
    // Flap track fairings: canoes hung under the trailing edge, sticking out behind it
    // (the inboard one clears the slide at door 3 left)
    [8.6, 14, 20].forEach((z) => {
      const p = wingAt(z);
      B.vis(Assets.getGeo('a350Fairing', () => new THREE.SphereGeometry(1, 12, 8)), m.wing, p.te + 0.5, p.y - p.h * 0.18 - 0.12, s * z, { sx: 1.9, sy: 0.3, sz: 0.24 });
    });
    // Colliders: slabs along the span
    for (let z = root.z; z < tip.z; z += 2.0) {
      const p = wingAt(z + 1.0);
      B.collider((p.le + p.te) / 2, p.y, s * (z + 1.0), p.le - p.te, Math.max(0.35, p.h), 2.1, 0, { ...metal, map: false });
    }
  });
  // Wing-to-body fairing: the belly bulge under the wing box blocks the middle underneath
  // (its upper half is flattened: a full ellipsoid rose to 4.4 m, through the cabin floor at 4.15 in both aisles)
  B.vis(Assets.getGeo('a350Belly', () => {
    const g = new THREE.SphereGeometry(1, 28, 14), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) * 0.76);
    g.computeVertexNormals();
    return g;
  }), m.wing, -0.6, 3.05, 0, { sx: 9.6, sy: 1.35, sz: 2.75 });
  B.collider(-0.6, 2.55, 0, 16.5, 1.6, 4.4, 0, metal);
}

/** Wing section at span |z| (interpolated root -> kink -> tip). */
export function wingAt(z) {
  const [a, b] = z <= WING[1].z ? [WING[0], WING[1]] : [WING[1], WING[2]];
  const t = Math.min(1, Math.max(0, (z - a.z) / (b.z - a.z)));
  const l = (k) => a[k] + (b[k] - a[k]) * t;
  return { le: l('le'), te: l('te'), y: l('y'), h: l('h') };
}

function engines(B, M, m) {
  const E = ENGINE;
  // Pylon: a blade from the top of the cowl up into the wing's underside, its nose ahead of
  // the leading edge but below it, and the aft fairing under the wing (side view, x / y)
  const pylon = Assets.getGeo('a350Pylon', () => {
    const sh = new THREE.Shape([[3.9, 3.45], [3.4, 3.62], [1.4, 3.95], [0.6, 4.02], [-3.2, 3.92], [-4.3, 3.74], [-3.4, 3.42], [-2.0, 3.02], [-0.4, 3.24], [1.2, 3.44]].map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1, curveSegments: 1 });
    return g.translate(0, 0, -0.18);
  });
  [-1, 1].forEach((s) => {
    const z = s * E.z;
    turbofan(B, M, E.intake, E.y, z);
    B.vis(pylon, m.nacelle, E.intake - 4.6, 0, z);
    // (two boxes follow the round nacelle: a full one round the middle, a narrower one under it)
    B.collider(E.intake + 0.12 - (E.len + 0.12) / 2, E.y + 0.25, z, E.len + 0.12, E.r * 2 - 0.5, E.r * 2, 0, metal);   // (to the intake lip)
    B.collider(E.intake - 2.8, E.y - E.r + 0.25, z, 5.6, 0.5, E.r * 1.5, 0, metal);
    B.collider(E.intake - 4.6 + 2.4, 3.72, z, 3.0, 0.5, 0.44, 0, { ...metal, map: false });
    B.collider(E.intake - 4.6 - 1.7, 3.55, z, 5.2, 0.7, 0.44, 0, { ...metal, map: false });
  });
}

/**
 * A Trent XWB-like turbofan with its intake lip at (x, y, z), running aft along local -X (ry turns it,
 * k scales it; the hangar's spare engine uses it too). Visual only: callers add colliders.
 * The cowl is a single-sided lathe, so the engine is closed inside: the intake duct back to the fan
 * face (blades on a canvas), and the bypass duct's last metre ending on a dark core face (open, both
 * ends looked straight through the cowl). The curved parts have plain materials: a world-projected
 * texture changes its projection axis round a curve and left blotches and seams on them.
 */
export function turbofan(B, M, x, y, z, ry = 0, k = 1) {
  const m = materials(), L = ENGINE.len, o = { ry, sx: k, sy: k, sz: k };
  const at = (dx) => [x + Math.cos(ry) * dx * k, y, z - Math.sin(ry) * dx * k];
  const put = (geo, mat, dx, extra = {}) => B.vis(geo, mat, ...at(dx), { ...o, ...extra });
  const nacelle = Assets.getGeo('a350Nacelle', () => B.aircraft.latheX([[1.28, 0], [1.48, 0.15], [1.55, 0.9], [1.52, 3.4], [1.32, 5.0], [1.0, 6.0], [0.72, L]], 28, -1));
  // (the ducts' lathe points run backwards, so their faces look inward)
  const intake = Assets.getGeo('a350Intake', () => B.aircraft.latheX([[1.3, 1.05], [1.33, 0.6], [1.29, 0.12], [1.28, 0]], 28, -1));
  const exhaust = Assets.getGeo('a350Exhaust', () => B.aircraft.latheX([[0.72, L], [0.9, L - 1.1]], 28, -1));
  const fan = Assets.getGeo('a350Fan', () => new THREE.CircleGeometry(1.31, 28).rotateY(Math.PI / 2));        // faces forward
  const core = Assets.getGeo('a350Core', () => new THREE.CircleGeometry(0.93, 20).rotateY(-Math.PI / 2));     // faces aft
  const plug = Assets.getGeo('a350Plug', () => new THREE.ConeGeometry(0.62, 1.4, 16).rotateZ(Math.PI / 2));
  const spinner = Assets.getGeo('a350Spinner', () => new THREE.ConeGeometry(0.42, 0.75, 16).rotateZ(-Math.PI / 2));
  const lip = Assets.getGeo('a350Lip', () => new THREE.TorusGeometry(1.38, 0.1, 8, 28).rotateY(Math.PI / 2));
  put(nacelle, m.nacelle, 0, { keepUV: true });
  put(intake, m.inlet, 0);
  put(lip, M.chrome, 0.02, { tint: 0xc9ced4 });
  put(fan, m.fan, -1.0, { keepUV: true, cast: false });
  put(spinner, m.dark, -0.68);
  put(exhaust, m.dark, 0, { cast: false });
  put(core, m.dark, -(L - 1.1) + 0.01, { cast: false });
  put(plug, m.exhaust, -L - 0.45);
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

function tail(B, M, m) {
  const finTex = finMaterial();
  [-1, 1].forEach((s) => B.vis(B.aircraft.airfoilLoft({ le: -23.4, te: -29.0, z: s * 1.4, y: 7.25, h: 0.55 }, { le: -27.9, te: -30.3, z: s * 9.2, y: 7.95, h: 0.18 }, 10), m.wing, 0, 0, 0, { keepUV: true }));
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
  // (the bed's top runs halfway between the steps' front and back corners: feet neither sink into it
  // nor float over it by more than half a riser)
  const bedY = F / 2 + rise / 2 - 0.06 / Math.cos(pitch);
  f.vis(Assets.boxGeo(width - 0.3, 0.12, slope), M.fabric, 0, bedY, len / 2, { rx: -pitch, tint: 0xc9a43a });
  const tube = Assets.cylGeo(0.24, 0.24, slope + 0.4, 12);
  [-1, 1].forEach((sx) => f.vis(tube, M.fabric, sx * (width / 2 - 0.1), bedY + 0.2, len / 2, { rx: Math.PI / 2 - pitch, tint: yellow }));
  f.vis(Assets.cylGeo(0.26, 0.26, width + 0.2, 12), M.fabric, 0, F + 0.15, len - 0.1, { rz: Math.PI / 2, tint: yellow });       // the girt at the sill
  f.vis(Assets.cylGeo(0.3, 0.3, width + 0.3, 12), M.fabric, 0, 0.17, -0.05, { rz: Math.PI / 2, sx: 0.55, tint: yellow });   // toe end on the apron (squashed flat: you walk over it)
}

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------
/** White fuselage with a grey belly, door outlines, the black mask round the flight deck windows, titles. */
function liveryTex() {
  const W = 2048, H = 512, px = (x) => ((x - AC.tail) / LENGTH) * W, py = (t) => (t / (Math.PI * 2)) * H;
  return Assets.canvasTex(W, (ctx) => {
    ctx.fillStyle = '#eceef1'; ctx.fillRect(0, 0, W, H);
    const belly = ctx.createLinearGradient(0, py(Math.PI - 1.1), 0, py(Math.PI + 1.1));
    belly.addColorStop(0, 'rgba(190,196,204,0)'); belly.addColorStop(0.35, '#bfc5cc'); belly.addColorStop(0.65, '#bfc5cc'); belly.addColorStop(1, 'rgba(190,196,204,0)');
    ctx.fillStyle = belly; ctx.fillRect(0, py(Math.PI - 1.1), W, py(2.2));
    const tOf = (y) => Math.acos((y - 5.2) / 3);
    [1, -1].forEach((side) => {
      const ty = (t) => py(side > 0 ? t : Math.PI * 2 - t);
      // Door outlines (the open ones are holes inside theirs), with the handle mark on the closed ones
      ctx.strokeStyle = '#9aa1a9'; ctx.lineWidth = 2;
      AC.doors.forEach((x, i) => {
        const t0 = tOf(F + DH + 0.06), t1 = tOf(F - 0.08), y0 = Math.min(ty(t0), ty(t1)), y1 = Math.max(ty(t0), ty(t1));
        ctx.strokeRect(px(x - DW / 2 - 0.06), y0, px(x + DW / 2 + 0.06) - px(x - DW / 2 - 0.06), y1 - y0);
        if (!OPEN_DOORS.some(([k, s]) => k === i && s === side)) { ctx.fillStyle = '#7d848c'; ctx.fillRect(px(x) - 4, ty(tOf(F + 1.1)) - 2, 9, 4); }
      });
      // (the black mask round the flight deck's windows is geometry: flightDeckWindows)
      // The radome's joint and its lightning strips, the probes' doubler plates
      ctx.strokeStyle = '#c3c8ce'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(px(28.02), ty(0)); ctx.lineTo(px(28.02), ty(Math.PI)); ctx.stroke();
      ctx.save(); ctx.translate(px(9.5), ty(1.08)); if (side < 0) ctx.scale(-1, -1);
      ctx.fillStyle = '#00205b'; ctx.font = 'bold 44px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('AIRBUS', 0, 0);
      ctx.restore();
      ctx.save(); ctx.translate(px(-15.5), ty(1.08)); if (side < 0) ctx.scale(-1, -1);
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

/** The fan face: swept titanium blades round the hub, dark gaps between them. */
function fanTex() {
  return Assets.canvasTex(256, (ctx, w) => {
    const c = w / 2, R = w / 2;
    ctx.fillStyle = '#0a0b0d'; ctx.fillRect(0, 0, w, w);
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = a0 + (Math.PI * 2 / n) * 0.62, sweep = 0.38;
      const p = (r, a) => [c + Math.cos(a) * r * R, c + Math.sin(a) * r * R];
      ctx.beginPath();
      ctx.moveTo(...p(0.3, a0)); ctx.quadraticCurveTo(...p(0.66, a0 + sweep * 0.4), ...p(0.97, a0 + sweep));
      ctx.lineTo(...p(0.97, a1 + sweep)); ctx.quadraticCurveTo(...p(0.66, a1 + sweep * 0.4), ...p(0.3, a1));
      ctx.closePath();
      const g = ctx.createLinearGradient(...p(0.3, a0), ...p(0.97, a1 + sweep));
      g.addColorStop(0, '#4a4e55'); g.addColorStop(1, '#7d838b');
      ctx.fillStyle = g; ctx.fill();
    }
    ctx.fillStyle = '#2a2d31'; ctx.beginPath(); ctx.arc(c, c, 0.31 * R, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#15171a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(c, c, 0.985 * R, 0, Math.PI * 2); ctx.stroke();
  }, { clamp: true });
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
