/* ==========================================================================
 * Characters — operator models and procedural animation
 * --------------------------------------------------------------------------
 * Rig hierarchy (all Groups):
 *   root (position = feet, rotation.y = yaw)
 *     hips (y 0.95)  -> thighs L/R -> knees L/R
 *       spine        -> torso, vest, arms, held gun, head
 * Static parts of each bone are merged per material (few draw calls).
 * Invisible box hitboxes ride on the bones; each carries
 * userData.hitZone = 'head' | 'body' | 'limb'.
 *
 * Holding the gun: the stock butt is placed in the right shoulder pocket,
 * gloves are placed exactly on the weapon's grip points (Weapons.info().grips)
 * and the arms are solved with two-bone IK to wrist points just behind the
 * gloves. Because the gun is a child of the spine, the pose survives aiming
 * up/down (spine pitch) without re-solving.
 *
 * API
 *   Characters.create(skinKey, weaponId, tone) -> THREE.Group
 *        group.userData.rig        bones + animation state
 *        group.userData.hitMeshes  hitboxes for raycasting
 *   Characters.animate(rig, dt, pose)
 *        pose: { speed, moveAng, crouch 0..1, pitch, flinch, kick,
 *                dead, deathT, deathStyle 0 back | 1 forward | 2 side, side }
 *   Characters.SKINS  colour schemes (A/B are the TDM teams)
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
const HIP_Y = 0.95, THIGH = 0.43, UPPER_ARM = 0.30, FOREARM = 0.28;
const SHOULDER_R = new THREE.Vector3(0.19, 0.46, 0.0);
const SHOULDER_L = new THREE.Vector3(-0.17, 0.46, -0.08);   // left shoulder rolled forward (shooting stance)
const STOCK_POCKET = new THREE.Vector3(0.1, 0.52, -0.07);    // where the butt meets the shoulder / bore height
const HEAD_AIM_TILT = -0.16;                                  // head leans onto the stock

const fabricBump = Assets.gun.sleeve.bumpMap;
const std = (o) => new THREE.MeshStandardMaterial(o);
const shared = {
  boot: std({ color: 0x2a2520, roughness: 0.8 }),
  sole: std({ color: 0x141414, roughness: 0.9 }),
  strap: std({ color: 0x1b1d20, roughness: 0.8 }),
  glove: std({ color: 0x24252a, roughness: 0.75 }),
  pad: std({ color: 0x1f2125, roughness: 0.6 }),
  bala: std({ color: 0x1a1b1e, roughness: 0.95 }),
  tones: [0xd6a888, 0xa87452, 0x6b4630].map((c) => std({ color: c, roughness: 0.62 }))
};
[shared.boot, shared.sole, shared.strap, shared.glove, shared.pad, shared.bala, ...shared.tones].forEach((m) => { m.envMapIntensity = 0.4; });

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
  const bake = (bone, tmp) => bone.add(Assets.bakeGroup(tmp, true));

  // ---- Hips & legs ----
  const hips = new THREE.Group(); hips.position.y = HIP_Y; root.add(hips);
  let t = new THREE.Group();
  part(t, CB(0.34, 0.2, 0.24, 0.05), M.uniform);
  part(t, CB(0.37, 0.06, 0.27), shared.strap, 0, 0.08, 0);
  part(t, CB(0.08, 0.15, 0.12), M.gear, 0.2, -0.03, 0.02);
  part(t, CB(0.1, 0.1, 0.08), M.gear, -0.17, 0, 0.09);
  bake(hips, t);
  hitbox(hips, 0.36, 0.26, 0.27, 0, 0, 0, 'body');

  const leg = (side) => {
    const thigh = new THREE.Group(); thigh.position.set(side * 0.1, -0.06, 0); hips.add(thigh);
    let g = new THREE.Group();
    part(g, Assets.sphGeo(0.086, 10, 8), M.uniform);
    part(g, Assets.cylGeo(0.086, 0.066, 0.42, 10), M.uniform, 0, -0.21, 0);
    part(g, CB(0.05, 0.1, 0.09, 0.015), M.gear, side * 0.085, -0.2, 0);
    bake(thigh, g);
    hitbox(thigh, 0.17, 0.44, 0.18, 0, -0.21, 0, 'limb');
    const knee = new THREE.Group(); knee.position.y = -THIGH; thigh.add(knee);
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
  const spine = new THREE.Group(); spine.position.y = 0.1; hips.add(spine);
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

  // ---- Weapon: butt in the shoulder pocket ----
  const info = Weapons.info(weaponId);
  const gun = Weapons.build(weaponId, false);
  const gunPos = new THREE.Vector3(STOCK_POCKET.x, STOCK_POCKET.y, STOCK_POCKET.z - buttZ(weaponId, gun));
  gun.position.copy(gunPos);
  spine.add(gun);

  // ---- Arms: gloves on the grips, IK to wrists just behind the gloves ----
  const grips = info.grips;
  const upperGeo = new THREE.CylinderGeometry(0.05, 0.062, 1, 10);   // top = elbow end
  const foreGeo = new THREE.CylinderGeometry(0.042, 0.05, 1, 10);    // top = wrist end
  const bandGeo = new THREE.CylinderGeometry(0.064, 0.064, 1, 10);
  const arms = [
    { shoulder: SHOULDER_R, grip: grips.right, wristOffset: [0.012, -0.035, 0.06], pole: [0.6, -0.8, 0.3],
      glove: { size: [0.07, 0.095, 0.085], rot: [-0.26, 0, 0], offset: [0.004, 0, 0] } },
    { shoulder: SHOULDER_L, grip: grips.left || grips.right, wristOffset: [-0.03, -0.03, 0.065], pole: [-0.7, -0.8, -0.1],
      glove: { size: [0.075, 0.07, 0.1], rot: [0, 0, 0.35], offset: [-0.012, -0.006, 0] } }
  ];
  arms.forEach((a) => {
    const gripPos = gunPos.clone().add(new THREE.Vector3().fromArray(a.grip));
    const target = gripPos.clone().add(new THREE.Vector3().fromArray(a.wristOffset));
    const { elbow, wrist } = solveArm(a.shoulder, target, new THREE.Vector3().fromArray(a.pole));
    const upper = new THREE.Mesh(upperGeo, M.uniform); Assets.placeLimb(upper, a.shoulder, elbow); t.add(upper);
    const band = new THREE.Mesh(bandGeo, M.accent);
    Assets.placeLimb(band, a.shoulder.clone().lerp(elbow, 0.22), a.shoulder.clone().lerp(elbow, 0.36)); t.add(band);
    const fore = new THREE.Mesh(foreGeo, M.uniform); Assets.placeLimb(fore, elbow, wrist); t.add(fore);
    part(t, Assets.sphGeo(0.052, 8, 6), M.uniform, elbow.x, elbow.y, elbow.z);
    // wrist cuff bridging forearm and glove
    const cuff = new THREE.Mesh(Assets.cylGeo(0.045, 0.045, 1, 10), shared.glove);
    Assets.placeLimb(cuff, wrist, wrist.clone().lerp(gripPos, 0.55)); t.add(cuff);
    const g = a.glove;
    part(t, CB(g.size[0], g.size[1], g.size[2], 0.022), shared.glove,
      gripPos.x + g.offset[0], gripPos.y + g.offset[1], gripPos.z + g.offset[2], g.rot[0], g.rot[1], g.rot[2]);
    hitbox(spine, 0.13, 0.13, 0.13, (a.shoulder.x + elbow.x) / 2, (a.shoulder.y + elbow.y) / 2, (a.shoulder.z + elbow.z) / 2, 'limb');
  });
  bake(spine, t);
  hitbox(spine, 0.42, 0.54, 0.3, 0, 0.26, 0, 'body');

  // ---- Head (tilted onto the stock) ----
  const head = new THREE.Group(); head.position.set(0, 0.54, -0.02); spine.add(head);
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

  root.userData.rig = { hips, spine, head, L, R, gun, gunZ: gunPos.z, phase: Math.random() * 6, hipYaw: 0 };
  root.userData.hitMeshes = hitMeshes;
  return root;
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
  rig.spine.rotation.set(pitch * 0.65 + crouch * 0.1 + run * 0.06 - flinch * 0.5, -rig.hipYaw, flinch * 0.18);
  rig.head.rotation.set(pitch * 0.35 + HEAD_AIM_TILT, 0, 0);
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
}

export const Characters = { create, animate, SKINS };
