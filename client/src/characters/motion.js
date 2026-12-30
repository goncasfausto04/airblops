/**
 * How the soldiers move: a gait whose feet plant on the ground, two-bone IK for arms and legs, aiming,
 * breathing, recoil and deaths.
 *
 *   animate(rig, dt, pose)   see characters.js for the pose
 *   solve, orient, poseArm   the IK, also used by characters.js to build the rig
 *
 * Legs: each foot follows a path in the hips' frame. While it carries weight it goes back at exactly the
 * speed the body goes forward, so it doesn't slide; then it lifts, swings through and lands heel first.
 * The knees follow from the IK. Arms: the hands ride on the gun and the elbows follow, so the recoil, a
 * lean or a death carries the arms along.
 */
import * as THREE from 'three';
import { U } from '../core/utils.js';
import { ANKLE, FOREARM, HIP_Y, SHIN, THIGH, UPPER_ARM } from './body.js';

/** Upper-body tilt at full lean (radians), the same as the player's own (player.js LEAN_ANGLE). */
const LEAN_ANGLE = 0.42;
const TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _d = V(), _x = V(), _y = V(), _z = V(), _mid = V(), _end = V(), _m = new THREE.Matrix4();

/** Turn a limb bone: +Y back up the limb, +X the axis the joint bends about. */
export function orient(bone, from, to, hinge) {
  _y.subVectors(from, to).normalize();
  _x.copy(hinge).addScaledVector(_y, -hinge.dot(_y)).normalize();
  _z.crossVectors(_x, _y);
  bone.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  bone.position.copy(from);
}

/**
 * Two-bone IK from `a` to `target`, bending toward `pole`: writes the middle joint into mid, the reached
 * end (the target, or as near as the limb allows) into end and the bending axis into hinge.
 */
export function solve(a, target, pole, l1, l2, mid, end, hinge) {
  _d.subVectors(target, a);
  const c = U.clamp(_d.length(), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.002);
  _d.normalize();
  const cos = (l1 * l1 + c * c - l2 * l2) / (2 * l1 * c), sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  _y.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  hinge.crossVectors(_d, _y);                         // the same side whichever way the limb points
  mid.copy(a).addScaledVector(_d, l1 * cos).addScaledVector(_y, l1 * sin);
  end.copy(a).addScaledVector(_d, c);
}

// ---- arms ----------------------------------------------------------------------------------------

const _hinge = V(), _wrist = V(), _hx = V();
/** Pose an arm from its hand bone (in the arms' frame): upper arm, forearm, and the wrist end turned with the hand. */
export function poseArm(arm) {
  solve(arm.shoulder, arm.hand.position, arm.pole, UPPER_ARM, FOREARM, _mid, _wrist, _hinge);
  orient(arm.upper, arm.shoulder, _mid, _hinge);
  orient(arm.fore, _mid, _wrist, _hinge);
  _hx.set(1, 0, 0).applyQuaternion(arm.hand.quaternion);
  orient(arm.twist, _mid, _wrist, _hx);
  arm.twist.position.copy(arm.hand.position);
  return _mid;
}
/** The hands go where the gun carries them; `loose` (0-1) lets the support hand fall away (deaths). */
function poseArms(rig, loose = 0) {
  rig.gun.updateMatrix();
  rig.armList.forEach((arm) => {
    if (arm.free) { arm.hand.position.copy(arm.rest); arm.hand.quaternion.copy(arm.restQ); } else {
      arm.hand.position.copy(arm.rest).applyMatrix4(rig.gun.matrix);
      arm.hand.quaternion.copy(rig.gun.quaternion).multiply(arm.restQ);
    }
    if (arm.left && loose > 0) arm.hand.position.lerp(_end.set(-0.42, -0.2, -0.22), loose);
    poseArm(arm);
  });
}

/** A knife's stab (swing 0-1): the fist goes out across the chest, the blade levels, and it comes back. */
function stab(rig, swing = 1) {
  if (!rig.gunTilt) return;   // (only the knife's hold is tilted)
  const k = swing < 0.3 ? U.smooth(swing / 0.3) : 1 - U.smooth(U.seg(swing, 0.45, 1));
  rig.gun.position.x -= 0.14 * k; rig.gun.position.y += 0.12 * k; rig.gun.position.z -= 0.17 * k;
  rig.gun.rotation.set(rig.gunTilt * (1 - k), 0.35 * k, 0.5 * k);
}

// ---- legs ----------------------------------------------------------------------------------------

const _hip = V(), _ankle = V(), _fwd = V();
/** Put a foot at `ankle` (hips' frame), turned out by yaw and pitched (positive: toes up). */
function poseLeg(rig, leg, ankle, pitch, yaw = 0) {
  _hip.copy(leg.hip);
  _fwd.set(-Math.sin(yaw) * 0.6 + leg.side * 0.12, 0.05, -1);
  solve(_hip, ankle, _fwd, THIGH, SHIN, _mid, _end, _hinge);
  orient(leg.thigh, _hip, _mid, _hinge);
  orient(leg.knee, _mid, _end, _hinge);
  leg.foot.position.copy(_end);
  leg.foot.rotation.set(pitch, yaw, 0, 'YXZ');
}

