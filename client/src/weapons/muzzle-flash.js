/**
 * Viewmodel muzzle flash: a front star plus two crossed side planes.
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';

// Shared by every gun (a new pair per equip used to pile up)
let frontMat = null, sideMat = null;

export function addFlash(root, parts, z, y = 0, scale = 1) {
  if (!frontMat) {
    frontMat = new THREE.MeshBasicMaterial({ map: Assets.fx.flash, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    sideMat = new THREE.MeshBasicMaterial({ map: Assets.fx.flashSide, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  }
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
