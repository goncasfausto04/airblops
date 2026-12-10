/**
 * The traffic left on the bridge (original generic designs): cars, an army
 * truck, a burnt-out tank, the oversize trailer carrying an aircraft wing,
 * and a bridge maintenance truck with its access ramp down. Each piece has
 * colliders matching its solid parts.
 *
 * Cars are built as a three.js group (so they can lie on their side or
 * roof) and batched with B.group(); the others are built with B.frame().
 *
 * API: car(B, M, x, z, ry, tint, o), armyTruck(B, M, x, z, ry), tank(B, M, x, z, ry, turret),
 *      wingTrailer(B, M, x, z), rampTruck(B, M, x, z, ry), ammoBoxes(B, M, x, z, ry)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

const OLIVE = 0x56603f, SOOT = 0x2e2b28;

/**
 * Hatchback or saloon along local Z (front toward -Z). o: len, wid, burnt, roll (0 upright, PI/2 on
 * its side), saloon. The collider covers the body in its pose.
 */
export function car(B, M, x, z, ry, tint, o = {}) {
  const len = o.len || 4.1, wid = o.wid || 1.75, roll = o.roll || 0, burnt = !!o.burnt;
  const paint = burnt ? new THREE.Color(tint).lerp(new THREE.Color(SOOT), 0.7) : tint;
  const root = new THREE.Group(), pose = new THREE.Group();
  root.position.set(x, 0, z); root.rotation.y = ry;
  pose.rotation.z = roll;
  pose.position.y = roll ? wid / 2 : 0;
  root.add(pose);
  const body = new THREE.Group(); pose.add(body);
  if (roll) body.position.y = -0.75;   // turn about the body's middle
  const add = (geo, mat, px, py, pz, ud = {}, rx = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.rotation.x = rx; m.userData = ud; body.add(m); };
  const glass = M.dark, cw = wid - 0.14;
  // Underside (seen when the car lies on its side), lower body, cabin with inset windows, bumpers, lights
  add(Assets.boxGeo(wid - 0.3, 0.12, len - 0.5), M.rubber, 0, 0.3, 0, {});
  [-1, 1].forEach((s) => add(Assets.boxGeo(wid - 0.2, 0.08, 0.08), M.steel, 0, 0.31, s * (len / 2 - 0.72), { tint: 0x3a3a3a }));
  add(Assets.chamferBox(wid, 0.62, len, 0.12), M.paint, 0, 0.62, 0, { tint: paint });
  const cabin = o.saloon ? len * 0.48 : len * 0.58, cz = o.saloon ? 0.05 : 0.25;
  add(Assets.chamferBox(cw, 0.52, cabin, 0.1), M.paint, 0, 1.18, cz, { tint: paint });
  [-1, 1].forEach((s) => add(Assets.boxGeo(0.02, 0.3, cabin - 0.45), glass, s * (cw / 2 + 0.005), 1.2, cz, {}));
  add(Assets.boxGeo(cw - 0.16, 0.34, 0.04), glass, 0, 1.18, cz - cabin / 2 - 0.005, {});
  add(Assets.boxGeo(cw - 0.16, 0.3, 0.04), glass, 0, 1.2, cz + cabin / 2 + 0.005, {});
  add(Assets.boxGeo(wid + 0.04, 0.16, 0.12), M.rubber, 0, 0.42, -len / 2, {});
  add(Assets.boxGeo(wid + 0.04, 0.16, 0.12), M.rubber, 0, 0.42, len / 2, {});
  [-1, 1].forEach((s) => add(Assets.boxGeo(0.28, 0.1, 0.04), M.deadLamp, s * (wid / 2 - 0.25), 0.75, -len / 2 - 0.01, { cast: false }));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
    const w = new THREE.Mesh(Assets.cylGeo(0.31, 0.31, 0.2, 12), M.rubber);
    w.position.set(sx * (wid / 2 - 0.08), burnt ? 0.24 : 0.31, sz * (len / 2 - 0.72)); w.rotation.z = Math.PI / 2;
    body.add(w);
  });
  B.group(root);
  // Colliders in the pose: the body full length, the cabin only over its own length (one box to the
  // roof made an invisible wall over the bonnet and the boot). On its side the car's up is local
  // -sign(roll) X: the body slab lies against the wheels' side, the cabin beyond it
  const f = B.frame(x, z, ry), metal = { surface: 'metal' };
  if (roll) {
    const sg = Math.sign(roll);
    f.col(sg * 0.23, wid / 2, 0, 0.85, wid, len, metal);
    f.col(-sg * 0.43, wid / 2, cz, 0.52, cw, cabin, { ...metal, map: false });
  } else {
    f.col(0, 0.47, 0, wid, 0.94, len, metal);
    f.col(0, 1.18, cz, cw, 0.52, cabin, { ...metal, map: false });
  }
  if (burnt) B.props.scorch(x, z, len * 0.9, ry);
}

