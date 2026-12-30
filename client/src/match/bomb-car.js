/* ==========================================================================
 * BombCar — the bomb car, a killstreak reward (free-for-all only)
 * --------------------------------------------------------------------------
 * A small radio-controlled car that its driver steers up to people and blows up. While it is out
 * the driver's soldier stands still, can be killed (which ends the drive without a blast), and the
 * camera follows the car. It blows up by itself after TIME seconds.
 *
 * Every player runs their own car: where it is, its health, and its blast (Match.explosion, as with
 * a grenade). The others get a `car` message 20 times a second (shared/protocol.js) and draw it from
 * that alone, so one who joins late has it at the next message. They shoot it by telling its driver,
 * and a car goes away with its driver, or when nothing is heard of it for SILENCE seconds.
 *
 * Bots neither earn it nor shoot at it.
 *
 * API
 *   init(scene)                 the first model, built before the first draws are made (world/warm.js)
 *   deploy()                    puts the car down in front of the soldier (P.carReady; the `bombcar` key)
 *   detonate()                  blows ours up
 *   end()                       takes ours away without a blast
 *   clear()                     no cars at all (a match starts, ends or is left)
 *   look(dx, dy)                the mouse, while driving
 *   update(dt)                  every frame, after Player and Net: driving, the others' cars, the camera
 *   onNet(from, msg, peer)      a `car` message
 *   blast(pos, radius, damage, friendly)   an explosion of ours reaches the cars round it (friendly: not our own)
 *   others()                    the others' cars: { pos, hitMeshes }; each hit mesh has userData.ownerCar
 *   hit(car, dmg)               we hit one of them
 *   view()                      { pos, yaw } of ours for the minimap and the hits we take, null when not driving
 *   dots()                      the cars (and, while driving, our soldier) on the minimap
 *   mine()                      ours, for tests: { id, pos, yaw, speed, hp, soldier (our own is drawn) } | null
 * ========================================================================== */
import * as THREE from 'three';
import { CAR_HP, MSG } from '@shared/protocol.js';
import { Sfx } from '../audio/sfx.js';
import { Characters } from '../characters/characters.js';
import { Config } from '../core/config.js';
import { Input } from '../core/input.js';
import { Keybinds } from '../core/keybinds.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Effects } from '../effects/effects.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { World } from '../world/index.js';
import { Armoury } from './armoury.js';
import { createBombCar } from './bomb-car-model.js';
import { Match } from './match.js';

const P = S.player, G = S.game;
const TIME = 20;                               // seconds until it blows up by itself
const BLAST = { radius: 7.5, damage: 200 };    // kills a player with 100 health within 2.5 m (server/src/hit-limits.js has its share against players)
const RADIUS = 0.22, HEIGHT = 0.3;
const STEP = 0.28;                             // it climbs kerbs and stairs, not the 0.56 m ledges a soldier does
const MAX_MOVE = 0.1;                          // metres per collision test: a small body goes through walls sooner
const FORWARD = 8, REVERSE = 4, ACCEL = 15, BRAKE = 28, ROLL = 7;   // m/s, m/s²
const TURN = 3.3;                              // rad/s
const JUMP = 6;                                // m/s upwards: about 0.85 m high
const SYNC = 0.05, SILENCE = 3, SNAP = 4;
const BOOM = { up: 0.42, len: 2.5, pitch: -0.3, gap: 0.22 };   // the camera: over the car, behind it, looking down

let scene = null;
let body = null;                   // our soldier, drawn while the camera is away from his eyes
let car = null;                    // ours: { id, model, motor, pos, vel, yaw, speed, steer, grounded, jumpHeld, hp, sentAt }
const theirs = new Map();          // peer id -> { id, owner, model, motor, pos, target, yaw, targetYaw, speed, steer, seen, hitMeshes }
const spare = [];                  // models not in use
let seq = Math.floor(Math.random() * 9e6);
const cam = { yaw: 0, pitch: 0, rest: 0, len: 0 };   // where the mouse has turned it from its place, and how far back it is
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _right = new THREE.Vector3(), _up = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------
// Models
// ------------------------------------------------------------------
function build() {
  const model = createBombCar();
  model.rotation.order = 'YXZ';
  model.userData.warm = true;
  model.visible = false;
  scene.add(model);
  return model;
}
function init(s) { scene = s; spare.push(build()); }

