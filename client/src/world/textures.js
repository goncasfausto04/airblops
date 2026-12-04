/**
 * Procedural world textures (concrete, panels, grating, fabric, ...) plus
 * helpers for signs and decals drawn on canvases.
 */
import { Assets } from '../assets/index.js';

export function makeTextures() {
  const T = {};
  T.concrete = Assets.pixelTex(512, (u, v, x, y) => {
    const n = Assets.fbm(u * 8, v * 8, 8, 1, 5), n2 = Assets.fbm(u * 3, v * 3, 3, 7, 3);
    let g = 124 + (n - 0.5) * 30 + (n2 - 0.5) * 30 + (Assets.hash(x, y, 3) - 0.5) * 14;
    if (x < 3 || y < 3) g -= 52;
    if (Assets.vnoise(u * 40, v * 40, 40, 9) > 0.93) g -= 18;
    return [g * 0.99, g * 0.985, g * 0.95];
  });
  T.epoxy = Assets.pixelTex(256, (u, v, x, y) => {
    const n = Assets.fbm(u * 6, v * 6, 6, 4, 4);
    let g = 142 + (n - 0.5) * 16 + (Assets.hash(x, y, 8) - 0.5) * 6;
    if (x < 2 || y < 2) g -= 25;
    return [g * 0.93, g * 0.97, g];
  });
  T.asphalt = Assets.pixelTex(256, (u, v, x, y) => {
    const n = Assets.fbm(u * 8, v * 8, 8, 12, 4);
    const g = 64 + (n - 0.5) * 22 + (Assets.hash(x, y, 2) - 0.5) * 28;
    return [g, g * 1.01, g * 1.04];
  });
  T.grass = Assets.pixelTex(256, (u, v, x, y) => {
    const n = Assets.fbm(u * 6, v * 6, 6, 31, 5), h = Assets.hash(x, y, 13);
    return [92 + n * 50 + h * 20, 112 + n * 46 + h * 24, 58 + n * 20];
  });
  T.corrugated = Assets.pixelTex(256, (u, v, x, y) => {
    const rib = Math.sin(u * Math.PI * 2 * 12);
    const n = Assets.fbm(u * 4, v * 4, 4, 5, 3);
    let g = 188 + rib * 24 + (n - 0.5) * 24;
    g -= Math.max(0, 0.25 - v) * 60 * (n + 0.5);
    return [g, g, g];
  });
  T.corrBump = Assets.pixelTex(128, (u) => { const g = 128 + Math.sin(u * Math.PI * 2 * 12) * 120; return [g, g, g]; }, { srgb: false });
  T.panel = Assets.pixelTex(256, (u, v, x, y) => {
    const n = Assets.fbm(u * 5, v * 5, 5, 41, 4);
    let g = 220 + (n - 0.5) * 22;
    if (x < 3 || y % 128 < 2) g -= 70;
    return [g, g, g * 1.01];
  });
  T.metal = Assets.pixelTex(256, (u, v, x, y) => {
    const n = Assets.fbm(u * 8, v * 8, 8, 17, 5);
    const g = 205 + (n - 0.5) * 50 + (Assets.hash(x, y, 4) - 0.5) * 10;
    return [g, g, g];
  });
  T.ribbed = Assets.pixelTex(256, (u, v, x, y) => {
    const rib = ((x % 32) < 3) ? -50 : ((x % 32) < 5 ? 28 : 0);
    const n = Assets.fbm(u * 6, v * 6, 6, 23, 4);
    const g = 168 + rib + (n - 0.5) * 30 - ((y % 128) < 3 ? 40 : 0);
    return [g, g, g * 1.02];
  });
  T.grating = Assets.pixelTex(128, (u, v, x, y) => {
    const a = ((x + y) % 16 < 3) || ((x - y + 256) % 16 < 3);
    const g = a ? 150 : 45;
    return [g, g, g];
  });
  T.planks = Assets.pixelTex(256, (u, v, x, y) => {
    const plank = Math.floor(v * 8);
    const n = Assets.fbm(u * 2 + plank * 1.7, v * 32, 8, 51 + plank, 3);
    let r = 150 + (n - 0.5) * 60 + (plank % 2) * 10;
    if (y % 32 < 2) r -= 60;
    return [r, r * 0.74, r * 0.48];
  });
  T.fabric = Assets.pixelTex(128, (u, v, x, y) => {
    const w = ((x + y) % 4 < 2 ? 205 : 175) + Assets.hash(x, y, 77) * 40;
    return [w, w, w];
  });
  T.net = Assets.canvasTex(128, (ctx, w) => {
    ctx.clearRect(0, 0, w, w);
    ctx.strokeStyle = 'rgba(30,30,30,0.95)'; ctx.lineWidth = 5;
    for (let i = -w; i < w * 2; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + w, w); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i, w); ctx.lineTo(i + w, 0); ctx.stroke();
    }
  });
  T.chain = Assets.canvasTex(64, (ctx, w) => {
    ctx.clearRect(0, 0, w, w);
    ctx.strokeStyle = 'rgba(170,176,182,0.95)'; ctx.lineWidth = 2;
    for (let i = -w; i < w * 2; i += 16) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + w, w); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i, w); ctx.lineTo(i + w, 0); ctx.stroke();
    }
  });
  T.hatch = Assets.canvasTex(128, (ctx, w) => {
    ctx.clearRect(0, 0, w, w);
    ctx.fillStyle = 'rgba(250,204,21,0.92)';
    for (let i = -w; i < w * 2; i += 32) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 12, 0); ctx.lineTo(i + 12 - w, w); ctx.lineTo(i - w, w); ctx.closePath(); ctx.fill(); }
  });
  T.hazard = Assets.canvasTex(128, (ctx, w) => {
    ctx.fillStyle = '#111827'; ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#facc15';
    for (let i = -w; i < w * 2; i += 40) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 20, 0); ctx.lineTo(i + 20 - w, w); ctx.lineTo(i - w, w); ctx.closePath(); ctx.fill(); }
  });
  T.louver = Assets.pixelTex(128, (u, v, x, y) => {
    const s = (y % 16);
    const g = s < 3 ? 70 : 140 + s * 5 + (Assets.hash(x, y, 3) - 0.5) * 10;
    return [g * 0.9, g * 0.94, g];
  });
  return T;
}

