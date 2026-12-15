/**
 * The office's own materials: plain laminate and paint, carpet tiles, ceiling tiles, screens. Made once.
 *
 * API: officeMats() -> { plain, gloss, carpet, ceiling, screen, plant }, sign(lines, o) -> material (a board),
 *      letters(lines, w, h) -> material (only the lettering, on whatever wall is behind)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { decalMat } from '../../world/builders.js';
import { decalTex, signTex } from '../../world/textures.js';

let mats = null;

export function officeMats() {
  if (mats) return mats;
  // Carpet tiles of 50 cm, laid in turns, with a loop pile
  const carpet = Assets.canvasTex(512, (ctx, w) => {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const v = 200 + Assets.hash(x, y, 7) * 26, t = w / 4;
      ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(x * t, y * t, t, t);
      for (let i = 0; i < 900; i++) {
        const a = Assets.hash(i, x + y * 4, 8), b = Assets.hash(i, x + y * 4, 9);
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.2)';
        if ((x + y) % 2) ctx.fillRect(x * t + a * t, y * t + b * t, 5, 1.4); else ctx.fillRect(x * t + a * t, y * t + b * t, 1.4, 5);
      }
    }
  });
  // Ceiling tiles of 60 cm in a metal grid
  const ceiling = Assets.canvasTex(256, (ctx, w) => {
    ctx.fillStyle = '#f3f4f4'; ctx.fillRect(0, 0, w, w);
    for (let i = 0; i < 700; i++) { ctx.fillStyle = 'rgba(90,95,100,0.22)'; ctx.fillRect(Assets.hash(i, 1, 5) * w, Assets.hash(i, 2, 5) * w, 1.6, 1.6); }
    ctx.strokeStyle = '#b9bec3'; ctx.lineWidth = 7; ctx.strokeRect(0, 0, w, w);
  });
  // A monitor: a drawing on one, a table on the other half of the picture
  const screen = Assets.canvasTex(512, (ctx, w, h) => {
    ctx.fillStyle = '#0d2347'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#16386e'; ctx.fillRect(0, 0, w, 18);
    ctx.strokeStyle = '#9fd0ee'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(w * 0.36, h * 0.5, w * 0.24, 13, 0, 0, Math.PI * 2); ctx.stroke();          // an aircraft seen from above
    [[-1], [1]].forEach(([s]) => { ctx.beginPath(); ctx.moveTo(w * 0.4, h * 0.5 + s * 12); ctx.lineTo(w * 0.29, h * 0.5 + s * 96); ctx.lineTo(w * 0.25, h * 0.5 + s * 96); ctx.lineTo(w * 0.31, h * 0.5 + s * 12); ctx.stroke(); });
    [[-1], [1]].forEach(([s]) => { ctx.beginPath(); ctx.moveTo(w * 0.17, h * 0.5 + s * 8); ctx.lineTo(w * 0.12, h * 0.5 + s * 38); ctx.stroke(); });
    for (let i = 0; i < 9; i++) { ctx.fillStyle = i % 3 ? '#5c86b8' : '#f2b33d'; ctx.fillRect(w * 0.68, 40 + i * 23, 40 + Assets.hash(i, 3, 4) * 90, 9); }
  }, { height: 288, clamp: true });
  const V = (o) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...o }); m.envMapIntensity = 0.6; return m; };
  const uv = (m, k) => { m.userData.uv = k; return m; };
  mats = {
    plain: V({ roughness: 0.72 }),
    gloss: V({ roughness: 0.25, metalness: 0.1 }),
    carpet: uv(V({ map: carpet, roughness: 1 }), 2),
    ceiling: uv(V({ map: ceiling, roughness: 0.95 }), 0.6),
    screen: new THREE.MeshStandardMaterial({ map: screen, emissive: 0xffffff, emissiveMap: screen, emissiveIntensity: 0.55, roughness: 0.3 }),
    plant: V({ roughness: 0.9, side: THREE.DoubleSide })
  };
  return mats;
}

/** A painted or lit sign (see signTex). o.lit: glows a little by itself. */
export function sign(lines, o = {}) {
  const map = signTex(lines, o);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.6, ...(o.lit ? { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.45 } : {}) });
}

/** Lettering painted straight on a wall: lines of { text, x?, y, size, color?, weight? } as signTex takes them. */
export function letters(lines, w, h) {
  return decalMat(decalTex((ctx) => {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach((L) => {
      ctx.fillStyle = L.color || '#ffffff';
      ctx.font = `${L.weight || 700} ${Math.round(h * L.size)}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
      ctx.fillText(L.text, w * (L.x ?? 0.5), h * L.y, w * 0.96);
    });
  }, w, h));
}
