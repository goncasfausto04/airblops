/**
 * The traffic left on the bridge (original generic designs): cars, an army
 * truck, the oversize trailer carrying an aircraft wing, and a bridge
 * maintenance truck with its access ramp down. Each piece has colliders
 * matching its solid parts. (The tank is in tank.js.)
 *
 * Cars are built as a three.js group (so they can lie on their side or
 * roof) and batched with B.group(); the others are built with B.frame().
 *
 * API: car(B, M, x, z, ry, tint, o), armyTruck(B, M, x, z, ry),
 *      wingTrailer(B, M, x, z), rampTruck(B, M, x, z, ry), ammoBoxes(B, M, x, z, ry)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { bar, bodyGeo, cab, groupFrame, kitMats, lamp, louvres, plate, wheel } from '../../world/vehicle-kit.js';
import { carShell } from '../../world/car-shell.js';
import { axle, baseShade, solidShade, tyreContact } from '../ground-shadows.js';
import { ponteMats } from './materials.js';
import { scorch } from './wreckage.js';

const OLIVE = 0x56603f;

/**
 * Hatchback or saloon along local Z (front toward -Z). o: len, wid, burnt, roll (0 upright, PI/2 on
 * its side), saloon, lit (its headlights are on at night). The collider covers the body in its pose.
 */
export function car(B, M, x, z, ry, tint, o = {}) {
  const len = o.len || 4.1, wid = o.wid || 1.75, roll = o.roll || 0, burnt = !!o.burnt;
  const paint = burnt ? new THREE.Color(0xffffff).lerp(new THREE.Color(tint), 0.3) : tint;   // (burnt: the rust and ash of its own texture)
  const root = new THREE.Group(), pose = new THREE.Group();
  root.position.set(x, 0, z); root.rotation.y = ry;
  pose.rotation.z = roll;
  pose.position.y = roll ? wid / 2 : 0;
  root.add(pose);
  const body = new THREE.Group(); pose.add(body);
  if (roll) body.position.y = -0.75;   // turn about the body's middle
  const cw = wid - 0.14, cabin = o.saloon ? len * 0.48 : len * 0.58, cz = o.saloon ? 0.05 : 0.25;
  const f = B.frame(x, z, ry);
  carBody(groupFrame(body), M, { ground: roll ? null : f, len, wid, paint, burnt, c0: cz - cabin / 2, c1: cz + cabin / 2, saloon: !!o.saloon, lit: !!o.lit });
  B.group(root);
  if (o.lit) headlights(B, f, ry, len, wid);
  // Colliders in the pose: the body full length, the cabin only over its own length (one box to the
  // roof made an invisible wall over the bonnet and the boot). On its side the car's up is local
  // -sign(roll) X: the body slab lies against the wheels' side, the cabin beyond it
  const metal = { surface: 'metal' };
  if (roll) {
    const sg = Math.sign(roll);
    baseShade(f, 0, 0, 2, len + 1);
    f.col(sg * 0.23, wid / 2, 0, 0.85, wid, len, metal);
    f.col(-sg * 0.43, wid / 2, cz, 0.52, cw, cabin, { ...metal, map: false });
  } else {
    baseShade(f, 0, 0, wid + 0.9, len + 1.4);
    f.col(0, 0.47, 0, wid, 0.94, len, metal);
    f.col(0, 1.18, cz, cw, 0.52, cabin, { ...metal, map: false });
  }
  if (burnt) scorch(B, x, z, len * 0.9, ry);
}

/** The light and the glow of an upright car's two headlights. */
function headlights(B, f, ry, len, wid) {
  const to = new THREE.Vector3(-Math.sin(ry), 0, -Math.cos(ry));
  [-1, 1].forEach((s) => {
    const [x, z] = f.pt(s * (wid / 2 - 0.3), -len / 2 - 0.06);
    B.light(x, 0.66, z, 9, 0xfff0d2, 0.3, { to, night: true, halo: 1.15 });
  });
}

/**
 * The car itself: its skin (world/car-shell.js) with what stands off it: floor, axles, mirrors, handles, wipers,
 * plates. c0 and c1: where the cabin starts and ends. Burnt: soot, empty windows, bare rims.
 */
