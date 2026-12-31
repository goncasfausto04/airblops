/**
 * Zombie bodies: irradiated ground crew with glowing eyes. shape.js models one continuous body per kind, near and far;
 * motion.js poses them; material.js draws them. Every zombie of a kind at a level is an instance of one mesh, its bones
 * in a texture, so the whole horde costs at most eight draw calls. Hit tests are analytic: spheres along the head,
 * torso and legs.
 *
 * Each kind looks different (BUILDS, SKINS, EYES; shape.js's SIZES): walkers are the grey-green ground crew with green
 * eyes, in torn shirts or hi-vis vests, some with a hard hat, some missing a forearm; runners shorter and thin,
 * corpse-pale, amber-eyed, in rags over their ribs; sprinters shorter and thinner still, bloodless white, barefoot and
 * bare to the ribs, with red eyes; bloaters tall and swollen, shirtless and jaundiced, with a distended belly and
 * glowing bile sacs that pulse (they burst when they die).
 *
 * Animation state a zombie carries in z.anim (set by horde.js):
 *   phase, speed (m/s), tier 0 walker | 1 runner | 2 sprinter | 3 bloater, attack (-1 or 0..1),
 *   climb (bool), yOff (rising out of the ground), fall (seconds since it died, above 0 when dead), m (motion.js's own)
 *
 * API
 *   initModels(scene) -> the group they are in, modelsReady() (a promise: the bodies come from the mesh
 *   workers), modelsMade() -> whether they have
 *   newLook(rand, tier) -> look, draw(list), hideAll()
 *   raycastZombies(list, origin, dir, maxDist) -> { zombie, dist, point, zone } | null
 *   zombiesNear(list, point, radius) -> [{ zombie, dist }]
 */
import * as THREE from 'three';
import { S } from '../core/state.js';
import { meshFor, order, ready } from '../weapons/meshes.js';
import { movingHalos } from '../world/halos.js';
import { bodyMaterial, boneRows, shadowMaterial } from './material.js';
import { newStyle, pose as poseRig } from './motion.js';
import { BONES, EYES_AT, HIP, VARIANT, bindPose, buildRig } from './shape.js';

const MAX = 32, TIERS = 4;
/** The nearest few are drawn in full detail, when this close (metres). */
const NEAR = 9, NEAR_MAX = 7;
const SHIRTS = [0xe8661c, 0xd9cf26, 0x2b3a55, 0xa8a69f, 0x6b7078, 0x2d6b6a, 0x6b2a2a, 0xe8661c, 0x2b3a55];
const HI_VIS = [0xe8661c, 0xd9cf26];
const PANTS = [0x1f2633, 0x2e2f33, 0x5a5240, 0x18181a, 0x27303f];
/** By tier (walker, runner, sprinter, bloater): skin colours, eye colour, and build: height (h); torso width (w) and limb thickness of the hit spheres, as the bodies are modelled. */
const SKINS = [
  [0x9aa58a, 0x8f9a80, 0xa59f8a, 0x7f8c78, 0xa3a88f],   // grey-green
  [0xb9bbb0, 0xaeb2a9, 0xc1bab0, 0xa6aca6],              // corpse-pale
  [0xc8ccd0, 0xb6bec4, 0xc0c4c8],                        // bloodless blue-white
  [0xa3a55e, 0x969c55, 0xaaa266]                         // jaundiced
];
const EYES = [0xb8ff4d, 0xffb830, 0xff2414, 0xd8ff3a];
const HAIR = [0x17130f, 0x2a1d13, 0x4a3a28, 0x5b5854, 0x0e0d0d], HATS = [0xd8d4c8, 0xe0b020, 0x2f5f9a, 0xb8431c];
const BUILDS = [
  { h: 1, w: 1, d: 1, limb: 1 },
  { h: 0.9, w: 0.8, d: 0.82, limb: 0.76 },
  { h: 0.86, w: 0.72, d: 0.74, limb: 0.68 },
  { h: 1.16, w: 1.55, d: 1.7, limb: 1.4 }
];

/** The glow round an eye at night: small enough to stay within the shoulders, so it never shows round a corner before the body does. */
const EYE_GLOW = 0.17, EYE_FRONT = EYES_AT.map((e) => e.clone().add(new THREE.Vector3(0, 0, -0.02)));

let group = null, glows = null, rows = null, meshes = null, made = null;
const rigs = [], keyOf = (tier, level) => `zombie|${tier}|${level}`;
const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _m = new THREE.Matrix4(), _b = new THREE.Matrix4(), _base = new THREE.Matrix4(), _mid = new THREE.Vector3();
const _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _one = new THREE.Vector3();

