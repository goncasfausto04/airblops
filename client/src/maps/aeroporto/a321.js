/**
 * A321neos in the background: parked nose-in at the stands east of the play
 * area and on the remote stands, and two going round: along the taxiway, onto the
 * runway and off (site.js has their places and their round). Each wears an airline's livery.
 *
 * The model is a three.js group (nose toward +X, wheels on y = 0, 44.5 m long,
 * 35.8 m across the sharklets, the fin's tip at 11.8 m) built on the numbers
 * measured from Airbus's drawings (a321-shape.js), with LEAP-1A engines. The
 * paint is in a321-livery.js: the belly fairing shares the body's canvas, so
 * stripes and colours run on across it. The materials have no vertex colours,
 * so a copy can be batched with the scenery (B.group) or baked into its own
 * meshes to move (Assets.bakeGroup).
 *
 * Aircraft over 100 m from the play area use a far version with under a third of the triangles (and no
 * small parts inside the engines and the gear).
 *
 * API: a321(livery, distant), a321Part(kind, materials) (one engine, wing or main gear: the menu's wrecks),
 *      parkedA321s(B), movingA321s(B), updateA321s(dt), STANDS_X
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { fuselageLoft, latheX, wingLoft } from '../../world/aircraft.js';
import { finUV, materials, sharkletUV, wingUV } from './a321-livery.js';
import { angleAt, ENGINE, FIN, GEAR, LEN, SHARKLET, STAB, STATIONS, WING, X } from './a321-shape.js';
import { HALF_X } from './layout.js';
import { CYCLE, movement, REMOTES } from './site.js';

/** The far version (the same shape and paint, rounder things with fewer sides): set by a321() while it builds. */
let far = false;
const geo = (key, make) => Assets.getGeo(`a321${far ? 'Far' : ''}${key}`, make);
/** Sides or steps of a round part: n close up, under half of that on the far version. */
const sides = (n) => (far ? Math.max(6, 2 * Math.round(n * 0.22)) : n);

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------
/** The fuselage, its crown's seam smoothed over (the loft's first and last columns are the same line). */
function body() {
  const seg = sides(48), g = fuselageLoft(STATIONS, { seg, x0: X(LEN), length: LEN }), n = g.attributes.normal;
  STATIONS.forEach((_, i) => {
    const a = i * (seg + 1), b = a + seg, v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
  });
  return g;
}

/**
 * The wing-to-body fairing: a squared-off belly round the wing box, blunt ahead and drawn out aft
 * (only its sides and floor stand outside the hull). Its UVs are the fuselage's at the same x and height.
 */
function fairing() {
  const rows = sides(26), seg = sides(36), pos = [], uv = [], idx = [], pw = (v) => Math.sign(v) * Math.abs(v) ** 0.55;
  for (let i = 0; i <= rows; i++) {
    const u = i / rows, d = 14.75 + 11.5 * u, k = Math.max(0.02, Math.min(1, u / 0.14, (1 - u) / 0.4)), full = Math.sqrt(1 - (1 - k) ** 2);
    const hw = 0.9 + 1.2 * full, keel = 2.35 - 0.67 * full, top = 2.9 + 0.65 * full;
    for (let j = 0; j <= seg; j++) {
      const t = (j / seg) * Math.PI * 2, y = (top + keel) / 2 + ((top - keel) / 2) * pw(Math.cos(t)), a = angleAt(d, y);
      pos.push(X(d), y, hw * pw(Math.sin(t)));
      uv.push(1 - d / LEN, 1 - (j <= seg / 2 ? a : Math.PI * 2 - a) / (Math.PI * 2));
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** A cowl's lathe with UVs in metres: u aft along it, v round it (the left side's middle at 0.5). */
function cowl(pts) {
  const g = latheX(pts, sides(40), -1), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, -p.getX(i) / ENGINE.len, 1 - uv.getX(i));
  return g;
}

/** A flat plate from a side outline [[x, y], ...], t thick, centred on z = 0. */
function plate(pts, t) {
  const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }).translate(0, 0, -t / 2);
}

// ---------------------------------------------------------------------------
// The aircraft
// ---------------------------------------------------------------------------
/** Adds a posed part to `root`. */
const adder = (root) => (g, mat, x = 0, y = 0, z = 0, r = [0, 0, 0], s = null) => {
  const mesh = new THREE.Mesh(g, mat);
  mesh.position.set(x, y, z); mesh.rotation.set(r[0], r[1], r[2]);
  if (s) mesh.scale.set(s[0], s[1], s[2]);
  mesh.userData = { keepUV: true, cast: false };
  root.add(mesh);
};

/** One part on its own, where it sits on the aircraft: 'engine' (with its pylon), 'wing' (with its sharklet) or 'gear', the +Z side's. */
export function a321Part(kind, m) {
  far = false;
  const root = new THREE.Group(), add = adder(root);
  if (kind === 'engine') engine(add, m, 1);
  else if (kind === 'gear') mainGear(add, m, 1);
  else {
    add(geo('Wing1', () => wingLoft(WING, { n: sides(12), side: 1, uv: wingUV })), m.wing);
    add(geo('Sharklet1', () => wingLoft(SHARKLET, { n: sides(8), side: 1, uv: sharkletUV })), m.sharklet);
  }
  return root;
}

