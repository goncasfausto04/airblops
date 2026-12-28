/**
 * The apron round gate 21 and its edges: concrete slabs with the stand's
 * markings (the yellow lead-in line, the stop bar, the stand number, the red
 * equipment restraint line, service roads), concrete blast walls along the east
 * and south edges, and floodlight masts. The terminal along the north edge is in
 * terminal.js.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { buildingMats } from './building-parts.js';
import { AC, HALF_X, HALF_Z, JET } from './layout.js';
import { APRONS } from './site.js';

const c = { cast: false };

/**
 * The lawn round the paving: `field` in pieces that leave out `rects` (all [x0, x1, z0, z1]). Never lay
 * grass under paving: the depth buffer can't tell 3 cm apart from far off, and the grass came through the
 * concrete and the runway seen from above.
 */
export function grassAround(B, M, field, rects) {
  const cuts = (a, b) => [...new Set([field[a], field[b], ...rects.flatMap((r) => [r[a], r[b]]).filter((v) => v > field[a] && v < field[b])])].sort((p, q) => p - q);
  const xs = cuts(0, 1), zs = cuts(2, 3);
  for (let j = 0; j < zs.length - 1; j++) {
    const z0 = zs[j], z1 = zs[j + 1], mz = (z0 + z1) / 2;
    let from = null;
    for (let i = 0; i < xs.length; i++) {
      const mx = (xs[i] + xs[i + 1]) / 2;
      const open = i < xs.length - 1 && !rects.some((r) => mx > r[0] && mx < r[1] && mz > r[2] && mz < r[3]);
      if (open && from === null) from = xs[i];
      if (!open && from !== null) {
        B.vis(B.plane(xs[i] - from, z1 - z0), M.grass, (from + xs[i]) / 2, -0.03, mz, { ...c, tint: 0xb3a268, uv: 8 });
        from = null;
      }
    }
  }
}

export function apron(B, M) {
  // Concrete slabs: every apron of the site plan (the grass round them: scenery.js, grassAround)
  const paving = slabTex(), slab = new THREE.MeshStandardMaterial({ map: paving, ...Assets.relief(paving, 1.8, { rough: 0.3 }), vertexColors: true, roughness: 0.93 });
  slab.userData.uv = 10; slab.envMapIntensity = 0.4;
  APRONS.forEach(([x0, x1, z0, z1]) => B.vis(Assets.boxGeo(x1 - x0, 0.3, z1 - z0), slab, (x0 + x1) / 2, -0.15, (z0 + z1) / 2, c));

  // Stand 21: lead-in line (centre line of the nose gear), stop bar, stand number, safety lines
  // One batch for all three colours. Project in metres so chips stay the same size on long lines.
  const paint = M.yellow.clone();
  paint.color.setHex(0xffffff); paint.vertexColors = true; paint.map = paintWear(); paint.alphaTest = 0.45;
  const stripe = (x0, z0, x1, z1, width, tint) => {
    B.vis(B.plane(width, Math.hypot(x1 - x0, z1 - z0)), paint, (x0 + x1) / 2, 0.012, (z0 + z1) / 2,
      { ...c, tint, ry: Math.atan2(x1 - x0, z1 - z0), uv: 5, ao: false });
  };
  stripe(-36, 0, AC.nose + 6, 0, 0.16, 0xe2b52c);
  stripe(-38, 4, -36, 0, 0.16, 0xe2b52c);
  stripe(AC.nose - 5.4, -2.2, AC.nose - 5.4, 2.2, 0.35, 0xe2b52c);
  stripe(AC.nose - 5.4, 0, AC.nose - 3.2, 0, 0.16, 0xe2b52c);
  B.vis(Assets.boxGeo(2.4, 0.02, 1.5), standMat(B), AC.nose + 3.2, 0.013, 0, { ...c, keepUV: true, ry: -Math.PI / 2 });
  // Red equipment restraint line round the stand, the stand's service road along the south edge
  const red = 0x8a1c10;
  const x0 = -38.5, x1 = 36, z0 = -30.6, z1 = 28.5;
  stripe(x0, z0, x1, z0, 0.2, red); stripe(x0, z1, x1, z1, 0.2, red); stripe(x1, z0, x1, z1, 0.2, red);
  [30.2, 33].forEach((z) => stripe(-40, z, HALF_X + 2, z, 0.14, 0xe2e0da));
  for (let x = -40; x < HALF_X + 2; x += 6) stripe(x, 31.6, x + 3, 31.6, 0.12, 0xe2e0da);
  // Hatched no-parking box under the jet bridge's drive column, and the hatched gate lane along the terminal
  hatch(B, JET.x, -8.2, 5.5, 3.4);
  hatch(B, 9, -32.05, 40, 2.3);   // (clear of the red line)
  // Lettering on the stand: "21" by the stop bar, oil stains
  for (let i = 0; i < 14; i++) {
    const x = -24 + Assets.hash(i, 1, 9) * 52, z = (Assets.hash(i, 2, 9) - 0.5) * 18;
    B.vis(Assets.getGeo('stain', () => new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2)), stainMat(), x, 0.008, z, { ...c, sx: 0.6 + Assets.hash(i, 3, 9) * 1.4, sz: 0.5 + Assets.hash(i, 4, 9), keepUV: true });
  }

  edges(B);
  floodlights(B, M);
}

