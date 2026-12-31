/**
 * The sticky charge's model: a squat puck on a thick pad of amber glue, held by three steel clips, with a red lamp on
 * top. +Y points away from what it sticks to; y 0 is the bottom of the pad.
 *
 * API: stickyModel() -> Group (its parts shared by every charge), setLamp(group, on)
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';

let proto = null, lit = null, unlit = null, halo = null;

function build() {
  const M = Assets.gun, g = new THREE.Group();
  const glue = new THREE.MeshStandardMaterial({ color: 0xc4771c, roughness: 0.22, metalness: 0 });
  const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m; };
  add(Assets.cylGeo(0.056, 0.066, 0.014, 18), glue, 0, 0.007, 0);
  for (let i = 0; i < 7; i++) {   // the glue squeezed out round the edge, never the same twice
    const a = i / 7 * Math.PI * 2, r = 0.058 + (i % 3) * 0.003;
    add(Assets.sphGeo(0.011 + (i % 2) * 0.004, 8, 6), glue, Math.sin(a) * r, 0.006, Math.cos(a) * r).scale.y = 0.55;
  }
  add(Assets.cylGeo(0.047, 0.052, 0.03, 18), M.odGreen, 0, 0.028, 0);
  add(Assets.cylGeo(0.0495, 0.0495, 0.006, 18), M.steelDark, 0, 0.034, 0);
  add(Assets.cylGeo(0.03, 0.04, 0.01, 18), M.steelDark, 0, 0.047, 0);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    add(Assets.boxGeo(0.014, 0.036, 0.007), M.steel, Math.sin(a) * 0.053, 0.027, Math.cos(a) * 0.053, a);
    add(Assets.boxGeo(0.014, 0.006, 0.022), M.steel, Math.sin(a) * 0.044, 0.046, Math.cos(a) * 0.044, a);
  }
  add(Assets.cylGeo(0.014, 0.014, 0.008, 12), M.steel, 0, 0.055, 0);
  proto = Assets.bakeGroup(g, true);
  lit = new THREE.MeshBasicMaterial({ color: 0xff3a24, toneMapped: false });
  unlit = new THREE.MeshBasicMaterial({ color: 0x3a0a08 });
  halo = new THREE.SpriteMaterial({ map: Assets.fx.soft, color: 0xff3018, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
}

export function stickyModel() {
  if (!proto) build();
  const g = new THREE.Group(), lamp = new THREE.Mesh(Assets.sphGeo(0.011, 10, 8), unlit), glow = new THREE.Sprite(halo);
  lamp.position.y = 0.06;
  glow.position.y = 0.075; glow.scale.setScalar(0.26); glow.visible = false;
  g.add(proto.clone(), lamp, glow);
  g.userData.lamp = { lamp, glow };
  return g;
}

export function setLamp(g, on) {
  const { lamp, glow } = g.userData.lamp;
  lamp.material = on ? lit : unlit;
  glow.visible = on;
}
