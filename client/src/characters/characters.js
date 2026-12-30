/* ==========================================================================
 * Characters — the soldiers: bots, other players' avatars, the menu's operators
 * --------------------------------------------------------------------------
 *   body.js              the clothed body, head and boots, and the bind pose's joints
 *   gear.js              carrier, pouches, belt, helmet, goggles
 *   parts.js             shapes the gear is made of; merging into one skinned geometry
 *   soldier-shape.js     the shared body and lens put together from those, for the mesh workers (weapons/meshes.js)
 *   soldier-material.js  colour schemes, camouflage, cloth
 *   held-gun.js          the gun and the gloves on it
 *   motion.js            gait, IK, aiming, deaths
 *
 * Rig (THREE.Bones):
 *   root (position = feet, rotation.y = yaw)
 *     hips (y 0.95)  -> thighs, shins ("knee") and feet, each placed in the hips' frame by IK
 *       spine        -> head; arms (a frame at shoulder height) -> gun, and the arms' and hands' bones
 * Every soldier shares the same meshes (built once, in two levels of detail) and skeleton inverses; only
 * the bones are its own. About 7 draw calls a soldier. Invisible box hitboxes ride on the bones; each
 * carries userData.hitZone = 'head' | 'body' | 'limb'.
 *
 * Holding the gun depends on the weapon's info.hold:
 *   'rifle'   (default) the stock butt sits in the right shoulder pocket, cheek on the stock
 *   'bullpup' a rifle hold whose support elbow points out to the side: a fist on a vertical foregrip
 *             at arm's length (the AUG) twists the forearm under the rifle's elbow
 *   'pistol'  two-handed isosceles stance at arm's length in front of the face
 *   'knife'   one-handed low ready, blade forward; the free hand up as a guard
 * The gloves sit where the first-person hands do on that gun (info.hands) and the arms reach them by IK.
 *
 * API
 *   Characters.create(skinKey, weaponId, tone, look) -> THREE.Group   (look: the gun's weapon skin, if any)
 *        group.userData.rig        bones + animation state
 *        group.userData.hitMeshes  hitboxes for raycasting
 *   Characters.dispose(group)      remove it and free its skeleton (the meshes are shared)
 *   Characters.rearm(group, skinKey, weaponId, tone, look, pose) -> THREE.Group
 *        the same soldier with another gun, in the old one's place and mid-step; the old one is freed
 *   Characters.ready(weaponIds)    a promise: soldiers holding these guns can be created without a wait
 *   Characters.prewarm()           build every gun's gloves and distant model while the page idles
 *   Characters.prepare(weaponIds)  a promise: ready(), and these guns and gloves sent to the graphics card with their
 *                                  shaders compiled, for guns that first show in the middle of a match. Call it with
 *                                  the match's map and light in place, behind the loading screen
 *   Characters.animate(rig, dt, pose)
 *        pose: { speed, moveAng, crouch 0..1, prone, lean -1..1, pitch, flinch, kick, low 0..1 (gun lowered),
 *                swing 0..1 (through a knife's stab), dead, deathT, deathStyle 0 back | 1 forward | 2 side, side }
 * ========================================================================== */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { gloveMaterial } from '../weapons/glove-material.js';
import { orientHand } from '../weapons/hands.js';
import { meshFor, order, ready } from '../weapons/meshes.js';
import { Weapons } from '../weapons/index.js';
import { World } from '../world/index.js';
import { BONE, HIP_Y, JOINTS as J } from './body.js';
import { gloveKeys, gloveMesh, gunMarkers, gunMeshes, handSpecs } from './held-gun.js';
import { animate as move, orient, poseArm } from './motion.js';
import { lensMaterial, soldierMaterial } from './soldier-material.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const STOCK_POCKET = V(0.1, 0.52, -0.1);   // where the butt meets the shoulder / bore height, in the spine's frame
const ARMS_Y = 0.46;                        // the arms' frame, above the spine's

