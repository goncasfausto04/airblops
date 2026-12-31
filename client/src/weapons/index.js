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
 *   flash               'ion' for the Zephyr's muzzle flash (default: a gun's)
 *   magWell             where the support hand grabs magazines during reloads
 * Named sub-groups (mag, bolt, pump, slide, charge, knifeRoot, ...) are
 * animated by Viewmodel.
 *
 * API
 *   Weapons.build(id, firstPerson, look)   firstPerson = full detail + hands + flash;
 *                                    otherwise a merged low-detail world model.
 *                                    look: { skin, sight, muzzle, mag, grip, mk2 } (shared/skins.js, shared/attachments.js; mk2: the
 *                                    engraving of an overhauled gun, weapons/skins.js),
 *                                    any of them missing for the gun's own finish or part
 *   Weapons.display(id, look)        full detail without hands or flash, to look at (the Armoury)
 *   Weapons.info(id)                 standard weapon info including the optional foregrip hand spec
 *   Weapons.stats(id, look)          Config.WEAPONS[id] with the look's attachments applied (weapons/attachments.js)
 *   Weapons.lookKey(look)            a cache key for a look
 *   Weapons.prewarm()                mesh the usual first-person gloves while the page idles
 * ========================================================================== */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { addMuzzle, hasAttachments, lookKey, muzzleOf, stats } from './attachments.js';
import { addHands, prewarmHands } from './hands.js';
import { makeKit } from './kit.js';
import { buildAUG } from './models/aug.js';
import { buildSCAR } from './models/scar.js';
import { buildAWP } from './models/awp.js';
import { buildDeagle } from './models/deagle.js';
import { buildG3 } from './models/g3.js';
import { buildKar98k } from './models/kar98k.js';
import { buildKnife } from './models/knife.js';
import { buildM249 } from './models/m249.js';
import { buildM4 } from './models/m4.js';
import { buildM870 } from './models/m870.js';
import { buildMP5 } from './models/mp5.js';
import { buildNegev } from './models/negev.js';
import { buildUMP } from './models/ump.js';
import { buildBizon } from './models/bizon.js';
import { buildSPAS12 } from './models/spas12.js';
import { buildShuriken } from './models/shuriken.js';
import { buildGlock } from './models/glock.js';
import { buildFiveSeven } from './models/fiveseven.js';
import { buildUSP } from './models/usp.js';
import { buildZephyr } from './models/zephyr.js';
import { addFlash } from './muzzle-flash.js';
import { coatMaterial, hasCoat, isMk2, paintOf, setRest } from './skins.js';

const worldCache = new Map();

/** held: with the hands and the flash (first person); otherwise only the gun. */
function createModel(id, vm, look, held = vm) {
  const R = new THREE.Group();
  const K = makeKit(!vm);
  const parts = {};
  let info;
  switch (id) {
    case 'm4a1': info = buildM4(K, R, parts, look); break;
    case 'aug': info = buildAUG(K, R, parts, look); break;
    case 'scar': info = buildSCAR(K, R, parts, look); break;
    case 'g3': info = buildG3(K, R, parts, look); break;
    case 'mp5k': info = buildMP5(K, R, parts, look); break;
    case 'ump45': info = buildUMP(K, R, parts, look); break;
    case 'bizon': info = buildBizon(K, R, parts, look); break;
    case 'm249': info = buildM249(K, R, parts, look); break;
    case 'negev': info = buildNegev(K, R, parts, look); break;
    case 'awp': info = buildAWP(K, R, parts, look); break;
    case 'kar98k': info = buildKar98k(K, R, parts, look); break;
    case 'm870': info = buildM870(K, R, parts, look); break;
    case 'spas12': info = buildSPAS12(K, R, parts, look); break;
    case 'deagle': info = buildDeagle(K, R, parts, look); break;
    case 'glock': info = buildGlock(K, R, parts, look); break;
    case 'fiveseven': info = buildFiveSeven(K, R, parts, look); break;
    case 'usp': info = buildUSP(K, R, parts, look); break;
    case 'zephyr': info = buildZephyr(K, R, parts, look); break;
    case 'm9': info = buildKnife(K, R, parts); break;
    case 'shuriken': info = buildShuriken(K, R, parts); break;
    default: info = buildM4(K, R, parts);
  }
  const device = muzzleOf(id, look);
  if (device) info = addMuzzle(K, R, id, info, device);
  const muzzle = new THREE.Object3D(); muzzle.name = 'muzzle'; muzzle.position.set(0, info.muzzleY || 0, info.muzzleZ);
  R.add(muzzle); parts.muzzle = muzzle;
  if (vm) {
    const ej = new THREE.Object3D(); ej.name = 'ejector'; ej.position.fromArray(info.ejector); R.add(ej); parts.ejector = ej;
    if (held) addHands(R, parts, info.hands);
    if (held && info.flashScale > 0) addFlash(R, parts, info.muzzleZ - 0.004, info.muzzleY || 0, info.flashScale, isMk2(id, look), info.flash);
    bakeStatic(id, R, parts, look);
    // Store base transforms of animated parts
    ['mag', 'cover', 'charge', 'bolt', 'pump', 'slide', 'knifeRoot', 'star'].forEach(k => {
      if (parts[k]) parts[k].userData.base = { pos: parts[k].position.clone(), rot: parts[k].rotation.clone() };
    });
  }
  R.userData.parts = parts;
  R.userData.info = info;
  return R;
}

