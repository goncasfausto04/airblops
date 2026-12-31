/** First-person reload choreography. Fit the wrist once in weapon space, then carry
 * it with the moving part. Each transition starts and ends at a fitted hold.
 * The player owns the clock, ammo and sound cues. */
import * as THREE from 'three';
import { U } from '../core/utils.js';
import { makeHand, orientHand } from '../weapons/hands.js';
import { RELOAD_GRIPS } from '../weapons/reload-grips.js';

const ease = (t, a, b) => U.smooth(U.seg(t, a, b));
const delta = new THREE.Vector3(), pivot = new THREE.Vector3();
// How far the hand pulls a charging handle back (m): no further than its slot on the model.
const PULL = { aug: 0.065, g3: 0.07, scar: 0.07, mp5k: 0.055, ump45: 0.06, bizon: 0.06 };
// How far a bolt's handle turns up (radians; 0.8 unless it says so): the Kar98k's hangs lower than the AWP's.
const LIFT = { kar98k: 1.1 };

function grip(name, side) {
  const spec = RELOAD_GRIPS[name];
  if (!spec) return null;
  const hand = makeHand(side, name);
  orientHand(hand, spec.palm, spec.fingers);
  const pos = new THREE.Vector3().fromArray(spec.pos);
  return { pos, quat: hand.quaternion, geometry: hand.children[0].geometry,
    forearm: new THREE.Vector3().fromArray(spec.elbow).sub(pos) };
}

function init(id, P, hands) {
  if (!P.leftHand) return;
  for (const side of ['left', 'right']) {
    const base = P[side + 'Base'];
    base.geometry = P[side + 'Hand'].children[0].geometry;
    base.forearm = base.elbow.clone().sub(base.pos);
    base.direction = base.forearm.clone();
  }
  // A closed fist has to clear the end of a vertical handle before crossing
  // the gun. Reverse this segment on the way home, including on an empty reload.
  P.leftBase.vertical = ['augL', 'mp5L', 'm4GripL', 'm249GripL'].includes(hands.left.pose);
  // The flat palm fitted to the feed cover doubles as the loose hand in
  // transit. Open the fingers before crossing the gun.
  P.leftBase.open = makeHand(-1, 'm249Cover').children[0].geometry;
  const right = id === 'awp' || id === 'kar98k' || id === 'm249' || id === 'negev' || id === 'bizon';
  // The Bizon's magazine is what the left hand holds anyway: it never lets go of it.
  const load = id === 'bizon' ? P.leftBase : grip((['zephyr', 'glock', 'fiveseven'].includes(id) ? 'usp' : id === 'spas12' ? 'm870' : id) + 'Load', -1);
  if (!load) return;
  if (P.mag?.userData.extension) {
    const [dy, dz] = P.mag.userData.extension;
    load.pos.y += dy;
    load.pos.z += dz;
  }
  P.reload = { id, load, cover: P.cover && grip('m249Cover', -1), action: grip((id === 'scar' ? 'aug' : id === 'negev' ? 'm249' : id) + 'Action', right ? 1 : -1), right };
}

// Route around the guard and well. The wrist turns while the fingers are clear.
// Interpolate the elbow relative to the moving wrist, including on the way home.
function reach(P, side, from, to, t, x, y, offset) {
  const hand = P[side + 'Hand'], base = P[side + 'Base'];
  const slide = from.vertical ? ease(t, 0, 0.32) : 0;
  if (from.vertical) t = ease(t, 0.29, 1);
  const arc = 4 * t * (1 - t);
  hand.position.lerpVectors(from.pos, to.pos, t);
  hand.position.x += x * arc;
  // Clear the trigger guard and the underside of the handguard first.
  if (side === 'right') hand.position.x += 0.024 * ease(t, 0, 0.03) * (1 - ease(t, 0.03, 0.4));
  hand.position.y += y * arc - 0.112 * slide * (1 - t);
  if (offset) hand.position.addScaledVector(offset, t);
  hand.quaternion.slerpQuaternions(from.quat, to.quat, t);
  if (from === P.leftBase && !from.vertical) hand.position.y -= 0.019 * ease(t, 0, 0.012) * (1 - ease(t, 0.016, 0.2));
  const open = base.open || to.geometry;
  hand.children[0].geometry = t < 0.007 ? from.geometry : t > 0.988 ? to.geometry : open;
  base.direction.lerpVectors(from.forearm, to.forearm, t);
}