function carBody(f, M, { ground, len, wid, paint, burnt, c0, c1, saloon, lit }) {
  const h = len / 2, r = 0.31, R = 0.37, yb = 0.26, az = h - 0.72, key = `${len}_${wid}_${saloon ? 's' : 'h'}`, P = kitMats().paint, BLACK = 0x17191c;
  const skin = burnt ? ponteMats().burnt : kitMats().gloss, no = { cast: false };
  const { geos, side, doors } = carShell(key, { len, wid, c0, c1, saloon, az, R, r });
  const LOOK = {
    paint: [skin, { tint: paint }], trim: [P, { tint: burnt ? 0x1d1c1b : 0x24272b }], line: [P, { tint: burnt ? 0x141312 : 0x15171a, ...no }], under: [M.dark, {}],
    glass: [burnt ? M.dark : kitMats().glass, {}], grille: [M.dark, no], head: [burnt ? M.deadLamp : lit ? M.nightLamp : kitMats().lens, { tint: burnt ? undefined : 0xc9d1d8, ...no }],
    amber: [burnt ? M.deadLamp : kitMats().lens, { tint: burnt ? undefined : 0xe07a14, ...no }], red: [burnt ? M.deadLamp : kitMats().lens, { tint: burnt ? undefined : 0xa81410, ...no }]
  };
  Object.entries(geos).forEach(([name, geo]) => f.vis(geo, LOOK[name][0], 0, 0, 0, LOOK[name][1]));
  // Underneath (seen when the car lies on its side): the exhaust, the wheels on their axles
  const iron = { tint: 0x4a4542, ...no };
  f.vis(Assets.chamferBox(0.62, 0.16, 0.6, 0.04), M.steel, 0.05, 0.22, -az, { tint: 0x57524c, ...no });              // engine and gearbox
  f.vis(Assets.chamferBox(0.9, 0.12, 0.5, 0.04), M.dark, -0.1, 0.22, az - 0.66, no);                                  // fuel tank
  [-1, 1].forEach((s) => { f.vis(Assets.boxGeo(0.1, 0.05, len * 0.42), P, s * (wid / 2 - 0.3), 0.25, 0, { tint: 0x2c2d2f, ...no }); bar(f, [s * 0.3, 0.2, -az + 0.42], [s * (wid / 2 - 0.2), 0.26, -az], 0.055, M.steel, iron); });
  bar(f, [-wid / 2 + 0.2, 0.25, az], [wid / 2 - 0.2, 0.25, az], 0.08, M.steel, iron);
  bar(f, [0.3, 0.22, -0.6], [0.4, 0.22, h - 0.06], 0.06, M.steel, { tint: 0x4a4542 });
  f.vis(Assets.boxGeo(0.34, 0.1, 0.7), M.steel, 0.36, 0.23, h - 1.35, { tint: 0x4a4542 });
  const tyre = { x: wid / 2 - 0.012, r: burnt ? 0.25 : r, w: 0.2, arch: burnt ? R + 0.06 : R, yb, bare: burnt, spokes: 5 };
  for (const z of [-az, az]) axle(f, M, z, tyre, ground);
  if (burnt) return;
  [-1, 1].forEach((s) => {
    doors.slice(1).forEach((d) => f.vis(Assets.chamferBox(0.035, 0.028, 0.17, 0.01), P, s * (side(d, 0.86) + 0.006), 0.83, d - 0.16, { ...no, tint: BLACK }));
    const mx = s * (wid / 2 - 0.02), mz = c0 + 0.16;
    bar(f, [mx - s * 0.08, 0.97, mz], [mx + s * 0.06, 1.01, mz - 0.01], 0.035, M.dark, no);
    f.vis(Assets.chamferBox(0.17, 0.12, 0.1, 0.035), kitMats().gloss, mx + s * 0.11, 1.05, mz - 0.02, { ...no, tint: paint });
    f.vis(Assets.boxGeo(0.14, 0.09, 0.008), M.chrome, mx + s * 0.11, 1.05, mz + 0.032, no);
    // (each wiper lies along the foot of the windscreen, just off it)
    bar(f, [s * 0.36 - 0.3, 1.0, c0 - 0.06], [s * 0.36 + 0.22, 1.035, c0 - 0.02], 0.014, M.dark, no);
  });
  [0, 1, 2].forEach((i) => f.vis(Assets.boxGeo(+(wid * 0.42).toFixed(3), 0.012, 0.02), P, 0, 0.585 + i * 0.036, -h - 0.004, { ...no, tint: 0x8b9197 }));
  plate(f, M, 0.42, -h - 0.04, -1);
  plate(f, M, 0.67, h + 0.008, 1);
}