/** A new A321neo group in a livery (a key of LIVERIES; shared geometries and materials). distant: the version for over 100 m away. */
export function a321(livery = 'tap', distant = false) {
  far = distant;
  const m = materials(livery), root = new THREE.Group(), add = adder(root);
  add(geo('Body', body), m.skin);
  add(geo('Fairing', fairing), m.skin);
  add(geo('Fin', () => wingLoft(FIN, { n: sides(12), vertical: true, uv: finUV })), m.fin);
  add(Assets.cylGeo(0.2, 0.22, 0.2, 16), m.dark, X(LEN), 5.01, 0, [0, 0, Math.PI / 2]);   // the APU's exhaust
  [[7.4, 5.94], [15.2, 5.94], [31, 5.94]].forEach(([d, y]) => add(geo('Blade', () => plate([[0.2, 0], [-0.22, 0], [-0.26, 0.34], [-0.06, 0.34]], 0.03)), m.white, X(d), y, 0));
  [-1, 1].forEach((s) => {
    add(geo(`Wing${s}`, () => wingLoft(WING, { n: sides(12), side: s, uv: wingUV })), m.wing);
    add(geo(`Sharklet${s}`, () => wingLoft(SHARKLET, { n: sides(8), side: s, uv: sharkletUV })), m.sharklet);
    add(geo(`Stab${s}`, () => wingLoft(STAB, { n: sides(8), side: s })), m.grey);
    // Flap track fairings (the manual's three a side)
    [[4.87, 22.15, 3.02], [8.3, 22.6, 3.38], [11.91, 23.5, 3.75]].forEach(([z, d, y]) => add(geo('Track', () => new THREE.SphereGeometry(1, sides(12), sides(8))), m.grey, X(d), y, s * z, [0, 0, -0.1], [1.35, 0.24, 0.17]));
    engine(add, m, s);
    mainGear(add, m, s);
  });
  noseGear(add, m);
  return root;
}

/** LEAP-1A: lip, cowl, intake, fan and spinner, the fan's nozzle, the core and its plug, the pylon, a strake. */
function engine(add, m, s) {
  const x = X(ENGINE.d), { y, len } = ENGINE, z = s * ENGINE.z;
  const lathe = (key, pts, seg = 32) => geo(key, () => latheX(pts, sides(seg), -1));   // [radius, aft of the lip]; run aft to front they face inward
  add(lathe('Lip', [[1.0, 0.42], [1.02, 0.2], [1.08, 0.04], [1.15, 0], [1.22, 0.05], [1.28, 0.18], [1.315, 0.32]], 40), m.metal, x, y, z);
  add(geo('Cowl', () => cowl([[1.315, 0.32], [1.36, 0.7], [1.39, 1.2], [1.385, 1.8], [1.34, 2.5], [1.25, 3.1], [1.13, len]])), m.nacelle, x, y, z);
  add(lathe('Intake', [[1.05, 1.1], [1.02, 0.75], [1.0, 0.42]]), m.grey, x, y, z);
  add(geo('Fan', () => new THREE.CircleGeometry(1.06, sides(32)).rotateY(Math.PI / 2)), m.fan, x - 1.05, y, z);
  add(lathe('Spinner', [[0.01, 0.58], [0.1, 0.64], [0.22, 0.84], [0.31, 1.06]], 18), m.spinner, x, y, z);
  if (!far) add(lathe('FanDuct', [[1.11, len], [1.16, 3.1]]), m.dark, x, y, z);
  add(geo('FanDuctEnd', () => new THREE.CircleGeometry(1.17, sides(32)).rotateY(-Math.PI / 2)), m.dark, x - 3.12, y, z);
  add(lathe('Core', [[0.82, 3.1], [0.8, 3.7], [0.66, 4.3], [0.52, 4.6]]), m.hot, x, y, z);
  if (!far) add(geo('CoreEnd', () => new THREE.CircleGeometry(0.52, sides(24)).rotateY(-Math.PI / 2)), m.dark, x - 4.56, y, z);
  if (!far) add(lathe('Plug', [[0.34, 4.5], [0.3, 4.8], [0.14, 5.25], [0.01, 5.42]], 18), m.hot, x, y, z);
  // Pylon: from the top of the cowl back into the wing's underside
  add(geo('Pylon', () => plate([[16.5, 3.1], [17.1, 3.3], [18, 3.42], [19.4, 3.36], [22, 3.2], [22.3, 3.05], [20.9, 2.6], [19.1, 2.4], [17.8, 2.75]].map(([d, h]) => [X(d), h]), 0.34)), m.white, 0, 0, z);
  if (!far) add(Assets.boxGeo(1.0, 0.3, 0.03), m.white, x - 1.5, y + 1.18, z - s * 0.95, [-s * 0.7, 0, 0.05]);
}

