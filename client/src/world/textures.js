/**
 * Procedural world textures, lightly weathered (concrete, cladding, panels,
 * grating, fabric, cracked glass, water, ...) plus
 * helpers for signs and decals drawn on canvases.
 */
import { Assets } from '../assets/index.js';

export function makeTextures() {
  const T = {};
  const { fbm, hash, vnoise } = Assets;
  // Weathered apron concrete: slab joints, stains, pitting (burn marks are separate decals)
  T.concrete = Assets.pixelTex(512, (u, v, x, y) => {
    const n = fbm(u * 8, v * 8, 8, 1, 5), n2 = fbm(u * 3, v * 3, 3, 7, 3);
    let g = 114 + (n - 0.5) * 30 + (n2 - 0.5) * 38 + (hash(x, y, 3) - 0.5) * 16;
    if (x < 3 || y < 3) g -= 50;
    if (vnoise(u * 40, v * 40, 40, 9) > 0.92) g -= 22;
    return [g, g * 0.975, g * 0.94];
  });
  T.asphalt = Assets.pixelTex(256, (u, v, x, y) => {
    const n = fbm(u * 8, v * 8, 8, 12, 4);
    const g = 60 + (n - 0.5) * 22 + (hash(x, y, 2) - 0.5) * 28;
    return [g * 1.02, g, g * 0.97];
  });
  // Dry summer grass with greener and sunburnt patches
  T.grass = Assets.pixelTex(256, (u, v, x, y) => {
    const n = fbm(u * 6, v * 6, 6, 31, 5), h = hash(x, y, 13);
    const a = Math.min(1, Math.max(0, (fbm(u * 3, v * 3, 3, 61, 4) - 0.48) * 4));
    const r = 88 + n * 26 + h * 14, g = 98 + n * 26 + h * 12, b = 62 + n * 16 + h * 10;
    return [r + (138 - r) * a * 0.5, g + (124 - g) * a * 0.5, b + (86 - b) * a * 0.5];
  });
  // Corrugated cladding with streaks of rust down a few ribs. Seamless both ways: it tiles every 3 m up
  // tall walls (the hangar, containers), and darkening the top of each tile drew a band every 3 m
  T.corrugated = Assets.pixelTex(256, (u, v, x, y) => {
    const rib = Math.sin(u * Math.PI * 2 * 12);
    const n = fbm(u * 4, v * 4, 4, 5, 3);
    const g = 186 + rib * 24 + (n - 0.5) * 26;
    const col = Math.floor(x / 9) % 28, run = hash(col, 0, 11) > 0.8 ? Math.max(0, fbm(col * 0.37, v * 3, 3, 13, 2) - 0.42) * 2.2 : 0;
    const rust = Math.min(1, run * 0.3 + Math.max(0, fbm(u * 5, v * 5, 5, 45, 4) - 0.7) * 1.6);
    return [g * (1 - rust * 0.2) + rust * 24, g * (1 - rust * 0.38) + rust * 6, g * (1 - rust * 0.52)];
  });
  T.corrBump = Assets.pixelTex(128, (u) => { const g = 128 + Math.sin(u * Math.PI * 2 * 12) * 120; return [g, g, g]; }, { srgb: false });
  T.panel = Assets.pixelTex(256, (u, v, x, y) => {
    const n = fbm(u * 5, v * 5, 5, 41, 4);
    let g = 212 + (n - 0.5) * 22 - Math.max(0, fbm(u * 3, v * 3, 3, 43, 4) - 0.55) * 70;
    if (x < 3 || y % 128 < 2) g -= 70;
    return [g, g * 0.97, g * 0.92];
  });
  // Painted metal, chipped and rusting in places
  T.metal = Assets.pixelTex(256, (u, v, x, y) => {
    const n = fbm(u * 8, v * 8, 8, 17, 5);
    const g = 200 + (n - 0.5) * 50 + (hash(x, y, 4) - 0.5) * 10;
    const rust = Math.min(1, Math.max(0, fbm(u * 6, v * 6, 6, 71, 4) - 0.7) * 2 + (vnoise(u * 48, v * 48, 48, 5) > 0.93 ? 0.25 : 0));
    return [g * (1 - rust * 0.25) + rust * 20, g * (1 - rust * 0.42), g * (1 - rust * 0.56)];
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
  // Canvas: a soft weave (a hard 2-pixel diagonal checker read as moiré on big canvas faces)
  T.fabric = Assets.pixelTex(128, (u, v, x, y) => {
    const w = 194 + Math.sin(x * Math.PI / 2) * Math.sin(y * Math.PI / 2) * 6 + (Assets.fbm(u * 16, v * 16, 16, 77, 2) - 0.5) * 26;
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
  T.hazard = Assets.canvasTex(128, (ctx, w) => {
    ctx.fillStyle = '#111827'; ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#facc15';
    // 45° stripes whose period (32 px) divides the tile, so repeats join without a seam
    for (let i = -w; i < w * 2; i += 32) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 16, 0); ctx.lineTo(i + 16 - w, w); ctx.lineTo(i - w, w); ctx.closePath(); ctx.fill(); }
  });
  // One face of a wooden crate (mapped once per face): vertical boards, a darker frame, a diagonal brace, nails
  T.crate = Assets.canvasTex(256, (ctx, w) => {
    for (let k = 0; k < 6; k++) {
      const x = (k * w) / 6, n = Assets.hash(k, 1, 91);
      ctx.fillStyle = `rgb(${172 + n * 26},${128 + n * 20},${80 + n * 14})`; ctx.fillRect(x, 0, w / 6, w);
      for (let g = 0; g < 7; g++) {   // grain
        const gx = x + 4 + Assets.hash(k, g, 92) * (w / 6 - 8);
        ctx.strokeStyle = 'rgba(90,58,30,0.18)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(gx, 0); ctx.bezierCurveTo(gx + 3, w * 0.3, gx - 3, w * 0.7, gx + 1, w); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(60,38,20,0.55)'; ctx.fillRect(x, 0, 2, w);
    }
    const f = 26, frame = (x, y, fw, fh) => {
      ctx.fillStyle = '#9a6a3c'; ctx.fillRect(x, y, fw, fh);
      ctx.strokeStyle = 'rgba(50,30,14,0.6)'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, fw - 2, fh - 2);
    };
    ctx.save(); ctx.translate(w / 2, w / 2); ctx.rotate(Math.PI / 4); frame(-w * 0.7, -f / 2, w * 1.4, f); ctx.restore();
    frame(0, 0, w, f); frame(0, w - f, w, f); frame(0, 0, f, w); frame(w - f, 0, f, w);
    ctx.fillStyle = '#3b3530';
    [[f / 2, f / 2], [w - f / 2, f / 2], [f / 2, w - f / 2], [w - f / 2, w - f / 2], [w / 2, f / 2], [w / 2, w - f / 2], [f / 2, w / 2], [w - f / 2, w / 2]]
      .forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill(); });
  });
  // Sooty glass, cracked around a few impacts (alpha in the texture)
  T.glass = Assets.canvasTex(256, (ctx, w) => {
    const g = ctx.createLinearGradient(0, 0, 0, w);
    g.addColorStop(0, 'rgba(120,128,130,0.30)'); g.addColorStop(1, 'rgba(60,52,46,0.62)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
    ctx.strokeStyle = 'rgba(225,222,212,0.42)'; ctx.lineWidth = 1;
    [[0.3, 0.35], [0.75, 0.7]].forEach(([cx, cy], k) => {
      const x0 = cx * w, y0 = cy * w;
      for (let i = 0; i < 9; i++) {
        let a = (i / 9) * Math.PI * 2 + k, x = x0, y = y0;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (let j = 0; j < 6; j++) { a += (hash(i, j, k) - 0.5) * 0.7; x += Math.cos(a) * 14; y += Math.sin(a) * 14; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      [10, 22].forEach((r) => { ctx.beginPath(); ctx.arc(x0, y0, r + k * 3, 0, Math.PI * 2); ctx.stroke(); });
      ctx.clearRect(x0 - 4, y0 - 4, 8, 8);
    });
  }, { aniso: false });
  // Slow swell on the river (bump map)
  T.waves = Assets.pixelTex(256, (u, v) => { const g = 128 + (fbm(u * 8, v * 4, 8, 91, 4) - 0.5) * 220; return [g, g, g]; }, { srgb: false });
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
      // "Arial Narrow" is missing on most Linux and many Windows machines, and the wider fallback
      // ran past the board's edges: squeeze each line into the board instead
      const x = L.x ?? 0.5;
      ctx.fillText(L.text, w * x, h * L.y, w * Math.min(x, 1 - x) * 2 - h * 0.16);
    });
  }, { height: h, clamp: true });
}

export function decalTex(draw, w = 512, h = 512) {
  return Assets.canvasTex(w, (ctx) => { ctx.clearRect(0, 0, w, h); draw(ctx, w, h); }, { height: h, clamp: true });
}