/** Army truck along local Z: cab at -Z, canvas-covered cargo bed (6.2 x 2.3 m, 3 m high). */
export function armyTruck(B, M, x, z, ry) {
  const f = B.frame(x, z, ry), len = 6.2, wid = 2.3, P = kitMats().paint, olive = { tint: OLIVE }, dark = { tint: 0x2b2e27 }, metal = { surface: 'metal' }, no = { cast: false };
  baseShade(f, 0, 0, wid + 1.2, len + 2);
  f.col(0, 0.75, 0, wid, 0.5, len, metal);
  f.col(0, 1.65, -len / 2 + 0.95, wid - 0.05, 1.3, 1.8, metal);
  f.col(0, 1.35, 1.0, wid, 0.7, 4.2, metal);
  f.col(0, 2.27, 1.0, wid * 0.86, 1.15, 4.2, { surface: 'fabric' });
  cab(f, M, { key: 'army', z0: -3.02, z1: -1.27, y0: 0.52, y1: 2.28, w: 2.22, tint: OLIVE, belt: 1.56, rake: 0.1, arches: [[-1.98, 0.58, 0.48]], sill: 1.12, lampY: 0.44, flat: true, trim: 0x2b2e27, beacon: false, mirror: 0.3 });
  axle(f, M, -1.98, { x: 1.14, r: 0.48, w: 0.34, arch: 0.58, yb: 0.52, rim: 0x4a5034 });
  [1.02, 2.14].forEach((lz) => axle(f, M, lz, { x: 1.14, r: 0.48, w: 0.34, rim: 0x4a5034 }));
  // The chassis: beams, the fuel tank and lockers between the axles, the spare wheel behind the cab
  [-0.45, 0.45].forEach((lx) => f.vis(Assets.boxGeo(0.14, 0.24, 4.5), P, lx, 0.82, 0.85, dark));
  f.vis(Assets.cylGeo(0.24, 0.24, 1.2, 14), P, 0.88, 0.74, -0.42, { rx: Math.PI / 2, ...olive });
  f.vis(Assets.chamferBox(0.46, 0.46, 1.3, 0.04), P, -0.9, 0.74, -0.42, olive);
  f.vis(Assets.boxGeo(0.9, 0.4, 1.2), M.dark, 0, 0.74, -0.42, no);
  f.vis(Assets.chamferBox(2.26, 0.2, 0.14, 0.03), P, 0, 0.72, 3.02, dark);
  [-1, 1].forEach((s) => {
    lamp(f, M, s * 0.92, 0.72, 3.095, 0.2, 0.09, 'red', { dir: 1 });
    f.vis(Assets.boxGeo(0.5, 0.42, 0.03), M.rubber, s * 0.86, 0.6, 2.76);   // mud flaps
    [-0.3, -0.06].forEach((dz) => f.vis(Assets.chamferBox(0.15, 0.4, 0.2, 0.03), P, s * 1.02, 1.21, -1.2 + dz + 0.12, { tint: 0x485034 }));   // jerrycans
  });
  wheel(f, M, 0.2, -1.14, 0.46, 0.22, { y: 1.5, rim: 0x4a5034 });
  // The cargo bed: boarded sides between steel posts, the tailgate with its chains
  f.vis(Assets.boxGeo(2.26, 0.1, 4.16), P, 0, 1.04, 1.02, dark);
  [-1, 1].forEach((s) => {
    [1.2, 1.4, 1.6].forEach((y) => f.vis(Assets.boxGeo(0.05, 0.185, 4.16), P, s * 1.11, y, 1.02, { tint: y === 1.4 ? 0x525b3c : OLIVE }));
    [-1.0, 0.0, 1.0, 2.0, 3.0].forEach((lz) => f.vis(Assets.boxGeo(0.05, 0.66, 0.08), P, s * 1.135, 1.38, lz + 0.02, dark));
    bar(f, [s * 0.95, 1.12, 3.16], [s * 1.1, 1.66, 3.12], 0.025, M.steel, no);
  });
  f.vis(Assets.boxGeo(2.2, 0.6, 0.05), P, 0, 1.38, 3.1, olive);
  [-0.55, 0.55].forEach((lx) => f.vis(Assets.boxGeo(0.07, 0.6, 0.03), P, lx, 1.38, 3.13, dark));
  f.vis(Assets.boxGeo(2.2, 0.6, 0.05), P, 0, 1.38, -1.04, olive);
  // The tilt: canvas squared over its hoops, laced to the sides, its back flap half rolled up
  const arch = (w, top) => [[-w, 1.62], [-w * 0.985, 2.3], [-w * 0.86, 2.62], [-w * 0.5, top - 0.05], [0, top], [w * 0.5, top - 0.05], [w * 0.86, 2.62], [w * 0.985, 2.3], [w, 1.62]];
  const tilt = (key, w, top, depth) => Assets.getGeo(key, () => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(arch(w, top).map(([a, b]) => new THREE.Vector2(a, b))), { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    return Assets.creaseNormals(g, 45);
  });
  f.vis(tilt('truckTilt', 1.08, 2.84, 4.1), M.fabric, 0, 0, 1.02, { tint: 0x6a6a4a });
  [-0.95, 0.04, 1.02, 2.0, 2.99].forEach((lz) => f.vis(tilt('truckHoop', 1.1, 2.865, 0.07), M.fabric, 0, 0, lz, { tint: 0x5a5b3f }));
  f.vis(Assets.boxGeo(1.7, 0.72, 0.02), M.dark, 0, 2.06, 3.078, no);
  f.vis(Assets.cylGeo(0.09, 0.09, 1.76, 8), M.fabric, 0, 2.46, 3.1, { rz: Math.PI / 2, tint: 0x6a6a4a });
  // A white star on each door
  [-1, 1].forEach((s) => f.vis(Assets.boxGeo(0.01, 0.4, 0.4), starMaterial(), s * (wid / 2 - 0.03), 1.33, -2.1, { keepUV: true, cast: false }));
}