// Faded binder with patches worn through to the concrete. Keep the mip levels mostly opaque.
let wear;
function paintWear() {
  if (!wear) wear = Assets.canvasTex(256, function* (ctx, w) {
    const img = ctx.createImageData(w, w);
    for (let y = 0; y < w; y++, yield) for (let x = 0; x < w; x++) {
      const grit = Assets.hash(x, y, 42), patch = Assets.fbm(x / 16, y / 16, 16, 12, 3);
      const f = patch * 0.72 + grit * 0.28;
      const i = (y * w + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 155 + 145 * f;
      img.data[i + 3] = f < 0.32 ? 0 : 255;
    }
    ctx.putImageData(img, 0, 0);
  });
  return wear;
}

/** Yellow diagonal hatching inside a yellow frame, centred at (x, z), w along X and d along Z. */
function hatch(B, x, z, w, d) {
  const tex = B.decalTex((ctx, W, H) => {
    ctx.fillStyle = 'rgba(226,181,44,0.9)';
    for (let i = -H; i < W + H; i += 48) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 14, 0); ctx.lineTo(i + 14 - H, H); ctx.lineTo(i - H, H); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = 'rgba(226,181,44,0.95)'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, W - 10, H - 10);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = ctx.createPattern(paintWear().image, 'repeat');
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }, 512, Math.max(64, Math.round(512 * d / w)));
  B.vis(B.plane(w, d), B.decalMat(tex), x, 0.012, z, { ...c, keepUV: true });
}

// ---------------------------------------------------------------------------
// Edges: precast concrete blast walls (east and south), floodlight masts
// ---------------------------------------------------------------------------
/** The wall's height, and half the thickness of its stem and its foot (details.js hangs signs on the stem). */
export const EDGE = { h: 2.5, stem: 0.16, foot: 0.3 };