/** Create the instanced meshes (empty) and add them to the scene; the bodies themselves follow from the workers. */
export function initModels(scene) {
  if (group) return group;
  for (let t = 0; t < TIERS; t++) {
    const rig = bindPose(buildRig(t));
    rig.inverse = rig.bones.map((b) => b.matrixWorld.clone().invert());
    rigs.push(rig);
  }
  group = new THREE.Group();
  group.visible = false;   // (until there is one to draw)
  scene.add(group);
  glows = movingHalos(group, MAX * EYES_AT.length);
  const keys = [0, 1, 2, 3].flatMap((t) => [keyOf(t, 0), keyOf(t, 1)]);
  order(keys);
  made = ready(keys).then(build);
  return group;
}
export const modelsReady = () => made, modelsMade = () => !!meshes;

function build() {
  rows = boneRows(MAX);
  const mat = bodyMaterial(rows), depth = shadowMaterial(rows);
  meshes = [];
  for (let tier = 0; tier < TIERS; tier++) for (const level of [0, 1]) {
    // (a geometry of its own round the shared vertices: the rows are per mesh)
    const from = meshFor(keyOf(tier, level)), geo = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(from.attributes)) geo.setAttribute(name, a);
    geo.setIndex(from.index);
    geo.setAttribute('aRow', new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.25);   // (standing or lying: an instance's middle is its hips)
    const mesh = new THREE.InstancedMesh(geo, mat, MAX);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.customDepthMaterial = depth;
    mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.warm = true;   // (world/warm.js: the tiers not about yet too)
    group.add(mesh);
    meshes.push(mesh);
  }
}

/** Colours, build and gait of one zombie of a tier. */
export function newLook(rand = Math.random, tier = 0) {
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const build = BUILDS[tier] || BUILDS[0], skin = new THREE.Color(pick(SKINS[tier] || SKINS[0]));
  // runners' and sprinters' clothes are filthy, dark; a bloater wears no shirt
  const top = tier === 3 ? 0 : pick(SHIRTS), shirt = new THREE.Color(top).multiplyScalar(tier ? 0.5 : 1);
  const look = {
    tier, build, shirt, pants: new THREE.Color(pick(PANTS)), skin, eye: new THREE.Color(EYES[tier] ?? EYES[0]), vest: tier === 0 && HI_VIS.includes(top) ? 1 : 0,
    scale: (0.93 + rand() * 0.14) * build.h, armL: rand() * 0.35, armR: rand() * 0.35, tilt: (rand() - 0.5) * 0.5, lurch: 0.5 + rand()
  };
  look.style = newStyle(rand, tier);
  look.seed = rand();
  look.hair = new THREE.Color(pick(HAIR)); look.hat = new THREE.Color(pick(HATS));
  // on its head: a hard hat (vests, mostly), short hair, long strands or nothing
  const r = rand(), wears = tier === 3 ? 0 : tier === 0 && r < (look.vest ? 0.55 : 0.08) ? VARIANT.hat : r < 0.72 ? VARIANT.short : r < 0.9 ? VARIANT.long : 0;
  look.parts = wears ? 1 << (wears - 1) : 0;
  const m = rand();
  look.missing = tier === 0 && m < 0.14 ? (m < 0.07 ? -1 : 1) : 0;   // no left (-1) or right (1) forearm
  return look;
}

/** Pose the rig for zombie z and record its hit spheres. _base becomes where its own space is in the world. */
function pose(z) {
  const L = z.look, B = L.build, r = rigs[L.tier] || rigs[0];
  poseRig(z, r);
  _q.setFromAxisAngle(_up, z.yaw);
  _base.compose(_v.set(z.pos.x, z.pos.y + (z.anim.yOff || 0), z.pos.z), _q, _one.setScalar(L.scale));
  // Hit spheres in world space: head, three along the torso, three down the legs
  const hb = z.hb || (z.hb = { head: new THREE.Vector3(), body: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], legs: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], s: 1, w: 1, limb: 1 });
  hb.s = L.scale; hb.w = B.w; hb.limb = B.limb;
  const at = (out, bone, y, zz = 0) => out.set(0, y, zz).applyMatrix4(bone.matrixWorld).applyMatrix4(_base);
  at(hb.head, r.head, 0.15, -0.005);
  at(hb.body[0], r.spine, -0.02); at(hb.body[1], r.chest, 0.01); at(hb.body[2], r.chest, 0.21);
  at(hb.legs[0], r.pelvis, -0.12);
  at(hb.legs[1], r.knL, 0).add(at(_mid, r.knR, 0)).multiplyScalar(0.5);
  at(hb.legs[2], r.knL, -0.34).add(at(_mid, r.knR, -0.34)).multiplyScalar(0.5);
  return r;
}

