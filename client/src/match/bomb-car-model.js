/**
 * The bomb car's model: a small radio-controlled buggy with a taped charge strapped on its deck. Looks and hit boxes
 * only (the driving, the messages and the blast belong to whoever creates one).
 *
 *   createBombCar() -> THREE.Group, its origin on the ground under the car's centre, the nose facing -Z. About 0.55 m
 *                      long, 0.35 wide and 0.27 high (the antenna and its pennant go on up to 0.42).
 *     userData.animate(dt, speed, steer)   rolls the wheels (m/s, negative in reverse), turns the front ones (-1 left
 *                                          to 1 right) and blinks the lamp on the charge
 *     userData.hitMeshes                   invisible boxes for raycasts, a little bigger than the car
 *
 * Every car shares its geometry and materials, so there is nothing to dispose of: take the group out of the scene.
 * Six draw calls each: shell, chassis and charge, rear axle, two front wheels, lamp.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { kitMats } from '../world/vehicle-kit.js';

const SHELL = 0xd8501f, STRIPE = 0xf1ead8, DARK = 0x1d2023, PLASTIC = 0x34383d, METAL = 0x8d949b, TYRE = 0x222325,
  RIM = 0xe6dcc0, WRAP = 0xc6a878, TAPE = 0x17181a, SPRING = 0xe0a526;
const FRONT = { r: 0.062, w: 0.066, x: 0.139, z: -0.172 }, REAR = { r: 0.07, w: 0.078, x: 0.136, z: 0.165 };
const LOCK = 0.48;           // how far the front wheels turn, radians
const BLINK = 0.62, LIT = 0.2;   // the lamp's period and how long of it is lit, seconds

const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);

/** A list of coloured parts to merge into one mesh. */
function kit() {
  const items = [], color = (hex) => new THREE.Color().setHex(hex);
  const add = (geo, x, y, z, hex, rx = 0, ry = 0, rz = 0) => items.push({
    geo, color: color(hex),
    matrix: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z)
  });
  return {
    items, add,
    /** The same part on both sides. */
    pair: (geo, x, y, z, hex, rx = 0, ry = 0, rz = 0) => { for (const s of [-1, 1]) add(geo, s * x, y, z, hex, rx, s * ry, s * rz); },
    /** A round bar from a to b. */
    rod(a, b, r, hex, sides = 5) {
      const from = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(from), len = d.length();
      const q = new THREE.Quaternion().setFromUnitVectors(Z, d.clone().normalize());
      const up = new THREE.Matrix4().makeRotationAxis(X, Math.PI / 2);
      const matrix = new THREE.Matrix4().makeRotationFromQuaternion(q).multiply(up).setPosition(from.addScaledVector(d, 0.5));
      items.push({ geo: Assets.cylGeo(r, r, +len.toFixed(4), sides), color: color(hex), matrix });
    },
    merge: () => Assets.mergeGeometries(items, true)
  };
}

/**
 * A hull through cross-sections along Z, front to back: [z, [x, y], ...] with the right half's outline from the keel up.
 * Closed at both ends. The edges between its panels stay crisp.
 */