/** Per hold type: the right glove's grip point (rifles seat the butt instead), the gun's tilt, the head, the elbows' directions. */
const HOLDS = {
  rifle: { headTilt: -0.16, headRoll: -0.1, right: [0.7, -0.72, 0.25], left: [-0.5, -0.86, -0.1] },
  bullpup: { headTilt: -0.16, headRoll: -0.1, right: [0.7, -0.72, 0.25], left: [-0.95, -0.3, 0] },
  pistol: { headTilt: -0.07, headRoll: 0, grip: [0.035, 0.475, -0.5], right: [0.7, -0.7, 0.1], left: [-0.7, -0.7, 0.1] },
  knife: { headTilt: -0.04, headRoll: 0, grip: [0.17, 0.22, -0.33], tilt: 0.35, right: [0.6, -0.5, 0.6], left: [-0.7, -0.7, 0.3] }
};

/** Bounds for culling: the bind pose plus room for any pose (lying down after a death, the gun). */
const CULL_SPHERE = new THREE.Sphere(V(0, 0.9, 0), 2.0);

// ---- the shared meshes ---------------------------------------------------------------------------

/** The distance (metres, at a 74° view) where a soldier's near and far meshes swap. */
const FAR = { HIGH: 18, MEDIUM: 14, LOW: 9 };
const shared = [null, null];
function soldierMeshes(level) {
  if (shared[level]) return shared[level];
  const out = { body: meshFor(`body|${level}`), lens: meshFor(`lens|${level}`) };
  out.body.boundingSphere = out.lens.boundingSphere = CULL_SPHERE;
  return (shared[level] = out);
}

/** The bones' inverses in the bind pose (the gun and the hands are modelled at their own origin). */
let inverses = null;
function boneInverses() {
  if (inverses) return inverses;
  const b = Object.keys(BONE).map(() => new THREE.Object3D()), hinge = V(), X = V(1, 0, 0);
  b[BONE.hips].position.copy(J.hips); b[BONE.spine].position.copy(J.spine); b[BONE.head].position.copy(J.head);
  for (const L of ['R', 'L']) {
    const s = J['shoulder' + L], e = J['elbow' + L], w = J['wrist' + L];
    hinge.crossVectors(V().subVectors(w, e), V().subVectors(e, s)).normalize();   // (as solve() gives it)
    orient(b[BONE['upper' + L]], s, e, hinge); orient(b[BONE['fore' + L]], e, w, hinge);
    orient(b[BONE['twist' + L]], e, w, X); b[BONE['twist' + L]].position.copy(w);
    orient(b[BONE['thigh' + L]], J['hip' + L], J['knee' + L], X); orient(b[BONE['shin' + L]], J['knee' + L], J['ankle' + L], X);
    b[BONE['foot' + L]].position.copy(J['ankle' + L]);
  }
  inverses = b.map((o) => { o.updateMatrix(); return o.matrix.clone().invert(); });
  return inverses;
}

/** Rear end of a gun model along +Z (the butt), used to seat the stock in the shoulder. */
const buttCache = new Map();
function buttZ(weaponId) {
  if (!buttCache.has(weaponId)) buttCache.set(weaponId, new THREE.Box3().setFromObject(Weapons.build(weaponId, false)).max.z);
  return buttCache.get(weaponId);
}

// ---- building a soldier --------------------------------------------------------------------------

const hitMaterial = new THREE.MeshBasicMaterial();

