/**
 * Remote players: the 3D stand-ins for other people in the room.
 *
 * An avatar is created from the first `state` message of a peer and then follows
 * its snapshots with smoothing (position/yaw lerp at 20 Hz input). Its hit meshes
 * carry `userData.ownerPeer`, which is how Player's gunfire knows it hit a person
 * (and sends a `hit` message) instead of a bot. A downed zombies player lies on
 * the ground like a fallen one until revived.
 */
import * as THREE from 'three';
import { Characters } from '../characters/characters.js';
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';

/** Floating callsign above the avatar. */
function makeNameSprite(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(12, 14, 17, 0.78)'; ctx.fillRect(16, 12, 224, 40);
  ctx.strokeStyle = '#3fb27f'; ctx.lineWidth = 3; ctx.strokeRect(16, 12, 224, 40);
  ctx.fillStyle = '#eceef0'; ctx.font = '600 24px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(text, 128, 40);
  const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  spr.scale.set(1.55, 0.39, 1); spr.position.y = 2.15;
  return spr;
}

/** Primary weapons a remote avatar may hold (anything else shows an M4). */
function avatarWeapon(id) {
  const w = Config.WEAPONS[id];
  return w && !w.isMelee && w.slot === 1 ? id : 'm4a1';
}

/** Create the avatar for peer `id` from its first state message and add it to `scene`. */
export function createRemotePlayer(scene, id, state) {
  const weaponId = avatarWeapon(state.weaponId);
  const group = Characters.create('A', weaponId, 1);
  group.add(makeNameSprite(state.name));
  scene.add(group);
  const pos = new THREE.Vector3(state.x, state.y, state.z);
  const p = {
    id, name: state.name, team: state.team, weaponId, group,
    rig: group.userData.rig, hitMeshes: group.userData.hitMeshes,
    pos, targetPos: pos.clone(), vel: new THREE.Vector3(),
    yaw: state.yaw, targetYaw: state.yaw, pitch: 0, crouch: 0, lean: 0, targetLean: 0,
    dead: state.dead, deathT: 0, lastSeen: U.now(), kills: 0, deaths: 0,
    mode: state.mode, down: false, score: 0, inMatch: state.inMatch
  };
  for (const hm of p.hitMeshes) hm.userData.ownerPeer = p;
  return p;
}

export function removeRemotePlayer(scene, p) {
  p.group.children.forEach((c) => { if (c.isSprite) { c.material.map.dispose(); c.material.dispose(); } });
  Characters.dispose(p.group);
}

/** Apply a (sanitised) state snapshot. */
export function applyState(p, s) {
  p.lastSeen = U.now();
  p.targetPos.set(s.x, s.y, s.z);
  p.targetYaw = s.yaw; p.pitch = s.pitch; p.crouch = s.crouch ? 1 : 0; p.targetLean = s.lean || 0;
  if ((s.dead || s.down) && !(p.dead || p.down)) p.deathT = 0;
  p.dead = s.dead; p.down = s.down; p.team = s.team;
  p.name = s.name;
  p.kills = s.kills; p.deaths = s.deaths; p.score = s.score;
  p.mode = s.mode; p.inMatch = s.inMatch;
}

const _prev = new THREE.Vector3();
/** Smooth toward the latest snapshot and animate the rig. */
export function animateRemotePlayer(p, dt) {
  _prev.copy(p.pos);
  p.pos.lerp(p.targetPos, Math.min(1, dt * 14));
  p.yaw += U.angDiff(p.targetYaw, p.yaw) * Math.min(1, dt * 14);
  p.lean = U.lerp(p.lean, p.targetLean, Math.min(1, dt * 12));
  p.vel.subVectors(p.pos, _prev).multiplyScalar(1 / Math.max(dt, 1e-4));
  p.group.position.copy(p.pos); p.group.rotation.y = p.yaw;
  const fallen = p.dead || p.down;
  if (fallen) p.deathT += dt;
  const speed = Math.hypot(p.vel.x, p.vel.z);
  const moveAng = speed > 0.3 ? U.angDiff(Math.atan2(-p.vel.x, -p.vel.z), p.yaw) : 0;
  Characters.animate(p.rig, dt, { speed, moveAng, crouch: p.crouch, lean: p.lean, pitch: p.pitch, dead: fallen, deathT: p.deathT, deathStyle: p.down ? 2 : 0 });
}
