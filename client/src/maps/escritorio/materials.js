/**
 * The office's own materials: plain laminate and paint, carpet, stone, oak, slats, a bookcase's shelves, prints,
 * leaves, screens. Quiet on purpose (round 70): no grid or pattern that shimmers at a distance or hides a person. Made once.
 *
 * API: officeMats() -> { plain, gloss, steel, carpet, stone, oak, slats (keepUV: 80 cm a repeat), books (keepUV: 4 bays),
 *      art (keepUV: 4 prints side by side), screen, plant }, sign(lines, o) -> material (a board),
 *      letters(lines, w, h) -> material (only the lettering, on whatever wall is behind),
 *      face(w, h, u0, v0, u1, v1) -> an upright sheet showing that part of a picture
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { thin } from '../../world/light-shaders.js';
import { decalMat } from '../../world/builders.js';
import { decalTex, signTex } from '../../world/textures.js';

let mats = null;

export function officeMats() {
  if (mats) return mats;
  const dots = (ctx, w, h, n, seed, tones, size) => { for (let i = 0; i < n; i++) { ctx.fillStyle = tones[i % tones.length]; const k = size * (0.5 + Assets.hash(i, 3, seed)); ctx.fillRect(Assets.hash(i, 1, seed) * w, Assets.hash(i, 2, seed) * h, k, k); } };
  // Carpet: one even tone with a fine pile (only under the desks and upstairs)
  const carpet = Assets.canvasTex(256, (ctx, w) => { ctx.fillStyle = '#d6d6d6'; ctx.fillRect(0, 0, w, w); dots(ctx, w, w, 9000, 8, ['rgba(255,255,255,0.13)', 'rgba(0,0,0,0.11)'], 2); });
  // The floor: pale stone in slabs of 1.5 m, the joints hardly there
  const stone = Assets.canvasTex(1024, (ctx, w) => {
    const t = w / 2;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { const v = 226 + Assets.hash(x, y, 7) * 9; ctx.fillStyle = `rgb(${v},${v - 1},${v - 3})`; ctx.fillRect(x * t, y * t, t, t); }
    dots(ctx, w, w, 5200, 9, ['rgba(255,255,255,0.35)', 'rgba(120,108,92,0.16)', 'rgba(150,130,105,0.16)'], 3.4);
    ctx.fillStyle = 'rgba(110,102,90,0.42)'; [0, t].forEach((k) => { ctx.fillRect(k, 0, 3, w); ctx.fillRect(0, k, w, 3); });
    // Dirt in the joints, short rubber scuffs and pale scratches.
    for (let j = 1; j <= 14; j++) {
      ctx.fillStyle = 'rgba(86,72,52,0.010)';
      ctx.fillRect(t - j, 0, 3 + 2 * j, w);
      ctx.fillRect(0, t - j, w, 3 + 2 * j);
      ctx.fillRect(0, 0, 3 + j, w); ctx.fillRect(w - j, 0, j, w);
      ctx.fillRect(0, 0, w, 3 + j); ctx.fillRect(0, w - j, w, j);
    }
    for (let i = 0; i < 110; i++) {
      const r = (k) => Assets.hash(i, k, 75), len = 6 + r(2) * 54;
      ctx.save();
      ctx.translate(65 + r(0) * (w - 130), 65 + r(1) * (w - 130));
      ctx.rotate(r(3) * Math.PI);
      const ink = ctx.createLinearGradient(0, 0, len, 0);
      ink.addColorStop(0, 'transparent'); ink.addColorStop(1, 'transparent');
      ink.addColorStop(0.55, i % 3 ? 'rgba(70,62,54,0.16)' : 'rgba(255,255,255,0.65)');
      ctx.fillStyle = ink;
      for (let j = 0; j < 4; j++) ctx.fillRect(0, r(4 + j) * 6, len, 0.6 + r(8 + j) * 1.4);
      ctx.restore();
    }
  });
  const steel = Assets.canvasTex(256, (ctx, w) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    ['#b2b6bb', '#e1e4e6', '#c4c6c8', '#d2d5d9', '#b2b6bb'].forEach((tone, i) => g.addColorStop(i / 4, tone));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
    for (let i = 0; i < w; i++) {
      ctx.fillStyle = `rgba(255,255,255,${Assets.hash(i, 1, 35) * 0.23})`;
      ctx.fillRect(0, i, w, 1);
    }
  });
  // Oak: straight grain, no boards
  const oak = Assets.canvasTex(512, (ctx, w) => {
    ctx.fillStyle = '#ebe6de'; ctx.fillRect(0, 0, w, w);
    for (let i = 0; i < 150; i++) { ctx.fillStyle = `rgba(${i % 3 ? '120,84,48' : '255,250,235'},${0.05 + Assets.hash(i, 2, 10) * 0.10})`; ctx.fillRect(0, Assets.hash(i, 1, 10) * w, w, 1 + Assets.hash(i, 3, 10) * 5); }
  });
  // Slats: oak battens on dark felt, 10 cm apart, with their round edges painted in
  const slats = Assets.canvasTex(256, (ctx, w) => {
    for (let k = 0; k < 8; k++) { const x = k * 32, g = ctx.createLinearGradient(x, 0, x + 24, 0); g.addColorStop(0, '#b98f60'); g.addColorStop(0.3, '#e0bb8c'); g.addColorStop(0.75, '#d2aa79'); g.addColorStop(1, '#93693f'); ctx.fillStyle = '#4b3b2c'; ctx.fillRect(x, 0, 32, w); ctx.fillStyle = g; ctx.fillRect(x, 0, 24, w); }
  });
  // A bookcase's bays, painted whole (the frame in front of it is real): four of 80 cm, five shelves each
  const books = Assets.canvasTex(1024, (ctx, w, h) => {
    const ink = ['#e9e2d4', '#c9beab', '#8d9aa3', '#5c6f80', '#2f4560', '#b5694a', '#d9c08e', '#7c8c70', '#f4efe6', '#a3978a'], bw = w / 4, sh = h / 5, r = (a, b) => Assets.hash(a, b, 14);
    ctx.fillStyle = '#8f7350'; ctx.fillRect(0, 0, w, h);
    for (let b = 0; b < 4; b++) for (let s = 0; s < 5; s++) {
      const x0 = b * bw, y1 = (s + 1) * sh - 10, n = b * 5 + s, kind = r(n, 1);
      const g = ctx.createLinearGradient(0, s * sh, 0, (s + 1) * sh); g.addColorStop(0, 'rgba(30,20,10,0.55)'); g.addColorStop(0.5, 'rgba(30,20,10,0.22)'); g.addColorStop(1, 'rgba(30,20,10,0.1)'); ctx.fillStyle = g; ctx.fillRect(x0, s * sh, bw, sh);
      let x = x0 + 12; const end = x0 + bw * (kind < 0.35 ? 0.94 : 0.62);
      for (let k = 0; x < end; k++) { const t = 8 + r(n * 31 + k, 2) * 13, hh = sh * (0.5 + r(n * 31 + k, 3) * 0.24); if (x + t > end) break; ctx.fillStyle = ink[Math.floor(r(n * 31 + k, 4) * ink.length)]; ctx.fillRect(x, y1 - hh, t, hh); ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x + t - 2, y1 - hh, 2, hh); ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(x + 2, y1 - hh * 0.8, t - 5, 2.5); x += t + 0.6; }
      if (kind >= 0.35) {
        const cx = x0 + bw * 0.8; ctx.fillStyle = ink[Math.floor(r(n, 5) * ink.length)];
        if (kind < 0.6) { ctx.beginPath(); ctx.ellipse(cx, y1 - 26, 19, 26, 0, 0, 7); ctx.fill(); ctx.fillRect(cx - 7, y1 - 64, 14, 20); }
        else if (kind < 0.8) { ctx.fillRect(cx - 34, y1 - 44, 68, 44); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(cx - 14, y1 - 32, 28, 12); }
        else { ctx.fillStyle = '#efe9dd'; ctx.fillRect(cx - 14, y1 - 24, 28, 24); ctx.fillStyle = '#5d7f48'; for (let k = 0; k < 16; k++) { ctx.beginPath(); ctx.ellipse(cx + (r(k, 6) - 0.5) * 50, y1 - 40 - r(k, 7) * 26, 11, 5, r(k, 8) * 6, 0, 7); ctx.fill(); } }
      }
    }
  }, { height: 640 });
  // Four prints for the walls: shapes of our own after Lisbon (river and bridge, tiles, roofs, an aircraft's wing)
  const art = Assets.canvasTex(1024, (ctx, w, h) => {
    const q = w / 4, at = (k, f) => { ctx.save(); ctx.beginPath(); ctx.rect(k * q, 0, q, h); ctx.clip(); ctx.translate(k * q, 0); f(); ctx.restore(); }, fill = (c, ...a) => { ctx.fillStyle = c; ctx.fillRect(...a); };
    at(0, () => { fill('#f0e6d4', 0, 0, q, h); ctx.fillStyle = '#e3a24f'; ctx.beginPath(); ctx.arc(q * 0.62, h * 0.36, 42, 0, 7); ctx.fill(); fill('#3b6c8f', 0, h * 0.62, q, h); fill('#2b4f6d', 0, h * 0.78, q, h); ctx.strokeStyle = '#b5543c'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(0, h * 0.56); ctx.lineTo(q, h * 0.56); ctx.moveTo(q * 0.3, h * 0.2); ctx.lineTo(q * 0.3, h * 0.7); ctx.stroke(); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(q * 0.3, h * 0.2); ctx.quadraticCurveTo(q * 0.7, h * 0.62, q * 1.1, h * 0.2); ctx.moveTo(q * 0.3, h * 0.2); ctx.lineTo(0, h * 0.5); ctx.stroke(); });
    at(1, () => { fill('#eef0ea', 0, 0, q, h); for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) { const X = x * 64, Y = y * 64; ctx.fillStyle = (x + y) % 2 ? '#2f5f8f' : '#7fa3bf'; ctx.beginPath(); ctx.arc(X, Y, 44, 0, Math.PI / 2); ctx.lineTo(X, Y); ctx.fill(); ctx.beginPath(); ctx.arc(X + 64, Y + 64, 44, Math.PI, Math.PI * 1.5); ctx.lineTo(X + 64, Y + 64); ctx.fill(); } });
    at(2, () => { fill('#cfe0e8', 0, 0, q, h); const t = ['#b5694a', '#c98a5f', '#9a4f36', '#d9a06f'], f = ['#f3e6cd', '#e8c98a', '#dfb4a0', '#f7f1e4']; for (let k = 0; k < 9; k++) { const x = (k * 67) % 230 - 20, y = h * 0.3 + k * 27; fill(f[k % 4], x, y, 96, h); ctx.fillStyle = t[k % 4]; ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.lineTo(x + 48, y - 38); ctx.lineTo(x + 104, y); ctx.fill(); fill('#4a5d6b', x + 20, y + 14, 12, 18); fill('#4a5d6b', x + 60, y + 14, 12, 18); } });
    at(3, () => { fill('#1d3557', 0, 0, q, h); ctx.fillStyle = '#f0e6d4'; ctx.beginPath(); ctx.moveTo(0, h * 0.82); ctx.lineTo(q * 0.9, h * 0.2); ctx.lineTo(q * 0.98, h * 0.06); ctx.lineTo(q, h * 0.24); ctx.lineTo(q * 0.35, h); ctx.lineTo(0, h); ctx.fill(); ctx.strokeStyle = '#b5694a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(q * 0.2, h * 0.24, 30, 0, 7); ctx.stroke(); });
  }, { height: 384, clamp: true });
  // A spray of leaves, cut out: plants are a few crossed pictures of it
  const leaves = Assets.canvasTex(256, (ctx, w) => {
    ctx.clearRect(0, 0, w, w);
    for (let k = 0; k < 130; k++) { const a = Assets.hash(k, 1, 15) * 6.28, d = Math.sqrt(Assets.hash(k, 2, 15)) * 100, v = 150 + Assets.hash(k, 3, 15) * 100; ctx.fillStyle = `rgb(${v},${v},${v * 0.92})`; ctx.save(); ctx.translate(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d); ctx.rotate(a + (Assets.hash(k, 4, 15) - 0.5) * 1.6); ctx.beginPath(); ctx.ellipse(0, 0, 22, 7.5, 0, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(40,60,30,0.22)'; ctx.fillRect(-20, -0.8, 40, 1.6); ctx.restore(); }
  }, { clamp: true });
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
    steel: uv(V({ map: steel, roughness: 0.34, metalness: 0.55 }), 1.25),
    gloss: V({ roughness: 0.25, metalness: 0.1 }),
    carpet: uv(V({ map: carpet, roughness: 1 }), 1),
    stone: uv(V({ map: stone, roughness: 0.55 }), 3),
    oak: uv(V({ map: oak, roughness: 0.6 }), 1.6),
    slats: V({ map: slats, roughness: 0.75 }),
    books: V({ map: books, roughness: 0.85 }),
    art: V({ map: art, roughness: 0.7 }),
    screen: new THREE.MeshStandardMaterial({ map: screen, emissive: 0xffffff, emissiveMap: screen, emissiveIntensity: 0.55, roughness: 0.3 }),
    plant: thin(V({ map: leaves, alphaTest: 0.45, roughness: 0.9, side: THREE.DoubleSide }), 0.35)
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

/** An upright w x h sheet facing +Z whose picture runs from (u0, v0) to (u1, v1): use with keepUV. */
export function face(w, h, u0, v0, u1, v1) {
  return Assets.getGeo(`officeFace_${[w, h, u0, v0, u1, v1].map((n) => n.toFixed(3)).join('_')}`, () => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
    return g;
  });
}
