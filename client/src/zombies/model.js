/**
 * Zombie bodies: irradiated ground crew (hi-vis vests, coveralls, shirt
 * sleeves) with glowing green eyes. Every zombie is drawn with a handful of
 * InstancedMeshes (one per body part; both arms and both legs share one), posed
 * by a single reusable rig of Object3Ds, so the whole horde costs eight draw
 * calls. Hit tests are analytic: spheres along the head, torso and legs.
 *
 * Animation state a zombie carries in z.anim (set by horde.js):
 *   phase, speed (m/s), tier 0 walker | 1 runner | 2 sprinter, attack (-1 or 0..1),
 *   climb (bool), yOff (rising out of the ground), fall (0..PI/2 when dead), flinch
 *
 * API
 *   initModels(scene), newLook(rand) -> look, draw(list), hideAll()
 *   raycastZombies(list, origin, dir, maxDist) -> { zombie, dist, point, zone } | null
 *   zombiesNear(list, point, radius) -> [{ zombie, dist }]
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';

const MAX = 32;
const SHIRTS = [0xe8661c, 0xd9cf26, 0x2b3a55, 0xd8d6cf, 0x6b7078, 0x2d6b6a, 0x6b2a2a, 0xe8661c, 0x2b3a55];
const PANTS = [0x1f2633, 0x2e2f33, 0x5a5240, 0x18181a, 0x27303f];
const SKIN = [0x9aa58a, 0x8f9a80, 0xa59f8a, 0x7f8c78, 0xa3a88f];

let parts = null;
const rig = {};
const _c = new THREE.Color(), _v = new THREE.Vector3();

function node(parent, x, y, z) { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; }

function buildRig() {
  rig.root = new THREE.Object3D();
  rig.root.rotation.order = 'YXZ';
  rig.pelvis = node(rig.root, 0, 0.92, 0);
  rig.spine = node(rig.pelvis, 0, 0.06, 0);
  rig.head = node(rig.spine, 0, 0.58, 0.02);
  rig.shL = node(rig.spine, -0.255, 0.5, 0); rig.shR = node(rig.spine, 0.255, 0.5, 0);
  rig.elL = node(rig.shL, 0, -0.31, 0); rig.elR = node(rig.shR, 0, -0.31, 0);
  rig.hipL = node(rig.pelvis, -0.11, -0.04, 0); rig.hipR = node(rig.pelvis, 0.11, -0.04, 0);
  rig.knL = node(rig.hipL, 0, -0.44, 0); rig.knR = node(rig.hipR, 0, -0.44, 0);
}

const box = (w, h, d, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
const merge = (geos) => Assets.mergeGeometries(geos.map((geo) => ({ geo, matrix: new THREE.Matrix4(), uvScale: 0, color: null, ao: false })), false);

/** Head: the face texture on the front (-Z) only, plain skin from the left strip of the texture elsewhere. */
function headGeometry() {
  const g = box(0.21, 0.25, 0.23, 0, 0.13, 0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const front = i >= 20;   // BoxGeometry faces: +x, -x, +y, -y, +z, -z (4 vertices each)
    uv.setX(i, front ? 0.25 + uv.getX(i) * 0.75 : 0.02 + uv.getX(i) * 0.18);
  }
  return g;
}

