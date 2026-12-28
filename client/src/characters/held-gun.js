/**
 * What a soldier holds: a gun and the gloves on it, as geometry bound to the rig's bones.
 *
 *   gunMeshes(weaponId, look)   [{ geo, mat }] the low-detail gun, merged per material, on the gun's bone
 *                           (look: its skin, as for Weapons.build)
 *   gunMarkers(weaponId)    its markers (the muzzle), to hang on the gun's bone
 *   gloveMesh(weaponId, lo, inverses, spec) both gloves and cuffs in one geometry, on the hands' and wrists' bones
 *   handSpecs(info)     { right, left }: each glove's pose, place and direction on the gun
 *
 * Everything is cached per weapon and shared by every soldier holding it, so it is never disposed.
 *   gloveKeys(weaponId, lo)  the meshes gloveMesh puts together, for the workers (weapons/meshes.js)
 * The gloves are the first-person ones (weapons/glove-shape.js), already fitted to each gun, meshed coarser.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { Weapons } from '../weapons/index.js';
import { meshFor } from '../weapons/meshes.js';
import { coatMaterial, setRest } from '../weapons/skins.js';
import { BONE } from './body.js';

const std = (o) => new THREE.MeshStandardMaterial(o);
// The shared vertex-coloured materials most gun parts are merged into
// (r128 draws a SkinnedMesh only with material.skinning set: these are only ever used skinned)
const gunMats = {
  plain: std({ vertexColors: true, roughness: 0.82, skinning: true }),
  fabric: std({ vertexColors: true, roughness: 0.9, bumpMap: Assets.gun.sleeve.bumpMap, bumpScale: 0.004, skinning: true }),
  metal: std({ vertexColors: true, roughness: 0.48, metalness: 0.75, skinning: true })   // gun steel, at third-person size
};
gunMats.plain.envMapIntensity = gunMats.fabric.envMapIntensity = 0.4;
gunMats.metal.envMapIntensity = 0.6;

/**
 * The material a part is merged into: glowing, transparent, textured, glossy and lightly metallic ones
 * (lenses, sights) keep their own; metal goes into gunMats.metal, the rest into the plain or the fabric
 * material, with its colour in the vertices.
 */
function bucketOf(m) {
  if (m.userData.skin || !m.isMeshStandardMaterial || m.transparent || m.map || m.emissive.getHex() !== 0) return { mat: m, own: true };
  if (m.metalness >= 0.3 && m.roughness >= 0.2) return { mat: gunMats.metal, own: false };
  if (m.metalness >= 0.1 || m.roughness < 0.6 || m.roughnessMap) return { mat: m, own: true };
  return { mat: m.bumpMap ? gunMats.fabric : gunMats.plain, own: false };
}
/** A material's skinned twin (shared materials are used unskinned elsewhere: the viewmodel, the world). */
const skinnedCache = new Map();
function skinned(m) {
  if (m.skinning) return m;
  const s = m.userData.skin;   // (a weapon skin: cloning would lose its shader)
  if (s) return coatMaterial(s.paint, s, s.gun, true);
  let c = skinnedCache.get(m);
  if (!c) { c = m.clone(); c.skinning = true; skinnedCache.set(m, c); }
  return c;
}

const guns = new Map();
export function gunMeshes(id, look = null) {
  const key = `${id}|${Weapons.lookKey(look)}`;
  if (guns.has(key)) return guns.get(key);
  const buckets = new Map();
  Weapons.build(id, false, look).children.forEach((o) => {
    if (!o.isMesh) return;
    o.updateMatrix();
    const { mat, own } = bucketOf(o.material), into = skinned(mat);
    if (!buckets.has(into)) buckets.set(into, []);
    buckets.get(into).push({ geo: o.geometry, matrix: o.matrix.clone(), color: own ? null : o.material.color, bone: BONE.gun });
  });
  const out = [...buckets].map(([mat, items]) => ({ mat, geo: Assets.mergeGeometries(items, !!mat.vertexColors) }));
  out.forEach(({ mat, geo }) => { if (mat.userData.skin) setRest(geo); });
  guns.set(key, out);
  return out;
}
export const gunMarkers = (id) => Weapons.build(id, false).children.filter((o) => !o.isMesh);

/** The free hand of a knife or a star: a loose guard in front of the chest (in the spine's frame). */
const GUARD = { pose: 'mp5L', pos: [-0.13, 0.27, -0.27], palm: [0.88, -0.1, 0.45], fingers: [0.35, 0.75, -0.55], free: true };
export function handSpecs(info) {
  const h = info.hands;
  return { right: h.right, left: h.left || GUARD };
}

const gloves = new Map(), step = (lo) => (lo ? 0.0095 : 0.0055);
export function gloveKeys(id, lo) {
  const { right, left } = handSpecs(Weapons.info(id)), h = step(lo);
  return [`hand|1|${right.pose}|${h}`, `cuff|1|false|${h}`, `hand|-1|${left.pose}|${h}`, `cuff|-1|false|${h}`];
}
/** inverses: the skeleton's (the cuffs are bound where the wrists are in the bind pose). */
export function gloveMesh(id, lo, inverses, spec = handSpecs(Weapons.info(id))) {
  const key = `${id}|${spec.left.pose}|${lo}`;
  if (gloves.has(key)) return gloves.get(key);
  const h = step(lo), parts = [];
  for (const [side, k, hand, twist] of [[1, 'right', BONE.handR, BONE.twistR], [-1, 'left', BONE.handL, BONE.twistL]]) {
    parts.push([meshFor(`hand|${side}|${spec[k].pose}|${h}`), hand]);
    parts.push([meshFor(`cuff|${side}|false|${h}`).clone().applyMatrix4(inverses[twist].clone().invert()), twist]);
  }
  const count = parts.reduce((n, [g]) => n + g.attributes.position.count, 0), geo = new THREE.BufferGeometry();
  const si = new Uint16Array(count * 4), sw = new Float32Array(count * 4), idx = [];
  for (const [name, n] of [['position', 3], ['normal', 3], ['gA', 4], ['gB', 4]]) {
    const a = new Float32Array(count * n);
    let o = 0;
    parts.forEach(([g]) => { a.set(g.attributes[name].array, o); o += g.attributes[name].array.length; });
    geo.setAttribute(name, new THREE.BufferAttribute(a, n));
  }
  let o = 0;
  parts.forEach(([g, bone]) => {
    for (let i = 0; i < g.index.count; i++) idx.push(o + g.index.getX(i));
    for (let i = 0; i < g.attributes.position.count; i++, o++) { si[o * 4] = bone; sw[o * 4] = 1; }
  });
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
  gloves.set(key, geo);
  return geo;
}