function hull(sections) {
  const out = [], tri = (a, b, c) => out.push(...a, ...b, ...c);
  const ring = ([z, ...pts]) => [...pts.map(([x, y]) => [x, y, z]), ...pts.slice().reverse().map(([x, y]) => [-x, y, z])];
  const rings = sections.map(ring), n = rings[0].length;
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < n; k++) {
    const a = rings[i - 1], b = rings[i], j = (k + 1) % n;
    tri(a[k], a[j], b[j]); tri(a[k], b[j], b[k]);
  }
  const first = rings[0], last = rings[rings.length - 1];
  for (let k = 1; k < n - 1; k++) { tri(first[0], first[k + 1], first[k]); tri(last[0], last[k], last[k + 1]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return Assets.creaseNormals(g, 24);
}

/** A tyre with chunky lugs on a pale dished rim, its outer face towards +X, turning about X. */
function wheelParts(k, { r, w }, side, x = 0, y = 0, z = 0) {
  const part = (geo, m, hex) => k.items.push({
    geo, color: new THREE.Color().setHex(hex),
    matrix: new THREE.Matrix4().makeRotationY(side > 0 ? 0 : Math.PI).setPosition(x, y, z).multiply(m)
  });
  const lay = new THREE.Matrix4().makeRotationZ(-Math.PI / 2), h = w / 2, deep = 0.008, c = r - deep;
  const at = (px) => new THREE.Matrix4().makeTranslation(px, 0, 0);
  // the carcass and the dished rim, from the inner side round to the hub
  const outline = [[0.001, -h + 0.008], [c * 0.62, -h + 0.004], [c * 0.86, -h], [c, -h + 0.012], [c, h - 0.012], [c * 0.86, h], [c * 0.64, h - 0.004]];
  part(Assets.getGeo(`bombcar_tyre_${r}`, () => smooth(new THREE.LatheGeometry(outline.map(([a, b]) => new THREE.Vector2(a, b)), 14))), lay, TYRE);
  const rim = [[c * 0.65, h - 0.003], [c * 0.55, h - 0.004], [c * 0.42, h - 0.017], [c * 0.22, h - 0.012], [0.001, h - 0.009]];
  part(Assets.getGeo(`bombcar_rim_${r}`, () => smooth(new THREE.LatheGeometry(rim.map(([a, b]) => new THREE.Vector2(a, b)), 10))), lay, RIM);
  part(Assets.cylGeo(0.007, 0.008, 0.012, 6), at(h - 0.007).multiply(lay), METAL);
  // two staggered rows of lugs, which show that it is turning
  const lugs = 9, lug = Assets.boxGeo(w * 0.42, deep + 0.004, r * 0.3);
  for (let row = 0; row < 2; row++) for (let i = 0; i < lugs; i++) {
    const turn = new THREE.Matrix4().makeRotationX(((i + row / 2) / lugs) * Math.PI * 2);
    part(lug, turn.multiply(new THREE.Matrix4().makeTranslation((row ? 1 : -1) * w * 0.235, r - deep / 2 - 0.002, 0)), i % 9 ? 0x2b2c2f : 0x37393c);
  }
}
/** r128's lathes come out with their own smooth normals, wrong at a profile's corners. */
const smooth = (g) => Assets.creaseNormals(g.toNonIndexed(), 40);

function shellGeo() {
  const k = kit();
  // the nose, the scuttle and the deck that carries the charge
  k.add(hull([
    [-0.262, [0.034, 0.066], [0.05, 0.078], [0.04, 0.09]],
    [-0.215, [0.05, 0.056], [0.074, 0.084], [0.056, 0.106]],
    [-0.105, [0.056, 0.052], [0.088, 0.102], [0.064, 0.132]],
    [-0.03, [0.06, 0.052], [0.094, 0.112], [0.076, 0.142]],
    [0.17, [0.06, 0.052], [0.09, 0.112], [0.074, 0.142]],
    [0.222, [0.05, 0.066], [0.074, 0.108], [0.06, 0.13]]
  ]), 0, 0, 0, SHELL);
  // side pods between the wheels
  for (const s of [-1, 1]) k.add(hull([
    [-0.092, [0.012, 0.05], [0.016, 0.062], [0.01, 0.072]],
    [-0.055, [0.03, 0.044], [0.036, 0.072], [0.022, 0.092]],
    [0.045, [0.03, 0.044], [0.036, 0.074], [0.022, 0.096]],
    [0.078, [0.014, 0.05], [0.018, 0.066], [0.01, 0.08]]
  ]), s * 0.108, 0, 0, SHELL);
  return k.merge();
}

function chassisGeo() {
  const k = kit(), box = Assets.boxGeo, slab = Assets.chamferBox;
  // floor pan, bumpers and skid
  k.add(slab(0.13, 0.02, 0.46, 0.005), 0, 0.046, 0, DARK);
  k.add(slab(0.19, 0.03, 0.022, 0.007), 0, 0.062, -0.272, PLASTIC);
  k.pair(box(0.016, 0.018, 0.05), 0.036, 0.06, -0.248, DARK);
  k.add(slab(0.2, 0.026, 0.02, 0.006), 0, 0.074, 0.266, PLASTIC);
  k.pair(box(0.016, 0.016, 0.06), 0.04, 0.074, 0.232, DARK);
  // the stripe up the nose, laid along the slope of the bonnet, and the headlamps beside it
  const slope = Math.atan2(0.132 - 0.106, 0.11);
  k.add(box(0.03, 0.006, 0.106), 0, 0.1205, -0.16, STRIPE, -slope);
  k.pair(slab(0.024, 0.014, 0.012, 0.003), 0.029, 0.1, -0.243, STRIPE);
  // a dark raked screen before the charge
  k.add(hull([
    [-0.098, [0.05, 0.128], [0.05, 0.13], [0.046, 0.134]],
    [-0.05, [0.062, 0.13], [0.062, 0.142], [0.048, 0.172]],
    [-0.034, [0.062, 0.13], [0.062, 0.142], [0.048, 0.174]]
  ]), 0, 0, 0, DARK);
  // suspension: an arm and a sprung damper to each wheel, and a tower across at either end
  for (const [w, tower] of [[FRONT, 0.13], [REAR, 0.146]]) {
    const inner = w.x - w.w / 2 + 0.006, dz = w === FRONT ? 0.026 : 0.014;
    k.add(slab(0.15, 0.018, 0.01, 0.003), 0, tower, w.z + dz * 1.7, PLASTIC);
    for (const s of [-1, 1]) {
      k.rod([s * 0.045, 0.052, w.z - 0.02], [s * inner, w.r - 0.008, w.z], 0.006, PLASTIC);
      k.rod([s * 0.045, 0.052, w.z + 0.022], [s * inner, w.r - 0.008, w.z], 0.006, PLASTIC);
      k.rod([s * 0.07, tower, w.z + dz], [s * (inner - 0.004), w.r - 0.004, w.z + dz * 0.4], 0.0095, SPRING, 7);
    }
  }
  // the charge: two wrapped blocks on the deck, black tape round both each way, and a strap down over the pods
  const CY = 0.176, CZ = 0.062, L = 0.186;
  k.pair(slab(0.074, 0.066, L, 0.009), 0.0385, CY, CZ, WRAP);
  for (const z of [-0.056, 0.056]) k.add(slab(0.158, 0.073, 0.026, 0.009), 0, CY, CZ + z, TAPE);
  k.add(slab(0.03, 0.073, L + 0.008, 0.004), 0, CY, CZ, TAPE);
  k.pair(box(0.004, 0.075, 0.024), 0.091, 0.122, CZ, TAPE, 0, 0, 0.32);
  // its firing box, with the lamp's collar and two wires into the blocks
  k.add(slab(0.062, 0.03, 0.05, 0.005), 0, CY + 0.045, CZ + 0.006, PLASTIC);
  k.add(Assets.cylGeo(0.0185, 0.0205, 0.012, 10), 0, CY + 0.064, CZ + 0.012, METAL);
  for (const [s, hex] of [[-1, 0xc92a22], [1, 0xe8c33a]]) {
    k.rod([s * 0.028, CY + 0.046, CZ], [s * 0.05, CY + 0.056, CZ - 0.004], 0.0028, hex, 4);
    k.rod([s * 0.05, CY + 0.056, CZ - 0.004], [s * 0.056, CY + 0.026, CZ + 0.01], 0.0028, hex, 4);
  }
  // the antenna, leaning back from the rear corner, with a pennant that shows where the car is from far away
  k.add(Assets.cylGeo(0.006, 0.008, 0.02, 6), 0.05, 0.137, 0.206, DARK);
  k.rod([0.05, 0.14, 0.206], [0.066, 0.41, 0.232], 0.0022, DARK, 4);
  k.add(box(0.0016, 0.04, 0.066), 0.0655, 0.384, 0.262, SHELL, 0.12);
  k.add(Assets.sphGeo(0.0085, 7, 5), 0.066, 0.412, 0.2325, SHELL);
  return k.merge();
}

let shared = null;
function parts() {
  if (shared) return shared;
  const front = (side) => { const k = kit(); wheelParts(k, FRONT, side); return k.merge(); };
  const rear = kit();
  for (const s of [-1, 1]) wheelParts(rear, REAR, s, s * REAR.x);
  rear.rod([-REAR.x, 0, 0], [REAR.x, 0, 0], 0.007, METAL);
  const lamp = (color, emissive, k) => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: k, roughness: 0.3 });
  shared = {
    shell: shellGeo(), chassis: chassisGeo(), rear: rear.merge(), left: front(-1), right: front(1),
    lamp: Assets.getGeo('bombcar_lamp', () => new THREE.SphereGeometry(0.0175, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.35, 1)),
    on: lamp(0xff2a1c, 0xff2412, 2.6), off: lamp(0x5a1410, 0x240302, 1),
    hit: [Assets.boxGeo(0.4, 0.2, 0.62), Assets.boxGeo(0.24, 0.16, 0.32)], unseen: new THREE.MeshBasicMaterial()
  };
  return shared;
}