const byDistance = [];
/** Pose every zombie in `list` and refresh the instance buffers. */
export function draw(list) {
  if (!group) return;
  const n = Math.min(list.length, MAX), eye = S.three.camera.position;
  group.visible = n > 0;
  byDistance.length = 0;
  for (let i = 0; i < n; i++) { const d = eye.distanceToSquared(list[i].pos); list[i].near = false; if (d < NEAR * NEAR) byDistance.push([d, list[i]]); }
  byDistance.sort((a, b) => a[0] - b[0]).slice(0, NEAR_MAX).forEach(([, z]) => { z.near = true; });
  meshes?.forEach((m) => { m.count = 0; });
  glows.begin();
  for (let i = 0; i < n; i++) {
    const z = list[i], L = z.look, a = z.anim, r = pose(z);
    if (meshes) {
      const mesh = meshes[L.tier * 2 + (z.near ? 0 : 1)], k = mesh.count++, hips = r.pelvis.position;
      const x = hips.x, y = hips.y - HIP, zz = hips.z;
      mesh.setMatrixAt(k, _m.copy(_base).multiply(_b.makeTranslation(x, y, zz)));
      mesh.geometry.attributes.aRow.setX(k, i);
      for (let b = 0; b < BONES.length; b++) {
        _m.multiplyMatrices(r.bones[b].matrixWorld, r.inverse[b]);
        const e = _m.elements;
        if (L.missing && b === (L.missing < 0 ? 6 : 9)) lose(r.bones[b], e);
        else if (L.missing && b === (L.missing < 0 ? 7 : 10)) lose(r.bones[b - 1], e);
        e[12] -= x; e[13] -= y; e[14] -= zz;
        rows.matrix(i, b, _m);
      }
      const hurt = z.maxHp ? 1 - Math.max(0, z.hp) / z.maxHp : 0, m = a.m;
      rows.look(i, 'shirt', L.shirt, L.seed); rows.look(i, 'pants', L.pants, L.parts); rows.look(i, 'skin', L.skin, L.vest);
      rows.look(i, 'eye', L.eye, z.dead ? 1 - Math.min(1, a.fall * 1.6) : 1); rows.look(i, 'hair', L.hair, L.missing); rows.look(i, 'hat', L.hat, 0);
      _f.set(0.12 + hurt * 0.55, z.dead && m?.zone === 'head' ? 0.95 : 0.1 + hurt * 0.3, (0.5 + 0.4 * Math.sin(a.phase * 2.3 + L.seed * 6)) * (z.dead ? 0.4 : 1));   // the bile sacs pulse
      rows.look(i, 'state', [_f.x, _f.y, _f.z], 0);
    }
    if (!z.dead) {   // (only from in front: the back of the head hides them)
      _m.multiplyMatrices(_base, r.head.matrixWorld);
      _f.setFromMatrixColumn(_m, 2).normalize().negate();
      for (const e of EYE_FRONT) glows.add(_v.copy(e).applyMatrix4(_m), L.eye, EYE_GLOW * L.scale, _f);
    }
  }
  glows.end();
  if (!meshes) return;
  rows.done();
  for (const m of meshes) {
    m.visible = m.count > 0;   // no draw call (nor shadow pass) for a kind that isn't about
    if (m.visible) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aRow.needsUpdate = true; }
  }
}
/** A bone that isn't there: everything on it drawn in to the elbow. */
function lose(elbow, e) {
  e.fill(0); e[15] = 1;
  const w = elbow.matrixWorld.elements;
  e[12] = w[12]; e[13] = w[13]; e[14] = w[14];
}

export function hideAll() {
  if (!group) return;
  group.visible = false;
  meshes?.forEach((m) => { m.count = 0; m.visible = false; });
  glows.begin(); glows.end();
}

/** Distance along the ray (origin, unit dir) to a sphere, or -1. */
function raySphere(o, d, c, r) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : (cc < 0 ? 0 : -1);
}

/** Closest zombie hit by a ray within maxDist: head (r 0.15), torso (r 0.23 × its width), legs (r 0.14 × its limbs), all × its height. */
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
    z.hb.body.forEach((c) => test(c, 0.23 * z.hb.w, 'body'));
    z.hb.legs.forEach((c) => test(c, 0.14 * z.hb.limb, 'limb'));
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