function create(skinKey, weaponId, tone = 0, look = null) {
  const root = new THREE.Group(), hitMeshes = [], bones = [];
  const bone = (name, parent, x = 0, y = 0, z = 0) => {
    const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z);
    parent.add(b); bones[BONE[name]] = b;
    return b;
  };
  const hitbox = (parent, w, h, d, x, y, z, zone) => {
    const m = new THREE.Mesh(Assets.boxGeo(w, h, d), hitMaterial);
    m.position.set(x, y, z); m.visible = false; m.userData.hitZone = zone;
    parent.add(m); hitMeshes.push(m);
    return m;
  };
  const hips = bone('hips', root, 0, HIP_Y, 0), spine = bone('spine', hips, 0, 0.1, 0), head = bone('head', spine, 0, 0.54, -0.02);
  const leg = (side, L) => ({
    side, hip: J['hip' + L].clone().sub(J.hips), thigh: bone('thigh' + L, hips), knee: bone('shin' + L, hips), foot: bone('foot' + L, hips)
  });
  const legL = leg(-1, 'L'), legR = leg(1, 'R');

  // The gun and the arms hang from a frame at shoulder height: they swing down (or over the head) in a death
  const info = Weapons.info(weaponId), hold = HOLDS[info.hold] || HOLDS.rifle, specs = handSpecs(info);
  const arms = new THREE.Group(); arms.position.y = ARMS_Y; spine.add(arms);
  const gun = bone('gun', arms);
  gunMarkers(weaponId).forEach((m) => gun.add(m));
  if (hold.tilt) gun.rotation.x = hold.tilt;
  if (hold.grip) gun.position.fromArray(hold.grip).sub(V().fromArray(info.grips.right).applyQuaternion(gun.quaternion));
  else gun.position.set(STOCK_POCKET.x, STOCK_POCKET.y, STOCK_POCKET.z - buttZ(weaponId));
  gun.position.y -= ARMS_Y;
  const toArms = V(0, J.spine.y + ARMS_Y, 0);
  const arm = (side, L, key) => {
    const s = specs[key], hand = bone('hand' + L, arms);
    orientHand(hand, s.palm, s.fingers);
    const rest = V().fromArray(s.pos);
    if (s.free) rest.y -= ARMS_Y;
    return {
      left: side < 0, free: !!s.free, hand, rest, restQ: hand.quaternion.clone(), shoulder: J['shoulder' + L].clone().sub(toArms), pole: V().fromArray(hold[key]).normalize(),
      upper: bone('upper' + L, arms), fore: bone('fore' + L, arms), twist: bone('twist' + L, arms)
    };
  };
  const armList = [arm(1, 'R', 'right'), arm(-1, 'L', 'left')];

  // Hitboxes: the same boxes as ever, so a change of looks never changes what a shot hits
  hitbox(hips, 0.36, 0.26, 0.27, 0, 0, 0, 'body');
  [legL, legR].forEach((l) => {
    hitbox(l.thigh, 0.17, 0.44, 0.18, 0, -0.21, 0, 'limb');
    hitbox(l.knee, 0.14, 0.46, 0.2, 0, -0.22, -0.02, 'limb');
  });
  hitbox(spine, 0.42, 0.54, 0.3, 0, 0.26, 0, 'body');
  hitbox(head, 0.25, 0.29, 0.27, 0, 0.13, -0.005, 'head');

  const rig = {
    root, hips, spine, head, arms, L: legL, R: legR, gun, gunRest: gun.position.clone(), gunTilt: hold.tilt || 0, armList, headTilt: hold.headTilt, headRoll: hold.headRoll,
    phase: Math.random() * 6, time: Math.random() * 9, hipYaw: 0, move: 0, speed: 0, moveAng: 0, fresh: true, levels: [[], []], level: 0
  };
  move(rig, 0, {});
  rig.fresh = true;
  armList.forEach((a) => {
    const elbow = poseArm(a);
    hitbox(spine, 0.13, 0.13, 0.13, (a.shoulder.x + elbow.x) / 2, (a.shoulder.y + elbow.y) / 2 + ARMS_Y, (a.shoulder.z + elbow.z) / 2, 'limb');
  });

  // Fit the optional fist after placing the standard arm hitboxes. The back of this glove faces
  // the opposite way to the bind wrist. Turn the sleeve's bind axis too, or the two ends of the
  // forearm blend through a half-turn and pinch the sleeve flat. Bind the cuff in the same frame.
  const binds = boneInverses().map((m) => m.clone());
  if (look?.grip === 'foregrip' && info.foregrip) {
    const support = armList[1];
    specs.left = info.foregrip;
    support.rest.fromArray(specs.left.pos);
    orientHand(support.hand, specs.left.palm, specs.left.fingers);
    support.restQ.copy(support.hand.quaternion);
    support.hand.position.copy(support.rest).applyMatrix4(gun.matrix);
    support.hand.quaternion.premultiply(gun.quaternion);
    poseArm(support);
    binds[BONE.twistL].premultiply(new THREE.Matrix4().makeRotationY(Math.PI));
  }
  const skeleton = new THREE.Skeleton(bones, binds), bind = new THREE.Matrix4();
  const mesh = (geo, mat, level = -1) => {
    const m = new THREE.SkinnedMesh(geo, mat);
    geo.boundingSphere = CULL_SPHERE;
    m.castShadow = !mat.transparent;
    root.add(m); m.bind(skeleton, bind);
    if (level >= 0) { rig.levels[level].push(m); m.visible = level === 0; }
  };
  [0, 1].forEach((level) => {
    const s = soldierMeshes(level);
    mesh(s.body, soldierMaterial(skinKey, tone), level);
    mesh(s.lens, lensMaterial(skinKey), level);
    mesh(gloveMesh(weaponId, level === 1, binds, specs), gloveMaterial(true), level);
  });
  gunMeshes(weaponId, look).forEach(({ geo, mat }) => mesh(geo, mat));

  root.userData.rig = rig;
  root.userData.hitMeshes = hitMeshes;
  root.userData.skeleton = skeleton;
  return root;
}

