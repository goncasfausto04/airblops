/* ==========================================================================
 * Spectate — watching the living teammates after bleeding out (co-op zombies)
 * --------------------------------------------------------------------------
 * A moment after the local player bleeds out, the camera goes behind a living
 * teammate and follows them and where they look, until the player is back (paid
 * for, or a new round). The mouse looks around them, and the camera swings back
 * behind them once it rests. Fire and the wheel go to the next teammate, aim to
 * the previous one (app/controls.js); one who dies or leaves passes it on.
 *
 * The camera sits over the right shoulder. Where a wall, a seat or a bin is in the way it glides to straight behind them, or
 * beside them with a wall at their back (PLACES), and comes back once there is room.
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
/** Where the camera can sit from the head: to the right, up and behind (metres). The first is the usual place. The one
 * with the most room wins, after adding `worth`. */
const PLACES = [
  { at: new THREE.Vector3(0.75, 0.2, 2.7), worth: 0.4 },     // over the right shoulder
  { at: new THREE.Vector3(0, 0.05, 2.7), worth: 0 },         // straight behind and lower: aisles, doorways
  { at: new THREE.Vector3(0.6, 0.1, 0.25), worth: 0.5 },     // beside them, right or left: a wall at their back
  { at: new THREE.Vector3(-0.6, 0.1, 0.25), worth: 0.5 }
];
const BETTER = 0.3, SETTLE = 0.5;   // it moves to a place this much better for this long (seconds)...
const MUCH = 1, CRAMPED = 1.2;      // ...or at once if it is this much better, or there is less room than this where it is
const HOLD = 0.2;                   // seconds the room must stay before the camera goes back out
const IN = 14, OUT = 4;             // its speed when it must come in, and otherwise (metres a second)
const ASIDE = 0.6;                  // further than this from the middle of the picture (radians), the camera turns to them
const GAP = 0.22;                   // kept from walls (the near plane's corners stay out of them)
const TOO_CLOSE = 0.5;              // nearer than this the body would fill the screen: it is hidden
const REST = 2.5;                   // seconds without the mouse before the camera swings back
const JUMP = 5;                     // a teammate who moves this far in one frame was put there: no gliding after them

const st = { id: null, deadT: 0, offYaw: 0, offPitch: 0, restT: 0, yaw: 0, pitch: 0, fresh: false };
/** The camera's place: `i` in PLACES, `wait` for a better one, `clear` and `hold` the least room lately, `quick` to get there;
 * `n`, `other`, `yaw`: whose turn it is to be looked at. */
const now = { i: 0, wait: 0, clear: 0, hold: 0, quick: false, n: 0, other: 0, yaw: 0 };
const room = PLACES.map(() => 0);                                   // how far from the head each place lets the camera go
const at = new THREE.Vector3(), goal = new THREE.Vector3();         // where the camera is from the head, and where it is going (as in PLACES)
const head = new THREE.Vector3(), want = new THREE.Vector3(), from = new THREE.Vector3(), dir = new THREE.Vector3(), way = new THREE.Vector3();
const aim = new THREE.Vector3(), right = new THREE.Vector3(), back = new THREE.Vector3(), up = new THREE.Vector3();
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

/** The view's axes for a yaw and a pitch (the camera's rotation order is YXZ). */
function axes(yaw, pitch) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  right.set(cy, 0, -sy); up.set(sy * sp, cp, cy * sp); back.set(sy * cp, -sp, cy * cp);
}
const pitchOf = (pitch) => U.clamp(pitch * 0.7 - 0.12 + st.offPitch, -1.3, 1.1);
const eyes = (p) => (p.down || p.prone ? 0.6 : p.crouch ? 1.2 : 1.62);

/** How much of the way from `o` to `place` (`way`) the camera can go, 0 to 1: the middle and four corners round it must be clear. */
function reach(o, place) {
  way.set(0, place.y, 0).addScaledVector(right, place.x).addScaledVector(back, place.z);
  const len = way.length();
  dir.copy(way).multiplyScalar(1 / len);
  let best = len;
  for (let i = 0; i < 5; i++) {
    from.copy(o);
    if (i) from.addScaledVector(right, i & 1 ? 0.16 : -0.16).addScaledVector(up, i > 2 ? 0.12 : -0.12);
    const hit = World.raycast(from, dir, len + GAP, 'view');
    if (hit) best = Math.min(best, hit.dist - GAP);
  }
  return Math.min(1, Math.max(0.05, best) / len);
}