function magazine(P, pl, p, pistol) {
  const { id, load, action, right } = P.reload;
  const left = P.leftBase;
  // Pull straight until clear, then sweep to the pouch below the frame. The
  // incoming magazine lines up before the short final push at the mag-in cue.
  // The Bizon's long drum goes right out of view and stays there a moment: seen all the way round, it
  // looked like the same one going back in.
  const drum = load === left;
  const out = ease(p, 0.2, drum ? 0.35 : 0.36), incoming = ease(p, drum ? 0.41 : 0.37, 0.58);
  const travel = out - incoming;
  const clear = ease(travel, pistol ? 0.43 : 0.24, 1);
  const drop = (pistol ? 0.3 : drum ? 0.54 : 0.34) * travel;
  delta.set(-0.115 * clear, -drop, (pistol ? drop * Math.tan(0.2) : 0) + 0.04 * clear);
  P.mag.position.add(delta);
  if (P.cover) {
    belt(P, p);
    if (pl.reloadEmpty) {
      const pull = ease(p, 0.827, 0.875) - ease(p, 0.881, 0.925);
      P.charge.position.z += 0.092 * pull;
      const hold = ease(p, 0.77, 0.827) - ease(p, 0.925, 0.999);
      reach(P, 'right', P.rightBase, action, hold, 0.09, 0, delta.set(0, 0, 0.092 * pull));
    }
    return;
  }
  if (drum) {
    reach(P, 'left', left, left, 1, 0, 0, delta);
    if (!pl.reloadEmpty) return;
    // The right hand leaves the grip for the handle while the left carries the gun.
    delta.set(0, 0, (ease(p, 0.74, 0.797) - ease(p, 0.805, 0.85)) * PULL[id]);
    P.charge.position.add(delta);
    reach(P, 'right', P.rightBase, action, ease(p, 0.61, 0.735) - ease(p, 0.855, 0.99), 0.09, 0, delta);
    return;
  }
  if (P.bolt && pl.reloadEmpty) cycleBolt(P, U.seg(p, 0.716, 0.995));
  const operate = pl.reloadEmpty && action;
  if (operate && !right && p > 0.6) {
    if (p < 0.735) reach(P, 'left', load, action, ease(p, 0.6, 0.735), -0.085, 0);
    else {
      const pull = ease(p, 0.74, 0.797) - ease(p, 0.805, 0.85);
      delta.set(0, 0, pull * (PULL[id] || 0));
      if (P.charge) P.charge.position.add(delta);
      reach(P, 'left', left, action, 1 - ease(p, id === 'm4a1' ? 0.765 : 0.85, 0.99), -0.08, -0.05, delta);
    }
  } else {
    const hold = ease(p, 0.025, 0.185) - ease(p, 0.6, P.bolt && pl.reloadEmpty ? 0.716 : pistol ? 0.81 : 0.9);
    reach(P, 'left', left, load, hold, -0.085, pistol ? -0.06 : -0.085, delta);
  }
}

// The rail and rear sight ride the lid. Lift at the rear latch, exchange the
// pouch underneath, then bring the lid back down before working the handle.
function belt(P, p) {
  const { cover, load } = P.reload;
  const open = ease(p, 0.08, 0.13) - ease(p, 0.66, 0.71);
  const lid = P.cover;
  lid.rotation.x = -0.91 * open;
  pivot.set(0, 0.04, -0.155);
  lid.position.copy(pivot).applyQuaternion(lid.quaternion).negate().add(pivot);
  if (p >= 0.2 && p <= 0.6) {
    reach(P, 'left', P.leftBase, load, 1, 0, 0, delta);
    return;
  }
  const atGrip = p < 0.08 || p > 0.71;
  const hold = atGrip ? ease(p, 0, 0.08) - ease(p, 0.71, 0.77)
    : 1 - ease(p, 0.13, 0.2) + ease(p, 0.6, 0.66);
  // Follow the latch with the palm while keeping the forearm below the sight.
  delta.set(-0.027, 0.051, 0.09).applyQuaternion(lid.quaternion).add(lid.position);
  delta.x += 0.027; delta.y -= 0.051; delta.z -= 0.09;
  reach(P, 'left', atGrip ? P.leftBase : load, cover, hold, -0.135, atGrip ? -0.09 : -0.18, delta);
}