const BALL = 0.115, HEEL = 0.06;   // from the ankle to the ball of the foot and to the heel
/** Where the ankle goes when the foot pitches about its ball (heel up, pitch < 0) or its heel (toes up). */
function rollAnkle(out, pitch) {
  const z = pitch < 0 ? -BALL : HEEL, c = Math.cos(pitch), s = Math.sin(pitch);
  // the ankle relative to the pivot is (ANKLE, -z): turn that about X
  out.y += ANKLE * c + z * s - ANKLE;
  out.z += z + ANKLE * s - z * c;
}

/** One foot's place in the gait: u 0-1 through its cycle. Returns [along the stride -0.5..0.5, lift 0-1, pitch]. */
const _g = [0, 0, 0];
function gait(u, duty, run) {
  u -= Math.floor(u);
  if (u < duty) {
    const s = u / duty;
    _g[0] = 0.5 - s; _g[1] = 0;
    _g[2] = s < 0.18 ? (1 - s / 0.18) * 0.3 * (1 - run * 0.5) : s > 0.55 ? -Math.pow((s - 0.55) / 0.45, 1.5) * (0.55 + run * 0.3) : 0;
  } else {
    const t = (u - duty) / (1 - duty);
    _g[0] = -0.5 + U.smooth(t);
    _g[1] = Math.sin(Math.PI * Math.pow(t, 0.8));
    _g[2] = U.lerp(-(0.55 + run * 0.3), 0.3 * (1 - run * 0.5), U.smooth(Math.min(1, t * 1.25)));
  }
  return _g;
}

function poseLegs(rig, speed, rel, crouch, run) {
  const move = rig.move, duty = U.lerp(U.lerp(0.62, 0.4, run), 0.66, crouch);
  const stride = speed * duty / cadence(speed, rel);
  const ground = -rig.hips.position.y, dx = -Math.sin(rel), dz = -Math.cos(rel);
  [rig.L, rig.R].forEach((leg) => {
    const g = gait(rig.phase / TAU + (leg.side > 0 ? 0.5 : 0), duty, run);
    const along = (g[0] - 0.06 * run) * stride * move, pitch = g[2] * move * Math.min(1, speed / 2.2) * (dz > 0.3 ? -0.5 : 1);
    // standing: the left foot ahead, the right one back; crouched, a deep staggered stance on the right toes
    const still = 1 - move, ahead = leg.side < 0 ? -0.085 - 0.15 * crouch : 0.085 + 0.2 * crouch, up = leg.side > 0 ? -0.75 * crouch * still : 0;
    const width = U.lerp(0.125, 0.095, move * run) + 0.02 * crouch;
    _ankle.set(leg.side * width + dx * along, ground + ANKLE + g[1] * move * (0.07 + 0.15 * run) * Math.min(1, speed / 1.5), still * ahead + dz * along);
    rollAnkle(_ankle, pitch + up);
    poseLeg(rig, leg, _ankle, pitch + up, -leg.side * (0.1 + 0.12 * still));
  });
}
/** Full cycles (two steps) a second at a speed: shorter, quicker steps sideways. */
const cadence = (speed, rel) => (0.95 + 0.165 * speed) * (1 + 0.75 * Math.abs(Math.sin(rel)));

// ---- the whole soldier ---------------------------------------------------------------------------

