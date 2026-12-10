/* ==========================================================================
 * Characters — operator models and procedural animation
 * --------------------------------------------------------------------------
 * Rig hierarchy (THREE.Bones):
 *   root (position = feet, rotation.y = yaw)
 *     hips (y 0.95)  -> thighs L/R -> knees L/R
 *       spine        -> torso, vest, arms, held gun (its own bone), head
 * Every part is rigid on one bone, and the whole character (gun included) is
 * merged into one SkinnedMesh per material (each vertex wholly on its bone):
 * about 7 draw calls a character instead of 23, in the main and shadow passes.
 * Invisible box hitboxes ride on the bones; each carries
 * userData.hitZone = 'head' | 'body' | 'limb'.
 *
 * Holding the gun depends on the weapon's info.hold:
 *   'rifle'   (default) the stock butt sits in the right shoulder pocket, cheek
 *             on the stock; the support hand reaches the handguard
 *   'pistol'  two-handed isosceles stance at arm's length in front of the face
 *   'knife'   one-handed low ready, blade forward; the free hand up as a guard
 * Gloves are placed exactly on the weapon's grip points (Weapons.info().grips)
 * and the arms are solved with two-bone IK to wrist points just behind the
 * gloves. Because the gun is a child of the spine, the pose survives aiming
 * up/down (spine pitch) without re-solving.
 *
 * API
 *   Characters.create(skinKey, weaponId, tone) -> THREE.Group
 *        group.userData.rig        bones + animation state
 *        group.userData.hitMeshes  hitboxes for raycasting
 *   Characters.dispose(group)      remove it and free its own (baked) geometry and skeleton
 *   Characters.animate(rig, dt, pose)
 *        pose: { speed, moveAng, crouch 0..1, lean -1..1, pitch, flinch, kick,
 *                dead, deathT, deathStyle 0 back | 1 forward | 2 side, side }
 * ========================================================================== */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { U } from '../core/utils.js';
import { Weapons } from '../weapons/index.js';

const SKINS = {
  A: { uniform: 0x1f2c45, vest: 0x141b28, gear: 0x2c384b, helmet: 0x18233a, accent: 0x48a6ff, visor: 0x7dd3fc },
  B: { uniform: 0x5c4e38, vest: 0x3b3428, gear: 0x4d4334, helmet: 0x463e30, accent: 0xf26464, visor: 0xf59e0b },
  C: { uniform: 0x323c2c, vest: 0x232a20, gear: 0x3d4636, helmet: 0x2e3629, accent: 0xf97316, visor: 0xfbbf24 },
  D: { uniform: 0x3a3e46, vest: 0x1b1d22, gear: 0x2f3238, helmet: 0x222429, accent: 0xa855f7, visor: 0xc084fc },
  E: { uniform: 0x4a3828, vest: 0x261e18, gear: 0x584434, helmet: 0x30271f, accent: 0x22c55e, visor: 0x86efac }
};

// Body proportions (metres)
const HIP_Y = 0.95, THIGH = 0.43, UPPER_ARM = 0.31, FOREARM = 0.29;
/** Upper-body tilt at full lean (radians), the same as the player's own (player.js LEAN_ANGLE). */
const LEAN_ANGLE = 0.42;
const SHOULDER_R = new THREE.Vector3(0.19, 0.46, 0.0);
const SHOULDER_L = new THREE.Vector3(-0.15, 0.455, -0.12);  // left shoulder rolled forward (bladed shooting stance)
const STOCK_POCKET = new THREE.Vector3(0.1, 0.52, -0.05);    // where the butt meets the shoulder / bore height

/**
 * Per hold type: where the right glove (or, for rifles, the butt) goes in spine
 * space, the gun's tilt, the head tilt, a free left-hand target (knife), and
 * glove shapes / elbow directions for both arms.
 */
