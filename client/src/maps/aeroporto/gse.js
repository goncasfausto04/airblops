/**
 * Ground equipment round the A350, left where the crews dropped it, and the
 * army's positions on the apron.
 *
 * Two pieces are part of the routes:
 *   - the stairs truck at door 4 right (x -20.6): stairs from the apron up to a
 *     platform level with the sill, its cab under the platform
 *   - the catering truck at door 2 right (x 9.2): its box raised on the scissor
 *     lift to the sill, open toward the door, a dead end with trolleys inside
 * The rest is cover: the cargo loader and the belt loader at the hold doors, the
 * pushback tug at the nose, the hydrant truck under the left wing, baggage
 * trains and ULDs, the fire tender, the apron bus, sandbag nests and trucks.
 * The trucks are in trucks.js; the looks are made of the vehicle kit's parts (world/vehicle-kit.js).
 * Doorways, stair feet and the slide's foot are kept clear.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { bar, beacon, bodyGeo, genset, kitMats, lamp, louvres, mirror, rails, skirts } from '../../world/vehicle-kit.js';
import { armyTruck, car, rampTruck } from '../ponte/vehicles.js';
import { axle, baseShade, tyreContact, wheel } from './ground-shadows.js';
import { label } from './labels.js';
import { AC } from './layout.js';
import { apronBus, cateringTruck, fireTender, hydrantTruck, stairsTruck } from './trucks.js';

const metal = { surface: 'metal' };
const c0 = { cast: false };
const YELLOW = 0xe0a51c, WHITE = 0xd2d5d9, CHASSIS = 0x3b4046;

export function* groundEquipment(B, M) {
  stairsTruck(B, M, AC.doors[3]);
  cateringTruck(B, M, AC.doors[1]); yield;
  cargoLoader(B, M, 15.6, 7.6);
  rampTruck(B, M, -14.8, 6.9, 0);
  vehicleShade(B.frame(-14.8, 6.9, 0), 3.1, 5.7, [-1.28, 1.28], 0.82, 0.34, 0.24);
  pushbackTug(B, M, 32.6, 0);
  gpu(B, M, 26.2, 4.6); yield;
  hydrantTruck(B, M, -2.2, -14.6);
  fireTender(B, M, 39.8, 9.5);
  apronBus(B, M, 29, 23.2);

  yield;
  // Baggage trains: a tractor pulling carts and ULD dollies
  baggageTrain(B, M, -6, 20.5, 0, ['cart', 'cart', 'uld']);
  baggageTrain(B, M, -26, -19.6, Math.PI, ['uld', 'uld', 'cart']);
  baggageTrain(B, M, 6, -24.6, 0.12, ['cart', 'uld']);
  // Loose ULDs and dollies by the hold doors, a pallet row behind the terminal lane
  [[12.4, 13.6, 0.1], [14.8, 14.2, -0.05], [-31.6, 13.4, 0.3]].forEach(([x, z, ry]) => uldOnDolly(B, M, x, z, ry));
  [[12.4, -18.4], [-14.4, -27.4], [40.5, -29.6]].forEach(([x, z], i) => B.props.pallet(x, z, 0.2 * i - 0.2, 1.1 + 0.2 * i));
  [[-37.2, 22.2], [-36, 24]].forEach(([x, z], i) => B.props.crate(x, z, 1.1 + (i % 2) * 0.2, 0, i * 0.4));

  yield;
  // The army on the apron: sandbag nests, trucks, a follow-me car and an airport police car
  sandbagNest(B, 37.6, 17.6, 0.3);
  sandbagNest(B, -30.4, -26.2, 0);
  sandbagNest(B, 34.5, -26, -0.4);
  B.props.sandbags(-24.6, 27.2, 0.15, 5.4);
  B.props.sandbags(10.6, -28.6, 0, 4.4);
  B.props.sandbags(-5.2, -6.2, 0.25, 3.8, 4);
  [[40.6, -18.6, 0.05], [-34.4, 6.2, Math.PI + 0.1]].forEach(([x, z, ry]) => {
    armyTruck(B, M, x, z, ry);
    vehicleShade(B.frame(x, z, ry), 3.8, 8.6, [-1.98, 1.02, 2.14], 0.97, 0.48, 0.34);
  });
  [[13.6, 25.2, 1.35, 0xf2c200, { saloon: true }], [-16, 26.6, -1.5, 0xf0f0f0, {}], [42.2, 27.6, 0.4, 0x3a5f9a, { burnt: true }]].forEach(([x, z, ry, tint, o]) => {
    car(B, M, x, z, ry, tint, o);
    vehicleShade(B.frame(x, z, ry), 2.9, 5.7, [-1.33, 1.33], 0.76, o.burnt ? 0.25 : 0.31, 0.2);
  });
  B.props.scorch(-20.6, -12.4, 4.5, 0.6);
  B.props.scorch(23.4, 19.2, 3.8, 1.2); yield;
}

// ---------------------------------------------------------------------------
// Ground footprints for the three models borrowed from ponte/vehicles.js.
// Keep their axle positions local so turning the vehicle also turns its shadows.
function vehicleShade(f, w, d, axles, trackHalf, radius, tyreWidth) {
  baseShade(f, 0, 0, w, d);
  for (const z of axles) for (const x of [-trackHalf, trackHalf]) tyreContact(f, x, z, radius, tyreWidth, Math.PI / 2);
}

// Aircraft loading
// ---------------------------------------------------------------------------
/** Cargo loader at the forward hold door: deck lowered, a ULD on it, the bridge raised to the hold. */
function cargoLoader(B, M, x, z) {
  const f = B.frame(x, z, 0), P = kitMats().paint, yel = { tint: YELLOW }, dark = { tint: CHASSIS };
  baseShade(f, 0, 0, 5.2, 9.5);
  f.col(0, 0.55, 0, 3.4, 0.7, 7.2, metal);
  f.col(0, 2.75, -4.7, 3.0, 0.3, 1.6, metal);
  [-1, 1].forEach((s) => { f.col(s * 1.3, 0.78, -3.97, 0.2, 0.26, 0.82, metal); f.col(s * 1.3, 1.75, -4.3, 0.2, 1.7, 0.2, metal); });
  f.col(-1.2, 1.55, 2.6, 0.9, 1.3, 1.6, metal);
  // The chassis between its side beams, on small twin wheels
  const arches = [[-2.6, 0.4, 0.32], [2.6, 0.4, 0.32]];
  f.vis(bodyGeo('loader', 3.36, [[-3.57, 0.24], [-3.57, 0.84], [3.57, 0.84], [3.57, 0.24]], 0.24, arches, { bevel: 0.03 }), P, 0, 0, 0, yel);
  arches.forEach(([az]) => axle(f, M, az, { x: 1.68, r: 0.32, w: 0.3, arch: 0.4, yb: 0.24 }));
  [-1, 1].forEach((s) => {
    f.vis(Assets.boxGeo(0.02, 0.12, 3.6), M.hazard, s * 1.685, 0.42, 0, { ...c0, uv: 0.6 });
    label(B, f, 'MAX 7 000 kg', s * 1.69, 0.66, 0.6, 1.7, { ry: s * Math.PI / 2 });
    f.vis(Assets.boxGeo(0.09, 0.1, 6.9), P, s * 1.5, 0.9, 0, dark);   // side guides
  });
  // The deck: driven rollers between the guides
  f.vis(Assets.boxGeo(2.9, 0.02, 6.9), M.dark, 0, 0.865, 0, c0);
  for (let i = 0; i < 24; i++) f.vis(Assets.cylGeo(0.05, 0.05, 2.84, 6), M.steel, 0, 0.885, -3.3 + i * 0.287, { rz: Math.PI / 2, ...c0, tint: i % 4 ? 0x9aa0a6 : 0x2c2f33 });
  // The bridge up at the hold: its platform, rollers, hazard lip and rails, on two posts and their rams
  f.vis(Assets.chamferBox(2.98, 0.28, 1.58, 0.03), P, 0, 2.75, -4.7, yel);
  for (let i = 0; i < 5; i++) f.vis(Assets.cylGeo(0.04, 0.04, 2.5, 6), M.steel, 0, 2.9, -5.3 + i * 0.3, { rz: Math.PI / 2, ...c0, tint: 0x9aa0a6 });
  f.vis(Assets.boxGeo(2.7, 0.14, 0.02), M.hazard, 0, 2.75, -5.5, { ...c0, uv: 0.6 });
  [-1, 1].forEach((s) => {
    f.vis(Assets.boxGeo(0.2, 0.26, 0.86), P, s * 1.3, 0.78, -3.97, yel);   // arms carrying the posts ahead of the deck
    f.vis(Assets.boxGeo(0.18, 1.75, 0.18), P, s * 1.3, 1.76, -4.3, dark);
    bar(f, [s * 1.3, 0.95, -3.75], [s * 1.3, 2.62, -4.5], 0.08, M.chrome, {});
    rails(f, M, [[s * 1.44, 3.75, -5.4], [s * 1.44, 3.75, -4.7], [s * 1.44, 3.75, -4.0]], { y0: 2.89 });
  });
  f.vis(Assets.boxGeo(2.6, 0.12, 0.12), P, 0, 1.4, -4.3, dark);
  // The operator's cabin: glass all round between its posts
  const g = B.frame(...f.pt(-1.2, 2.6), 0);
  g.vis(Assets.chamferBox(0.88, 0.52, 1.58, 0.03), P, 0, 1.15, 0, yel);
  g.vis(Assets.boxGeo(0.82, 0.68, 1.5), kitMats().glass, 0, 1.72, 0, c0);
  [-1, 1].forEach((sx) => [-0.76, 0.05, 0.76].forEach((pz) => g.vis(Assets.boxGeo(0.06, 0.72, 0.06), P, sx * 0.41, 1.74, pz, yel)));
  g.vis(Assets.chamferBox(0.96, 0.1, 1.7, 0.03), P, 0, 2.13, 0, yel);
  beacon(g, M, 0.2, 2.18, 0.4);
  [-1, 1].forEach((s) => { lamp(f, M, s * 1.4, 0.62, -3.62, 0.24, 0.14, 'head'); lamp(f, M, s * 1.4, 0.62, 3.62, 0.24, 0.14, 'red', { dir: 1 }); });
  uld(B, M, x + 0.3, 0.95, z - 0.4, 0);
}

