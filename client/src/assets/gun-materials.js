/**
 * Shared weapon and glove materials (exposed as Assets.gun).
 *
 * Micro textures use metric UVs (1 unit = 1 m), so one texture fits every gun.
 */
import * as THREE from 'three';
import { fbm, hash, pixelTex } from './textures.js';

const gunNoise = pixelTex(128, (u, v) => {
  const n = fbm(u * 8, v * 8, 8, 3, 4);
  const g = 150 + n * 105;
  return [g, g, g];
}, { srgb: false, repeat: [9, 9] });

const stipple = pixelTex(64, (u, v, x, y) => {
  const cx = (x % 8) - 3.5, cy = (y % 8) - 3.5, ox = ((x + 4) % 8) - 3.5, oy = ((y + 4) % 8) - 3.5;
  const d = Math.min(Math.hypot(cx, cy), Math.hypot(ox, oy));
  const g = d < 2.2 ? 255 : 60 + hash(x, y, 9) * 40;
  return [g, g, g];
}, { srgb: false, repeat: [70, 70] });

const fabric = pixelTex(64, (u, v, x, y) => {
  const w = ((x + y) % 4 < 2 ? 150 : 100) + (Math.sin(x * 0.8) * 20) + hash(x, y, 5) * 50;
  return [w, w, w];
}, { srgb: false, repeat: [30, 30] });

const woodTex = pixelTex(256, (u, v) => {
  const n = fbm(u * 4, v * 16, 4, 11, 4);
  const ring = Math.sin((v * 40 + n * 6) * Math.PI) * 0.5 + 0.5;
  const k = 0.55 + ring * 0.25 + n * 0.25;
  return [120 * k + 30, 72 * k + 14, 40 * k + 8];
}, { repeat: [6, 6] });

const std = (o) => new THREE.MeshStandardMaterial(o);
export const gunMats = {
  steel:      std({ color: 0x2c2f34, metalness: 0.88, roughness: 0.46, roughnessMap: gunNoise }),
  steelDark:  std({ color: 0x17181b, metalness: 0.82, roughness: 0.55, roughnessMap: gunNoise }),
  steelBright:std({ color: 0x9aa1aa, metalness: 1.0, roughness: 0.3, roughnessMap: gunNoise }),
  alloy:      std({ color: 0x25282d, metalness: 0.55, roughness: 0.52, roughnessMap: gunNoise }),
  cerakote:   std({ color: 0x1e2c47, metalness: 0.32, roughness: 0.58, roughnessMap: gunNoise }),
  polymer:    std({ color: 0x1c1e21, metalness: 0.02, roughness: 0.86 }),
  polymerTan: std({ color: 0x7d6848, metalness: 0.02, roughness: 0.88 }),
  odGreen:    std({ color: 0x46523a, metalness: 0.04, roughness: 0.82 }),
  odFabric:   std({ color: 0x4f5a3e, metalness: 0.0, roughness: 0.95, bumpMap: fabric, bumpScale: 0.004 }),
  rubber:     std({ color: 0x18191b, metalness: 0.0, roughness: 0.92, bumpMap: stipple, bumpScale: 0.006 }),
  stainless:  std({ color: 0xc7cbd1, metalness: 1.0, roughness: 0.26, roughnessMap: gunNoise }),
  stainDark:  std({ color: 0x80868e, metalness: 1.0, roughness: 0.36, roughnessMap: gunNoise }),
  wood:       std({ map: woodTex, roughness: 0.52, metalness: 0.0 }),
  brass:      std({ color: 0xd8a94a, metalness: 1.0, roughness: 0.26 }),
  copper:     std({ color: 0xb9683c, metalness: 1.0, roughness: 0.3 }),
  shellRed:   std({ color: 0x9e1f1a, metalness: 0.0, roughness: 0.5 }),
  inset:      std({ color: 0x08090a, metalness: 0.2, roughness: 0.9 }),
  lens:       std({ color: 0x3a6a8c, metalness: 0.15, roughness: 0.03, transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 2.5 }),
  lensDark:   std({ color: 0x050b14, metalness: 0.6, roughness: 0.06, envMapIntensity: 1.0 }),
  reticle:    new THREE.MeshBasicMaterial({ color: 0xff2a1f, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  tritium:    new THREE.MeshBasicMaterial({ color: 0x7dff9a }),
  fiber:      new THREE.MeshBasicMaterial({ color: 0xff8f1f }),
  blade:      std({ color: 0xdfe3e7, metalness: 1.0, roughness: 0.16 }),
  glove:      std({ color: 0x3b3a35, metalness: 0.0, roughness: 0.9, bumpMap: fabric, bumpScale: 0.002 }),
  gloveTan:   std({ color: 0x6f6350, metalness: 0.0, roughness: 0.9, bumpMap: fabric, bumpScale: 0.002 }),
  knuckle:    std({ color: 0x232428, metalness: 0.1, roughness: 0.48 }),
  sleeve:     std({ color: 0x18202f, metalness: 0.0, roughness: 0.98, bumpMap: fabric, bumpScale: 0.003 }),
  cuff:       std({ color: 0x14171c, metalness: 0.0, roughness: 0.85 }),
  watch:      std({ color: 0x111214, metalness: 0.6, roughness: 0.35 }),
  watchFace:  new THREE.MeshBasicMaterial({ color: 0x0f2a40 })
};
Object.keys(gunMats).forEach(k => {
  const m = gunMats[k];
  if (m.isMeshStandardMaterial && k !== 'lens' && k !== 'lensDark') m.envMapIntensity = m.metalness > 0.5 ? 0.6 : 0.42;
});
