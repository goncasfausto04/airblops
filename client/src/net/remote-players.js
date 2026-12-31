/**
 * Remote players: the 3D stand-ins for other people in the room.
 *
 * An avatar is created from the first `state` message of a peer and then follows
 * its snapshots with smoothing (position/yaw lerp at 20 Hz input). Its hit meshes
 * carry `userData.ownerPeer`, which is how Player's gunfire knows it hit a person
 * (and sends a `hit` message) instead of a bot. A downed zombies player lies on
 * the ground like a fallen one until revived. The avatar holds the weapon the peer
 * has out (state.weaponId: primaries, pistols, the knife, the shuriken) as its owner
 * set it up in the Armoury (skin and attachments, from state; only what is real and
 * fits is shown), with the Mk II engraving if it is overhauled; a switch of either rebuilds the character, since its arms are baked
 * round the gun's grips (well under 1 ms: even a quick stab shows the knife). A knife's
 * stab (`swingT` set to 0 by Net) moves the arm. The name tag carries the account's level (state.lvl).
 */
import * as THREE from 'three';
import { SLOTS, fits } from '@shared/attachments.js';
import { SKINS, SKIN_GUNS } from '@shared/skins.js';
import { Sfx } from '../audio/sfx.js';
import { World } from '../world/index.js';
import { Characters } from '../characters/characters.js';
import { Config } from '../core/config.js';
import { S } from '../core/state.js';
import { U } from '../core/utils.js';
import { Weapons } from '../weapons/index.js';
import { isMk2 } from '../weapons/skins.js';

/** Floating callsign above the avatar, with the level in a box on its left (lvl 0: no account, no box). */
function makeNameSprite(text, color, lvl = 0) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(12, 14, 17, 0.78)'; ctx.fillRect(16, 12, 224, 40);
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.strokeRect(16, 12, 224, 40);
  const left = lvl ? 58 : 16;
  if (lvl) {
    ctx.fillStyle = color; ctx.fillRect(16, 12, 42, 40);
    ctx.fillStyle = '#0c0e11'; ctx.font = '700 22px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(String(lvl), 37, 40, 36);
  }
  ctx.fillStyle = '#eceef0'; ctx.font = '600 24px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(text, (left + 240) / 2, 40, 240 - left - 12);
  const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  spr.scale.set(1.55, 0.39, 1); spr.position.y = 2.15;
  return spr;
}
const tagColor = (mode) => (mode === 'zm' ? '#3fb27f' : '#f26464');   // team-mate or opponent, as on the minimap

/** The look a peer's gun is shown with: its skin and attachments if they are real and fit that gun, and the Mk II engraving; else null. */
function avatarLook(id, s) {
  const skin = SKIN_GUNS.includes(id) && Object.hasOwn(SKINS, s.skin) ? s.skin : null, look = { skin, mk2: isMk2(id, s) };
  for (const slot of SLOTS) look[slot] = s[slot] && fits(id, slot, s[slot]) ? s[slot] : null;
  return skin || look.mk2 || SLOTS.some((k) => look[k]) ? look : null;
}

/** The weapon an avatar shows: the peer's own if the game knows it (an unknown id shows an M4). */
function avatarWeapon(id) {
  return Object.prototype.hasOwnProperty.call(Config.WEAPONS, id) ? id : 'm4a1';
}

/** Build (or rebuild) p's character holding p.weaponId, in place of the old one and in its pose. */
function buildAvatar(p, parent, sprite) {
  const old = p.group;
  const group = Characters.create('A', p.weaponId, 1, p.look);
  group.add(sprite);
  if (old) {
    group.position.copy(old.position); group.rotation.copy(old.rotation); group.visible = old.visible;
    // carry the gait over, so a switch doesn't make the legs jump
    const { phase, time, hipYaw, move, speed, moveAng, fresh, hips } = p.rig, rig = group.userData.rig;
    Object.assign(rig, { phase, time, hipYaw, move, speed, moveAng, fresh });
    rig.hips.rotation.copy(hips.rotation);
    // and pose it now: the next frame's shots are tested against the hitboxes before the avatars move
    Characters.animate(rig, 0, p.pose);
    group.updateMatrixWorld(true);
    parent.remove(old);
    old.remove(sprite);
    Characters.dispose(old);
  }
  parent.add(group);
  p.group = group; p.rig = group.userData.rig; p.hitMeshes = group.userData.hitMeshes;
  for (const hm of p.hitMeshes) hm.userData.ownerPeer = p;
}