function show(pos, yaw) {
  const model = spare.pop() ?? build();
  model.position.copy(pos); model.rotation.set(0, yaw, 0);
  model.visible = true;
  model.updateMatrixWorld(true);
  return model;
}
function hide(c) {
  c.motor.stop();
  c.model.visible = false;
  spare.push(c.model);
}

/** Puts the model where its car is: eased over steps, the nose following the slope. */
function pose(c, dt) {
  const at = c.model.position, y = at.y, run = Math.hypot(c.pos.x - at.x, c.pos.z - at.z);
  at.set(c.pos.x, Math.abs(c.pos.y - y) > 1 ? c.pos.y : U.lerp(y, c.pos.y, 1 - Math.exp(-18 * dt)), c.pos.z);
  const slope = run > 0.01 ? U.clamp(Math.atan2(at.y - y, run), -0.5, 0.5) * Math.sign(c.speed || 1) : 0;
  c.model.rotation.set(U.lerp(c.model.rotation.x, slope, 1 - Math.exp(-12 * dt)), c.yaw, 0);
  c.model.userData.animate(dt, c.speed, c.steer);
  c.motor.set(at, c.speed);
}

function pop(pos) {
  _a.copy(pos).y += 0.15;
  Effects.impact(_a, UP, 'metal', { decal: false });
  Effects.sparks(_a, UP, 0xffc060, 14);
  Sfx.carPop(_a.clone());
}

// ------------------------------------------------------------------
// Ours
// ------------------------------------------------------------------
/** A clear place on the ground in front of the soldier, or null. */
function room() {
  for (const turn of [0, 0.5, -0.5, 1, -1]) {
    for (const far of [1, 0.7]) {
      const yaw = P.yaw + turn;
      _b.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      _a.set(P.pos.x, P.pos.y + 0.32, P.pos.z);
      if (World.raycast(_a, _b, far + RADIUS, 'move')) continue;   // a wall, or a ledge too high for it, between us
      const pos = P.pos.clone().addScaledVector(_b, far);
      const { minX, maxX, minZ, maxZ } = World.bounds;
      if (pos.x < minX + 0.4 || pos.x > maxX - 0.4 || pos.z < minZ + 0.4 || pos.z > maxZ - 0.4) continue;
      const { x, z } = pos;
      World.resolveMovement(pos, RADIUS, HEIGHT, 0, STEP);
      if (Math.hypot(pos.x - x, pos.z - z) < 0.02) return pos;
    }
  }
  return null;
}

/** Our soldier as the others see him, where he stands. Not while he is between the camera and the car. */
function showBody(dt) {
  if (!body) {
    const slot = P.slots[P.activeSlot], id = slot?.id ?? 'm4a1';
    body = Characters.create('A', id, 1, slot?.look || Armoury.look(id));
    scene.add(body);
  }
  body.position.copy(P.pos); body.rotation.y = P.yaw;
  const c = S.three.camera.position, x = car.pos.x - c.x, z = car.pos.z - c.z;
  const k = U.clamp(((P.pos.x - c.x) * x + (P.pos.z - c.z) * z) / (x * x + z * z || 1), 0, 1);
  body.visible = Math.hypot(c.x + x * k - P.pos.x, c.z + z * k - P.pos.z) > 0.6 || Math.abs(c.y - P.pos.y - 0.9) > 1.6;
  Characters.animate(body.userData.rig, dt, { speed: 0, crouch: P.crouching ? 1 : 0, prone: P.prone, lean: P.leanAmt, pitch: P.pitch });
}