let starMat = null;
/** A white five-pointed star in a ring (army vehicle marking), transparent around it. */
function starMaterial() {
  if (starMat) return starMat;
  const tex = Assets.canvasTex(128, (ctx, w) => {
    ctx.clearRect(0, 0, w, w);
    ctx.strokeStyle = 'rgba(232,228,214,0.92)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(w / 2, w / 2, w * 0.44, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(232,228,214,0.92)'; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? w * 0.16 : w * 0.4, a = -Math.PI / 2 + (i * Math.PI) / 5; ctx.lineTo(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r); }
    ctx.closePath(); ctx.fill();
  }, { clamp: true });
  starMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return starMat;
}

/**
 * Self-propelled modular trailer (no cab) carrying an aircraft wing upright on its leading edge in a
 * steel cradle, as wings travel by road: about 13 m long along X, centred on (x, z). Yellow
 * TRANSPORTE ESPECIAL boards at both ends.
 */
export function wingTrailer(B, M, x, z) {
  const deck = 1.15, half = 6.5;
  baseShade(B, x, z, half * 2 + 3, 4.2);
  B.box(x, 0.8, z, half * 2, 0.7, 2.8, M.paint, { tint: 0xd8a31f, surface: 'metal', bevel: 0.06 });
  for (let k = -half + 0.8; k <= half - 0.8; k += 1.15) [-1, 1].forEach((s) => {
    tyreContact(B, x + k, z + s * 1.05, 0.3, 0.3);
    B.vis(Assets.cylGeo(0.3, 0.3, 0.3, 12), M.rubber, x + k, 0.3, z + s * 1.05, { rx: Math.PI / 2 });
  });
  B.vis(Assets.boxGeo(half * 2 - 0.3, 0.12, 2.0), M.dark, x, 0.4, z, { cast: false });
  // Cradle: A-frames along the wing
  [-5, -1.5, 2, 5.2].forEach((dx) => {
    [-1, 1].forEach((s) => B.vis(Assets.boxGeo(0.14, 2.2, 0.14), M.steel, x + dx, deck + 1.0, z + s * 0.55, { rx: s * -0.22, tint: 0x30353b }));
    B.vis(Assets.boxGeo(0.2, 0.2, 1.6), M.steel, x + dx, deck + 0.1, z, { tint: 0x30353b });
  });
  // The wing: root chord 3.0 m at the -X end tapering to 1.3 m, standing on its leading edge
  const root = new THREE.Group();
  root.position.set(x - 6.1, deck + 0.18, z); root.rotation.y = Math.PI / 2;
  const w = new THREE.Mesh(B.aircraft.airfoilLoft({ le: 0, te: 3.0, z: 0, y: 0, h: 0.42 }, { le: 0.3, te: 1.6, z: 12.2, y: 0, h: 0.14 }, 12), wingMaterial());
  w.rotation.z = Math.PI / 2;
  root.add(w);
  B.group(root, { cast: true });
  // Stencil on both faces near the root, in the gap between the first two cradle frames (clear of their posts)
  const stencil = B.decalMat(B.decalTex((ctx, w, h) => {
    ctx.fillStyle = 'rgba(30,40,60,0.8)'; ctx.font = 'bold 44px "Arial Narrow", Arial, sans-serif'; ctx.textBaseline = 'middle';
    ctx.fillText('AIRBUS A320 · LH WING', 8, h * 0.35, w - 16); ctx.font = '30px "Arial Narrow", Arial, sans-serif'; ctx.fillText('MSN 54 · ST-NAZAIRE → LISBOA', 8, h * 0.75, w - 16);
  }, 512, 128));
  [-1, 1].forEach((s) => B.vis(Assets.boxGeo(3.2, 0.8, 0.005), stencil, x - 3.25, deck + 1.7, z + s * 0.225, { keepUV: true, cast: false }));
  // Colliders: the wing in two steps (tall root half, lower tip half)
  B.collider(x - 3.05, deck + 1.6, z, 6.1, 3.0, 0.5, 0, { surface: 'metal' });
  B.collider(x + 3.05, 2.45, z, 6.1, 1.9, 0.4, 0, { surface: 'metal' });   // 1.5 to 3.4 m: the leading edge rises toward the tip
  const board = new THREE.MeshStandardMaterial({ map: B.signTex([{ text: 'TRANSPORTE', y: 0.36, size: 0.36 }, { text: 'ESPECIAL', y: 0.74, size: 0.36 }], { w: 512, h: 256, bg: '#e8b923', fg: '#151515' }), roughness: 0.7 });
  [-1, 1].forEach((s) => {
    B.vis(Assets.boxGeo(0.04, 0.7, 1.4), board, x + s * (half + 0.03), 1.55, z, { keepUV: true, cast: false, ry: s > 0 ? 0 : Math.PI });
    B.collider(x + s * (half + 0.03), 1.55, z, 0.08, 0.7, 1.4, 0, { surface: 'metal' });
  });
}

