/**
 * Everything bolted to the A350's hull: the wings with their blended tips, the Trent XWB-like engines and
 * pylons, the four-wheel main gear (the -900's; six wheels is the -1000) and the nose gear, the belly
 * fairing, the tail, and the small parts on the skin (antennas, the satcom radome, probes, lights).
 * Colliders: slabs along the span, boxes round the engines, the gear and the fairing.
 *
 * API: airframe(B, M), turbofan(B, M, x, y, z, ry, k) (the hangar's spare engine uses it too)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { fuselageLoft, latheX, wingLoft } from '../../world/aircraft.js';
import { gearShade, tyreContact } from './ground-shadows.js';
import { halfAt, sec } from './hull.js';
import { AC, ENGINE, WING, WINGTIP, wingAt } from './layout.js';
import { airframeMaterials, finUV, wingUV } from './livery.js';

const metal = { surface: 'metal' };
const geo = (key, make) => Assets.getGeo(key, make);

export function airframe(B, M) {
  const m = airframeMaterials();
  wings(B, M, m);
  engines(B, M, m);
  mainGear(B, M, m);
  noseGear(B, M, m);
  tail(B, M, m);
  details(B, M, m);
}

// ---------------------------------------------------------------------------
// Wings and the belly fairing
// ---------------------------------------------------------------------------
/** WING's sections, then the tip's: the span line turns up along an arc while the edges sweep back. */
const SPAN = (() => {
  const out = WING.map((p, i) => ({ ...p, cant: Math.atan2(WING[Math.min(i + 1, WING.length - 1)].y - WING[Math.min(i, WING.length - 2)].y, 4.9) }));
  const end = WING[WING.length - 1], steps = 12, ds = WINGTIP.arc / steps;
  let { y, z } = end;
  for (let i = 1; i <= steps; i++) {
    const k = (i - 0.5) / steps, cant = 0.12 + (WINGTIP.rise - 0.12) * k * k * (3 - 2 * k), s = i * ds;
    y += Math.sin(cant) * ds; z += Math.cos(cant) * ds;
    const le = end.le - 0.7 * s - 0.15 * s * s, te = end.te - 0.3 * s - 0.08 * s * s;
    out.push({ le, te, y, z, h: (le - te) * 0.09, cant });
  }
  return out;
})();

function wings(B, M, m) {
  const fairing = geo('a350FlapFairing', () => latheX([[0.01, 0], [0.1, 0.18], [0.2, 0.7], [0.25, 1.5], [0.22, 2.5], [0.13, 3.5], [0.01, 4.3]], 12, -1).scale(1, 1.15, 1));
  [-1, 1].forEach((s) => {
    B.vis(wingLoft(SPAN, { n: 16, side: s, uv: wingUV }), m.wing, 0, 0, 0, { keepUV: true });
    // Flap track fairings: canoes hung under the trailing edge, sticking out behind it
    // (the inboard one clears the slide at door 3 left)
    [[8.1, 0.95], [13.4, 0.9], [17.6, 0.8], [21.4, 0.62]].forEach(([z, k]) => {
      const p = wingAt(z);
      B.vis(fairing, m.grey, p.te + 3.1 * k, p.y - p.h * 0.2 - 0.14 * k, s * z, { sx: k, sy: k, sz: k });
    });
    // Navigation lights: red on the left (-Z), green on the right
    const tip = SPAN[SPAN.length - 4];
    B.vis(Assets.sphGeo(0.09, 8, 6), M.paint, tip.le - 0.02, tip.y, s * tip.z, { tint: s < 0 ? 0xd02a2a : 0x22a04a, sx: 1.8 });
    for (let z = WING[0].z; z < 28.2; z += 2.0) {
      const p = wingAt(z + 1.0);
      B.collider((p.le + p.te) / 2, p.y, s * (z + 1.0), p.le - p.te, Math.max(0.35, p.h), 2.1, 0, { ...metal, map: false });
    }
  });
  // Wing-to-body fairing: the bulge under the wing box blocks the middle underneath. Its top stays
  // under the cabin floor (4.15 m): a taller one once came up through both aisles
  const st = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24, k = Math.max(0.02, Math.sin(Math.PI * u) ** 0.42);
    st.push([-11.4 + 21.6 * u, 0.6 + 2.6 * k, 0.25 + 0.87 * k, 2.86 + (1 - k) * 0.25]);
  }
  B.vis(fuselageLoft(st, { seg: 40 }), m.white, 0, 0, 0);
  B.collider(-0.6, 2.55, 0, 16.5, 1.6, 4.4, 0, metal);
  B.collider(-0.6, 2.95, 0, 15.5, 0.9, 5.8, 0, { ...metal, map: false });
}