/**
 * Viewmodel: merge the meshes that move together (the fixed ones, and each animated part's own; not the
 * hands, the arms and the flash; transparent ones keep their own sorting) into one mesh per material.
 * A gun is about a hundred small meshes otherwise, each a draw call. The merged geometry is cached per
 * weapon, so equipping again reuses it. With a skin the painted meshes become one mesh per kind of
 * paint; that geometry is the same for every skin.
 */
const staticCache = new Map();
const BAKED_PARTS = ['mag', 'cover', 'charge', 'bolt', 'pump', 'slide', 'knifeRoot', 'fan'];
function bakeStatic(id, R, parts, look) {
  const paint = hasCoat(id, look), key = `${id}|${paint}|${lookKey({ ...look, skin: null, mk2: false })}`;
  const moving = new Set(Object.values(parts).filter((o) => o && o.isObject3D));
  const baked = new Set(BAKED_PARTS.map((k) => parts[k]).filter(Boolean));
  R.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(R.matrixWorld).invert();
  const found = [];
  R.traverse((o) => {
    if (!o.isMesh || o.material.transparent) return;
    let home = R;
    for (let p = o; p && p !== R; p = p.parent) {
      if (!p.visible) return;
      if (home === R && moving.has(p)) home = p;
    }
    const coat = paint ? paintOf(id, o) : null;
    if (home === R || baked.has(home)) found.push({ o, home, as: coat || o.material });
  });
  let merged = staticCache.get(key);
  if (!merged) {
    const groups = [];
    found.forEach(({ o, home, as }) => {
      let g = groups.find((e) => e.home === home && e.as === as);
      if (!g) groups.push(g = { home, as, items: [], inv: home === R ? inv : new THREE.Matrix4().copy(home.matrixWorld).invert() });
      g.items.push({ geo: o.geometry, matrix: new THREE.Matrix4().multiplyMatrices(g.inv, o.matrixWorld) });
    });
    merged = groups.map(({ home, as, items }) => {
      const geo = Assets.mergeGeometries(items), part = Object.keys(parts).find((k) => parts[k] === home) || null;
      if (typeof as === 'string') setRest(geo, part && new THREE.Matrix4().multiplyMatrices(inv, home.matrixWorld));
      return { as, part, geo };
    });
    staticCache.set(key, merged);
  }
  found.forEach(({ o }) => o.parent.remove(o));
  merged.forEach(({ as, part, geo }) => (part ? parts[part] : R).add(new THREE.Mesh(geo, typeof as === 'string' ? coatMaterial(as, look, id) : as)));
}

/** The merged low-detail model, in its own finish or a skin. */
function worldModel(id, look) {
  const model = createModel(id, false, look);
  if (!hasAttachments(look)) infoCache.set(id, model.userData.info);
  if (!hasCoat(id, look)) return Assets.bakeGroup(model, true);
  const meshes = [];
  model.traverse((o) => { if (o.isMesh) meshes.push([o, paintOf(id, o)]); });
  meshes.forEach(([o, coat]) => { if (coat) o.material = coatMaterial(coat, look, id); });
  const out = Assets.bakeGroup(model, true);
  out.children.forEach((o) => { if (o.isMesh && o.material.userData.skin) setRest(o.geometry); });
  return out;
}

const infoCache = new Map();
function build(id, isViewmodel = false, look = null) {
  if (!isViewmodel) {
    const key = `${id}|${lookKey(look)}`;
    if (!worldCache.has(key)) worldCache.set(key, worldModel(id, look));
    return worldCache.get(key).clone();
  }
  const m = createModel(id, true, look);
  if (!hasAttachments(look)) infoCache.set(id, m.userData.info);
  return m;
}
const display = (id, look = null) => createModel(id, true, look, false);
function info(id) {
  if (!infoCache.has(id)) build(id, false);
  return infoCache.get(id);
}

export const Weapons = { build, display, info, stats, lookKey, prewarm: prewarmHands };