const HOLDS = {
  rifle: {
    headTilt: -0.16,                       // cheek on the stock
    right: { wristOffset: [0.012, -0.035, 0.06], pole: [0.6, -0.8, 0.3], glove: { size: [0.07, 0.095, 0.085], rot: [-0.26, 0, 0], offset: [0.004, 0, 0] } },
    left: { wristOffset: [-0.03, -0.03, 0.065], pole: [-0.7, -0.8, -0.1], glove: { size: [0.075, 0.07, 0.1], rot: [0, 0, 0.35], offset: [-0.012, -0.006, 0], fingers: [1, 0, 0] } }
  },
  pistol: {
    headTilt: -0.07,
    grip: [0.035, 0.475, -0.5],            // right glove, arms almost straight
    right: { wristOffset: [0.01, -0.03, 0.065], pole: [0.75, -0.65, 0.1], glove: { size: [0.07, 0.09, 0.085], rot: [-0.3, 0, 0], offset: [0.004, -0.004, 0.004] } },
    left: { wristOffset: [-0.035, -0.03, 0.06], pole: [-0.75, -0.65, 0.1], glove: { size: [0.07, 0.075, 0.09], rot: [-0.2, 0, 0.45], offset: [-0.016, -0.01, -0.006] } }
  },
  knife: {
    headTilt: -0.04,
    grip: [0.17, 0.22, -0.33],             // right glove: low, in front of the hip
    tilt: 0.35,                            // blade angled up
    free: [-0.07, 0.3, -0.27],             // left glove: guard in front of the chest
    right: { wristOffset: [0.01, -0.02, 0.07], pole: [0.6, -0.8, 0.35], glove: { size: [0.08, 0.085, 0.085], rot: [0.35, 0, 0], offset: [0, 0, 0] } },
    left: { wristOffset: [-0.01, -0.04, 0.06], pole: [-0.6, -0.8, 0.3], glove: { size: [0.08, 0.085, 0.08], rot: [0.2, 0, 0.2], offset: [0, 0, 0] } }
  }
};

const fabricBump = Assets.gun.sleeve.bumpMap;
const std = (o) => new THREE.MeshStandardMaterial(o);
const shared = {
  boot: std({ color: 0x2a2520, roughness: 0.8 }),
  sole: std({ color: 0x141414, roughness: 0.9 }),
  strap: std({ color: 0x1b1d20, roughness: 0.8 }),
  glove: std({ color: 0x5a5142, roughness: 0.88 }),       // the first-person gloves' colours
  glovePalm: std({ color: 0x3a322a, roughness: 0.62 }),
  pad: std({ color: 0x1f2125, roughness: 0.6 }),
  bala: std({ color: 0x1a1b1e, roughness: 0.95 }),
  tones: [0xd6a888, 0xa87452, 0x6b4630].map((c) => std({ color: c, roughness: 0.62 }))
};
[shared.boot, shared.sole, shared.strap, shared.glove, shared.glovePalm, shared.pad, shared.bala, ...shared.tones].forEach((m) => { m.envMapIntensity = 0.4; });

// The shared vertex-coloured materials body and gun parts are merged into (see create's skinning).
// (r128 draws a SkinnedMesh only with material.skinning set: these are only ever used skinned)
const bodyMats = {
  plain: std({ vertexColors: true, roughness: 0.82, skinning: true }),
  fabric: std({ vertexColors: true, roughness: 0.9, bumpMap: fabricBump, bumpScale: 0.004, skinning: true }),
  metal: std({ vertexColors: true, roughness: 0.48, metalness: 0.75, skinning: true })   // gun steel, at third-person size
};
bodyMats.plain.envMapIntensity = bodyMats.fabric.envMapIntensity = 0.4;
bodyMats.metal.envMapIntensity = 0.6;

/**
 * The material a part is merged into: glowing, transparent, textured, glossy and lightly metallic ones
 * (helmet, visor, accents, lenses) keep their own; metal goes into bodyMats.metal, the rest into the
 * plain or the fabric material, with its colour in the vertices.
 */
function bucketOf(m) {
  if (!m.isMeshStandardMaterial || m.transparent || m.map || m.emissive.getHex() !== 0) return { mat: m, own: true };
  if (m.metalness >= 0.3 && m.roughness >= 0.2) return { mat: bodyMats.metal, own: false };
  if (m.metalness >= 0.1 || m.roughness < 0.6 || m.roughnessMap) return { mat: m, own: true };
  return { mat: m.bumpMap ? bodyMats.fabric : bodyMats.plain, own: false };
}
/** A material's skinned twin (shared materials are used unskinned elsewhere: the viewmodel, the world). */
const skinnedCache = new Map();
function skinned(m) {
  if (m.skinning) return m;
  let c = skinnedCache.get(m);
  if (!c) { c = m.clone(); c.skinning = true; skinnedCache.set(m, c); }
  return c;
}
/** Bounds for culling: the bind pose plus room for any pose (lying down after a death, the gun). */
const CULL_SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.0);