// ---------------------------------------------------------------------------
// Engines
// ---------------------------------------------------------------------------
function engines(B, M, m) {
  const E = ENGINE;
  // Pylon: a blade from the top of the cowl back into the wing's underside, its nose ahead of the
  // leading edge, and the aft fairing over the core's nozzle (side view, x / y)
  const pylon = geo('a350Pylon', () => {
    const sh = new THREE.Shape([[4.7, 3.98], [3.6, 4.2], [2.2, 4.28], [0.9, 4.2], [-3.2, 3.95], [-5.2, 3.72], [-4.2, 3.42], [-2.4, 3.08], [-0.6, 2.96], [1.2, 3.3], [2.6, 3.8]].map(([x, y]) => new THREE.Vector2(x, y)));
    return new THREE.ExtrudeGeometry(sh, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2, curveSegments: 1 }).translate(0, 0, -0.18);
  });
  [-1, 1].forEach((s) => {
    const z = s * E.z;
    turbofan(B, M, E.intake, E.y, z);
    B.vis(pylon, m.white, 0, 0, z);
    // The strake on the cowl's inboard shoulder
    B.vis(Assets.boxGeo(1.3, 0.42, 0.03), m.white, E.intake - 2.1, E.y + 1.4, z - s * 1.32, { rx: -s * 0.75, rz: 0.06 });
    // (boxes follow the round nacelle: a full one round the middle, a narrower one under it, the plug)
    // (the cowl ends 5.2 m aft of the lip; a box as wide as it on to the core's nozzle was an invisible wall)
    B.collider(E.intake - 2.55, E.y + 0.25, z, 5.3, E.r * 2 - 0.5, E.r * 2, 0, metal);
    B.collider(E.intake - 2.0, E.y - E.r + 0.25, z, 4.0, 0.5, E.r * 1.3, 0, metal);
    B.collider(E.intake - 4.6, E.y - E.r + 0.375, z, 1.2, 0.25, 1.2, 0, { ...metal, map: false });
    B.collider(E.intake - 5.2 - (E.len - 5.2) / 2, E.y, z, E.len - 5.2, 1.7, 1.8, 0, metal);
    B.collider(E.intake - E.len - 0.5, E.y, z, 1.0, 0.8, 0.8, 0, { ...metal, map: false });
    B.collider(3.1, 4.05, z, 3.0, 0.4, 0.46, 0, { ...metal, map: false });
    B.collider(-1.9, 3.5, z, 6.0, 0.8, 0.46, 0, { ...metal, map: false });
  });
}

/**
 * A Trent XWB-like turbofan with its intake lip at (x, y, z), running aft along local -X (ry turns it,
 * k scales it). Visual only: callers add colliders. Cowl to the fan nozzle, then the bare core cowl, its
 * nozzle and the plug. Every surface is a single-sided lathe, so the ducts are closed inside (the intake
 * back to the fan's face, both nozzles to a dark wall): open, both ends looked straight through it.
 * The curved parts have plain materials or their own UVs: a world-projected texture changes its
 * projection axis round a curve and left blotches and seams on them.
 */
