/**
 * Remote players: the 3D stand-ins for other people in the room.
 *
 * An avatar is created from the first `state` message of a peer and then follows
 * its snapshots with smoothing (position/yaw lerp at 20 Hz input). Its hit meshes
 * carry `userData.ownerPeer`, which is how Player's gunfire knows it hit a person
 * (and sends a `hit` message) instead of a bot. A downed zombies player lies on
 * the ground like a fallen one until revived. The avatar holds the weapon the peer
 * has out (state.weaponId: primaries, pistols, the knife, the shuriken); a switch
 * rebuilds the character, since its arms are baked round the gun's grips.
 */
import * as THREE from 'three';
import { Characters } from '../characters/characters.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';

/** Floating callsign above the avatar. */
function makeNameSprite(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(12, 14, 17, 0.78)'; ctx.fillRect(16, 12, 224, 40);
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.strokeRect(16, 12, 224, 40);
  ctx.fillStyle = '#eceef0'; ctx.font = '600 24px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(text, 128, 40, 212);
  const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  spr.scale.set(1.55, 0.39, 1); spr.position.y = 2.15;
  return spr;
}

/** The weapon an avatar shows: the peer's own if the game knows it (an unknown id shows an M4). */
function avatarWeapon(id) {
  return Object.prototype.hasOwnProperty.call(Config.WEAPONS, id) ? id : 'm4a1';
}

/** Build (or rebuild) p's character holding p.weaponId, in place of the old one. */
function buildAvatar(p, parent, sprite) {
  const old = p.group;
  const group = Characters.create('A', p.weaponId, 1);
  group.add(sprite);
  if (old) {
    group.position.copy(old.position); group.rotation.copy(old.rotation); group.visible = old.visible;
    // carry the gait phase over, so a switch doesn't make the legs jump
    group.userData.rig.phase = p.rig.phase; group.userData.rig.hipYaw = p.rig.hipYaw;
    parent.remove(old);
    old.remove(sprite);
    Characters.dispose(old);
  }
  parent.add(group);
  p.group = group; p.rig = group.userData.rig; p.hitMeshes = group.userData.hitMeshes;
  for (const hm of p.hitMeshes) hm.userData.ownerPeer = p;
}

/** Create the avatar for peer `id` from its first state message and add it to `scene`. */
export function createRemotePlayer(scene, id, state) {
  const weaponId = avatarWeapon(state.weaponId);
  const pos = new THREE.Vector3(state.x, state.y, state.z);
  const p = {
    id, name: state.name, team: state.team, weaponId, group: null, rig: null, hitMeshes: [], sprite: makeNameSprite(state.name, state.mode === 'zm' ? '#3fb27f' : '#f26464'),   // team-mate or opponent, as on the minimap
    pos, targetPos: pos.clone(), vel: new THREE.Vector3(),
    yaw: state.yaw, targetYaw: state.yaw, pitch: 0, crouch: 0, lean: 0, targetLean: 0,
    dead: state.dead, deathT: 0, lastSeen: U.now(), kills: 0, deaths: 0,
    mode: state.mode, down: false, hp: state.hp, score: 0, inMatch: state.inMatch
  };
  buildAvatar(p, scene, p.sprite);
  return p;
}

export function removeRemotePlayer(scene, p) {
  p.group.children.forEach((c) => { if (c.isSprite) { c.material.map.dispose(); c.material.dispose(); } });
  Characters.dispose(p.group);
}

/** Further than anyone gets between two snapshots (metres). */
const SNAP = 6;
/** Apply a (sanitised) state snapshot. */
export function applyState(p, s) {
  p.lastSeen = U.now();
  p.targetPos.set(s.x, s.y, s.z);
  if (p.pos.distanceTo(p.targetPos) > SNAP) { p.pos.copy(p.targetPos); p.yaw = s.yaw; }   // a spawn: don't slide across the map
  p.targetYaw = s.yaw; p.pitch = s.pitch; p.crouch = s.crouch ? 1 : 0; p.targetLean = s.lean || 0;
  if ((s.dead || s.down) && !(p.dead || p.down)) p.deathT = 0;
  p.dead = s.dead; p.down = s.down; p.team = s.team;
  p.name = s.name;
  p.kills = s.kills; p.deaths = s.deaths; p.score = s.score;
  p.mode = s.mode; p.inMatch = s.inMatch; p.hp = s.hp;
  const w = avatarWeapon(s.weaponId);
  if (w !== p.weaponId && p.group.parent) { p.weaponId = w; buildAvatar(p, p.group.parent, p.sprite); }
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
  p.sprite.position.y = fallen ? 0.8 : 2.15;   // over the body when down
  p.sprite.visible = !p.dead;                  // no tag on a corpse
  // up close the tag would fill the screen: within 5 m it keeps the same size on screen
  const near = U.clamp(S.three.camera.position.distanceTo(p.pos) / 5, 0.3, 1);
  p.sprite.scale.set(1.55 * near, 0.39 * near, 1);
  const speed = Math.hypot(p.vel.x, p.vel.z);
  const moveAng = speed > 0.3 ? U.angDiff(Math.atan2(-p.vel.x, -p.vel.z), p.yaw) : 0;
  Characters.animate(p.rig, dt, { speed, moveAng, crouch: p.crouch, lean: p.lean, pitch: p.pitch, dead: fallen, deathT: p.deathT, deathStyle: p.down ? 2 : 0 });
}
