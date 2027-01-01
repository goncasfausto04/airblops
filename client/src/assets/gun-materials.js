/**
 * Shared weapon and glove materials (exposed as Assets.gun).
 *
 * Micro textures use metric UVs (1 unit = 1 m), so one texture fits every gun.
 */
import * as THREE from 'three';
import { canvasTex, fbm, hash, pixelTex } from './textures.js';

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
/** Diamond checkering (knife grips): raised pyramids about 3.5 mm across, grooves between. */
const checker = pixelTex(32, (u, v, x, y) => {
  const a = ((x + y) % 16 + 16) % 16, b = ((x - y) % 16 + 16) % 16;
  const d = Math.min(a, 16 - a, b, 16 - b);   // distance to the nearest groove
  const g = d < 1 ? 40 : 90 + d * 22;
  return [g, g, g];
}, { srgb: false, repeat: [140, 140] });

/** Brushed metal: fine streaks along v (along the bore on a K.section part), each a few centimetres long. */
const streaks = pixelTex(128, (u, v, x) => {
  const f = v * 4, i = Math.floor(f), t = f - i, at = (k) => hash(x, k % 4, 23);
  const g = 165 + 90 * (0.55 * hash(x >> 1, 9, 4) + 0.45 * (at(i) * (1 - t) + at(i + 1) * t));
  return [g, g, g];
}, { srgb: false, repeat: [18, 9] });

const fabric = pixelTex(64, (u, v, x, y) => {
  const w = ((x + y) % 4 < 2 ? 150 : 100) + (Math.sin(x * 0.8) * 20) + hash(x, y, 5) * 50;
  return [w, w, w];
}, { srgb: false, repeat: [30, 30] });
/** The same weave much finer (woven nylon, a thread about 0.5 mm), for pouches and webbing. */
const nylon = fabric.clone();
nylon.repeat.set(110, 110); nylon.needsUpdate = true;

/** Oiled walnut: figure and pores stretched along v (the gun's length on a loft). */
const walnutGrain = pixelTex(256, (u, v, x, y) => {
  const wander = fbm(u * 4, v * 4, 4, 7, 3), line = fbm(u * 32 + wander * 5, v * 32, 32, 11, 2), broad = fbm(u * 8 + wander * 3, v * 8, 8, 5, 3);
  const pore = fbm(u * 64, v * 16, 64, 17, 1) > 0.8 ? 0.8 : 1;
  const k = (0.34 + 0.4 * line + 0.62 * broad) * pore + (hash(x, y, 3) - 0.5) * 0.04;
  return [138 * k, 88 * k, 57 * k].map((c) => Math.max(0, Math.min(255, c)));
}, { repeat: [9, 1.2] });

