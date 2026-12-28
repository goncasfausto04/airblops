/**
 * Shuriken (cheat weapon: type "ninja" in free-for-all). A flat four-point star
 * with a hole in the middle, one point pinched between the right thumb and index
 * finger (pose starR, fitted to the star: moving the star or the hand on their own
 * puts it through the glove). The same geometry is used for the thrown stars
 * (Effects.shuriken).
 *
 * Builder signature: (K, R, parts) -> info. K = kit (weapons/kit.js), R = root
 * group, parts = named animated sub-groups. See weapons/index.js for the
 * coordinate system and the info object. The star lies in the XY plane.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { M } from '../kit.js';

/** Star geometry (radius in metres), lying in the XY plane, centred on the origin. */
export function starGeometry(radius = 0.06) {
  return Assets.getGeo(`shuriken_${radius}`, () => {
    const s = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? radius * 0.3 : radius;
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0, radius * 0.12, 0, Math.PI * 2, true);
    s.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0016, bevelSegments: 1, curveSegments: 10 });
    g.translate(0, 0, -0.0015);
    return g;
  });
}

export function buildShuriken(K, R, parts) {
  const star = K.group(R, 'star', 0, 0, 0);
  const mesh = new THREE.Mesh(starGeometry(0.045), M.blade);
  star.add(mesh);
  if (!K.lod) {
    const ring = new THREE.Mesh(Assets.getGeo('shuriken_ring', () => new THREE.TorusGeometry(0.0075, 0.0016, 6, 18)), M.steelDark);
    star.add(ring);
  }
  star.rotation.set(-0.698, 0.2052, -2.3862);   // flat on the index, its lower point under the thumb
  parts.star = star;
  return {
    hold: 'knife',
    grips: { right: [0, -0.05, 0.05], left: null },
    muzzleZ: -0.05, ejector: [0, 0, 0], flashScale: 0,
    hands: {
      right: { pose: 'starR', pos: [0.0728, -0.1238, 0.0336], palm: [-0.95, -0.05, 0.3], fingers: [-0.2, 0.78, -0.6], elbow: [0.1697, -0.3419, 0.2153] }
    }
  };
}