function deploy() {
  if (!P.carReady || car || P.dead || P.noclip || P.throwT > 0 || G.phase !== 'playing' || G.mode !== 'FFA') return;
  const pos = P.grounded ? room() : null;
  if (!pos) { UI.banner('No room for the car', 'Face some open ground'); return; }
  P.carReady = false;
  P.carUntil = G.clock + TIME;
  seq = (seq + 1) % 9999999;
  car = { id: seq, model: show(pos, P.yaw), motor: Sfx.carMotor(), pos, vel: new THREE.Vector3(), yaw: P.yaw, speed: 0, steer: 0, grounded: true, jumpHeld: Input.held('jump'), hp: CAR_HP, sentAt: 0 };
  Object.assign(cam, { yaw: 0, pitch: 0, rest: 0, len: 0.6 });
  Player.setDriving(true);
  send('move');
}

function send(ev) {
  car.sentAt = U.now();
  const { x, y, z } = car.pos;
  Net.send({ type: MSG.CAR, ev, id: car.id, x, y, z, yaw: Math.atan2(Math.sin(car.yaw), Math.cos(car.yaw)), v: car.speed, st: car.steer });
}

/** Ours is no more: the camera and the controls are the soldier's again. */
function end(ev = 'gone') {
  if (!car) return;
  send(ev);
  hide(car);
  if (body) { Characters.dispose(body); body = null; }
  car = null;
  P.carUntil = 0;
  Player.setDriving(false);
  UI.drive(null);
  // (now, not at the next frame: a blast is heard and felt from where the soldier is, and a death is seen from there)
  const c = S.three.camera;
  c.position.set(P.pos.x, P.smoothY + (P.prone ? Config.PHYS.eyeProne : P.crouching ? Config.PHYS.eyeCrouch : Config.PHYS.eyeStand), P.pos.z);
  c.rotation.set(P.pitch, P.yaw, 0);
  Sfx.setListener(c.position, P.yaw);
}

function detonate() {
  if (!car) return;
  const pos = car.pos.clone();
  pos.y += 0.15;
  end();
  Match.explosion(pos, { ...BLAST, weaponName: 'Bomb car', kind: 'air' });
}

function hurt(dmg) {
  if (!car) return;
  car.hp -= dmg;
  Effects.sparks(_a.copy(car.pos).setY(car.pos.y + 0.15), UP, 0xffc060, 8);
  if (car.hp > 0) return;
  const pos = car.pos.clone();
  end('pop');
  pop(pos);
  UI.banner('Bomb car destroyed', 'Shot down');
}

function look(dx, dy) {
  const k = 0.0021 * Config.settings.sensitivity;
  cam.yaw -= dx * k;
  cam.pitch = U.clamp(cam.pitch - dy * k * (Config.settings.invertY ? -1 : 1), -0.9, 0.7);
  cam.rest = 0;
}

const approach = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