/** Swap to the distant meshes by how big the soldier is on screen: a scope brings the detailed ones back. */
function pickLevel(rig) {
  const cam = S.three.camera;
  if (!cam) return;
  const seen = rig.root.position.distanceTo(cam.position) * Math.tan(cam.fov * Math.PI / 360) / 0.754;
  const far = (FAR[Config.settings.quality] || FAR.HIGH) * (rig.level ? 0.92 : 1);
  const level = seen > far ? 1 : 0;
  if (level === rig.level) return;
  rig.level = level;
  rig.levels.forEach((list, i) => list.forEach((m) => { m.visible = i === level; }));
}

function animate(rig, dt, pose) {
  move(rig, dt, pose);
  pickLevel(rig);
}

/** Remove a character from its scene and free what only it uses: its skeleton (the meshes are shared). */
function dispose(group) {
  group.parent?.remove(group);
  group.userData.skeleton?.dispose();
}

/** The skeleton is made for a gun's hold, so another gun takes another soldier; all he wears and holds is shared. */
function rearm(old, skinKey, weaponId, tone, look, pose) {
  const group = create(skinKey, weaponId, tone, look), rig = group.userData.rig, was = old.userData.rig;
  group.position.copy(old.position); group.rotation.copy(old.rotation); group.visible = old.visible;
  // carry the gait over, so that the legs don't jump
  rig.phase = was.phase; rig.time = was.time; rig.hipYaw = was.hipYaw; rig.move = was.move;
  rig.speed = was.speed; rig.moveAng = was.moveAng; rig.fresh = was.fresh;
  rig.hips.rotation.copy(was.hips.rotation);
  old.parent?.add(group);
  dispose(old);
  animate(rig, 0, { ...pose, moveAng: was.moveAng });
  group.updateMatrixWorld(true);   // (a shot may be tested against the hitboxes before the next frame)
  return group;
}

const soldierKeys = (ids) => ['body|0', 'body|1', 'lens|0', 'lens|1', ...ids.flatMap((id) => [...gloveKeys(id, false), ...gloveKeys(id, true)])];
const whenReady = (ids) => ready(soldierKeys(ids));

/** Every gun's gloves (the workers mesh them) and distant model ahead of use, one piece per idle moment. */
async function prewarm() {
  const ids = Object.keys(Config.WEAPONS), idle = window.requestIdleCallback ? (fn) => window.requestIdleCallback(fn, { timeout: 400 }) : (fn) => setTimeout(fn, 30);
  order(soldierKeys(ids));
  for (const id of ids) {
    await ready(soldierKeys([id]));
    for (const job of [() => gloveMesh(id, false, boneInverses()), () => gloveMesh(id, true, boneInverses()), () => gunMeshes(id)]) await new Promise((next) => { idle(() => { job(); next(); }); });
  }
}

async function prepare(ids) {
  await whenReady(ids);
  const stand = new THREE.Group(), turn = () => new Promise((next) => { setTimeout(next, 0); });
  for (const [i, id] of ids.entries()) {
    const soldier = create('B', id);
    // (the body and the lens, first in each level, are the same for every gun: once is enough)
    soldier.userData.rig.levels.forEach((list) => list.forEach((m, k) => { m.visible = i === 0 || k > 1; }));
    stand.add(soldier);
    await turn();
  }
  while (!World.warm(stand, performance.now() + 12)) await turn();
  [...stand.children].forEach(dispose);
}

export const Characters = { create, animate, dispose, rearm, ready: whenReady, prewarm, prepare };