const skinCache = {};
function skinMaterials(key) {
  if (skinCache[key]) return skinCache[key];
  const s = SKINS[key] || SKINS.B;
  const m = {
    uniform: std({ color: s.uniform, roughness: 0.92, bumpMap: fabricBump, bumpScale: 0.004 }),
    vest: std({ color: s.vest, roughness: 0.82, bumpMap: fabricBump, bumpScale: 0.004 }),
    gear: std({ color: s.gear, roughness: 0.85 }),
    helmet: std({ color: s.helmet, roughness: 0.55, metalness: 0.1 }),
    accent: std({ color: s.accent, emissive: s.accent, emissiveIntensity: 0.55, roughness: 0.5 }),
    visor: std({ color: s.visor, roughness: 0.08, metalness: 0.85 })
  };
  Object.values(m).forEach((mm) => { mm.envMapIntensity = mm === m.visor ? 1.2 : 0.4; });
  return (skinCache[key] = m);
}

const hitMaterial = new THREE.MeshBasicMaterial();
const CB = (w, h, d, b = 0.02) => Assets.chamferBox(w, h, d, b);

/** Two-bone IK: elbow & (reach-clamped) wrist for a shoulder->target chain bending toward `pole`. */
function solveArm(shoulder, target, pole) {
  const d = target.clone().sub(shoulder);
  let c = d.length();
  d.normalize();
  c = U.clamp(c, Math.abs(UPPER_ARM - FOREARM) + 0.001, UPPER_ARM + FOREARM - 0.002);
  const cosA = (UPPER_ARM * UPPER_ARM + c * c - FOREARM * FOREARM) / (2 * UPPER_ARM * c);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  return {
    elbow: shoulder.clone().addScaledVector(d, UPPER_ARM * cosA).addScaledVector(p, UPPER_ARM * sinA),
    wrist: shoulder.clone().addScaledVector(d, c)
  };
}

/** Rear end of a gun model along +Z (the butt), used to seat the stock in the shoulder. */
const buttCache = new Map();
function buttZ(weaponId, model) {
  if (!buttCache.has(weaponId)) buttCache.set(weaponId, new THREE.Box3().setFromObject(model).max.z);
  return buttCache.get(weaponId);
}