/** Army truck along local Z: cab at -Z, canvas-covered cargo bed (6.2 x 2.3 m, 3 m high). */
export function armyTruck(B, M, x, z, ry) {
  const f = B.frame(x, z, ry), len = 6.2, wid = 2.3, olive = { tint: OLIVE, surface: 'metal' };
  f.box(0, 0.75, 0, wid, 0.5, len, M.paint, { ...olive, bevel: 0.05 });
  f.box(0, 1.65, -len / 2 + 0.95, wid - 0.05, 1.3, 1.8, M.paint, { ...olive, bevel: 0.08 });
  f.vis(Assets.boxGeo(wid - 0.25, 0.5, 0.05), M.dark, 0, 1.95, -len / 2 + 0.04, { cast: false });
  f.vis(Assets.boxGeo(wid - 0.2, 0.18, 0.1), M.rubber, 0, 0.55, -len / 2 - 0.02, {});
  // Cargo bed: low sides and a canvas tilt over hoops
  f.box(0, 1.35, 1.0, wid, 0.7, 4.2, M.paint, { ...olive, noCol: true });
  // The tilt: a half cylinder along the bed, arching up from the top of the sides (1.7 m) to 2.85 m
  f.vis(Assets.getGeo('truckTilt', () => new THREE.CylinderGeometry(1.15, 1.15, 4.2, 14, 1, false, -Math.PI / 2, Math.PI)), M.fabric, 0, 1.7, 1.0, { rx: -Math.PI / 2, tint: 0x6a6a4a });
  [-0.9, 1.0, 2.9].forEach((lz) => f.vis(Assets.getGeo('truckHoop', () => new THREE.TorusGeometry(1.16, 0.03, 4, 14, Math.PI)), M.steel, 0, 1.7, lz, { tint: 0x3f4336 }));
  f.col(0, 1.35, 1.0, wid, 0.7, 4.2, { surface: 'metal' });
  f.col(0, 2.27, 1.0, wid * 0.86, 1.15, 4.2, { surface: 'fabric' });
  [[-1, -1.9], [1, -1.9], [-1, 1.0], [1, 1.0], [-1, 2.2], [1, 2.2]].forEach(([s, lz]) => {
    f.vis(Assets.cylGeo(0.48, 0.48, 0.34, 14), M.rubber, s * (wid / 2 - 0.12), 0.48, lz, { rz: Math.PI / 2 });
    f.vis(Assets.cylGeo(0.22, 0.22, 0.04, 10), M.paint, s * (wid / 2 + 0.06), 0.48, lz, { rz: Math.PI / 2, tint: 0x4a5034 });
  });
  // Cab side windows and a white star on each door
  [-1, 1].forEach((s) => {
    f.vis(Assets.boxGeo(0.04, 0.42, 0.8), M.dark, s * (wid / 2 - 0.01), 1.95, -len / 2 + 1.05, { cast: false });
    f.vis(Assets.boxGeo(0.01, 0.42, 0.42), starMaterial(), s * (wid / 2 + 0.005), 1.35, -len / 2 + 1.05, { keepUV: true, cast: false });
  });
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

/** Burnt-out tank along local Z: hull and tracks, the turret turned by `turret` (radians), its gun drooping. */
export function tank(B, M, x, z, ry, turret = 0) {
  const f = B.frame(x, z, ry), burnt = { tint: 0x4a4a3c, surface: 'metal' };
  f.box(0, 1.15, 0, 2.5, 1.2, 6.4, M.paint, { ...burnt, bevel: 0.12 });
  f.vis(Assets.boxGeo(2.3, 0.5, 1.2), M.paint, 0, 1.5, -3.25, { rx: -0.5, tint: 0x4a4a3c });
  f.col(0, 1.35, -3.48, 2.3, 0.8, 0.8, { surface: 'metal' });   // the plate's lower lip comes down to about 1 m
  [-1, 1].forEach((s) => {
    f.box(s * 1.42, 0.5, 0, 0.62, 1.0, 6.6, M.rubber, { surface: 'metal', bevel: 0.2 });
    for (let k = -2.6; k <= 2.6; k += 1.04) f.vis(Assets.cylGeo(0.36, 0.36, 0.5, 12), M.steel, s * 1.42, 0.48, k, { rz: Math.PI / 2, tint: 0x3a3a34 });
    f.vis(Assets.boxGeo(0.7, 0.08, 6.6), M.paint, s * 1.42, 1.04, 0, { tint: 0x3d3d32 });
  });
  // Turret (its own frame, turned), the gun drooping onto the hull
  const t = B.frame(...f.pt(0, 0.4), ry + turret);
  t.box(0, 2.15, 0, 2.2, 0.8, 2.8, M.paint, { ...burnt, bevel: 0.15 });
  t.vis(Assets.cylGeo(0.52, 0.6, 0.35, 12), M.paint, 0.5, 2.7, 0.5, { tint: 0x3f3f33 });
  t.vis(Assets.cylGeo(0.09, 0.12, 4.6, 10), M.steel, 0, 2.0, -3.6, { rx: Math.PI / 2 - 0.12, tint: 0x3a3a34 });
  t.col(0, 1.95, -3.6, 0.3, 0.4, 4.4, { surface: 'metal', move: false, map: false });
  B.props.scorch(x, z, 7.5, ry + 0.6);
}

/**
 * Self-propelled modular trailer (no cab) carrying an aircraft wing upright on its leading edge in a
 * steel cradle, as wings travel by road: about 13 m long along X, centred on (x, z). Yellow
 * TRANSPORTE ESPECIAL boards at both ends.
 */
export function wingTrailer(B, M, x, z) {
  const deck = 1.15, half = 6.5;
  B.box(x, 0.8, z, half * 2, 0.7, 2.8, M.paint, { tint: 0xd8a31f, surface: 'metal', bevel: 0.06 });
  for (let k = -half + 0.8; k <= half - 0.8; k += 1.15) [-1, 1].forEach((s) => B.vis(Assets.cylGeo(0.3, 0.3, 0.3, 12), M.rubber, x + k, 0.3, z + s * 1.05, { rx: Math.PI / 2 }));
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
  const orange = 0xd9711f;
  const f = B.props.vehicle(x, z, ry, 4.0, 1.9, 0.7, orange, { wheel: 0.34 });
  [-1, 1].forEach((s) => f.vis(Assets.boxGeo(0.02, 0.18, 3.6), M.hazard, s * 0.96, 0.85, 0, { uv: 0.8, cast: false }));
  f.vis(Assets.boxGeo(0.6, 0.14, 0.2), M.paint, 0, 1.12, 1.85, { tint: 0xe2a21b });
  const pitch = 0.3, rampLen = 5.6, rampY = 1.75, rampZ = -1.2;
  f.vis(Assets.boxGeo(0.95, 0.1, rampLen), M.grating, 0, rampY, rampZ, { rx: pitch, tint: 0xa9adb1 });
  [-0.5, 0.5].forEach((lx) => f.vis(Assets.boxGeo(0.06, 0.25, rampLen), M.paint, lx, rampY + 0.1, rampZ, { rx: pitch, tint: 0xe2b52c }));
  [-0.35, 0.35].forEach((lx) => f.vis(Assets.boxGeo(0.12, 0.88, 0.12), M.steel, lx, 1.48, -1.9, { tint: 0x4b5058 }));
  f.col(0, 1.48, -1.9, 0.82, 0.88, 0.14, { surface: 'metal' });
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
    f.vis(Assets.chamferBox(1.25, 0.32, 0.58, 0.03), M.paint, dx, y, dz, { tint: k % 2 ? 0x4d5838 : OLIVE, ry: (k - 1) * 0.06 });
    f.vis(Assets.boxGeo(0.5, 0.06, 0.6), M.paint, dx, y + 0.08, dz, { tint: 0xd9c26a, cast: false });
  });
  f.col(0, 0.5, 0, 1.3, 1.0, 0.62, { surface: 'wood' });
}