/** An LD3 container at (x, y, z): the slanted base corner on the -X side. */
function uld(B, M, x, y, z, ry) {
  const geo = Assets.getGeo('ld3', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.76, 0.55); s.lineTo(-0.34, 0.02); s.lineTo(0.76, 0.02); s.lineTo(0.76, 1.61); s.lineTo(-0.76, 1.61); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.49, bevelEnabled: false });
    g.translate(0, 0, -0.745);
    return g;
  });
  const k = Assets.hash(Math.round(x * 10), Math.round(z * 10), 2), P = kitMats().paint, f = B.frame(x, z, ry);
  f.vis(geo, P, 0, y, 0, { tint: k > 0.6 ? 0xb9bec3 : 0xa4aab0 });
  B.collider(x, y + 0.82, z, 1.56, 1.63, 1.53, ry, metal);
  // The extruded frame along every edge, on both faces and between them
  const ring = [[-0.76, 0.55], [-0.34, 0.03], [0.76, 0.03], [0.76, 1.6], [-0.76, 1.6]], rail = { tint: 0x7d848b };
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % ring.length];
    [-0.745, 0.745].forEach((ez) => bar(f, [a, y + b, ez], [c, y + d, ez], 0.05, P, rail));
    f.vis(Assets.boxGeo(0.05, 0.05, 1.5), P, a, y + b, 0, rail);
  });
  // The door curtain on its open face with its straps, a ribbed seam down the sides
  f.vis(Assets.boxGeo(1.36, 1.3, 0.02), M.fabric, 0.05, y + 0.82, 0.752, { tint: k > 0.4 ? 0x1d4f91 : 0x6b7178, cast: false });
  [-0.3, 0.05, 0.4].forEach((dx) => f.vis(Assets.boxGeo(0.045, 1.32, 0.02), P, dx, y + 0.82, 0.758, { ...c0, tint: 0xd9dbd6 }));
  [-0.25, 0.25].forEach((dz) => f.vis(Assets.boxGeo(0.02, 1.5, 0.03), P, 0.765, y + 0.82, dz, { ...c0, tint: 0x8d939a }));
  f.vis(Assets.boxGeo(0.4, 0.26, 0.01), P, 0.3, y + 1.2, -0.75, { ...c0, tint: 0xe0e2dc });
}

