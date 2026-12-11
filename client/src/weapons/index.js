/* ==========================================================================
 * Weapons — procedural gun models, first-person hands, grip data
 * --------------------------------------------------------------------------
 * Coordinate system of every gun: origin at the trigger, bore axis along -Z
 * at y = 0, +X to the shooter's right. Sizes are real-world metres.
 *
 * Each builder adds meshes to a root group and returns an `info` object:
 *   muzzleZ / muzzleY   muzzle position (muzzle flash, tracers)
 *   ejector             shell ejection port
 *   hands               first-person hand placement { right, left }: wrist
 *                       position, palm & finger directions, finger pose, elbow
 *   grips               third-person hand targets { right, left } used by
 *                       Characters to pose the arms with IK
 *   hold                third-person stance: 'rifle' (default), 'pistol' or 'knife'
 *   magWell             where the support hand grabs magazines during reloads
 * Named sub-groups (mag, bolt, pump, slide, charge, knifeRoot, ...) are
 * animated by Viewmodel.
 *
 * API
 *   Weapons.build(id, firstPerson)   firstPerson = full detail + hands + flash;
 *                                    otherwise a merged low-detail world model
 *   Weapons.info(id)                 the info object for a weapon
 *   Weapons.prewarm()                mesh the usual first-person gloves while the page idles
 * ========================================================================== */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { addHands, prewarmHands } from './hands.js';
import { makeKit } from './kit.js';
import { buildAWP } from './models/awp.js';
import { buildDeagle } from './models/deagle.js';
import { buildKnife } from './models/knife.js';
import { buildM249 } from './models/m249.js';
import { buildM4 } from './models/m4.js';
import { buildM870 } from './models/m870.js';
import { buildMP5 } from './models/mp5.js';
import { buildShuriken } from './models/shuriken.js';
import { buildUSP } from './models/usp.js';
import { buildZephyr } from './models/zephyr.js';
import { addFlash } from './muzzle-flash.js';

const worldCache = new Map();

function createModel(id, vm) {
  const R = new THREE.Group();
  const K = makeKit(!vm);
  const parts = {};
  let info;
  switch (id) {
    case 'm4a1': info = buildM4(K, R, parts, false); break;
    case 'm4a1s': info = buildM4(K, R, parts, true); break;
    case 'mp5k': info = buildMP5(K, R, parts); break;
    case 'm249': info = buildM249(K, R, parts); break;
    case 'awp': info = buildAWP(K, R, parts); break;
    case 'm870': info = buildM870(K, R, parts); break;
    case 'deagle': info = buildDeagle(K, R, parts); break;
    case 'usps': info = buildUSP(K, R, parts); break;
    case 'zephyr': info = buildZephyr(K, R, parts); break;
    case 'm9': info = buildKnife(K, R, parts); break;
    case 'shuriken': info = buildShuriken(K, R, parts); break;
    default: info = buildM4(K, R, parts, false);
  }
  const muzzle = new THREE.Object3D(); muzzle.name = 'muzzle'; muzzle.position.set(0, info.muzzleY || 0, info.muzzleZ);
  R.add(muzzle); parts.muzzle = muzzle;
  if (vm) {
    const ej = new THREE.Object3D(); ej.name = 'ejector'; ej.position.fromArray(info.ejector); R.add(ej); parts.ejector = ej;
    addHands(R, parts, info.hands);
    if (info.flashScale > 0) addFlash(R, parts, info.muzzleZ - 0.004, info.muzzleY || 0, info.flashScale);
    bakeStatic(id, R, parts);
    // Store base transforms of animated parts
    ['mag', 'charge', 'bolt', 'pump', 'slide', 'knifeRoot', 'star'].forEach(k => {
      if (parts[k]) parts[k].userData.base = { pos: parts[k].position.clone(), rot: parts[k].rotation.clone() };
    });
  }
  R.userData.parts = parts;
  R.userData.info = info;
  return R;
}

/**
 * Viewmodel: merge the meshes that never move on their own (every mesh outside the animated parts,
 * the hands, the arms and the flash; transparent ones keep their own sorting) into one mesh per
 * material. A gun is about a hundred small meshes otherwise, each a draw call. The merged geometry
 * is cached per weapon, so equipping again reuses it.
 */
const staticCache = new Map();
function bakeStatic(id, R, parts) {
  const moving = new Set(Object.values(parts).filter((o) => o && o.isObject3D));
  R.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(R.matrixWorld).invert();
  const found = [];
  R.traverse((o) => {
    if (!o.isMesh || o.material.transparent) return;
    for (let p = o; p && p !== R; p = p.parent) if (moving.has(p) || !p.visible) return;
    found.push(o);
  });
  let merged = staticCache.get(id);
  if (!merged) {
    const byMat = new Map();
    found.forEach((o) => {
      if (!byMat.has(o.material)) byMat.set(o.material, []);
      byMat.get(o.material).push({ geo: o.geometry, matrix: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld) });
    });
    merged = [...byMat].map(([mat, items]) => ({ mat, geo: Assets.mergeGeometries(items) }));
    staticCache.set(id, merged);
  }
  found.forEach((o) => o.parent.remove(o));
  merged.forEach(({ mat, geo }) => R.add(new THREE.Mesh(geo, mat)));
}

const infoCache = new Map();
function build(id, isViewmodel = false) {
  if (!isViewmodel) {
    let proto = worldCache.get(id);
    if (!proto) {
      const model = createModel(id, false);
      infoCache.set(id, model.userData.info);
      proto = Assets.bakeGroup(model, true);
      worldCache.set(id, proto);
    }
    return proto.clone();
  }
  const m = createModel(id, true);
  infoCache.set(id, m.userData.info);
  return m;
}
function info(id) {
  if (!infoCache.has(id)) build(id, false);
  return infoCache.get(id);
}

export const Weapons = { build, info, prewarm: prewarmHands };