export function signTex(lines, o = {}) {
  const w = o.w || 1024, h = o.h || 256;
  return Assets.canvasTex(w, (ctx) => {
    ctx.fillStyle = o.bg || '#00205b'; ctx.fillRect(0, 0, w, h);
    if (o.stripe) { ctx.fillStyle = o.stripe; ctx.fillRect(0, h - h * 0.12, w, h * 0.12); }
    if (o.border) { ctx.strokeStyle = o.border; ctx.lineWidth = h * 0.04; ctx.strokeRect(h * 0.04, h * 0.04, w - h * 0.08, h - h * 0.08); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    lines.forEach(L => {
      ctx.fillStyle = L.color || o.fg || '#f8fafc';
      ctx.font = `${L.weight || 700} ${Math.round(h * L.size)}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
      ctx.fillText(L.text, w * (L.x ?? 0.5), h * L.y);
    });
  }, { height: h, clamp: true });
}

export function decalTex(draw, w = 512, h = 512) {
  return Assets.canvasTex(w, (ctx) => { ctx.clearRect(0, 0, w, h); draw(ctx, w, h); }, { height: h, clamp: true });
}

export function finTex() {
  return Assets.canvasTex(512, (ctx, w) => {
    const g = ctx.createLinearGradient(0, w, w, 0);
    g.addColorStop(0, '#00205b'); g.addColorStop(1, '#0a3a8c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#00a3e0';
    ctx.beginPath(); ctx.moveTo(0, w * 0.82); ctx.quadraticCurveTo(w * 0.5, w * 0.55, w, w * 0.7); ctx.lineTo(w, w * 0.78); ctx.quadraticCurveTo(w * 0.5, w * 0.65, 0, w * 0.9); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 190px "Arial Narrow", "Helvetica Neue", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('54', w * 0.5, w * 0.38);
  });
}
