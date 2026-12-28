/**
 * Effect sprites (exposed as Assets.fx): muzzle flash front/side, soft glow,
 * smoke puff, bullet hole and scorch decals. All drawn on canvases at start-up.
 */
import { canvasTex, fbm } from './textures.js';

export const fx = (() => {
// The muzzle flash's colours from the middle out: fire, and the violet of a Mk II gun
const FIRE = { front: ['255,255,240', '255,232,160', '255,160,50', '255,90,0'], side: ['255,255,230', '255,200,90', '255,100,0'] };
const MK2 = { front: ['252,244,255', '218,180,255', '150,80,255', '90,20,255'], side: ['250,240,255', '185,125,255', '95,25,255'] };
const drawFlash = (rgb) => canvasTex(128, (ctx, w) => {
  const c = w / 2;
  ctx.save(); ctx.translate(c, c);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, c);
  g.addColorStop(0, `rgba(${rgb[0]},1)`); g.addColorStop(0.2, `rgba(${rgb[1]},0.95)`);
  g.addColorStop(0.5, `rgba(${rgb[2]},0.55)`); g.addColorStop(1, `rgba(${rgb[3]},0)`);
  ctx.fillStyle = g;
  for (let i = 0; i < 7; i++) {
    ctx.rotate((Math.PI * 2) / 7);
    ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(c * (0.75 + (i % 3) * 0.1), 0); ctx.lineTo(0, 5); ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(0, 0, c * 0.42, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}, { clamp: true });
const drawFlashSide = (rgb) => canvasTex(128, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, `rgba(${rgb[0]},1)`); g.addColorStop(0.35, `rgba(${rgb[1]},0.85)`); g.addColorStop(1, `rgba(${rgb[2]},0)`);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(0, h * 0.42); ctx.quadraticCurveTo(w * 0.5, h * 0.05, w, h * 0.5); ctx.quadraticCurveTo(w * 0.5, h * 0.95, 0, h * 0.58); ctx.closePath(); ctx.fill();
}, { clamp: true, height: 64 });
const soft = canvasTex(64, (ctx, w) => {
  const c = w / 2, g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
}, { clamp: true, srgb: false });
const smoke = canvasTex(128, (ctx, w) => {
  const img = ctx.createImageData(w, w);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const dx = x / w - 0.5, dy = y / w - 0.5, r = Math.sqrt(dx * dx + dy * dy) * 2;
    const n = fbm(x / w * 4, y / w * 4, 4, 77, 4);
    const a = Math.max(0, 1 - r) * (0.45 + n * 0.75);
    const i = (y * w + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.min(255, a * 255);
  }
  ctx.putImageData(img, 0, 0);
}, { clamp: true, srgb: false });
const hole = canvasTex(64, (ctx, w) => {
  const c = w / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(5,5,5,1)'); g.addColorStop(0.22, 'rgba(10,10,10,0.95)'); g.addColorStop(0.32, 'rgba(40,36,32,0.6)'); g.addColorStop(1, 'rgba(60,55,50,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
  ctx.strokeStyle = 'rgba(20,20,20,0.5)'; ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28; ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c + Math.cos(a) * c * 0.6, c + Math.sin(a) * c * 0.6); ctx.stroke(); }
}, { clamp: true });
const scorch = canvasTex(128, (ctx, w) => {
  const img = ctx.createImageData(w, w);
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const dx = x / w - 0.5, dy = y / w - 0.5, r = Math.sqrt(dx * dx + dy * dy) * 2;
    const n = fbm(x / w * 6, y / w * 6, 6, 21, 4);
    const a = Math.max(0, 1 - r * (0.8 + n * 0.5)) * 0.9;
    const i = (y * w + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 12; img.data[i + 3] = Math.min(255, a * 255);
  }
  ctx.putImageData(img, 0, 0);
}, { clamp: true });
return { flash: drawFlash(FIRE.front), flashSide: drawFlashSide(FIRE.side), flashMk2: drawFlash(MK2.front), flashSideMk2: drawFlashSide(MK2.side), soft, smoke, hole, scorch };
})();