/** White wing skin with panel lines, a red-and-white root band and a small stencil. */
function wingMaterial() {
  const tex = Assets.canvasTex(512, (ctx, w, h) => {
    ctx.fillStyle = '#e4e7eb'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(60,70,80,0.3)'; ctx.lineWidth = 2;
    for (let u = 0; u < w; u += w / 9) { ctx.beginPath(); ctx.moveTo(u, 0); ctx.lineTo(u, h); ctx.stroke(); }
    for (let v = 0; v < h; v += h / 5) { ctx.beginPath(); ctx.moveTo(0, v); ctx.lineTo(w, v); ctx.stroke(); }
    ctx.fillStyle = '#b8352a'; ctx.fillRect(0, 0, 24, h);
    for (let i = 0; i < 10; i++) {
      const x = Assets.hash(i, 1, 41) * w, y = Assets.hash(i, 2, 41) * h, r = 20 + Assets.hash(i, 3, 41) * 70;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(40,36,32,0.35)'); g.addColorStop(1, 'rgba(40,36,32,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, metalness: 0.2, side: THREE.DoubleSide });
}

/**
 * Bridge maintenance truck along local Z with its access ramp down: the ramp is solid, a stepped run
 * of colliders you can walk up (from the truck's back toward the high end beyond its front).
 */
export function rampTruck(B, M, x, z, ry) {
  const f = B.frame(x, z, ry), P = kitMats().paint, w = 1.86, r = 0.34, R = 0.42, yb = 0.28, no = { cast: false }, dark = { tint: 0x34393f };
  baseShade(f, 0, 0, w + 1, 5.6);
  f.col(0, 0.7, 0, 1.9, 0.7, 4.0, { surface: 'metal' });
  // A low body with its wheels in the arches: the driver sits on the left, the engine is on the right
  const arches = [[-1.28, R, r], [1.28, R, r]];
  f.vis(bodyGeo('ramp', w, [[-1.94, yb], [-1.97, 0.5], [-1.95, 0.86], [-1.7, 1.03], [1.9, 1.03], [1.97, 0.95], [1.97, 0.45], [1.93, yb]], yb, arches), P, 0, 0, 0, { tint: 0xc9651a });
  arches.forEach(([az]) => axle(f, M, az, { x: 0.94, r, w: 0.24, arch: R, yb }));
  [-1, 1].forEach((s) => {
    f.vis(Assets.boxGeo(0.02, 0.14, 1.5), M.hazard, s * 0.932, 0.62, 0, { uv: 0.6, ...no });
    louvres(f, M, s * 0.932, 0.86, 0, 0.8, 0.16, 3, { ry: Math.PI / 2 });
    lamp(f, M, s * 0.7, 0.74, -2.0, 0.2, 0.14, 'head'); lamp(f, M, s * 0.74, 0.74, 2.0, 0.18, 0.12, 'red', { dir: 1 });
    f.vis(Assets.chamferBox(0.5, 0.2, 0.14, 0.03), P, s * 0.62, 0.44, -1.97, dark); f.vis(Assets.chamferBox(0.5, 0.2, 0.14, 0.03), P, s * 0.62, 0.44, 1.97, dark);
  });
  f.vis(Assets.chamferBox(0.32, 0.1, 0.4, 0.03), M.rubber, -0.74, 1.1, 0.5);
  f.vis(Assets.chamferBox(0.32, 0.4, 0.08, 0.03), M.rubber, -0.74, 1.3, 0.72);
  bar(f, [-0.74, 1.02, -0.2], [-0.74, 1.34, 0.02], 0.04, M.dark, no);
  f.vis(Assets.getGeo('rampWheel', () => new THREE.TorusGeometry(0.14, 0.018, 5, 14)), M.rubber, -0.74, 1.36, 0.04, { rx: -0.9, ...no });
  f.vis(Assets.chamferBox(0.34, 0.14, 1.3, 0.03), P, 0.74, 1.1, 0.4, dark);
  const pitch = 0.3, rampLen = 5.6, rampY = 1.75, rampZ = -1.2;
  f.vis(Assets.boxGeo(0.95, 0.1, rampLen), M.grating, 0, rampY, rampZ, { rx: pitch, tint: 0xa9adb1 });
  [-0.5, 0.5].forEach((lx) => f.vis(Assets.boxGeo(0.06, 0.25, rampLen), P, lx, rampY + 0.1, rampZ, { rx: pitch, tint: 0xd9a520 }));
  [-0.35, 0.35].forEach((lx) => f.vis(Assets.boxGeo(0.12, 0.88, 0.12), P, lx, 1.48, -1.9, dark));
  f.col(0, 1.48, -1.9, 0.82, 0.88, 0.14, { surface: 'metal' });
  // Cleats across the ramp and the rollers at its ends
  for (let i = 0; i < 12; i++) {
    const t = -rampLen / 2 + 0.3 + i * 0.45;
    f.vis(Assets.boxGeo(0.9, 0.03, 0.05), M.rubber, 0, rampY - t * Math.sin(pitch) + 0.055, rampZ + t * Math.cos(pitch) + 0.016, { rx: pitch, ...no });
  }
  [-1, 1].forEach((e) => f.vis(Assets.cylGeo(0.09, 0.09, 1.0, 10), M.steel, 0, rampY - e * rampLen / 2 * Math.sin(pitch), rampZ + e * rampLen / 2 * Math.cos(pitch), { rz: Math.PI / 2, tint: 0x7c828a }));
  const segs = 5, seg = rampLen / segs;
  for (let i = 0; i < segs; i++) {
    const t = -rampLen / 2 + (i + 0.5) * seg;
    const y = rampY - t * Math.sin(pitch), lz = rampZ + t * Math.cos(pitch);
    f.col(0, y, lz, 0.9, 0.12 + seg * Math.sin(pitch), seg * Math.cos(pitch), { surface: 'metal' });
  }
}

/** A short stack of olive ammunition boxes (about 1.3 x 0.62 m, 1 m high). */
export function ammoBoxes(B, M, x, z, ry = 0) {
  const f = B.frame(x, z, ry);
  [[0, 0.17, 0], [0, 0.51, 0.02], [0.05, 0.85, -0.03]].forEach(([dx, y, dz], k) => {
    f.vis(Assets.boxGeo(1.25, 0.32, 0.58), ponteMats().ammo, dx, y, dz, { tint: k % 2 ? 0x66704f : 0x737b5a, ry: (k - 1) * 0.06, keepUV: true });
    f.vis(Assets.boxGeo(1.28, 0.025, 0.61), M.steel, dx, y + 0.1, dz, { tint: 0x4b4f45, ry: (k - 1) * 0.06, cast: false });
  });
  solidShade(f, 0, 0, 1.3, 0.62);
  f.col(0, 0.5, 0, 1.3, 1.0, 0.62, { surface: 'wood' });
}