function create(skinKey, weaponId, tone = 0) {
  const M = skinMaterials(skinKey);
  const root = new THREE.Group();
  const hitMeshes = [];
  const part = (g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz);
    g.add(m); return m;
  };
  const hitbox = (bone, w, h, d, x, y, z, zone) => {
    const m = new THREE.Mesh(Assets.boxGeo(w, h, d), hitMaterial);
    m.position.set(x, y, z); m.visible = false; m.userData.hitZone = zone;
    bone.add(m); hitMeshes.push(m);
  };
  // Each bone's parts are built in a loose group in the bone's space, then (once the rig stands in its
  // rest pose) merged with every other bone's into one SkinnedMesh per material: see skin() below
  const pending = [];
  const bake = (bone, tmp) => pending.push({ bone, tmp });

  // ---- Hips & legs ----
  const hips = new THREE.Bone(); hips.position.y = HIP_Y; root.add(hips);
  let t = new THREE.Group();
  part(t, CB(0.34, 0.2, 0.24, 0.05), M.uniform);
  part(t, CB(0.37, 0.06, 0.27), shared.strap, 0, 0.08, 0);
  part(t, CB(0.08, 0.15, 0.12), M.gear, 0.2, -0.03, 0.02);
  part(t, CB(0.1, 0.1, 0.08), M.gear, -0.17, 0, 0.09);
  bake(hips, t);
  hitbox(hips, 0.36, 0.26, 0.27, 0, 0, 0, 'body');

  const leg = (side) => {
    const thigh = new THREE.Bone(); thigh.position.set(side * 0.1, -0.06, 0); hips.add(thigh);
    let g = new THREE.Group();
    part(g, Assets.sphGeo(0.086, 10, 8), M.uniform);
    part(g, Assets.cylGeo(0.086, 0.066, 0.42, 10), M.uniform, 0, -0.21, 0);
    part(g, CB(0.05, 0.1, 0.09, 0.015), M.gear, side * 0.085, -0.2, 0);
    bake(thigh, g);
    hitbox(thigh, 0.17, 0.44, 0.18, 0, -0.21, 0, 'limb');
    const knee = new THREE.Bone(); knee.position.y = -THIGH; thigh.add(knee);
    g = new THREE.Group();
    part(g, Assets.sphGeo(0.066, 10, 8), M.uniform);
    part(g, Assets.cylGeo(0.066, 0.054, 0.36, 10), M.uniform, 0, -0.18, 0);
    part(g, CB(0.11, 0.12, 0.06), shared.pad, 0, -0.02, -0.06);
    part(g, CB(0.12, 0.13, 0.27, 0.035), shared.boot, 0, -0.395, -0.045);
    part(g, CB(0.125, 0.035, 0.28, 0.01), shared.sole, 0, -0.455, -0.045);
    bake(knee, g);
    hitbox(knee, 0.14, 0.46, 0.2, 0, -0.22, -0.02, 'limb');
    return { thigh, knee };
  };
  const L = leg(-1), R = leg(1);

  // ---- Torso ----
  const spine = new THREE.Bone(); spine.position.y = 0.1; hips.add(spine);
  t = new THREE.Group();
  part(t, CB(0.36, 0.5, 0.22, 0.06), M.uniform, 0, 0.25, 0);
  part(t, CB(0.33, 0.34, 0.07, 0.025), M.vest, 0, 0.28, -0.12);
  part(t, CB(0.33, 0.36, 0.07, 0.025), M.vest, 0, 0.28, 0.12);
  part(t, CB(0.39, 0.16, 0.27, 0.03), M.vest, 0, 0.14, 0);
  [-0.085, 0, 0.085].forEach((x) => part(t, CB(0.075, 0.11, 0.05, 0.012), M.gear, x, 0.18, -0.175));
  part(t, CB(0.16, 0.08, 0.04, 0.01), M.gear, 0, 0.355, -0.165);
  [-1, 1].forEach((sx) => part(t, CB(0.07, 0.04, 0.3, 0.01), M.vest, sx * 0.12, 0.47, 0));
  part(t, Assets.cylGeo(0.075, 0.095, 0.07, 12), M.uniform, 0, 0.52, 0);
  part(t, CB(0.25, 0.32, 0.1, 0.03), M.gear, 0, 0.27, 0.2);
  part(t, CB(0.06, 0.12, 0.05, 0.01), M.gear, -0.12, 0.37, 0.215);
  part(t, Assets.cylGeo(0.005, 0.006, 0.3, 5), shared.strap, -0.12, 0.57, 0.215);
  part(t, CB(0.08, 0.06, 0.01, 0.003), M.accent, 0, 0.4, 0.255);
  part(t, Assets.sphGeo(0.072, 10, 8), M.uniform, SHOULDER_R.x, SHOULDER_R.y, SHOULDER_R.z);
  part(t, Assets.sphGeo(0.072, 10, 8), M.uniform, SHOULDER_L.x, SHOULDER_L.y, SHOULDER_L.z);

  // ---- Weapon: placed by hold type ----
  const info = Weapons.info(weaponId);
  const hold = HOLDS[info.hold] || HOLDS.rifle;
  const grips = info.grips;
  // The gun is a bone of its own (it kicks back when firing): its meshes are skinned with the body's,
  // its markers (the muzzle) ride on the bone
  const model = Weapons.build(weaponId, false);
  // The arms and the gun hang from a bone at shoulder height: they swing down (or over the head) in a death
  const armsBone = new THREE.Bone(); armsBone.position.y = SHOULDER_R.y; spine.add(armsBone);
  const gun = new THREE.Bone();
  [...model.children].forEach((o) => { if (!o.isMesh) gun.add(o); });
  const gunParts = new THREE.Group();
  model.children.filter((o) => o.isMesh).forEach((o) => gunParts.add(o.clone()));
  bake(gun, gunParts);
  const gunPos = hold.grip
    ? new THREE.Vector3().fromArray(hold.grip).sub(new THREE.Vector3().fromArray(grips.right))
    : new THREE.Vector3(STOCK_POCKET.x, STOCK_POCKET.y, STOCK_POCKET.z - buttZ(weaponId, model));
  gun.position.copy(gunPos);
  if (hold.tilt) {
    // tilt about the right grip so the hand stays where it is
    const pivot = gunPos.clone().add(new THREE.Vector3().fromArray(grips.right));
    gun.rotation.x = hold.tilt;
    gun.position.sub(pivot).applyAxisAngle(new THREE.Vector3(1, 0, 0), hold.tilt).add(pivot);
  }
  gun.updateMatrix();
  const gunMatrix = gun.matrix.clone();   // in spine space, for the hands
  const onGun = (p) => new THREE.Vector3().fromArray(p).applyMatrix4(gunMatrix);
  gun.position.y -= armsBone.position.y;
  armsBone.add(gun);
  const armParts = new THREE.Group();   // built in spine space
  armParts.position.y = -armsBone.position.y;

  // ---- Arms: gloves on the grips, IK to wrists just behind the gloves ----
  const upperGeo = new THREE.CylinderGeometry(0.05, 0.062, 1, 10);   // top = elbow end
  const foreGeo = new THREE.CylinderGeometry(0.042, 0.05, 1, 10);    // top = wrist end
  const bandGeo = new THREE.CylinderGeometry(0.064, 0.064, 1, 10);
  const arms = [
    { shoulder: SHOULDER_R, gripPos: onGun(grips.right), ...hold.right },
    { shoulder: SHOULDER_L, gripPos: hold.free ? new THREE.Vector3().fromArray(hold.free) : onGun(grips.left || grips.right), ...hold.left }
  ];
  arms.forEach((a) => {
    const gripPos = a.gripPos;
    const target = gripPos.clone().add(new THREE.Vector3().fromArray(a.wristOffset));
    const { elbow, wrist } = solveArm(a.shoulder, target, new THREE.Vector3().fromArray(a.pole));
    const upper = new THREE.Mesh(upperGeo, M.uniform); Assets.placeLimb(upper, a.shoulder, elbow); armParts.add(upper);
    const band = new THREE.Mesh(bandGeo, M.accent);
    Assets.placeLimb(band, a.shoulder.clone().lerp(elbow, 0.22), a.shoulder.clone().lerp(elbow, 0.36)); armParts.add(band);
    const fore = new THREE.Mesh(foreGeo, M.uniform); Assets.placeLimb(fore, elbow, wrist); armParts.add(fore);
    part(armParts, Assets.sphGeo(0.052, 8, 6), M.uniform, elbow.x, elbow.y, elbow.z);
    // wrist cuff bridging forearm and glove
    const cuff = new THREE.Mesh(Assets.cylGeo(0.045, 0.045, 1, 10), shared.glove);
    Assets.placeLimb(cuff, wrist, wrist.clone().lerp(gripPos, 0.55)); armParts.add(cuff);
    // glove: the back of the hand, and the curled fingers (darker leather) on the side g.fingers names
    const g = a.glove;
    const at = gripPos.clone().add(new THREE.Vector3().fromArray(g.offset));
    const rot = new THREE.Euler(g.rot[0], g.rot[1], g.rot[2]);
    const fd = g.fingers || [0, 0, -1];
    const fs = g.size.map((v, i) => (fd[i] ? v * 0.42 : v * 0.96));
    const hs = g.size.map((v, i) => (fd[i] ? v * 0.66 : v * 0.88));
    const off = (k) => new THREE.Vector3(fd[0], fd[1], fd[2]).multiply(new THREE.Vector3().fromArray(g.size)).multiplyScalar(k).applyEuler(rot).add(at);
    let q = off(-0.17);
    part(armParts, CB(hs[0], hs[1], hs[2], 0.02), shared.glove, q.x, q.y, q.z, g.rot[0], g.rot[1], g.rot[2]);
    q = off(0.29);
    part(armParts, CB(fs[0], fs[1], fs[2], 0.014), shared.glovePalm, q.x, q.y, q.z, g.rot[0], g.rot[1], g.rot[2]);
    hitbox(spine, 0.13, 0.13, 0.13, (a.shoulder.x + elbow.x) / 2, (a.shoulder.y + elbow.y) / 2, (a.shoulder.z + elbow.z) / 2, 'limb');
  });
  bake(spine, t);
  bake(armsBone, armParts);
  hitbox(spine, 0.42, 0.54, 0.3, 0, 0.26, 0, 'body');

  // ---- Head (tilted onto the stock) ----
  const head = new THREE.Bone(); head.position.set(0, 0.54, -0.02); spine.add(head);
  t = new THREE.Group();
  part(t, Assets.cylGeo(0.055, 0.06, 0.1, 10), shared.bala, 0, 0.02, 0);
  part(t, Assets.sphGeo(0.104, 14, 12), shared.tones[tone % 3], 0, 0.125, -0.005, 0, 0, 0, 0.92, 1.08, 1.0);
  part(t, Assets.sphGeo(0.108, 14, 10), shared.bala, 0, 0.082, 0, 0, 0, 0, 0.95, 0.72, 1.0);
  part(t, Assets.getGeo('helmetCap', () => new THREE.SphereGeometry(0.13, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52)), M.helmet, 0, 0.14, 0.005, -0.08, 0, 0, 1.0, 0.92, 1.08);
  part(t, Assets.cylGeo(0.131, 0.134, 0.02, 16, true), M.helmet, 0, 0.142, 0.005, -0.08, 0, 0, 1.0, 1.0, 1.08);
  part(t, CB(0.052, 0.05, 0.03, 0.008), shared.strap, 0, 0.215, -0.128);
  [-1, 1].forEach((sx) => {
    part(t, CB(0.012, 0.032, 0.12, 0.003), shared.strap, sx * 0.128, 0.165, 0.005);
    part(t, Assets.cylGeo(0.045, 0.045, 0.04, 12), M.gear, sx * 0.112, 0.11, 0.005, 0, 0, Math.PI / 2);
  });
  part(t, CB(0.2, 0.046, 0.05, 0.01), shared.strap, 0, 0.142, -0.085);
  part(t, CB(0.176, 0.04, 0.02, 0.008), M.visor, 0, 0.142, -0.108);
  part(t, CB(0.03, 0.02, 0.02, 0.005), M.accent, 0, 0.255, 0.09);
  bake(head, t);
  hitbox(head, 0.25, 0.29, 0.27, 0, 0.13, -0.005, 'head');

  skin(root, pending);
  root.userData.rig = { hips, spine, head, arms: armsBone, L, R, gun, gunZ: gun.position.z, headTilt: hold.headTilt, phase: Math.random() * 6, hipYaw: 0 };
  root.userData.hitMeshes = hitMeshes;
  return root;
}