export function turbofan(B, M, x, y, z, ry = 0, k = 1) {
  const m = airframeMaterials(), o = { ry, sx: k, sy: k, sz: k };
  const put = (g, mat, dx = 0, extra = {}) => B.vis(g, mat, x + Math.cos(ry) * dx * k, y, z - Math.sin(ry) * dx * k, { ...o, ...extra });
  // Profiles are [radius, metres aft of the lip]; run backwards (aft to front) they face inward
  const lathe = (key, pts, seg = 40) => geo(key, () => latheX(pts, seg, -1));
  const cowl = geo('a350Cowl', () => {
    const pts = [[1.72, 0.4], [1.765, 0.75], [1.795, 1.2], [1.8, 1.8], [1.785, 2.6], [1.72, 3.5], [1.6, 4.35], [1.42, 5.2]];
    const g = latheX(pts, 48, -1), uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setY(i, -p.getX(i) / 5.2);
    return g;
  });
  const disc = (key, r, face) => geo(key, () => new THREE.CircleGeometry(r, 36).rotateY(face * Math.PI / 2));
  put(cowl, m.cowl, 0, { keepUV: true });
  put(lathe('a350Lip', [[1.4, 0.5], [1.405, 0.28], [1.44, 0.09], [1.51, 0], [1.585, 0.04], [1.66, 0.17], [1.72, 0.4]], 48), m.lip);
  put(lathe('a350Intake', [[1.5, 1.3], [1.45, 0.85], [1.4, 0.5]]), m.inlet);
  put(disc('a350Fan', 1.51, 1), m.fan, -1.25, { keepUV: true, cast: false });
  put(lathe('a350Spinner', [[0.01, 0.62], [0.12, 0.66], [0.28, 0.86], [0.4, 1.1], [0.46, 1.26]], 20), m.dark);
  put(lathe('a350FanDuct', [[1.4, 5.2], [1.5, 4.4]]), m.dark, 0, { cast: false });
  put(disc('a350FanDuctEnd', 1.5, -1), m.dark, -4.42, { cast: false });
  put(lathe('a350CoreCowl', [[1.14, 4.4], [1.13, 5.1], [1.0, 5.9], [0.76, 6.6]]), m.titanium);
  put(lathe('a350CoreDuct', [[0.745, 6.6], [0.8, 6.15]]), m.dark, 0, { cast: false });
  put(disc('a350CoreEnd', 0.8, -1), m.dark, -6.16, { cast: false });
  put(lathe('a350Plug', [[0.52, 6.1], [0.5, 6.55], [0.36, 7.05], [0.15, 7.5], [0.01, 7.62]], 20), m.titanium);
}

// ---------------------------------------------------------------------------
// Landing gear
// ---------------------------------------------------------------------------
/** A wheel, its axle along Z: the tyre (rounded shoulders) and the white rim, dished on both faces. */
function wheel(B, M, x, z, r, w) {
  const about = (pts) => new THREE.LatheGeometry(pts.map(([rr, t]) => new THREE.Vector2(rr, t)), 28).rotateX(Math.PI / 2);
  const tyre = geo(`a350Tyre${r}`, () => about([[0.54, -0.42], [0.8, -0.5], [0.94, -0.42], [1, -0.22], [1, 0.22], [0.94, 0.42], [0.8, 0.5], [0.54, 0.42]].map(([a, b]) => [a * r, b * w])));
  const rim = geo(`a350Rim${r}`, () => about([[0.01, -0.4], [0.16, -0.4], [0.2, -0.22], [0.42, -0.2], [0.49, -0.44], [0.56, -0.44], [0.56, 0.44], [0.49, 0.44], [0.42, 0.2], [0.2, 0.22], [0.16, 0.4], [0.01, 0.4]].map(([a, b]) => [a * r, b * w])));
  tyreContact(B, x, z, r, w);
  B.vis(tyre, M.rubber, x, r, z, {});
  B.vis(rim, M.paint, x, r, z, { tint: 0xdfe1e3 });
  B.vis(Assets.cylGeo(r * 0.13, r * 0.13, w * 0.92, 10), M.steel, x, r, z, { rx: Math.PI / 2, tint: 0x7d8389 });
}