function textures() {
  const grime = (ctx, w, h, base, n, dark) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = `rgba(${dark},${Math.random() * 0.18})`;
      const r = 2 + Math.random() * 9;
      ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, r, 0, Math.PI * 2); ctx.fill();
    }
  };
  const shirt = Assets.canvasTex(128, (ctx, w, h) => {
    grime(ctx, w, h, '#cfcfcf', 120, '30,22,14');
    ctx.fillStyle = '#ffffff';                      // reflective bands of a work vest
    ctx.fillRect(0, h * 0.42, w, 9); ctx.fillRect(0, h * 0.68, w, 9);
    for (let i = 0; i < 5; i++) {                   // old blood
      ctx.fillStyle = 'rgba(70,14,10,0.75)';
      const x = Math.random() * w, y = Math.random() * h;
      ctx.beginPath(); ctx.ellipse(x, y, 5 + Math.random() * 10, 3 + Math.random() * 7, Math.random() * 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(x - 1, y, 2, 6 + Math.random() * 14);
    }
    for (let i = 0; i < 6; i++) { ctx.fillStyle = 'rgba(10,8,6,0.8)'; ctx.fillRect(Math.random() * w, h - 6 - Math.random() * 10, 4 + Math.random() * 8, 14); }   // torn hem
  });
  const pants = Assets.canvasTex(64, (ctx, w, h) => grime(ctx, w, h, '#c2c2c2', 60, '20,16,12'));
  const skin = Assets.canvasTex(64, (ctx, w, h) => {
    grime(ctx, w, h, '#e6e6e6', 40, '60,40,40');
    for (let i = 0; i < 4; i++) { ctx.strokeStyle = 'rgba(70,40,70,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(Math.random() * w, 0); ctx.lineTo(Math.random() * w, h); ctx.stroke(); }
  });
  const face = Assets.canvasTex(128, (ctx, w, h) => {
    grime(ctx, w, h, '#e4e4e0', 50, '60,40,40');
    const fx = (u) => w * (0.25 + u * 0.75);       // face area: right three quarters of the texture
    ctx.fillStyle = 'rgba(25,18,16,0.95)';         // sunken eye sockets
    [0.3, 0.7].forEach((u) => { ctx.beginPath(); ctx.ellipse(fx(u), h * 0.36, w * 0.09, h * 0.08, 0, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = 'rgba(50,30,28,0.5)';
    ctx.fillRect(fx(0.47), h * 0.45, w * 0.05, h * 0.13);   // nose
    ctx.fillStyle = '#1a0d0b';                     // gaping mouth with teeth
    ctx.beginPath(); ctx.ellipse(fx(0.5), h * 0.74, w * 0.17, h * 0.1, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cfc6a8';
    for (let i = 0; i < 6; i++) ctx.fillRect(fx(0.33 + i * 0.065), h * 0.66, w * 0.035, h * 0.045);
    ctx.fillStyle = 'rgba(90,15,10,0.7)'; ctx.fillRect(fx(0.42), h * 0.82, w * 0.05, h * 0.15);
  }, { clamp: true });
  return { shirt, pants, skin, face };
}

/** Create the instanced meshes (empty) and add them to the scene. */
export function initModels(scene) {
  if (parts) return;
  buildRig();
  const tex = textures();
  const mat = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.9, ...o });
  const shirt = mat(tex.shirt), pants = mat(tex.pants), skin = mat(tex.skin, { roughness: 0.75 }), face = mat(tex.face, { roughness: 0.75 });
  const eyes = new THREE.MeshBasicMaterial({ color: 0xb8ff4d, toneMapped: false, fog: false });   // (no fog: at night, far off, the eyes are all you see)
  const defs = [
    { geo: box(0.34, 0.2, 0.21), mat: pants, nodes: ['pelvis'], color: 'pants' },
    { geo: box(0.42, 0.56, 0.25, 0, 0.28, 0), mat: shirt, nodes: ['spine'], color: 'shirt' },
    { geo: headGeometry(), mat: face, nodes: ['head'], color: 'skin' },
    { geo: merge([box(0.045, 0.026, 0.02, -0.05, 0.155, -0.117), box(0.045, 0.026, 0.02, 0.05, 0.155, -0.117)]), mat: eyes, nodes: ['head'], color: null, cast: false },
    { geo: box(0.115, 0.33, 0.115, 0, -0.15, 0), mat: shirt, nodes: ['shL', 'shR'], color: 'shirt' },
    { geo: merge([box(0.095, 0.27, 0.095, 0, -0.13, 0), box(0.085, 0.11, 0.06, 0, -0.31, -0.01)]), mat: skin, nodes: ['elL', 'elR'], color: 'skin' },
    { geo: box(0.15, 0.45, 0.165, 0, -0.22, 0), mat: pants, nodes: ['hipL', 'hipR'], color: 'pants' },
    { geo: merge([box(0.13, 0.44, 0.14, 0, -0.22, 0), box(0.125, 0.08, 0.26, 0, -0.45, -0.055)]), mat: pants, nodes: ['knL', 'knR'], color: 'pants' }
  ];
  parts = defs.map((d) => {
    const mesh = new THREE.InstancedMesh(d.geo, d.mat, MAX * d.nodes.length);
    // The colour buffer is sized by the instance count when first written: create it before count drops to 0
    if (d.color) mesh.setColorAt(0, _c.set(0xffffff));
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = d.cast !== false; mesh.receiveShadow = true;
    scene.add(mesh);
    return { ...d, mesh };
  });
}

/** Colours and build of one zombie. */
export function newLook(rand = Math.random) {
  const pick = (a) => a[Math.floor(rand() * a.length)];
  return {
    shirt: new THREE.Color(pick(SHIRTS)), pants: new THREE.Color(pick(PANTS)), skin: new THREE.Color(pick(SKIN)),
    scale: 0.93 + rand() * 0.14, armL: rand() * 0.35, armR: rand() * 0.35, tilt: (rand() - 0.5) * 0.5, lurch: 0.5 + rand()
  };
}

const smooth = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };

/** Pose the rig for zombie z and record its hit spheres. */
function pose(z) {
  const a = z.anim, L = z.look, ph = a.phase, sw = Math.sin(ph);
  const r = rig;
  r.root.position.set(z.pos.x, z.pos.y + (a.yOff || 0), z.pos.z);
  r.root.rotation.set(a.fall || 0, z.yaw, 0);
  r.root.scale.setScalar(L.scale);
  const moving = Math.min(1, a.speed / 1.2);
  const dead = a.fall > 0;
  // Body: a forward lean that grows with speed, a lurching sway, a jolt when hit
  const lean = (a.tier === 2 ? 0.5 : a.tier === 1 ? 0.32 : 0.18) * (0.4 + 0.6 * moving) + a.flinch * 0.45;
  r.spine.rotation.set(-lean, Math.sin(ph * 0.5) * 0.08 * L.lurch, Math.sin(ph * 0.5) * 0.07 * L.lurch);
  r.head.rotation.set(0.2 - lean * 0.6, Math.sin(ph * 0.37) * 0.2, L.tilt + a.flinch * 0.3);
  // Arms: reaching forward (walkers and runners) or pumping (sprinters); clawing during an attack
  let armL, armR, spread = 0.12;
  if (a.attack >= 0) {
    const t = a.attack, down = smooth(0.32, 0.5, t);
    armL = armR = 2.6 - down * 1.9 + (t > 0.5 ? (t - 0.5) * 0.8 : 0);
    spread = 0.25 - down * 0.2;
  } else if (a.climb) {
    armL = armR = 2.6 + Math.sin(ph * 2) * 0.25;
  } else if (a.tier === 2 && moving > 0.3) {
    armL = 0.35 + sw * 0.9; armR = 0.35 - sw * 0.9; spread = 0.18;
  } else {
    armL = 1.35 - L.armL + Math.sin(ph + 1) * 0.12; armR = 1.35 - L.armR + Math.sin(ph) * 0.12;
  }
  if (dead) { armL = armR = 2.4; spread = 0.6; }
  r.shL.rotation.set(armL, 0, -spread); r.shR.rotation.set(armR, 0, spread);
  r.elL.rotation.set(a.attack >= 0 ? 0.2 : 0.35, 0, 0); r.elR.rotation.set(a.attack >= 0 ? 0.2 : 0.3, 0, 0);
  // Legs: walk cycle (thigh forward = +x, knee bends back = -x); bent while climbing
  const amp = (a.tier === 2 ? 0.75 : a.tier === 1 ? 0.6 : 0.42) * moving;
  const stepL = a.climb ? 0.9 : sw * amp, stepR = a.climb ? -0.2 : -sw * amp;
  r.hipL.rotation.set(stepL, 0, -0.04); r.hipR.rotation.set(stepR, 0, 0.04);
  r.knL.rotation.set(a.climb ? -1.3 : -Math.max(0, Math.cos(ph)) * amp * 1.4 - 0.05, 0, 0);
  r.knR.rotation.set(a.climb ? -0.5 : -Math.max(0, -Math.cos(ph)) * amp * 1.4 - 0.05, 0, 0);
  if (dead) { r.hipL.rotation.x = 0.5; r.hipR.rotation.x = 0.2; r.knL.rotation.x = -0.6; r.knR.rotation.x = -0.2; }
  r.root.updateMatrixWorld(true);
  // Hit spheres in world space: head, three along the torso, three down the legs
  const hb = z.hb || (z.hb = { head: new THREE.Vector3(), body: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], legs: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], s: 1 });
  hb.s = L.scale;
  hb.head.set(0, 0.13, 0).applyMatrix4(r.head.matrixWorld);
  [0.06, 0.26, 0.46].forEach((y, i) => hb.body[i].set(0, y, 0).applyMatrix4(r.spine.matrixWorld));
  hb.legs[0].set(0, -0.12, 0).applyMatrix4(r.pelvis.matrixWorld);
  hb.legs[1].set(0, 0, 0).applyMatrix4(r.knL.matrixWorld).add(_v.set(0, 0, 0).applyMatrix4(r.knR.matrixWorld)).multiplyScalar(0.5);
  hb.legs[2].set(0, -0.36, 0).applyMatrix4(r.knL.matrixWorld).add(_v.set(0, -0.36, 0).applyMatrix4(r.knR.matrixWorld)).multiplyScalar(0.5);
}

