/**
 * Power-up drops: a glowing token that floats and spins where a zombie fell,
 * blinks in its last seconds and fades away after ZM.dropLife. Whoever walks
 * into it picks it up for the whole team (index.js applies the effect).
 *
 * API: initDrops(scene), addDrop(id, kind, x, z, y), removeDrop(id), clearDrops(),
 *      updateDrops(dt, localPos) -> id of a drop the local player walked into, or null
 *      drops (live list of { id, kind, pos, age })
 */
import * as THREE from 'three';
import { Assets } from '../assets/index.js';
import { POWERUPS, ZM } from './rules.js';

export const drops = [];
let scene = null, glowTex = null;
const iconTex = {};

/** The token's face: an icon and the power-up's name, in radiation green. */
function icon(kind) {
  if (iconTex[kind]) return iconTex[kind];
  iconTex[kind] = Assets.canvasTex(128, (ctx, w) => {
    const g = '#b8ff4d';
    ctx.clearRect(0, 0, w, w);
    ctx.fillStyle = 'rgba(10,20,6,0.82)'; ctx.strokeStyle = g; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(64, 54, 44, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = g; ctx.strokeStyle = g; ctx.lineWidth = 4;
    if (kind === 'maxammo') {
      ctx.fillRect(38, 58, 52, 22);                                    // ammo can with three rounds
      [48, 64, 80].forEach((x) => { ctx.fillRect(x - 5, 30, 10, 26); ctx.beginPath(); ctx.arc(x, 30, 5, Math.PI, 0); ctx.fill(); });
    } else if (kind === 'instakill') {
      ctx.beginPath(); ctx.arc(64, 48, 22, 0, Math.PI * 2); ctx.fill();   // skull
      ctx.fillRect(52, 62, 24, 16);
      ctx.fillStyle = 'rgba(10,20,6,1)';
      [55, 73].forEach((x) => { ctx.beginPath(); ctx.arc(x, 48, 6, 0, Math.PI * 2); ctx.fill(); });
      [57, 63, 69].forEach((x) => ctx.fillRect(x, 70, 3, 8));
    } else if (kind === 'kaboom') {
      ctx.beginPath(); ctx.arc(60, 60, 20, 0, Math.PI * 2); ctx.fill();   // bomb with a lit fuse
      ctx.fillRect(66, 34, 12, 12);
      ctx.beginPath(); ctx.moveTo(78, 34); ctx.quadraticCurveTo(90, 22, 84, 14); ctx.stroke();
      ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.arc(84, 14, 5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.font = 'bold 50px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('×2', 64, 56);
    }
    ctx.fillStyle = '#eaffd0'; ctx.font = 'bold 15px "Arial Narrow", Arial, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(POWERUPS[kind].label.toUpperCase(), 64, 118);
  }, { clamp: true });
  return iconTex[kind];
}

export function initDrops(s) {
  scene = s;
  glowTex = Assets.canvasTex(64, (ctx, w) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(184,255,77,0.9)'); g.addColorStop(0.4, 'rgba(120,230,60,0.35)'); g.addColorStop(1, 'rgba(80,200,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
  }, { clamp: true });
}

export function addDrop(id, kind, x, z, y = 0) {
  if (!scene || drops.some((d) => d.id === id) || !POWERUPS[kind]) return;
  const group = new THREE.Group();
  const face = new THREE.Sprite(new THREE.SpriteMaterial({ map: icon(kind), transparent: true, depthWrite: false, toneMapped: false }));
  face.scale.set(0.75, 0.75, 1);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  glow.scale.set(1.8, 1.8, 1);
  group.add(glow, face);
  group.position.set(x, y + 0.9, z);
  scene.add(group);
  drops.push({ id, kind, pos: new THREE.Vector3(x, y, z), age: 0, group, face, glow });
}

export function removeDrop(id) {
  const i = drops.findIndex((d) => d.id === id);
  if (i < 0) return null;
  const [d] = drops.splice(i, 1);
  scene.remove(d.group);
  d.face.material.dispose(); d.glow.material.dispose();
  return d;
}

export function clearDrops() { [...drops].forEach((d) => removeDrop(d.id)); }

/** Animate tokens, expire old ones; returns the id of one the local player reached (or null). */
export function updateDrops(dt, localPos) {
  let picked = null;
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.age += dt;
    if (d.age > ZM.dropLife) { removeDrop(d.id); continue; }
    const t = d.age;
    d.group.position.y = d.pos.y + 0.9 + Math.sin(t * 2.4) * 0.12;
    d.face.material.rotation = Math.sin(t * 1.7) * 0.25;
    const blink = ZM.dropLife - t < 6 ? (Math.sin(t * 18) > 0 ? 1 : 0.15) : 1;
    d.face.material.opacity = blink;
    d.glow.material.opacity = (0.6 + Math.sin(t * 5) * 0.25) * blink;
    if (localPos && !picked && Math.hypot(localPos.x - d.pos.x, localPos.z - d.pos.z) < 1.3 && Math.abs(localPos.y - d.pos.y) < 1.6) picked = d.id;
  }
  return picked;
}