/** Picks the place and sets `goal`, from their last snapshot: the eased view gets there a tenth of a second later, so the
 * camera is already on its way when a wall comes. It looks at one place a frame: its own at each snapshot and every other
 * frame, the rest in turn (beside them only when there is little room behind). */
function choose(p, dt) {
  axes(p.targetYaw + st.offYaw, pitchOf(p.pitch));
  aim.copy(p.targetPos).y += eyes(p);
  const measure = (i) => { room[i] = reach(aim, PLACES[i].at) * PLACES[i].at.length(); };
  if (st.fresh) { PLACES.forEach((_, i) => measure(i)); now.hold = 0; }
  else if (now.n++ & 1 || p.targetYaw !== now.yaw) { measure(now.i); now.n = 0; }
  else {
    now.other = (now.other + 1) % (Math.max(room[0], room[1]) < CRAMPED ? PLACES.length : 2);
    measure(now.other === now.i ? (now.i + 1) % 2 : now.other);
  }
  now.yaw = p.targetYaw;

  const worth = (i) => (room[i] < TOO_CLOSE ? 0 : room[i] + PLACES[i].worth);
  let best = 0;
  for (let i = 1; i < PLACES.length; i++) if (worth(i) > worth(best)) best = i;
  const more = worth(best) - worth(now.i), pressed = more > MUCH || room[now.i] < CRAMPED || st.fresh;
  now.wait = more < BETTER ? 0 : now.wait + dt;
  if (now.wait > SETTLE || (now.wait && pressed)) Object.assign(now, { i: best, wait: 0, hold: 0, quick: pressed });
  if (room[now.i] < now.clear) now.hold = HOLD; else now.hold -= dt;
  if (room[now.i] < now.clear || now.hold <= 0) now.clear = room[now.i];
  goal.copy(PLACES[now.i].at).setLength(now.clear);
}

function follow(p, dt) {
  const cam = S.three.camera;
  if ((st.restT += dt) > REST) {
    const k = Math.min(1, dt * 3);
    st.offYaw -= st.offYaw * k; st.offPitch -= st.offPitch * k;
  }
  // The head, eased: their snapshots come 20 times a second
  want.copy(p.pos).y += eyes(p);
  if (head.distanceTo(want) > JUMP) st.fresh = true;
  if (st.fresh) { head.copy(want); st.yaw = p.yaw; st.pitch = p.pitch; }
  head.lerp(want, Math.min(1, dt * 14));
  st.yaw += U.angDiff(p.yaw, st.yaw) * Math.min(1, dt * 10);
  st.pitch = U.lerp(st.pitch, p.pitch, Math.min(1, dt * 10));

  choose(p, dt);
  if (st.fresh) at.copy(goal);
  st.fresh = false;
  const gap = want.subVectors(goal, at).length();
  if (gap < 0.1) now.quick = false;
  const hurry = now.quick || goal.length() < at.length();
  if (gap > 1e-4) at.addScaledVector(want, hurry ? Math.min(1, IN * dt / gap) : Math.min(dt * 5, OUT * dt / gap));

  const yaw = st.yaw + st.offYaw, pitch = pitchOf(st.pitch);
  axes(yaw, pitch);
  const clear = reach(head, at);      // (whatever was foreseen, never through a wall)
  at.multiplyScalar(clear);
  cam.position.copy(head).addScaledVector(way, clear);
  if (Math.abs(cam.fov - Config.settings.fov) > 0.01) { cam.fov = Config.settings.fov; cam.updateProjectionMatrix(); }
  // Beside them it turns in a little, or they'd be out of the picture
  const side = Math.atan2(at.x, at.z);
  seen.yaw = yaw + Math.sign(side) * Math.max(0, Math.abs(side) - ASIDE);
  cam.rotation.set(pitch, seen.yaw, 0);
  Sfx.setListener(cam.position, seen.yaw);
  // (Net.update sets both again every frame) The card names them, so no tag in the middle of the view
  p.sprite.visible = false;
  if (at.length() < TOO_CLOSE) p.group.visible = false;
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