/**
 * Merge every bone's parts into one SkinnedMesh per material, each vertex wholly on its bone. The rig
 * must be in its rest pose with the root at the origin (as create() leaves it): that pose is the bind pose.
 */
function skin(root, pending) {
  root.updateMatrixWorld(true);
  const bones = [...new Set(pending.map((p) => p.bone))];
  const buckets = new Map();
  pending.forEach(({ bone, tmp }) => {
    tmp.updateMatrixWorld(true);
    const b = bones.indexOf(bone);
    tmp.traverse((o) => {
      if (!o.isMesh || !o.visible) return;
      const { mat, own } = bucketOf(o.material), into = skinned(mat);
      if (!buckets.has(into)) buckets.set(into, []);
      buckets.get(into).push({ geo: o.geometry, matrix: bone.matrixWorld.clone().multiply(o.matrixWorld), color: own ? null : o.material.color, bone: b });
    });
  });
  const skeleton = new THREE.Skeleton(bones);   // (its inverses come from this rest pose)
  const bind = new THREE.Matrix4();
  buckets.forEach((items, mat) => {
    const geo = Assets.mergeGeometries(items, !!mat.vertexColors);
    geo.boundingSphere = CULL_SPHERE.clone();
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.castShadow = !mat.transparent; mesh.userData.ownGeo = true;
    root.add(mesh);
    mesh.bind(skeleton, bind);
  });
  root.userData.skeleton = skeleton;
}