/** A round bar between two points (struts, links, stays). */
function bar(B, mat, a, b, r, o = {}) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length(), mid = a.clone().add(b).multiplyScalar(0.5);
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  B.vis(Assets.cylGeo(r, r, 1, 12), mat, mid.x, mid.y, mid.z, { rx: e.x, ry: e.y, rz: e.z, sy: len, ...o });
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function mainGear(B, M, m) {
  const steel = { tint: 0xc9cdd2 }, dull = { tint: 0x868c93 }, R = 0.68, x = -2.5, half = 0.98;
  const door = geo('a350GearDoor', () => {
    const sh = new THREE.Shape([[-1.25, 0], [1.25, 0], [1.0, -0.75], [0.62, -1.3], [-0.5, -1.3], [-0.85, -0.7]].map(([a, b]) => new THREE.Vector2(a, b)));
    return new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false });
  });
  [-1, 1].forEach((s) => {
    const z = s * 4.9, top = wingAt(4.9).y - 0.3;
    gearShade(B, x, z, 5.2, 3.6);
    [-half, half].forEach((dx) => {
      [-0.56, 0.56].forEach((dz) => wheel(B, M, x + dx, z + dz, R, 0.5));
      bar(B, M.steel, V(x + dx, R, z - 0.5), V(x + dx, R, z + 0.5), 0.1, dull);
      [-0.22, 0.22].forEach((dz) => B.vis(Assets.cylGeo(0.3, 0.3, 0.12, 16), M.steel, x + dx, R, z + dz, { rx: Math.PI / 2, tint: 0x4d5257 }));   // brakes
    });
    // The bogie beam, the oleo (a wide outer cylinder, the bright piston), the links and the side stay
    bar(B, M.paint, V(x - half, R, z), V(x + half, R, z), 0.13, steel);
    bar(B, M.chrome, V(x, R, z), V(x, 1.75, z), 0.13, steel);
    bar(B, M.paint, V(x, 1.5, z), V(x, top, z), 0.21, steel);
    B.vis(Assets.cylGeo(0.26, 0.26, 0.14, 14), M.paint, x, 1.55, z, { tint: 0xb4b9bf });
    [-0.07, 0.07].forEach((dz) => { bar(B, M.steel, V(x + 0.22, 1.55, z + dz), V(x + 0.6, 1.2, z + dz), 0.045, dull); bar(B, M.steel, V(x + 0.6, 1.2, z + dz), V(x + 0.15, 0.82, z + dz), 0.045, dull); });
    bar(B, M.paint, V(x, 1.9, z - s * 0.15), V(x + 0.1, 2.75, z - s * 2.0), 0.08, steel);
    bar(B, M.paint, V(x - 0.1, 1.95, z), V(x - 1.6, top - 0.1, z - s * 0.2), 0.07, steel);
    bar(B, M.rubber, V(x + 0.24, 0.9, z + s * 0.1), V(x + 0.24, 2.9, z + s * 0.1), 0.022, {});
    B.vis(door, m.white, x, top + 0.05, z + s * 0.62, {});
    B.collider(x, 0.68, z, 2 * (half + R), 1.36, 1.62, 0, metal);
    B.collider(x, (top + 1.36) / 2, z, 0.5, top - 1.36, 0.5, 0, metal);
  });
}

function noseGear(B, M, m) {
  const nx = 23.6, bottom = 2.24, steel = { tint: 0xc9cdd2 };
  gearShade(B, nx, 0, 2.8, 2.4);
  [-0.32, 0.32].forEach((dz) => wheel(B, M, nx, dz, 0.5, 0.36));
  bar(B, M.steel, V(nx, 0.5, -0.3), V(nx, 0.5, 0.3), 0.08, { tint: 0x868c93 });
  bar(B, M.chrome, V(nx, 0.5, 0), V(nx, 1.2, 0), 0.09, steel);
  bar(B, M.paint, V(nx, 1.05, 0), V(nx, bottom + 0.1, 0), 0.14, steel);
  bar(B, M.paint, V(nx + 0.05, 1.35, 0), V(nx + 1.15, bottom + 0.1, 0), 0.06, steel);   // drag stay, forward
  bar(B, M.steel, V(nx - 0.14, 1.15, 0), V(nx - 0.36, 0.85, 0), 0.035, { tint: 0x868c93 });
  bar(B, M.steel, V(nx - 0.36, 0.85, 0), V(nx - 0.08, 0.6, 0), 0.035, { tint: 0x868c93 });
  // Taxi lights, the number plate's place taken by the open doors either side
  [-0.2, 0.2].forEach((dz) => B.vis(Assets.cylGeo(0.09, 0.09, 0.08, 12), M.chrome, nx + 0.2, 1.75, dz, { rz: Math.PI / 2 }));
  [-1, 1].forEach((s) => B.vis(Assets.chamferBox(1.5, 0.5, 0.04, 0.015), m.white, nx - 0.05, bottom - 0.2, s * 0.5, { rx: -s * 0.15 }));
  B.collider(nx, 0.5, 0, 1.0, 1.0, 1.0, 0, metal);
  B.collider(nx, (bottom + 1.0) / 2, 0, 0.36, bottom - 1.0, 0.36, 0, metal);
}

