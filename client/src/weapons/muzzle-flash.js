/**
 * Viewmodel muzzle flash: a front star plus two crossed side planes, violet on a Mk II gun. The Zephyr's
 * (kind 'ion') is a swirl of light, as its burst is (effects.js), green or violet.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';

// Shared by every gun (a new pair per equip used to pile up): [front, side]
const material = (map) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
let fire = null, violet = null, ion = null;

export function addFlash(root, parts, z, y = 0, scale = 1, mk2 = false, kind = null) {
  if (!fire) {
    fire = [Assets.fx.flash, Assets.fx.flashSide].map(material);
    violet = [Assets.fx.flashMk2, Assets.fx.flashSideMk2].map(material);
  }
  if (kind === 'ion' && !ion) {
    ion = [0, 1].map((up) => [Assets.fx.ionSwirl[up], Assets.fx.ionSide[up]].map(material));
  }
  const [frontMat, sideMat] = kind === 'ion' ? ion[+mk2] : mk2 ? violet : fire;
  const g = new THREE.Group(); g.name = 'flash'; g.position.set(0, y, z); g.visible = false;
  const front = new THREE.Mesh(Assets.getGeo('fl_front', () => new THREE.PlaneGeometry(1, 1)), frontMat);
  front.scale.setScalar(0.17 * scale);
  const sideGeo = Assets.getGeo('fl_side', () => { const pg = new THREE.PlaneGeometry(1, 0.5); pg.translate(0.5, 0, 0); return pg; });
  const s1 = new THREE.Mesh(sideGeo, sideMat); s1.rotation.y = Math.PI / 2; s1.scale.setScalar(0.24 * scale);
  const s2 = new THREE.Mesh(sideGeo, sideMat); s2.rotation.set(Math.PI / 2, Math.PI / 2, 0, 'YXZ'); s2.scale.setScalar(0.24 * scale);
  g.add(front, s1, s2);
  root.add(g);
  parts.flash = g;
}