function dolly(B, M, x, z, ry) {
  const f = B.frame(x, z, ry), P = kitMats().paint, grey = { tint: 0x4d545b };
  baseShade(f, 0, 0, 2.7, 2.7);
  f.col(0, 0.42, 0, 1.75, 0.12, 1.75, metal);
  [-1, 1].forEach((s) => { f.vis(Assets.boxGeo(0.1, 0.12, 1.75), P, s * 0.825, 0.42, 0, { tint: YELLOW }); f.vis(Assets.boxGeo(1.55, 0.12, 0.1), P, 0, 0.42, s * 0.825, grey); });
  f.vis(Assets.boxGeo(1.55, 0.06, 1.55), P, 0, 0.4, 0, grey);
  for (let i = 0; i < 6; i++) f.vis(Assets.cylGeo(0.035, 0.035, 1.5, 6), M.steel, 0, 0.44, -0.62 + i * 0.25, { ...c0, rz: Math.PI / 2, tint: 0x9aa0a6 });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => { wheel(f, M, sx * 0.7, sz * 0.7, 0.18, 0.12); f.vis(Assets.boxGeo(0.07, 0.2, 0.12), P, sx * 0.6, 0.3, sz * 0.7, { ...c0, ...grey }); });
  bar(f, [0, 0.36, -0.85], [0, 0.26, -2.0], 0.06, P, grey);
  return f;
}
function uldOnDolly(B, M, x, z, ry) {
  dolly(B, M, x, z, ry);
  uld(B, M, x, 0.48, z, ry);
}