function animate(rig, dt, pose) {
  if (pose.dead) { animateDeath(rig, pose); return; }
  const speed = pose.speed || 0, crouch = pose.crouch || 0, pitch = pose.pitch || 0, flinch = pose.flinch || 0;
  const moving = speed > 0.35;
  const run = Math.min(1, speed / 5.6);
  rig.phase += dt * (moving ? 3.0 + speed * 1.05 : 0);
  const amp = moving ? (0.32 + run * 0.42) * (1 - crouch * 0.45) : 0;

  // Hips turn toward the movement direction; the spine counter-rotates so the gun stays on target.
  const ma = pose.moveAng || 0;
  const backwards = moving && Math.abs(ma) > Math.PI * 0.6;
  let hipTarget = 0;
  if (moving) hipTarget = U.clamp(backwards ? (ma > 0 ? ma - Math.PI : ma + Math.PI) : ma, -0.95, 0.95);
  rig.hipYaw += (hipTarget - rig.hipYaw) * Math.min(1, dt * 9);
  rig.hips.rotation.set(0, rig.hipYaw, 0);

  // Legs: swing + knee bend; crouch folds them (thigh forward, shin back).
  const dir = backwards ? -1 : 1;
  const swing = Math.sin(rig.phase) * amp * dir;
  const kneeBend = (ph) => Math.max(0, Math.sin(ph)) * amp * 1.6;
  rig.L.thigh.rotation.set(swing + crouch * 1.0, 0, 0);
  rig.R.thigh.rotation.set(-swing + crouch * 1.0, 0, 0);
  rig.L.knee.rotation.x = -kneeBend(rig.phase + 1.3 * dir) - crouch * 1.78;
  rig.R.knee.rotation.x = -kneeBend(rig.phase + Math.PI + 1.3 * dir) - crouch * 1.78;
  rig.hips.position.y = HIP_Y - crouch * 0.31 + Math.abs(Math.cos(rig.phase)) * 0.04 * amp;

  // Upper body aims (pitch), flinches when hit and kicks when firing.
  // Lean (pose.lean -1 left .. 1 right): the upper body tips sideways about the waist, as the player's camera does
  rig.spine.rotation.set(pitch * 0.65 + crouch * 0.1 + run * 0.06 - flinch * 0.5, -rig.hipYaw, flinch * 0.18 - (pose.lean || 0) * LEAN_ANGLE);
  rig.head.rotation.set(pitch * 0.35 + rig.headTilt, 0, 0);
  rig.arms.rotation.x = 0;
  rig.gun.position.z = rig.gunZ + (pose.kick || 0) * 0.05;
}