/** A wheel: the tyre and a light rim on both faces. */
function wheel(add, m, x, z, r, w) {
  add(geo(`Tyre${r}`, () => new THREE.LatheGeometry([[0.5, -0.46], [0.86, -0.5], [1, -0.3], [1, 0.3], [0.86, 0.5], [0.5, 0.46]].map(([a, b]) => new THREE.Vector2(a * r, b * w)), sides(22)).rotateX(Math.PI / 2)), m.dark, x, r, z);
  add(Assets.cylGeo(r * 0.52, r * 0.52, w * 0.84, sides(16)), m.white, x, r, z, [Math.PI / 2, 0, 0]);
  if (!far) add(Assets.cylGeo(r * 0.2, r * 0.2, w * 0.95, sides(10)), m.hot, x, r, z, [Math.PI / 2, 0, 0]);
}

/** A round bar between two points. */
function bar(add, mat, a, b, r) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length(), mid = A.clone().addScaledVector(d, 0.5);
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  add(Assets.cylGeo(r, r, 1, sides(10)), mat, mid.x, mid.y, mid.z, [e.x, e.y, e.z], [1, len, 1]);
}

function mainGear(add, m, s) {
  const x = X(GEAR.main), z = s * GEAR.z, R = 0.585;
  [-0.465, 0.465].forEach((dz) => wheel(add, m, x, z + dz, R, 0.42));
  bar(add, m.hot, [x, R, z - 0.4], [x, R, z + 0.4], 0.09);
  bar(add, m.metal, [x, R, z], [x, 1.4, z], 0.1);
  bar(add, m.white, [x, 1.25, z], [x, 3.0, z], 0.16);
  bar(add, m.white, [x, 1.75, z], [x + 0.05, 2.5, z - s * 1.6], 0.07);
  if (!far) bar(add, m.metal, [x - 0.2, 1.4, z], [x - 0.42, 1.05, z], 0.04); if (!far) bar(add, m.metal, [x - 0.42, 1.05, z], [x - 0.12, 0.72, z], 0.04);
  add(geo('GearDoor', () => plate([[-0.75, 0], [0.75, 0], [0.5, -1.35], [-0.35, -1.35]], 0.04)), m.white, x, 2.95, z + s * 0.36);
}

function noseGear(add, m) {
  const x = X(GEAR.nose), R = 0.38;
  [-0.25, 0.25].forEach((z) => wheel(add, m, x, z, R, 0.24));
  bar(add, m.hot, [x, R, -0.22], [x, R, 0.22], 0.06);
  bar(add, m.metal, [x, R, 0], [x + 0.06, 1.05, 0], 0.065);
  bar(add, m.white, [x + 0.05, 0.95, 0], [x + 0.14, 1.95, 0], 0.1);
  bar(add, m.white, [x + 0.08, 1.15, 0], [x + 0.85, 1.95, 0], 0.045);
  [-0.15, 0.15].forEach((z) => add(Assets.cylGeo(0.07, 0.07, 0.06, 10), m.metal, x + 0.2, 1.4, z, [0, 0, Math.PI / 2]));
  [-1, 1].forEach((s) => add(Assets.boxGeo(1.1, 0.42, 0.03), m.white, x - 0.1, 1.68, s * 0.36));
}

// ---------------------------------------------------------------------------
// Placement and motion
// ---------------------------------------------------------------------------
/** Static aircraft, batched with the scenery: [x, z, heading (rotation about Y), livery]. The far version past FAR metres. */
const FAR = 110;
const PARKED = [
  [78, -5.5, Math.PI / 2, 'tap'], [118, -5.5, Math.PI / 2, 'lufthansa'], [158, -5.5, Math.PI / 2, 'easyjet'], [198, -5.5, Math.PI / 2, 'azul'],
  [238.65, -11.8, Math.PI / 2, 'iberia'], [276.4, -19.8, Math.PI / 2, 'tap'],   // (at the pier)
  ...REMOTES.map((r) => [r.x, r.z, r.ry, r.livery])
];
/** The x of the stands along the terminal (terminal.js puts a jet bridge at each; the pier's are its own). */
export const STANDS_X = PARKED.filter(([, z]) => z === -5.5).map(([x]) => x);

export function parkedA321s(B) {
  PARKED.forEach(([x, z, ry, livery]) => {
    const g = a321(livery, Math.hypot(x - HALF_X, z) > FAR);
    g.position.set(x, 0, z); g.rotation.y = ry;
    B.group(g, { cast: false });
  });
}

/** Two airliners half a round apart: each taxis south past the apron, turns and takes off north (site.js). */
let moving = [], clock = 0;

export function movingA321s(B) {
  moving = ['iberia', 'tap'].map((livery) => Assets.bakeGroup(a321(livery, true), false));
  moving.forEach((g) => { g.matrixAutoUpdate = true; g.userData.noLight = true; B.mesh(g); });
  clock = 100;   // (one taxiing into view, the other about to turn onto the runway)
  updateA321s(0);
}

export function updateA321s(dt) {
  clock += dt;
  moving.forEach((g, i) => {
    const p = movement((clock + i * CYCLE / 2) % CYCLE);
    g.position.set(p.x, p.y, p.z);
    g.rotation.set(0, p.heading, p.pitch);
  });
}