export function animate(rig, dt, pose) {
  if (pose.dead) { animateDeath(rig, pose); rig.fresh = true; return; }
  const speed = pose.speed || 0, crouch = pose.crouch || 0, pitch = pose.pitch || 0, flinch = pose.flinch || 0;
  const moving = speed > 0.35, run = U.seg(speed, 1.8, 5.6);
  const ease = (k) => (rig.fresh ? 1 : Math.min(1, dt * k));   // (the first frame, or after a death: no blending from the old pose)
  if (moving) { rig.phase += dt * TAU * cadence(speed, rig.moveAng - rig.hipYaw); rig.speed = speed; }
  rig.move += ((moving ? 1 : 0) - rig.move) * ease(11);
  rig.time += dt;

  if (pose.prone) {
    // Keep the head over the player position. Lift the chest, then counter-rotate
    // the weapon and head so the sight line stays level while the legs trail.
    const crawl = rig.move * Math.sin(rig.phase);
    const aim = U.clamp(pitch, -0.28, 0.85);
    rig.fresh = false;
    rig.hips.position.set(crawl * 0.025, 0.175, 0.55);
    rig.hips.rotation.set(-1.51, 0, crawl * 0.08);
    rig.spine.rotation.set(0.17 + aim * 0.2, 0, 0);
    rig.head.rotation.set(1.19 + aim * 0.6, 0, rig.headRoll);
    rig.arms.rotation.set(1.34 + aim * 0.8, 0, 0);
    rig.gun.position.copy(rig.gunRest);
    stab(rig, pose.swing);
    for (const leg of [rig.L, rig.R]) {
      const bend = 0.16 + 0.15 * leg.side * crawl;
      _ankle.set(leg.hip.x + leg.side * (0.15 + bend * 0.4), leg.hip.y - (THIGH + SHIN) + 0.025 + bend * 0.22, 0.015);
      poseLeg(rig, leg, _ankle, 0.48, -leg.side * 0.6);
    }
    poseArms(rig);
    return;
  }

  // Hips turn toward the movement direction; the spine counter-rotates so the gun stays on target.
  const ma = pose.moveAng || 0;
  const backwards = moving && Math.abs(ma) > Math.PI * 0.6;
  let hipTarget = 0;
  if (moving) { hipTarget = U.clamp(backwards ? (ma > 0 ? ma - Math.PI : ma + Math.PI) : ma, -0.95, 0.95); rig.moveAng = ma; }
  rig.hipYaw += (hipTarget - rig.hipYaw) * ease(9);
  rig.fresh = false;

  const m = rig.move, breath = Math.sin(rig.time * 1.7), step = Math.cos(rig.phase * 2);
  rig.hips.position.set(0, HIP_Y - 0.012 - crouch * 0.3 - m * (0.006 - 0.005 * run) + step * m * (0.012 + 0.016 * run), 0);
  rig.hips.rotation.set(0, rig.hipYaw + Math.sin(rig.phase) * 0.1 * m * run, Math.sin(rig.phase) * 0.03 * m);
  poseLegs(rig, rig.speed, rig.moveAng - rig.hipYaw, crouch, run);

  // Upper body aims (pitch), flinches when hit and kicks when firing.
  // Lean (pose.lean -1 left .. 1 right): the upper body tips sideways about the waist, as the player's camera does
  const kick = pose.kick || 0;
  rig.spine.rotation.set(pitch * 0.65 + crouch * 0.08 + run * m * 0.01 - flinch * 0.5 + breath * 0.006 + kick * 0.015, -rig.hips.rotation.y, flinch * 0.18 - (pose.lean || 0) * LEAN_ANGLE - rig.hips.rotation.z);
  // At ease (pose.low 0..1): the gun hangs across the body and the head comes off the stock
  const low = pose.low || 0;
  rig.head.rotation.set(pitch * 0.35 + rig.headTilt * (1 - low) - breath * 0.004, 0, rig.headRoll * (1 - low));
  // The gun breathes, sways with the steps and comes back into the shoulder when it fires
  rig.arms.rotation.set(breath * 0.006 - low * 0.62, Math.sin(rig.phase) * 0.028 * m * run, Math.sin(rig.phase) * 0.02 * m);
  rig.gun.position.set(rig.gunRest.x, rig.gunRest.y + breath * 0.0015 - step * 0.006 * m * run, rig.gunRest.z + kick * 0.05);
  stab(rig, pose.swing);
  poseArms(rig);
}

/** Knees buckle, then the body falls back / forward / sideways; the support hand lets go and the legs sprawl. */
function animateDeath(rig, pose) {
  const t = pose.deathT, style = pose.deathStyle || 0, side = pose.side || 1;
  // the fall speeds up like a fall, and settles with a small bounce
  const f = Math.min(1, t / 0.62), k = f < 1 ? f * f * (1.6 - 0.6 * f) : 1 - 0.03 * Math.exp(-(t - 0.62) * 9) * Math.sin((t - 0.62) * 22);
  const buckle = Math.min(1, t / 0.25), limp = U.smooth(U.seg(t, 0.12, 0.75));
  rig.hips.position.set(0, U.lerp(HIP_Y - buckle * 0.2, style === 1 ? 0.17 : 0.2, k), 0);
  rig.hips.rotation.set(style === 0 ? 1.45 * k : style === 1 ? -1.42 * k : 0, rig.hips.rotation.y, style === 2 ? 1.4 * k * side : 0);
  rig.spine.rotation.set(style === 1 ? -0.1 * k : 0.12 * k, 0.16 * limp * side, 0.1 * limp * side);
  rig.head.rotation.set(style === 0 ? -0.35 * k : 0.4 * k, 0.5 * limp * side, 0.2 * limp * side);
  [rig.L, rig.R].forEach((leg) => {
    const a = leg.side < 0 ? 0.35 * buckle - 0.15 * k : 0.55 * buckle + 0.05 * k;
    const b = leg.side < 0 ? -0.9 * buckle * (1 - k) - 0.2 * k : -1.1 * buckle * (1 - k) - 0.75 * k;
    const out = leg.side * (0.04 + 0.16 * limp);
    _ankle.set(leg.hip.x + Math.sin(out) * (THIGH + SHIN), leg.hip.y - Math.cos(a) * THIGH - Math.cos(a + b) * SHIN, -Math.sin(a) * THIGH - Math.sin(a + b) * SHIN);
    poseLeg(rig, leg, _ankle, -0.45 * limp, -leg.side * (0.15 + 0.55 * limp));
  });
  // On their back the arms drop onto the body, on their face they end up over the head
  rig.arms.rotation.set(style === 0 ? -1.1 * k : style === 1 ? 1.45 * k : 0, 0, 0);
  rig.gun.position.copy(rig.gunRest);
  poseArms(rig, limp);
}