function edges(B) {
  const { h, stem, foot } = EDGE, X = HALF_X + 0.4, Z = HALF_Z + 0.4, { plain } = buildingMats();
  // One metre of wall: a foot sloping up into the stem, its top edges taken off
  const unit = Assets.getGeo('aeroWall', () => {
    const s = new THREE.Shape();
    [[-foot, 0], [foot, 0], [foot, 0.16], [stem, 0.42], [stem, h - 0.04], [stem - 0.04, h], [0.04 - stem, h], [-stem, h - 0.04], [-stem, 0.42], [-foot, 0.16]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
    g.translate(0, 0, -0.5);
    return g;
  });
  const run = (xa, za, xb, zb) => {
    const len = Math.hypot(xb - xa, zb - za), n = Math.round(len / 2.4), w = len / n, f = B.frame((xa + xb) / 2, (za + zb) / 2, Math.atan2(xb - xa, zb - za));
    for (let i = 0; i < n; i++) {
      const at = (i + 0.5) * w - len / 2, k = Assets.hash(i, Math.round(xa), 5);
      f.vis(unit, plain, 0, 0, at, { sz: w - 0.03, tint: new THREE.Color(0xbab7af).multiplyScalar(0.94 + k * 0.1) });
      // The joint is closed a little behind the face
      if (i) f.vis(Assets.boxGeo(0.2, h - 0.06, 0.08), plain, 0, (h - 0.06) / 2, at - w / 2, { cast: false, tint: 0x6f6c66 });
    }
    f.col(0, 0.2, 0, foot * 2, 0.4, len, { surface: 'concrete' });
    f.col(0, h / 2, 0, stem * 2, h, len, { surface: 'concrete' });
  };
  run(-40, Z, X + stem, Z);
  run(X, -33.6, X, Z - stem);   // (ends against the south one's face)
}

function floodlights(B, M) {
  [[-33, 31.2], [8, 31.4], [40, 31.2], [43.4, -12]].forEach(([x, z], k) => {
    const h = 22, steel = { tint: 0x9aa0a6 };
    B.box(x, 0.4, z, 1.0, 0.8, 1.0, M.concPlain, { tint: 0xb8b4ab });
    B.vis(Assets.cylGeo(0.18, 0.32, h, 10), M.steel, x, h / 2, z, steel);
    B.collider(x, h / 2, z, 0.5, h, 0.5, 0, { surface: 'metal', map: false });
    B.vis(Assets.boxGeo(3.2, 0.12, 0.6), M.steel, x, h - 0.3, z, { ...steel, ry: k * 0.7 });
    for (let i = 0; i < 4; i++) {
      const a = k * 0.7, d = -1.2 + i * 0.8;
      B.vis(Assets.boxGeo(0.6, 0.5, 0.25), M.paint, x + Math.cos(a) * d, h + 0.15, z - Math.sin(a) * d, { ry: a, rx: -0.4, tint: 0x3a3e44 });
    }
  });
}

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------
/** Two by two concrete slabs (5 m each) with sealed joints, tyre marks and weathering. */
function slabTex() {
  const { fbm, hash, vnoise } = Assets;
  return Assets.pixelTex(1024, (u, v, x, y) => {
    const n = fbm(u * 8, v * 8, 8, 11, 5), big = fbm(u * 2, v * 2, 2, 12, 3), fine = vnoise(u * 256, v * 256, 256, 3), grit = hash(x, y, 14);
    const slabId = hash(Math.floor(u * 2), Math.floor(v * 2), 4), broom = vnoise(u * 6, v * 340, 340, 15);
    let g = 121 + slabId * 15 + (n - 0.5) * 34 + (big - 0.5) * 26 + (fine - 0.5) * 12 + (grit - 0.5) * 17 + (broom - 0.5) * 7;
    if (fine > 0.94) g -= 24;
    // (the joints: sealed with tar, their edges chipped and dirty)
    const j = Math.min(x % 512, 512 - (x % 512), y % 512, 512 - (y % 512)) + (vnoise(u * 90, v * 90, 90, 16) - 0.5) * 1.4;
    if (j < 2.6) g = 58; else if (j < 5) g += 7; else g -= 13 * Math.exp(-(j - 5) / 26);
    return [g * 1.01, g * 0.985, g * 0.94];
  });
}

let stain = null;
function stainMat() {
  if (stain) return stain;
  const tex = Assets.canvasTex(128, (ctx, w) => {
    const r = ctx.createRadialGradient(w / 2, w / 2, 4, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(30,28,26,0.45)'); r.addColorStop(0.6, 'rgba(30,28,26,0.2)'); r.addColorStop(1, 'rgba(30,28,26,0)');
    ctx.fillStyle = r; ctx.fillRect(0, 0, w, w);
  }, { clamp: true });
  stain = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  return stain;
}

let stand = null;
function standMat(B) {
  if (!stand) stand = B.decalMat(B.signTex([{ text: '21', y: 0.55, size: 0.9 }], { bg: 'rgba(0,0,0,0)', fg: '#e2b52c', w: 384, h: 240 }));
  return stand;
}