// ---------------------------------------------------------------------------
// Tail and the small parts
// ---------------------------------------------------------------------------
function tail(B, M, m) {
  const plane = [{ le: -23.2, te: -29.0, z: 1.2, y: 7.2, h: 0.6 }, { le: -26.0, te: -29.75, z: 5.4, y: 7.6, h: 0.36 }, { le: -27.75, te: -30.25, z: 8.4, y: 7.88, h: 0.2 }, { le: -28.2, te: -30.35, z: 9.0, y: 7.94, h: 0.15 }, { le: -29.0, te: -30.45, z: 9.35, y: 7.97, h: 0.07 }];
  [-1, 1].forEach((s) => B.vis(wingLoft(plane, { n: 12, side: s }), m.grey, 0, 0, 0, { keepUV: true }));
  // The fin, its root running forward along the crown in a low fillet, the tip rounded off
  const fin = [[-18.4, -29.4, 7.7, 0.5], [-19.7, -29.45, 8.25, 0.8], [-21.0, -29.6, 8.9, 0.85], [-22.9, -29.9, 11.2, 0.7], [-25.2, -30.4, 14, 0.5], [-27.1, -30.85, 16.3, 0.34], [-27.7, -30.95, 16.8, 0.26], [-28.8, -31.0, 17.05, 0.1]].map(([le, te, y, h]) => ({ le, te, y, h, z: 0 }));
  B.vis(wingLoft(fin, { n: 14, vertical: true, uv: finUV }), m.fin, 0, 0, 0, { keepUV: true });
  B.collider(-26.5, 7.6, 0, 6.5, 0.4, 16, 0, { ...metal, map: false });
  [[-25.5, 10], [-27.5, 13.5], [-29, 16]].forEach(([x, y]) => B.collider(x, y, 0, 4.5, 3.4, 0.6, 0, { ...metal, map: false }));
  B.vis(Assets.cylGeo(0.24, 0.3, 0.35, 16), m.titanium, AC.tail - 0.08, 7.1, 0, { rz: Math.PI / 2 });   // APU exhaust
  B.vis(Assets.cylGeo(0.19, 0.19, 0.02, 16), m.dark, AC.tail - 0.265, 7.1, 0, { rz: Math.PI / 2, cast: false });
}

function details(B, M, m) {
  const crown = (x) => { const [, hh, cy] = sec(x); return cy + hh; };
  const blade = geo('a350Antenna', () => {
    const sh = new THREE.Shape([[0.24, 0], [-0.2, 0], [-0.22, 0.36], [-0.04, 0.36]].map(([a, b]) => new THREE.Vector2(a, b)));
    return new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015);
  });
  [17.2, 6.4, -14.2].forEach((x) => B.vis(blade, m.white, x, crown(x) - 0.02, 0));
  [12.6, -13.4].forEach((x) => B.vis(blade, m.white, x, 2.22, 0, { rx: Math.PI, sy: 0.6 }));
  // The satcom radome on the crown, aft of the wing
  B.vis(Assets.sphGeo(1, 20, 10), m.white, -8.5, crown(-8.5) - 0.06, 0, { sx: 1.7, sy: 0.34, sz: 0.6 });
  // Anti-collision beacons, above and below
  B.vis(Assets.sphGeo(0.13, 10, 6), M.paint, 3, crown(3), 0, { tint: 0xd02a2a });
  B.vis(Assets.sphGeo(0.11, 10, 6), M.paint, 10.8, 2.2, 0, { tint: 0xd02a2a });
  // Pitot probes and the vanes either side of the nose
  [-1, 1].forEach((s) => {
    [[26.5, 4.35], [26.2, 4.0], [26.75, 3.75]].forEach(([x, y]) => {
      const z = s * (halfAt(x, y) + 0.06);
      B.vis(Assets.boxGeo(0.1, 0.02, 0.14), M.steel, x, y, z, { tint: 0x5a6068 });
      B.vis(Assets.cylGeo(0.018, 0.018, 0.26, 6), M.steel, x + 0.1, y, z + s * 0.07, { rz: Math.PI / 2, tint: 0x5a6068 });
    });
  });
}