/** Open baggage cart with suitcases and a canvas roof. */
function bagCart(B, M, x, z, ry) {
  const f = B.frame(x, z, ry), P = kitMats().paint, grey = { tint: 0x5f656c }, blue = { tint: 0x1d4f91 };
  f.vis(Assets.boxGeo(1.5, 0.1, 2.6), P, 0, 0.55, 0, grey);
  baseShade(f, 0, 0, 2.5, 3.8);
  f.col(0, 0.55, 0, 1.5, 0.1, 2.6, metal);
  // The frame under the deck: a rail down the middle and an axle beam over each pair of wheels
  f.vis(Assets.boxGeo(0.14, 0.12, 2.5), P, 0, 0.45, 0, { tint: 0x4a4e54 });
  [-0.9, 0.9].forEach((lz) => {
    f.vis(Assets.boxGeo(1.2, 0.06, 0.06), P, 0, 0.2, lz, { tint: 0x4a4e54 });
    [-0.5, 0.5].forEach((lx) => f.vis(Assets.boxGeo(0.08, 0.34, 0.16), P, lx, 0.35, lz, { tint: 0x4a4e54 }));
  });
  [-1, 1].forEach((s) => {
    [-1.25, 1.25].forEach((lz) => f.vis(Assets.boxGeo(0.05, 1.28, 0.05), P, s * 0.72, 1.22, lz, grey));
    f.vis(Assets.boxGeo(0.03, 0.06, 2.6), P, s * 0.758, 0.55, 0, { ...c0, tint: YELLOW });
    f.vis(Assets.boxGeo(0.05, 0.05, 2.5), P, s * 0.72, 1.42, 0, grey);
    [0.14, -0.14].forEach((lz) => f.vis(Assets.boxGeo(0.1, 0.07, 0.07), P, s * 0.35 + (lz > 0 ? 0 : 0.2), 0.6, s * 1.33, { ...c0, tint: 0xc4241c }));
  });
  // A curved canvas roof over its frame
  f.vis(Assets.getGeo('cartRoof', () => {
    const pts = [[-0.8, 1.81], [-0.8, 1.87], [-0.5, 1.96], [0, 2.0], [0.5, 1.96], [0.8, 1.87], [0.8, 1.81]], s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
    const g = new THREE.ExtrudeGeometry(s, { depth: 2.7, bevelEnabled: false }); g.translate(0, 0, -1.35); return Assets.creaseNormals(g, 30);
  }), M.fabric, 0, 0, 0, blue);
  f.box(0, 1.85, 0, 1.6, 0.08, 2.7, M.fabric, { tint: 0x1d4f91, surface: 'fabric' });
  // Canvas side curtains and net ends (the cart blocks up to 1.2 m all round)
  [-1, 1].forEach((s) => {
    f.vis(Assets.boxGeo(0.03, 0.78, 2.5), M.fabric, s * 0.76, 1.0, 0, { ...blue, cast: false });
    [-0.62, 0, 0.62].forEach((lz) => f.vis(Assets.boxGeo(0.04, 0.8, 0.04), P, s * 0.762, 1.0, lz, { ...c0, tint: 0xc9ced3 }));
    f.vis(Assets.boxGeo(1.45, 0.6, 0.02), M.net, 0, 0.92, s * 1.3, { cast: false, uv: 0.5 });
  });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => wheel(f, M, sx * 0.62, sz * 0.9, 0.2, 0.12));
  bar(f, [0, 0.45, -1.3], [0, 0.4, -1.75], 0.06, P, grey);
  const bags = [0x2b2d31, 0x8b2a22, 0x1d4f91, 0x46505a, 0x7a5a34, 0x2f5d3a];
  for (let i = 0; i < 7; i++) {
    const h = Assets.hash(i, Math.round(x), Math.round(z));
    f.vis(Assets.chamferBox(0.45, 0.62, 0.26, 0.04), M.fabric, -0.45 + (i % 3) * 0.45, 0.92 + Math.floor(i / 6) * 0.4, -1.0 + Math.floor(i / 3) * 0.75, { ry: (h - 0.5) * 0.5, rz: Math.floor(i / 6) ? Math.PI / 2 : 0, tint: bags[i % bags.length] });
  }
  f.col(0, 0.6, 0, 1.6, 1.2, 2.7, metal);
}