/** Knees buckle, then the body falls back / forward / sideways. */
function animateDeath(rig, pose) {
  const k = U.smooth(Math.min(1, pose.deathT / 0.62));
  const buckle = Math.min(1, pose.deathT / 0.25);
  const style = pose.deathStyle || 0, side = pose.side || 1;
  rig.hips.position.y = U.lerp(HIP_Y - buckle * 0.2, 0.17, k);
  rig.hips.rotation.set(style === 0 ? 1.45 * k : style === 1 ? -1.42 * k : 0, rig.hips.rotation.y, style === 2 ? 1.4 * k * side : 0);
  rig.spine.rotation.set(style === 1 ? -0.1 * k : 0.12 * k, 0, 0);
  rig.head.rotation.set(style === 0 ? -0.5 * k : 0.4 * k, 0.4 * k * side, 0);
  rig.L.thigh.rotation.x = 0.35 * buckle - 0.15 * k;
  rig.R.thigh.rotation.x = 0.55 * buckle + 0.1 * k;
  rig.L.knee.rotation.x = -0.9 * buckle * (1 - k) - 0.25 * k;
  rig.R.knee.rotation.x = -1.1 * buckle * (1 - k) - 0.5 * k;
  // On their back the arms drop onto the body, on their face they end up over the head
  rig.arms.rotation.x = style === 0 ? -1.1 * k : style === 1 ? 1.45 * k : 0;
}

/** Remove a character from its scene and free the geometry only it uses (bots at match end, remote players leaving). */
function dispose(group) {
  group.parent?.remove(group);
  group.traverse((o) => { if (o.isMesh && o.userData.ownGeo) o.geometry.dispose(); });
  group.userData.skeleton?.dispose();
}

export const Characters = { create, animate, dispose };