export function createBombCar() {
  const P = parts(), M = kitMats(), group = new THREE.Group();
  const mesh = (geo, mat, x = 0, y = 0, z = 0, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast; m.receiveShadow = cast; m.userData.noLight = true;
    group.add(m);
    return m;
  };
  mesh(P.shell, M.gloss); mesh(P.chassis, M.paint);
  const rear = mesh(P.rear, M.paint, 0, REAR.r, REAR.z);
  const fronts = [mesh(P.left, M.paint, -FRONT.x, FRONT.r, FRONT.z), mesh(P.right, M.paint, FRONT.x, FRONT.r, FRONT.z)];
  for (const w of fronts) w.rotation.order = 'YXZ';   // steered, then rolled
  const lamp = mesh(P.lamp, P.off, 0, 0.246, 0.074, false);

  const hitMeshes = P.hit.map((geo, i) => {
    const m = mesh(geo, P.unseen, 0, i ? 0.25 : 0.1, i ? 0.06 : 0, false);
    m.visible = false;   // (a raycast still finds it)
    return m;
  });

  let clock = 0, turn = 0;
  group.userData.hitMeshes = hitMeshes;
  group.userData.animate = (dt, speed = 0, steer = 0) => {
    const roll = (speed * dt) / REAR.r, full = Math.PI * 2;
    rear.rotation.x = (rear.rotation.x - roll) % full;
    turn += (-LOCK * Math.max(-1, Math.min(1, steer)) - turn) * Math.min(1, dt * 14);
    for (const w of fronts) { w.rotation.x = (w.rotation.x - (speed * dt) / FRONT.r) % full; w.rotation.y = turn; }
    clock = (clock + dt) % BLINK;
    lamp.material = clock < LIT ? P.on : P.off;
  };
  group.userData.animate(0);
  return group;
}