function drive(dt) {
  const gas = (Input.held('forward') ? 1 : 0) - (Input.held('back') ? 1 : 0);
  const steer = (Input.held('right') ? 1 : 0) - (Input.held('left') ? 1 : 0);
  car.steer = approach(car.steer, steer, dt * 9);
  if (car.grounded) {
    const want = gas > 0 ? FORWARD : gas < 0 ? -REVERSE : 0;
    car.speed = approach(car.speed, want, dt * (!gas ? ROLL : car.speed * gas < 0 ? BRAKE : ACCEL));
    // it turns with its wheels, and a little on the spot when pushing against something
    const grip = Math.max(Math.min(1, Math.abs(car.speed) / 2.5), gas ? 0.45 : 0);
    car.yaw -= car.steer * TURN * grip * (car.speed < 0 || (!car.speed && gas < 0) ? -1 : 1) * dt;
    car.vel.x = -Math.sin(car.yaw) * car.speed; car.vel.z = -Math.cos(car.yaw) * car.speed;
  }
  // one jump a press; in the air it keeps its speed and direction
  const jump = Input.held('jump');
  if (jump && !car.jumpHeld && car.grounded) { car.vel.y = JUMP; car.grounded = false; }
  car.jumpHeld = jump;

  const { minX, maxX, minZ, maxZ } = World.bounds, x = car.pos.x, z = car.pos.z;
  const n = Math.min(12, Math.max(1, Math.ceil(Math.max(Math.hypot(car.vel.x, car.vel.z), Math.abs(car.vel.y)) * dt / MAX_MOVE))), h = dt / n;
  for (let i = 0; i < n; i++) {
    car.vel.y -= Config.PHYS.gravity * h;
    car.pos.addScaledVector(car.vel, h);
    const was = car.grounded, r = World.resolveMovement(car.pos, RADIUS, HEIGHT, car.vel.y, STEP);
    car.vel.y = r.velY; car.grounded = r.grounded;
    // down stairs and slopes it stays on the ground
    if (was && !r.grounded && car.vel.y <= 0 && car.pos.y - r.floorY <= STEP) { car.pos.y = r.floorY; car.vel.y = 0; car.grounded = true; }
    car.pos.x = U.clamp(car.pos.x, minX + 0.4, maxX - 0.4);
    car.pos.z = U.clamp(car.pos.z, minZ + 0.4, maxZ - 0.4);
  }
  // A wall takes the speed it stopped
  const went = ((car.pos.x - x) * -Math.sin(car.yaw) + (car.pos.z - z) * -Math.cos(car.yaw)) / dt;
  if (car.grounded && Math.abs(went) < Math.abs(car.speed)) car.speed = went * car.speed > 0 ? went : 0;
}

/** Behind and above the car, as far back as the walls allow (the middle and four corners round it must be clear). */
function follow(dt) {
  const c = S.three.camera;
  if ((cam.rest += dt) > 0.8 && Math.abs(car.speed) > 1) {
    const k = Math.min(1, dt * 3.5);
    cam.yaw -= cam.yaw * k; cam.pitch -= cam.pitch * k;
  }
  const yaw = car.yaw + cam.yaw, pitch = U.clamp(BOOM.pitch + cam.pitch, -1.3, 0.35);
  _b.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));   // from the car to the camera
  _right.set(Math.cos(yaw), 0, -Math.sin(yaw)); _up.crossVectors(_b, _right);
  _a.copy(car.model.position); _a.y += 0.12;
  // (the point it looks over may itself be under something low)
  const roof = World.raycast(_a, UP, BOOM.up - 0.12 + BOOM.gap, 'view');
  _a.y += roof ? Math.max(0, Math.min(BOOM.up - 0.12, roof.dist - BOOM.gap)) : BOOM.up - 0.12;
  let len = BOOM.len;
  for (let i = 0; i < 5; i++) {
    _c.copy(_a);
    if (i) _c.addScaledVector(_right, i & 1 ? 0.14 : -0.14).addScaledVector(_up, i > 2 ? 0.1 : -0.1);
    const hit = World.raycast(_c, _b, BOOM.len + BOOM.gap, 'view');
    if (hit) len = Math.min(len, hit.dist - BOOM.gap);
  }
  len = Math.max(0.05, len);
  cam.len = len < cam.len ? len : U.lerp(cam.len, len, Math.min(1, dt * 6));   // in at once, out gently
  c.position.copy(_a).addScaledVector(_b, cam.len);
  const shake = Effects.shake();
  if (shake > 0) c.position.add(_d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(shake * 0.06));
  c.rotation.set(pitch, yaw, 0);
  if (Math.abs(c.fov - Config.settings.fov) > 0.01) { c.fov = Config.settings.fov; c.updateProjectionMatrix(); }
  Sfx.setListener(c.position, yaw);
}

function updateMine(dt) {
  if (P.dead || G.phase !== 'playing' || G.mode !== 'FFA') { end(); return; }
  if (G.clock >= P.carUntil) { detonate(); return; }
  drive(dt);
  pose(car, dt);
  follow(dt);
  showBody(dt);
  if (U.now() - car.sentAt >= SYNC) send('move');
  const k = Keybinds.name;
  UI.drive({
    left: P.carUntil - G.clock, hp: car.hp,
    keys: `${k('forward')} ${k('left')} ${k('back')} ${k('right')} drive · ${k('jump')} jump · ${k('fire')} or ${k('bombcar')} blow it up`
  });
}