/** What is printed on the red dot sight: the dial's numbers round the top quarter; under it the name (left) and the lock's arrow (right). */
const opticMarks = canvasTex(1024, (ctx, w, h) => {
  const text = (s, x, y, size, max, style = 'bold') => { ctx.font = `${style} ${size}px Arial, Helvetica, sans-serif`; ctx.fillText(s, x, y, max); };
  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ['0', '1', '2', '3', '4', '5', '0', '1', '2', '3', '4', '5'].forEach((n, i) => {
    ctx.fillStyle = i === 0 || i === 6 ? '#e8eaec' : i < 6 ? '#ff4a3a' : '#3fe08a';
    text(n, (i + 0.5) * w / 12, 33, 50, 60);
  });
  ctx.fillStyle = ctx.strokeStyle = '#e4e6e8';
  text('AIRBLOPS', 330, 138, 92, 560, '');
  text('OPTICS', 606 - 70, 214, 44, 150);
  ctx.lineWidth = 5;                                             // a fine line under the name, a dot in a ring at its end
  ctx.beginPath(); ctx.moveTo(56, 212); ctx.lineTo(372, 212); ctx.stroke();
  ctx.beginPath(); ctx.arc(400, 212, 20, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(400, 212, 6, 0, 7); ctx.fill();
  text('Lock', 896, 208, 74, 200, '');
  ctx.lineWidth = 11;
  ctx.beginPath(); ctx.arc(896, 62, 78, 0.5, Math.PI - 0.42); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(806, 84); ctx.lineTo(852, 92); ctx.lineTo(816, 126); ctx.fill();
}, { height: 256, clamp: true });
/** The red dot itself: a solid core, so it reads on a white wall too, in a soft glow. */
const dotGlow = canvasTex(64, (ctx, w) => {
  const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  [[0, 1], [0.3, 1], [0.38, 0.5], [0.6, 0.14], [1, 0]].forEach(([at, a]) => g.addColorStop(at, `rgba(255,255,255,${a})`));
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
}, { clamp: true });

const std = (o) => new THREE.MeshStandardMaterial(o);
export const gunMats = {
  steel:      std({ color: 0x45484d, metalness: 0.8, roughness: 0.4, roughnessMap: gunNoise }),        // parkerised / nitrided steel
  steelDark:  std({ color: 0x303236, metalness: 0.6, roughness: 0.46, roughnessMap: gunNoise }),
  phosphate:  std({ color: 0x3d403f, metalness: 0.42, roughness: 0.62, roughnessMap: gunNoise }),       // the M249's matte grey receiver
  steelBright:std({ color: 0x9aa1aa, metalness: 1.0, roughness: 0.3, roughnessMap: gunNoise }),
  alloy:      std({ color: 0x313438, metalness: 0.32, roughness: 0.42, roughnessMap: gunNoise }),       // hard-anodised aluminium
  cerakote:   std({ color: 0x2a3446, metalness: 0.32, roughness: 0.56, roughnessMap: gunNoise }),
  sightBlack: std({ color: 0x1b1c1e, metalness: 0.3, roughness: 0.44, roughnessMap: gunNoise }),       // black anodising (the holo sight)
  polymer:    std({ color: 0x2f3033, metalness: 0.02, roughness: 0.66 }),
  polymerTan: std({ color: 0x8d7856, metalness: 0.02, roughness: 0.8 }),                                 // flat dark earth
  odGreen:    std({ color: 0x46523a, metalness: 0.04, roughness: 0.82 }),
  odFabric:   std({ color: 0x5c5a43, metalness: 0.0, roughness: 0.95, bumpMap: nylon, bumpScale: 0.0012 }),
  webbing:    std({ color: 0x3d3c2b, metalness: 0.0, roughness: 0.95, bumpMap: nylon, bumpScale: 0.0015 }),
  walnut:     std({ color: 0xad9a88, metalness: 0.0, roughness: 0.5, map: walnutGrain }),                     // oiled wood (the Kar98k's stock)
  rubber:     std({ color: 0x222326, metalness: 0.0, roughness: 0.88, bumpMap: stipple, bumpScale: 0.004 }),
  gripChecker:std({ color: 0x1d1e20, metalness: 0.0, roughness: 0.74, bumpMap: checker, bumpScale: 0.003 }),   // moulded nylon, checkered
  enamelRed:  std({ color: 0x9e101c, metalness: 0.3, roughness: 0.26, envMapIntensity: 0.9 }),                // crimson (the Zephyr)
  ceramic:    std({ color: 0xe9e2cf, metalness: 0.0, roughness: 0.32 }),                                     // glazed insulators (the Zephyr)
  stainless:  std({ color: 0xb9bec5, metalness: 1.0, roughness: 0.3, roughnessMap: gunNoise }),
  brushed:    std({ color: 0xb4b8bd, metalness: 1.0, roughness: 0.4, roughnessMap: streaks }),             // brushed stainless (the Desert Eagle's slide and barrel)
  stainDark:  std({ color: 0x7a8088, metalness: 1.0, roughness: 0.38, roughnessMap: gunNoise }),
  brass:      std({ color: 0xd8a94a, metalness: 1.0, roughness: 0.26 }),
  copper:     std({ color: 0xb9683c, metalness: 1.0, roughness: 0.3 }),
  tipGreen:   std({ color: 0x2f6b3a, metalness: 0.1, roughness: 0.5 }),
  shellRed:   std({ color: 0x9e1f1a, metalness: 0.0, roughness: 0.5 }),
  inset:      std({ color: 0x0b0c0d, metalness: 0.2, roughness: 0.9 }),
  lens:       std({ color: 0x3a6a8c, metalness: 0.15, roughness: 0.03, transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 2.5 }),
  lensDark:   std({ color: 0x050b14, metalness: 0.6, roughness: 0.06, envMapIntensity: 1.0 }),
  reticle:    new THREE.MeshBasicMaterial({ color: 0xff2a1f, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  reticleGreen: new THREE.MeshBasicMaterial({ color: 0x1fe63c }),                                       // the holo sight's ring: solid, so bright walls don't wash it out
  dot:        new THREE.MeshBasicMaterial({ color: 0xff1a10, map: dotGlow, transparent: true, depthWrite: false }),
  opticMarks: std({ color: 0xffffff, metalness: 0, roughness: 0.6, map: opticMarks, transparent: true, depthWrite: false }),
  tritium:    new THREE.MeshBasicMaterial({ color: 0x7dff9a }),
  fiber:      new THREE.MeshBasicMaterial({ color: 0xff8f1f }),
  fiberRed:   std({ color: 0xc81e1a, metalness: 0, roughness: 0.18, emissive: 0x6a0806 }),               // the ACOG's light strip
  blade:      std({ color: 0xdfe3e7, metalness: 1.0, roughness: 0.16 }),
  glove:      std({ color: 0x5a5142, metalness: 0.0, roughness: 0.88, bumpMap: fabric, bumpScale: 0.0015 }),
  glovePalm:  std({ color: 0x3a322a, metalness: 0.0, roughness: 0.62 }),
  knuckle:    std({ color: 0x26272a, metalness: 0.05, roughness: 0.55 }),
  sleeve:     std({ color: 0x1c2533, metalness: 0.0, roughness: 0.98, bumpMap: fabric, bumpScale: 0.003 }),
  cuff:       std({ color: 0x1a1c20, metalness: 0.0, roughness: 0.85 }),
  watch:      std({ color: 0x111214, metalness: 0.6, roughness: 0.35 }),
  watchFace:  new THREE.MeshBasicMaterial({ color: 0x0f2a40 })
};
Object.keys(gunMats).forEach(k => {
  const m = gunMats[k];
  if (m.isMeshStandardMaterial && k !== 'lens' && k !== 'lensDark' && k !== 'enamelRed') m.envMapIntensity = m.metalness > 0.25 ? 0.95 : 0.6;
});
