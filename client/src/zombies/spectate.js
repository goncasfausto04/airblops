/* ==========================================================================
 * Spectate — watching the living teammates after bleeding out (co-op zombies)
 * --------------------------------------------------------------------------
 * A moment after the local player bleeds out, the camera goes behind a living
 * teammate and follows them and where they look, until the player is back (paid
 * for, or a new round). The mouse looks around them, and the camera swings back
 * behind them once it rests. Fire and the wheel go to the next teammate, aim to
 * the previous one (app/controls.js); one who dies or leaves passes it on.
 *
 * Only the camera moves: S.player.pos stays where the player fell, since a
 * teammate pays there and the others see the body there. Nothing is sent.
 *
 * API
 *   update(dt)       every zombies frame, after Net.update (which places the avatars)
 *   stop()           back to the player's own camera
 *   target()         the avatar being watched, or null
 *   cycle(dir)       the next (1) or previous (-1) living teammate
 *   look(dx, dy)     mouse movement
 *   view()           { pos, yaw } for the minimap, or null
 * ========================================================================== */
import * as THREE from 'three';
import { Sfx } from '../audio/sfx.js';
import { Config } from '../core/config.js';
import { Keybinds } from '../core/keybinds.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Net } from '../net/net.js';
import { UI } from '../ui/index.js';
import { World } from '../world/index.js';

const DELAY = 1.5;                  // seconds of the death camera first
const BACK = 2.7, SIDE = 0.75;      // where the camera sits from the head: behind, and over the right shoulder (metres)
const GAP = 0.22;                   // kept from walls (the near plane's corners stay out of them)
const TOO_CLOSE = 0.75;             // nearer than this the body would fill the screen: it is hidden
const REST = 2.5;                   // seconds without the mouse before the camera swings back
const JUMP = 5;                     // a teammate who moves this far in one frame was put there: no gliding after them

const st = { id: null, deadT: 0, offYaw: 0, offPitch: 0, restT: 0, yaw: 0, pitch: 0, fresh: false };
const head = new THREE.Vector3(), want = new THREE.Vector3(), from = new THREE.Vector3(), dir = new THREE.Vector3();
const right = new THREE.Vector3(), back = new THREE.Vector3(), up = new THREE.Vector3();
const seen = { pos: head, yaw: 0 };

const living = () => Net.matchPeers().filter((p) => !p.dead);
const target = () => (st.id !== null && S.player.dead && Net.peers.get(st.id)) || null;

function watch(p) {
  Object.assign(st, { id: p.id, offYaw: 0, offPitch: 0, restT: 0, fresh: true });
}

/** `dead`: still out, with nobody to watch (the death card comes back). */
function stop(dead = false) {
  st.deadT = 0;
  if (st.id === null) return;
  st.id = null;
  UI.spectate(null, dead);
}

function cycle(step) {
  const list = living(), i = list.findIndex((p) => p.id === st.id);
  if (!target() || list.length < 2) return;
  watch(list[(i + step + list.length) % list.length]);
}

function look(dx, dy) {
  const sens = 0.0021 * Config.settings.sensitivity;
  st.offYaw = U.angDiff(st.offYaw - dx * sens, 0);
  st.offPitch = U.clamp(st.offPitch - dy * sens * (Config.settings.invertY ? -1 : 1), -1.2, 1.2);
  st.restT = 0;
}

/** How far from `o` toward `to` the camera can go: the middle and four corners round it must be clear. */
function reach(o, to) {
  dir.subVectors(to, o);
  const len = dir.length();
  dir.multiplyScalar(1 / len);
  let best = len;
  for (let i = 0; i < 5; i++) {
    from.copy(o);
    if (i) from.addScaledVector(right, i & 1 ? 0.16 : -0.16).addScaledVector(up, i > 2 ? 0.12 : -0.12);
    const hit = World.raycast(from, dir, len + GAP, true);
    if (hit) best = Math.min(best, hit.dist - GAP);
  }
  return Math.max(0.05, best);
}

function follow(p, dt) {
  const cam = S.three.camera;
  if ((st.restT += dt) > REST) {
    const k = Math.min(1, dt * 3);
    st.offYaw -= st.offYaw * k; st.offPitch -= st.offPitch * k;
  }
  // The head, eased: their snapshots come 20 times a second
  want.set(p.pos.x, p.pos.y + (p.down || p.prone ? 0.6 : p.crouch ? 1.2 : 1.62), p.pos.z);
  if (st.fresh || head.distanceTo(want) > JUMP) { head.copy(want); st.yaw = p.yaw; st.pitch = p.pitch; st.fresh = false; }
  head.lerp(want, Math.min(1, dt * 14));
  st.yaw += U.angDiff(p.yaw, st.yaw) * Math.min(1, dt * 10);
  st.pitch = U.lerp(st.pitch, p.pitch, Math.min(1, dt * 10));

  const yaw = st.yaw + st.offYaw, pitch = U.clamp(st.pitch * 0.7 - 0.12 + st.offPitch, -1.3, 1.1);
  cam.rotation.set(pitch, yaw, 0);
  right.set(1, 0, 0).applyQuaternion(cam.quaternion);
  up.set(0, 1, 0).applyQuaternion(cam.quaternion);
  back.set(0, 0, 1).applyQuaternion(cam.quaternion);
  want.copy(head).addScaledVector(back, BACK).addScaledVector(right, SIDE);
  want.y += 0.2;
  const d = reach(head, want);
  cam.position.copy(head).addScaledVector(dir, d);
  if (Math.abs(cam.fov - Config.settings.fov) > 0.01) { cam.fov = Config.settings.fov; cam.updateProjectionMatrix(); }
  Sfx.setListener(cam.position, yaw);
  seen.yaw = yaw;
  // (Net.update sets both again every frame) The card names them, so no tag in the middle of the view
  p.sprite.visible = false;
  if (d < TOO_CLOSE) p.group.visible = false;
}

function update(dt) {
  if (!S.player.dead) { stop(); return; }
  if ((st.deadT += dt) < DELAY) return;
  let p = target();
  if (!p || p.dead || !Net.matchPeers().includes(p)) {
    p = living()[0];
    if (!p) { stop(true); return; }   // nobody left: the death camera again
    watch(p);
  }
  follow(p, dt);
  const many = living().length > 1;
  UI.spectate({
    name: p.name, down: p.down, hp: p.hp,
    keys: many ? `${Keybinds.name('fire')}: next · ${Keybinds.name('aim')}: previous` : 'You return when they pay, or next round'
  });
}

export const Spectate = { update, stop: () => stop(), target, cycle, look, view: () => (target() ? seen : null) };