// Both the shot cycle and the empty reload use the knob's actual pivot.
function cycleBolt(P, t) {
  workBolt(P, ease(t, 0, 0.12) - ease(t, 0.81, 0.99), ease(t, 0.12, 0.25) - ease(t, 0.68, 0.8), ease(t, 0.27, 0.45) - ease(t, 0.5, 0.66));
}

/** The right hand on the knob (hold), the handle lifted (up) and the bolt drawn (back), each 0 to 1. */
function workBolt(P, hold, up, back) {
  const bolt = P.bolt;
  bolt.rotation.z = up * (LIFT[P.reload.id] || 0.8);
  bolt.position.z += back * 0.085;
  reach(P, 'right', P.rightBase, P.reload.action, hold, 0.075, 0);
  const hand = P.rightHand;
  hand.position.sub(bolt.userData.base.pos).applyQuaternion(bolt.quaternion).add(bolt.position);
  hand.quaternion.premultiply(bolt.quaternion);
  P.rightBase.direction.applyQuaternion(bolt.quaternion);
}

// The Kar98k's whole reload (player.js has its sound cues at the same places): the bolt is drawn, the left hand stands a
// clip in the receiver's guides and presses its rounds down past the bolt, and the bolt throws the empty clip out as it closes.
function clip(P, p) {
  workBolt(P, ease(p, 0, 0.08) - ease(p, 0.89, 0.99), ease(p, 0.08, 0.14) - ease(p, 0.81, 0.87), ease(p, 0.15, 0.23) - ease(p, 0.72, 0.79));
  const seat = ease(p, 0.29, 0.47), push = ease(p, 0.53, 0.63), out = U.seg(p, 0.735, 0.82), c = P.clip;
  // from the pouch, low on the left, up over the receiver and straight down into the guides
  const side = 1 - ease(seat, 0, 0.8), high = 0.05 * (1 - ease(seat, 0.72, 1));
  delta.set(-0.17 * side, -0.27 * side + high, 0.07 * side);
  c.visible = p > 0.29 && out < 1;
  c.position.set(0.05 * out, 0.046 + 0.2 * out - 0.12 * out * out, -0.07 + 0.03 * out);
  c.rotation.set(-2.4 * out, 0, -1.9 * out);
  if (out === 0) c.position.add(delta);
  P.rounds.position.y = -0.082 * push;
  P.rounds.children.forEach((o) => { o.visible = push < 1 && o.position.y + P.rounds.position.y > -0.078; });   // (below that they are in the magazine)
  delta.y -= 0.036 * push;   // (any further and the fingers go into the stock)
  if (p < 0.66) reach(P, 'left', P.leftBase, P.reload.load, ease(p, 0.12, 0.29), -0.1, -0.06, delta);
  else { delta.set(0, -0.036 * (1 - ease(p, 0.66, 0.72)), 0); reach(P, 'left', P.leftBase, P.reload.load, 1 - ease(p, 0.66, 0.86), -0.12, 0.03, delta); }
}

// Each insert begins and ends at the same pickup point below the frame.
// The shell and palm rise as a unit, then slide forward into the loading port.
function shell(P, pl) {
  const insert = pl.shellPhase === 'insert';
  const t = insert ? 1 - pl.shellTimer / pl.shellDur : 0;
  const hold = insert ? 1 : pl.shellPhase === 'start'
    ? ease(0.24 - pl.shellTimer, 0, 0.24) : ease(pl.shellTimer, 0, 0.22);
  const away = 1 - ease(t, 0, 0.49) + ease(t, 0.67, 1);
  delta.set(-0.1 * away, -0.235 * away, 0.055 * away);
  delta.z += 0.024 * (1 - away) * (1 - ease(t, 0.4, 0.61));
  reach(P, 'left', P.leftBase, P.reload.load, hold, -0.06, 0, delta);
  P.handShell.visible = insert && t < 0.67;
  P.handShell.position.set(0, -0.041, -0.083).add(delta);
  return hold;
}

export const Reload = { init, magazine, cycleBolt, clip, shell };
