/**
 * The sticky charge: how it flies, what it holds on to and its beeps (numbers: sticky-rules.js, model:
 * effects/sticky-model.js). Effects keeps it among the grenades and counts its fuse; Match sets it off.
 *
 * The thrower's client says who it sticks to, as it says whom a bullet hits. The others fly their copy, which stops at
 * the first wall and waits there: the `stick` message (a `nade`) then puts it where it really is, on whom and on which
 * part of the body, and only that starts its beeps. On a person it follows the body part, on a bomb car the car.
 * If what holds it goes (the window breaks, the person leaves or spawns again) it falls, and may stick again.
 *
 * API
 *   arm(grenade, from)     a charge just thrown: ours when `from` (where the throw starts, the camera) is given
 *   onStick(grenade, msg)  another player's stuck
 *   victim(grenade)        the bot, player or car that wears it, or null
 *   normal(grenade)        which way is out of what it sticks to (up while it flies)
 */
import * as THREE from 'three';
import { MSG } from '@shared/protocol.js';
import { Sfx } from '../audio/sfx.js';
import { Bots } from '../bots/bots.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { setLamp } from '../effects/sticky-model.js';
import { Net } from '../net/net.js';
import { Player } from '../player/player.js';
import { UI } from '../ui/index.js';
import { World } from '../world/index.js';
import { BombCar } from './bomb-car.js';
import { STICKY, beepGap } from './sticky-rules.js';

const UP = new THREE.Vector3(0, 1, 0);
const LAMP = 0.06;          // s the lamp stays lit at each beep
const raycaster = new THREE.Raycaster();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _dir = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();

/** Whoever a `stick` names. 'me': ourselves, or our own bomb car, which have no body here for it to sit on. */
function find(what, id) {
  if (what === 'bot') { const b = Bots.byId(id); return b && Bots.list.includes(b) ? b : null; }
  if (id === Net.selfId()) return 'me';
  if (what === 'car') return BombCar.others().find((c) => c.owner === id) ?? null;
  const p = Net.peers.get(id);
  return p?.inMatch ? p : null;
}

function place(g, point, normal) {
  g.mesh.position.copy(point);
  g.mesh.quaternion.setFromUnitVectors(UP, normal);
  g.normal.copy(normal);
}

/** Keep it on what holds it; false when that is gone. */
function follow(g) {
  const h = g.hold;
  if (!h.what) return !h.pane || h.pane.move;
  const who = find(h.what, h.id);
  if (!who) return false;
  if (who === 'me') {
    const P = S.player, car = h.what === 'car' ? BombCar.mine() : null;
    if (h.what === 'car' && !car) return false;
    if (P.dead) h.died = true; else if (h.died) return false;
    if (car) g.mesh.position.copy(car.pos).y += 0.3;
    else if (!P.dead) g.mesh.position.set(P.pos.x, P.pos.y + (P.prone ? Config.PHYS.chestProne : 1.1), P.pos.z);
    return true;
  }
  if (who.dead) h.died = true; else if (h.died) return false;   // (it stays on the fallen, not on who spawns again)
  const part = who.hitMeshes[h.part];
  if (!part) return false;
  part.updateWorldMatrix(true, false);
  part.matrixWorld.decompose(_a, _q, _s);
  g.mesh.position.copy(h.at).applyMatrix4(part.matrixWorld);
  place(g, g.mesh.position, _dir.copy(h.out).applyQuaternion(_q));
  return true;
}

function drop(g) {
  g.hold = null;
  g.mesh.visible = true;
  g.mesh.position.addScaledVector(g.normal, 0.05);
  g.vel.set(0, 0, 0);
}

/** It holds on to something: the fuse starts, the first time. */
function hold(g, h) {
  g.hold = h;
  g.vel.set(0, 0, 0);
  if (!g.set) { g.set = true; g.fuse = STICKY.fuse; g.beep = 0.12; }
  Sfx.play('sticky_set', { pos: g.mesh.position, body: !!h.what });
}

/** The nearest person or car on the way from _a, before `dist`. */
function bodyOnTheWay(dist) {
  raycaster.set(_a, _dir); raycaster.far = dist;
  return raycaster.intersectObjects(Player.hitTargets(), false)[0] ?? null;
}

/** What it can stick to on the way: what stops a bullet, and whole windows. */
function wallOnTheWay(dist) {
  const solid = World.raycast(_a, _dir, dist, true);
  const wall = solid && { dist: solid.dist, point: solid.point.clone(), normal: solid.normal.clone(), pane: null };
  const w = World.raycast(_a, _dir, wall ? wall.dist : dist, 'move');
  return w && w.surface === 'glass' ? { dist: w.dist, point: w.point.clone(), normal: w.normal.clone(), pane: w.collider } : wall;
}