/** Pose every zombie in `list` and refresh the instance buffers. */
export function draw(list) {
  if (!parts) return;
  const n = Math.min(list.length, MAX);
  for (let i = 0; i < n; i++) {
    const z = list[i];
    pose(z);
    for (const p of parts) {
      for (let k = 0; k < p.nodes.length; k++) {
        const idx = i * p.nodes.length + k;
        p.mesh.setMatrixAt(idx, rig[p.nodes[k]].matrixWorld);
        if (p.color) p.mesh.setColorAt(idx, z.look[p.color]);
      }
    }
  }
  for (const p of parts) {
    p.mesh.count = n * p.nodes.length;
    p.mesh.instanceMatrix.needsUpdate = true;
    if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
  }
}

export function hideAll() { if (parts) parts.forEach((p) => { p.mesh.count = 0; }); }

/** Distance along the ray (origin, unit dir) to a sphere, or -1. */
function raySphere(o, d, c, r) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : (cc < 0 ? 0 : -1);
}

/** Closest zombie hit by a ray within maxDist: head (r 0.15), torso (r 0.23), legs (r 0.14). */
export function raycastZombies(list, o, d, maxDist) {
  let best = null, bestT = maxDist;
  for (const z of list) {
    if (z.dead || !z.hb) continue;
    const s = z.hb.s;
    // quick reject: distance from the ray to the zombie's middle
    _v.copy(z.hb.body[1]).sub(o);
    const along = _v.dot(d);
    if (along < -1 || along > bestT + 1 || _v.lengthSq() - along * along > 1.6) continue;
    const test = (c, r, zone) => { const t = raySphere(o, d, c, r * s); if (t >= 0 && t < bestT) { bestT = t; best = { zombie: z, dist: t, zone }; } };
    test(z.hb.head, 0.15, 'head');
    z.hb.body.forEach((c) => test(c, 0.23, 'body'));
    z.hb.legs.forEach((c) => test(c, 0.14, 'limb'));
  }
  if (best) best.point = o.clone().addScaledVector(d, best.dist);
  return best;
}

/** Zombies whose middle is within `radius` of a point, nearest first. */
export function zombiesNear(list, p, radius) {
  const out = [];
  for (const z of list) {
    if (z.dead || !z.hb) continue;
    const dist = z.hb.body[1].distanceTo(p);
    if (dist <= radius) out.push({ zombie: z, dist });
  }
  return out.sort((a, b) => a.dist - b.dist);
}