/** How long a knife's stab takes, from the hit (seconds): done before a quick stab is back at the gun. */
const SWING = 0.28;

/** Create the avatar for peer `id` from its first state message and add it to `scene`. */
export function createRemotePlayer(scene, id, state) {
  const weaponId = avatarWeapon(state.weaponId), look = avatarLook(weaponId, state);
  const pos = new THREE.Vector3(state.x, state.y, state.z);
  const p = {
    id, name: state.name, team: state.team, weaponId, look, lookKey: Weapons.lookKey(look), level: state.lvl || 0,
    group: null, rig: null, hitMeshes: [], sprite: makeNameSprite(state.name, tagColor(state.mode), state.lvl),
    pos, targetPos: pos.clone(), vel: new THREE.Vector3(),
    yaw: state.yaw, targetYaw: state.yaw, pitch: 0, crouch: state.crouch ? 1 : 0, prone: state.prone, step: state.step, lastStep: state.step, lean: 0, targetLean: 0,
    pose: {}, swingT: SWING, dead: state.dead, deathT: 0, lastSeen: U.now(), kills: 0, deaths: 0,
    mode: state.mode, down: false, hp: state.hp, score: 0, inMatch: state.inMatch,
    gg: null, match: null   // gun game: place, and which match (match/gungame.js)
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
  p.targetYaw = s.yaw; p.pitch = s.pitch; p.crouch = s.crouch ? 1 : 0; p.prone = s.prone; p.step = s.step; p.targetLean = s.lean || 0;
  if ((s.dead || s.down) && !(p.dead || p.down)) p.deathT = 0;
  p.dead = s.dead; p.down = s.down; p.team = s.team;
  if (s.name !== p.name || (s.lvl || 0) !== p.level || s.mode !== p.mode) {   // a new tag (rare: a level up, a mode change)
    const old = p.sprite, fresh = makeNameSprite(s.name, tagColor(s.mode), s.lvl);
    fresh.position.copy(old.position); fresh.scale.copy(old.scale); fresh.visible = old.visible;
    old.parent?.add(fresh); old.parent?.remove(old);
    old.material.map.dispose(); old.material.dispose();
    p.sprite = fresh;
  }
  p.name = s.name; p.level = s.lvl || 0;
  p.kills = s.kills; p.deaths = s.deaths; p.score = s.score;
  p.mode = s.mode; p.inMatch = s.inMatch; p.hp = s.hp;
  const w = avatarWeapon(s.weaponId), look = avatarLook(w, s), key = Weapons.lookKey(look);
  if ((w !== p.weaponId || key !== p.lookKey) && p.group.parent) { p.weaponId = w; p.look = look; p.lookKey = key; buildAvatar(p, p.group.parent, p.sprite); }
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
  // A prone casualty is already face down. Skip the upright start of the fall.
  if (fallen && p.prone) p.deathT = Math.max(0.62, p.deathT);
  p.sprite.position.y = fallen || p.prone ? 0.8 : p.crouch ? 1.8 : 2.15;   // over the body when down
  p.sprite.visible = !p.dead;                  // no tag on a corpse
  // up close the tag would fill the screen: within 5 m it keeps the same size on screen
  const near = U.clamp(S.three.camera.position.distanceTo(p.pos) / 5, 0.3, 1);
  p.sprite.scale.set(1.55 * near, 0.39 * near, 1);
  const speed = Math.hypot(p.vel.x, p.vel.z);
  // Play the sender's actual contacts once, never the interpolation toward a snapshot.
  if (p.step !== p.lastStep) {
    const contact = p.step === ((p.lastStep + 1) & 255);
    p.lastStep = p.step;
    if (contact && p.group.visible && !fallen && S.three.camera.position.distanceTo(p.pos) < 26) {
      const surface = World.floorSurface(p.targetPos);
      if (surface) Sfx.play('footstep', { pos: p.pos, surface, crawl: p.prone, volume: p.prone ? 0.06 : p.crouch ? 0.1 : 0.26 });
    }
  }
  const moveAng = speed > 0.3 ? U.angDiff(Math.atan2(-p.vel.x, -p.vel.z), p.yaw) : 0;
  p.swingT = Math.min(SWING, p.swingT + dt);
  p.pose = { speed, moveAng, crouch: p.crouch, prone: p.prone, lean: p.lean, pitch: p.pitch, swing: p.swingT / SWING, dead: fallen, deathT: p.deathT, deathStyle: p.prone ? 1 : p.down ? 2 : 0 };
  Characters.animate(p.rig, dt, p.pose);
}