/** Baggage tractor, front toward local -Z: a small cab up front, a low battery deck behind. */
function tractor(B, M, x, z, ry) {
  const f = B.frame(x, z, ry), P = kitMats().paint, G = kitMats().glass, w = 1.36, r = 0.32, R = 0.39, yb = 0.28, blue = { tint: 0x1d4f91 };
  baseShade(f, 0, 0, 2.25, 4.0);
  f.col(0, 0.7, 0, 1.4, 0.7, 2.8, metal);
  f.col(0, 1.6, -0.85, 1.3, 1.1, 0.9, metal);
  const arches = [[-0.82, R, r], [0.82, R, r]];
  f.vis(bodyGeo('tractor', w, [[-1.34, yb], [-1.38, 0.45], [-1.36, 1.02], [-0.36, 1.04], [-0.3, 0.98], [1.34, 0.94], [1.36, yb]], yb, arches), P, 0, 0, 0, blue);
  arches.forEach(([az]) => axle(f, M, az, { x: 0.69, r, w: 0.2, arch: R, yb }));
  // The cab: glass between its posts under a white roof
  f.vis(bodyGeo('tractorGlass', 1.22, [[-1.3, 1.04], [-1.12, 2.06], [-0.44, 2.06], [-0.42, 1.04]], 1.04, [], { bevel: 0.01 }), G, 0, 0, 0, {});
  [-1, 1].forEach((s) => {
    const post = { tint: WHITE };
    bar(f, [s * 0.6, 1.02, -1.32], [s * 0.6, 2.08, -1.13], 0.07, P, post);
    bar(f, [s * 0.6, 1.02, -0.41], [s * 0.6, 2.08, -0.43], 0.07, P, post);
    bar(f, [s * 0.61, 1.06, -1.28], [s * 0.61, 1.06, -0.42], 0.06, P, post);
    mirror(f, M, s * 0.62, 1.5, -1.2, s, 0.2);
    lamp(f, M, s * 0.48, 0.72, -1.42, 0.18, 0.14, 'head'); lamp(f, M, s * 0.52, 0.72, 1.4, 0.16, 0.1, 'red', { dir: 1 });
    f.vis(Assets.boxGeo(0.016, 0.14, 0.72), M.hazard, s * 0.682, 0.62, 0, { ...c0, uv: 0.5 });
    louvres(f, M, s * 0.683, 0.82, 0.82 - 0.75, 0.5, 0.16, 3, { ry: Math.PI / 2 });
  });
  f.vis(Assets.chamferBox(1.34, 0.08, 0.92, 0.03), P, 0, 2.12, -0.79, { tint: WHITE });
  beacon(f, M, 0, 2.16, -0.6);
  // The deck: battery hatches, the tow hook and the buffers
  [-0.02, 0.62].forEach((lz) => f.vis(Assets.chamferBox(1.1, 0.05, 0.56, 0.02), P, 0, 1.0, lz + 0.25, { tint: 0x34393f }));
  f.vis(Assets.boxGeo(1.38, 0.14, 0.1), M.rubber, 0, 0.42, -1.4); f.vis(Assets.boxGeo(1.38, 0.14, 0.1), M.rubber, 0, 0.42, 1.38);
  f.vis(Assets.cylGeo(0.035, 0.035, 0.26, 8), M.steel, 0, 0.55, 1.46);
  f.vis(Assets.boxGeo(0.24, 0.05, 0.2), M.steel, 0, 0.46, 1.46, { tint: 0x6b7178 });
}

