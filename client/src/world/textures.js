/**
 * Procedural world textures, lightly weathered (concrete, cladding, panels,
 * grating, fabric, water, ...) plus
 * helpers for signs and decals drawn on canvases.
 */
import { Assets } from '../assets/index.js';

/** Sawn pine at u along a board and c (0..1) across it: [r, g, b, height]. `id` gives each board its own grain, tone and knot. */
function pine(u, c, id, light) {
  const { fbm, hash, vnoise } = Assets, tone = hash(id, 3, 90), grey = 0.25 + 0.5 * hash(id, 4, 90);
  const ku = hash(id, 5, 90) * 1.4, kc = 0.25 + 0.5 * hash(id, 6, 90), far = Math.hypot((u - ku) * 9, c - kc), knot = Math.max(0, 1 - far / 0.24);
  // (rings: long waves along the board that bend round the knot)
  const bend = c * 5 + fbm(u * 2.2 + id * 7, c * 1.4 + id, 4096, 87, 3) * 4.5 + 1.1 * Math.exp(-far * far * 7), ring = Math.abs((bend % 1) - 0.5) * 2, fibre = vnoise(u * 26, c * 46 + id * 50, 4096, 88);
  const g = (0.86 + 0.2 * tone) * light * (1 - 0.2 * ring * ring - 0.12 * fibre - 0.4 * Math.min(1, knot * 1.6));
  const mix = (a, b) => (a + (b - a) * grey) * g;
  return [mix(214, 188), mix(170, 164), mix(116, 134), 0.75 - 0.35 * ring * ring - 0.3 * fibre];
}
/** The nails of a crate's face. */
const NAILS = [];
for (const a of [0.035, 0.08]) for (const b of [0.035, 0.965, 0.3, 0.5, 0.7]) NAILS.push([a, b], [1 - a, b]);
for (const a of [0.2, 0.35, 0.5, 0.65, 0.8]) NAILS.push([a, 0.058], [a, 0.942], [a, a + 0.012]);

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
  // Boards of sawn pine, eight to the tile, each its own tone, a gap between them
  T.planks = Assets.pixelTex(512, (u, v, x, y) => {
    const k = Math.floor(v * 8), at = v * 8 - k, [r, g, b, h] = pine(u * 2 + hash(k, 1, 51), at, k + 3, 1);
    const gap = Math.min(1, Math.min(at, 1 - at) * 64 / 3), end = Math.abs(((u + hash(k, 2, 51)) % 1) * 512 - 256) < 1.5 ? 0.3 : 1, dark = (0.3 + 0.7 * gap) * end;
    return [r * dark, g * dark, b * dark, 255, h * 0.25 + 0.75 * Math.min(gap, end)];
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
  // One face of a wooden crate (mapped once per face): upright boards, a thicker frame and brace nailed over them,
  // the shade beside the raised boards, rusty nails, scuffed corners and dirt round the foot
  T.crate = Assets.pixelTex(512, (u, v, x, y) => {
    const F = 0.115, near = Math.min(u, v, 1 - u, 1 - v), slope = (u - v) * Math.SQRT1_2, brace = 0.056 - Math.abs(slope);
    let p, gap, lift = 0, shade = 1;
    if (near < F) {
      // (the frame: the upright boards run the whole height, the level ones fit between them)
      const up = Math.min(u, 1 - u) < F, a = up ? v : u, c = up ? Math.min(u, 1 - u) : Math.min(v, 1 - v), id = 20 + (up ? 0 : 2) + ((up ? u : v) > 0.5 ? 1 : 0);
      p = pine(a * 1.4 + id * 0.37, c / F, id, 0.9); lift = 1;
      gap = Math.min(1, Math.min(F - c, up ? 1 : Math.min(u, 1 - u) - F) * 512 / 2.5);
    } else if (brace > 0) {
      p = pine((u + v) * Math.SQRT1_2 * 1.4, (slope + 0.056) / 0.112, 31, 0.92); lift = 0.85;
      gap = Math.min(1, brace * 512 / 2.5);
    } else {
      const n = (u - F) / (1 - 2 * F) * 5, k = Math.floor(n), at = n - k;
      p = pine(v * 1.4 + k * 0.31, at, k, 1.06);
      gap = Math.min(1, Math.min(at, 1 - at) * 77 / 2.5);
      shade = 0.55 + 0.45 * Math.min(1, Math.min(near - F, -brace) * 512 / 13);
    }
    let [r, g, b, h] = p;
    // (dirt from the ground, hands and rain; pale scuffs along the outer edge)
    const dirt = Math.max(0, fbm(u * 5, v * 5, 5, 95, 4) - 0.52) * 0.9 + Math.max(0, v - 0.84) * 1.1, worn = Math.max(0, 1 - near * 512 / 7) * vnoise(u * 60, v * 60, 60, 96);
    const k = shade * (0.25 + 0.75 * gap) * (1 - Math.min(0.55, dirt));
    r = r * k + 46 * worn; g = g * k + 42 * worn; b = b * k + 36 * worn;
    let nail = 1;
    for (const [a, c] of NAILS) nail = Math.min(nail, Math.hypot(u - a, v - c) * 512 / 4.2);
    if (nail < 1) { r = 66; g = 58; b = 52; }
    return [r, g, b, 255, lift * 0.5 * gap + h * 0.14 + (nail < 1 ? -0.07 : 0)];
  }, { clamp: true });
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