// ------------------------------------------------------------------
// The others'
// ------------------------------------------------------------------
function drop(owner) {
  const c = theirs.get(owner);
  if (!c) return;
  theirs.delete(owner);
  hide(c);
}

function onNet(from, msg, peer) {
  if (msg.ev === 'hit') { if (car && car.id === msg.id) hurt(msg.dmg); return; }
  if (G.mode !== 'FFA' || (G.phase !== 'playing' && G.phase !== 'ending')) return;
  let c = theirs.get(from);
  if (msg.ev !== 'move') {
    if (msg.ev === 'pop' && c) pop(_c.set(msg.x, msg.y, msg.z));
    drop(from);
    return;
  }
  if (peer.dead) return;   // (their death got here first)
  if (c && c.id !== msg.id) { drop(from); c = null; }
  if (!c) {
    const pos = new THREE.Vector3(msg.x, msg.y, msg.z), model = show(pos, msg.yaw);
    c = { id: msg.id, owner: from, model, motor: Sfx.carMotor(), pos, target: pos.clone(), yaw: msg.yaw, targetYaw: msg.yaw, speed: 0, steer: 0, seen: 0, hitMeshes: model.userData.hitMeshes };
    c.hitMeshes.forEach((m) => { m.userData.ownerCar = c; });
    theirs.set(from, c);
  }
  c.target.set(msg.x, msg.y, msg.z); c.targetYaw = msg.yaw; c.speed = msg.v; c.steer = msg.st; c.seen = U.now();
  if (c.pos.distanceTo(c.target) > SNAP) c.pos.copy(c.target);
}

function updateTheirs(dt) {
  if (!theirs.size) return;
  const here = Net.matchPeers();
  for (const [owner, c] of theirs) {
    if (U.now() - c.seen > SILENCE || !here.some((p) => p.id === owner && !p.dead)) { drop(owner); continue; }
    const k = 1 - Math.exp(-16 * dt);
    c.pos.lerp(c.target, k);
    c.yaw += U.angDiff(c.targetYaw, c.yaw) * k;
    pose(c, dt);
  }
}

function hit(c, dmg) {
  if (theirs.get(c.owner) !== c) return;
  Net.send({ type: MSG.CAR, ev: 'hit', to: c.owner, id: c.id, dmg: U.clamp(Math.round(dmg), 1, CAR_HP) });
  UI.hitmarker(false, false);
  Sfx.play('hit');
}

function blast(pos, radius, damage, friendly) {
  _c.copy(pos).y += 0.35;
  const share = (c) => {
    _d.copy(c.pos).y += 0.15;
    const d = _d.distanceTo(pos);
    return d < radius && World.lineClear(_c, _d) ? damage * Math.pow(1 - d / radius, 0.7) : 0;
  };
  [...theirs.values()].forEach((c) => { const dmg = share(c); if (dmg >= 1) hit(c, dmg); });
  const own = car && !friendly ? share(car) : 0;
  if (own >= 1) hurt(own);
}

// ------------------------------------------------------------------
function clear() {
  end();
  [...theirs.keys()].forEach(drop);
}

function update(dt) {
  updateTheirs(dt);
  if (car) updateMine(dt);
}

const view = () => (car ? { pos: car.pos, yaw: car.yaw + cam.yaw } : null);
function dots() {
  const list = [...theirs.values()].map((c) => ({ x: c.pos.x, z: c.pos.z, color: '#f0a020', r: 2.6 }));
  if (car) list.push({ x: P.pos.x, z: P.pos.z, color: '#ffffff', r: 3 });
  return list;
}
const mine = () => car && { id: car.id, pos: car.pos, yaw: car.yaw, speed: car.speed, hp: car.hp, soldier: !!body?.visible };

export const BombCar = { init, deploy, detonate, end, clear, look, update, onNet, blast, others: () => [...theirs.values()], hit, view, dots, mine };