function baggageTrain(B, M, x, z, ry, loads) {
  const f = B.frame(x, z, ry);
  // The tractor heads toward local +X (its cab in front), the cars trail behind it
  tractor(B, M, ...f.pt(0, 0), ry - Math.PI / 2);
  loads.forEach((kind, i) => {
    const [px, pz] = f.pt(-3.4 - i * 3.0, 0);
    if (kind === 'cart') bagCart(B, M, px, pz, ry + Math.PI / 2);
    else uldOnDolly(B, M, px, pz, ry + Math.PI / 2);
  });
}

// ---------------------------------------------------------------------------
// At the nose
// ---------------------------------------------------------------------------
/** Pushback tug, its nose to the aircraft (local -Z): a low ballasted slab with a sunken cab and a vented deck. */
function pushbackTug(B, M, x, z) {
  const f = B.frame(x, z, Math.PI / 2), P = kitMats().paint, w = 2.98, r = 0.55, R = 0.65, yb = 0.28;
  f.col(0, 0.75, 0, 3.0, 1.1, 6.2, metal);
  f.col(0.7, 1.75, 1.6, 1.3, 0.9, 1.6, metal);
  const arches = [[-1.85, R, r], [1.85, R, r]];
  f.vis(bodyGeo('tug', w, [[-2.95, yb], [-3.06, 0.45], [-3.06, 0.95], [-2.8, 1.24], [2.8, 1.27], [3.06, 1.05], [3.06, 0.45], [2.95, yb]], yb, arches, { bevel: 0.05 }), P, 0, 0, 0, { tint: WHITE });
  baseShade(B, x, z, 8.6, 5.1);
  arches.forEach(([az]) => axle(f, M, az, { x: w / 2, r, w: 0.45, arch: R, yb, rim: 0xd9dbd6 }));
  skirts(f, w, yb + 0.08, 0.62, -2.9, 2.9, arches, CHASSIS);
  // The deck: a yellow rim round dark grip panels and the engine's grilles
  f.vis(Assets.boxGeo(2.7, 0.02, 5.4), P, 0, 1.285, 0, { ...c0, tint: YELLOW });
  [[-0.66, -2.0, 1.2, 1.1], [0.66, -2.0, 1.2, 1.1], [-0.66, -0.72, 1.2, 1.2], [0.66, -0.72, 1.2, 1.2], [-0.66, 0.62, 1.2, 1.2], [-0.66, 1.92, 1.2, 1.2]].forEach(([dx, dz, a, b], i) => {
    f.vis(Assets.boxGeo(a, 0.03, b), P, dx, 1.295, dz, { ...c0, tint: 0x2c3035 });
    if (i > 1 && i < 5) for (let k = 0; k < 6; k++) f.vis(Assets.boxGeo(a - 0.2, 0.03, 0.06), P, dx, 1.31, dz - 0.42 + k * 0.17, { ...c0, tint: 0x565c63 });
  });
  // The cab: glass round the driver, a flat roof with its beacon
  const g = B.frame(...f.pt(0.7, 1.6), Math.PI / 2);
  g.vis(Assets.chamferBox(1.28, 0.3, 1.58, 0.03), P, 0, 1.4, 0, { tint: WHITE });
  g.vis(Assets.boxGeo(1.2, 0.6, 1.48), kitMats().glass, 0, 1.82, 0, c0);
  [-1, 1].forEach((sx) => [-0.74, 0.1, 0.74].forEach((pz) => g.vis(Assets.boxGeo(0.06, 0.62, 0.07), P, sx * 0.6, 1.82, pz, { tint: WHITE })));
  g.vis(Assets.chamferBox(1.34, 0.09, 1.66, 0.03), P, 0, 2.15, 0, { tint: WHITE });
  beacon(g, M, 0.3, 2.19, 0.3);
  mirror(g, M, 0.64, 1.85, -0.7, 1, 0.26); mirror(g, M, -0.64, 1.85, -0.7, -1, 0.26);
  // Both ends alike: hazard bumpers, lamps and the towing jaw
  [-1, 1].forEach((e) => {
    f.vis(Assets.chamferBox(2.9, 0.24, 0.14, 0.03), P, 0, 0.44, e * 3.03, { tint: CHASSIS });
    f.vis(Assets.boxGeo(2.6, 0.16, 0.02), M.hazard, 0, 0.72, e * 3.1, { ...c0, uv: 0.8 });
    f.vis(Assets.boxGeo(0.4, 0.2, 0.16), M.steel, 0, 0.45, e * 3.1, { tint: 0x6b7178 });
    [-1, 1].forEach((s) => lamp(f, M, s * 1.2, 0.93, e * 3.1, 0.3, 0.14, e < 0 ? 'head' : 'red', { dir: e }));
  });
  [-1, 1].forEach((s) => { label(B, f, 'LIS 07', s * (w / 2 + 0.004), 0.98, 0, 1.5, { ry: s * Math.PI / 2 }); f.vis(Assets.boxGeo(0.02, 0.06, 5.4), P, s * (w / 2), 1.16, 0, { ...c0, tint: YELLOW }); });
  // Towbar to the nose gear (low: step over it): the tube, its lifting wheels and the head at the gear
  const bx0 = 23.9, bx1 = x - 3.1, P2 = { tint: YELLOW };
  B.vis(Assets.cylGeo(0.07, 0.07, bx1 - bx0, 10), P, (bx0 + bx1) / 2, 0.45, 0, { ...P2, rz: Math.PI / 2 });
  B.collider((bx0 + bx1) / 2, 0.25, 0, bx1 - bx0, 0.5, 0.3, 0, { ...metal, map: false });
  const t = B.frame(bx0 + 2.2, 0, Math.PI / 2);
  [-1, 1].forEach((s) => {
    wheel(t, M, s * 0.2, 0, 0.2, 0.1);
    t.vis(Assets.boxGeo(0.05, 0.3, 0.06), P, s * 0.11, 0.33, 0, P2);
  });
  B.vis(Assets.chamferBox(0.34, 0.2, 0.3, 0.03), P, bx0 + 0.15, 0.45, 0, { tint: 0xc4241c });
}

