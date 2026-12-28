/**
 * Guns lying on the ground: ones players dropped, for anyone in the game to pick up. Each keeps
 * its rounds, its reserve and its overhaul. They stay until someone takes them, up to MAX_GUNS
 * (then the oldest goes). index.js decides who gets one and tells the others.
 *
 * API: initGuns(scene), addGun({ id, weapon, x, y, z, yaw, mag, reserve, up, skin }), removeGun(id) -> gun | null,
 *      clearGuns(), updateGuns(dt), gunInView(eye, dir) -> the gun the player looks at within reach, or null
 *      restingPlace(pos, yaw) -> { x, y, z }: the floor just ahead of a player, where a dropped gun ends up
 *      guns (live list)
 */
import * as THREE from 'three';
import { SKINS, SKIN_GUNS } from '@shared/skins.js';
import { Assets } from '../assets/index.js';
import { Config } from '../core/config.js';
import { U } from '../core/utils.js';
import { Weapons } from '../weapons/index.js';
import { World } from '../world/index.js';

const MAX_GUNS = 16;
const REACH = 2.8, FACING = 0.84;    // from the eye; looking level never reaches the floor, so F stays the knife in a fight
const AHEAD = 1.1, FALL_TIME = 0.28;
const PLAIN = 0xffd9a0, MK2 = 0xb884ff;

export const guns = [];
let scene = null, glowTex = null;
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _box = new THREE.Box3();
const DOWN = new THREE.Vector3(0, -1, 0);

export function initGuns(s) {
  scene = s;
  glowTex = Assets.canvasTex(64, (ctx, w) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,0.7)'); g.addColorStop(0.45, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
  }, { clamp: true });
}

const isGun = (id) => Object.hasOwn(Config.WEAPONS, id) && !Config.WEAPONS[id].isMelee && !Config.WEAPONS[id].thrown;

export function addGun({ id, weapon, x, y, z, yaw = 0, mag, reserve, up = false, skin = '' }) {
  if (!scene || !isGun(weapon) || guns.some((g) => g.id === id)) return false;
  while (guns.length >= MAX_GUNS) removeGun(guns[0].id);
  const own = SKIN_GUNS.includes(weapon) && Object.hasOwn(SKINS, skin) ? skin : null;
  const model = Weapons.build(weapon, false, own || up ? { skin: own, ...(up ? { mk2: true } : {}) } : null);
  model.rotation.z = Math.PI / 2;      // on its side
  _box.setFromObject(model);           // (before it joins the group: its own size)
  model.position.set(-(_box.min.x + _box.max.x) / 2, 0.012 - _box.min.y, -(_box.min.z + _box.max.z) / 2);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: up ? MK2 : PLAIN, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  glow.scale.set(1.1, 0.7, 1); glow.position.y = 0.16;
  const group = new THREE.Group();
  group.add(model, glow);
  group.rotation.y = yaw;
  group.position.set(x, y + 0.9, z);
  scene.add(group);
  guns.push({ id, weapon, mag, reserve, up, skin, yaw, pos: new THREE.Vector3(x, y, z), age: 0, group, glow });
  return true;
}

export function removeGun(id) {
  const i = guns.findIndex((g) => g.id === id);
  if (i < 0) return null;
  const [g] = guns.splice(i, 1);
  scene.remove(g.group);
  g.glow.material.dispose();           // (the model's materials and geometry are shared)
  return g;
}

export function clearGuns() { while (guns.length) removeGun(guns[0].id); }

export function updateGuns(dt) {
  for (const g of guns) {
    g.age += dt;
    const k = Math.min(1, g.age / FALL_TIME);
    g.group.position.y = g.pos.y + 0.9 * (1 - k * k);
    g.glow.material.opacity = k * (0.34 + Math.sin(g.age * 2.6) * 0.1);
  }
}

export function gunInView(eye, dir) {
  let best = null, most = FACING;
  for (const g of guns) {
    _o.copy(g.pos); _o.y += 0.12;
    const d = _d.subVectors(_o, eye).length(), facing = dir.dot(_d) / Math.max(d, 1e-4);
    if (d > REACH || facing <= most || !World.lineClear(eye, _o)) continue;
    best = g; most = facing;
  }
  return best;
}

/** Ahead of the player if there is room and floor there, else at their feet. */
export function restingPlace(pos, yaw) {
  _o.set(pos.x, pos.y + 0.9, pos.z);
  _d.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  const wall = World.raycast(_o, _d, AHEAD + 0.4, 'move');
  const far = wall ? Math.max(0, wall.dist - 0.4) : AHEAD, b = World.bounds;
  for (const step of [far, 0]) {
    const x = U.clamp(pos.x + _d.x * step, b.minX, b.maxX), z = U.clamp(pos.z + _d.z * step, b.minZ, b.maxZ);
    const floor = World.raycast(_o.set(x, pos.y + 0.9, z), DOWN, 2.5, 'move');
    if (floor) return { x, y: floor.point.y, z };
  }
  return { x: pos.x, y: Math.max(0, pos.y), z: pos.z };
}