function fly(g, dt) {
  const at = g.mesh.position;
  g.vel.y -= STICKY.gravity * dt;
  _a.copy(g.from ?? at); g.from = null;
  _b.copy(at).addScaledVector(g.vel, dt);
  _dir.subVectors(_b, _a);
  const len = _dir.length();
  if (len < 1e-5) return;
  _dir.multiplyScalar(1 / len);
  const body = g.mine && S.game.phase === 'playing' ? bodyOnTheWay(len) : null, wall = wallOnTheWay(len);
  if (body && (!wall || body.distance < wall.dist)) { stickToBody(g, body); return; }
  if (wall) {
    place(g, wall.point.addScaledVector(wall.normal, 0.003), wall.normal);
    // (a copy of someone else's waits for their word: it may have met a person on the way here)
    if (g.mine || g.set) { hold(g, { pane: wall.pane }); tell(g); } else { g.hold = { pane: null }; }
    return;
  }
  at.copy(_b);
  g.mesh.rotation.x += g.spin.x * dt; g.mesh.rotation.z += g.spin.z * dt;
}

function stickToBody(g, hit) {
  const part = hit.object, ud = part.userData, who = ud.ownerBot || ud.ownerPeer || ud.ownerCar;
  part.matrixWorld.decompose(_b, _q, _s);
  const out = hit.face.normal.clone();
  place(g, hit.point, _b.copy(out).applyQuaternion(_q));
  hold(g, {
    what: ud.ownerBot ? 'bot' : ud.ownerPeer ? 'peer' : 'car', id: ud.ownerCar ? who.owner : who.id,
    part: who.hitMeshes.indexOf(part), at: part.worldToLocal(hit.point.clone()), out, died: false
  });
  UI.hitmarker(false, false);
  tell(g);
}

function tell(g) {
  if (!g.mine) return;
  const h = g.hold, p = g.mesh.position, n = h.what ? h.out : g.normal;
  Net.send({
    type: MSG.NADE, ev: 'stick', id: g.id, kind: 'sticky', x: p.x, y: p.y, z: p.z, nx: n.x, ny: n.y, nz: n.z,
    ...(h.what ? { what: h.what, on: h.id, part: h.part, ox: h.at.x, oy: h.at.y, oz: h.at.z } : {})
  });
}

function onStick(g, msg) {
  const normal = new THREE.Vector3(msg.nx, msg.ny, msg.nz);
  if (normal.lengthSq() < 0.5) normal.copy(UP);
  normal.normalize();
  g.mesh.visible = true;
  place(g, _b.set(msg.x, msg.y, msg.z), normal);
  if (!msg.what) {
    // the window it is on, if it is one, so that it falls with it here too
    _a.copy(_b).addScaledVector(normal, 0.05); _dir.copy(normal).negate();
    hold(g, { pane: wallOnTheWay(0.1)?.pane ?? null });
    return;
  }
  hold(g, { what: msg.what, id: msg.on, part: msg.part, at: new THREE.Vector3(msg.ox, msg.oy, msg.oz), out: normal.clone(), died: false });
  if (find(msg.what, msg.on) !== 'me') return;
  g.mesh.visible = false;   // (it would fill the view)
  UI.toast(msg.what === 'car' ? 'Sticky charge on your car!' : 'Sticky charge on you!');
}

function tick(g, dt) {
  g.lamp -= dt; g.beep -= dt;
  if (g.beep <= 0 && g.fuse > 0) {
    g.beep = beepGap(g.fuse); g.lamp = LAMP;
    Sfx.play('sticky_beep', { pos: g.mesh.visible ? g.mesh.position : null });
  }
  setLamp(g.mesh, g.lamp > 0);
}

function step(g, dt) {
  if (g.hold && !follow(g)) drop(g);
  if (!g.hold) fly(g, dt);
  if (g.set) tick(g, dt);
}

function arm(g, from = null) {
  Object.assign(g, { step, mine: !!from, from: from?.clone() ?? null, hold: null, set: false, beep: 0, lamp: 0, normal: UP.clone() });
}

function victim(g) {
  if (!g.hold?.what) return null;
  const who = find(g.hold.what, g.hold.id);
  return who === 'me' ? null : who;
}

export const Sticky = { arm, onStick, victim, normal: (g) => g.normal };