/** The ground power unit: a canopied generator on its trailer, plugged into the nose. */
function gpu(B, M, x, z) {
  const f = B.frame(x, z, 0.3), P = kitMats().paint;
  baseShade(f, 0, 0, 2.2, 3.25);
  f.col(0, 0.85, 0, 1.3, 1.0, 2.2, metal);
  genset(f, M, { key: 'gpu', w: 1.28, len: 2.16, y0: 0.38, y1: 1.34, tint: WHITE, band: 0x1d4f91 });
  [-0.68, 0.68].forEach((lz) => axle(f, M, lz, { x: 0.68, r: 0.25, w: 0.14 }));
  [-1, 1].forEach((s) => label(B, f, '400 Hz · 90 kVA', s * 0.66, 1.2, 0.35, 1.1, { ry: s * Math.PI / 2 }));
  // The cable: coils on their hooks at the end, and its run along the ground to the aircraft
  [0, 1, 2].forEach((i) => f.vis(Assets.getGeo('gpuCoil', () => new THREE.TorusGeometry(0.26, 0.035, 6, 18)), M.rubber, 0.25, 0.95 - i * 0.03, -1.14 - i * 0.045, {}));
  f.vis(Assets.boxGeo(0.1, 0.06, 0.2), P, 0.25, 1.22, -1.18, { tint: CHASSIS });
  const lead = new THREE.CatmullRomCurve3([[-0.3, 0.8, -1.1], [-0.36, 0.5, -1.3], [-0.4, 0.06, -1.6], [-0.2, 0.05, -2.4], [-0.6, 0.05, -3.2], [-0.4, 0.05, -4.0]].map((p) => new THREE.Vector3(...p)));
  f.vis(Assets.getGeo('gpuLead', () => new THREE.TubeGeometry(lead, 30, 0.04, 6)), M.rubber, 0, 0, 0);
  bar(f, [0, 0.4, 1.1], [0, 0.3, 1.8], 0.07, P, { tint: CHASSIS });
}

/** A horseshoe of sandbags (open to local -Z). */
function sandbagNest(B, x, z, ry) {
  const f = B.frame(x, z, ry);
  const [ax, az] = f.pt(0, 1.6), [bx, bz] = f.pt(-1.9, 0), [cx, cz] = f.pt(1.9, 0);
  B.props.sandbags(ax, az, ry, 3.4);
  B.props.sandbags(bx, bz, ry + Math.PI / 2 + 0.25, 2.6);
  B.props.sandbags(cx, cz, ry + Math.PI / 2 - 0.25, 2.6);
}
