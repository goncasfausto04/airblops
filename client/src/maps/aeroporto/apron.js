/**
 * The apron round gate 21 and its edges: concrete slabs with the stand's
 * markings (the yellow lead-in line, the stop bar, the stand number, the red
 * equipment restraint line, service roads), the terminal's facade along the
 * north edge (closed shutters below, the gate lounge's glass above, the
 * airport's name on the parapet), jersey barriers with wire along the east and
 * south edges, and floodlight masts.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { AC, HALF_X, HALF_Z, JET } from './layout.js';

/** The terminal's facade (its apron face) and height. */
export const TERMINAL = { z: -33.7, h: 14 };
const c = { cast: false };
/** The concrete under the play area and the stands east of it: [x0, x1, z0, z1]. */
export const APRON = [-70, 260, -41, 43];

/**
 * The lawn round the paving: a 7 km square in pieces that leave out `rects` ([x0, x1, z0, z1]). Never lay
 * grass under paving: the depth buffer can't tell 3 cm apart from far off, and the grass came through the
 * concrete and the runway seen from above.
 */
export function grassAround(B, M, rects) {
  const R = 3500, cuts = (a, b) => [...new Set([-R, R, ...rects.flatMap((r) => [r[a], r[b]])])].sort((p, q) => p - q);
  const xs = cuts(0, 1), zs = cuts(2, 3);
  for (let j = 0; j < zs.length - 1; j++) {
    const z0 = zs[j], z1 = zs[j + 1], mz = (z0 + z1) / 2;
    let from = null;
    for (let i = 0; i < xs.length; i++) {
      const mx = (xs[i] + xs[i + 1]) / 2;
      const open = i < xs.length - 1 && !rects.some((r) => mx > r[0] && mx < r[1] && mz > r[2] && mz < r[3]);
      if (open && from === null) from = xs[i];
      if (!open && from !== null) {
        B.vis(B.plane(xs[i] - from, z1 - z0), M.grass, (from + xs[i]) / 2, -0.03, mz, { ...c, tint: 0x9aa36a, uv: 8 });
        from = null;
      }
    }
  }
}

export function apron(B, M) {
  // Concrete slabs under the play area and the stands east of it (the grass beyond: scenery.js, grassAround)
  const slab = new THREE.MeshStandardMaterial({ map: slabTex(), vertexColors: true, roughness: 0.93 });
  slab.userData.uv = 10; slab.envMapIntensity = 0.4;
  const [ax0, ax1, az0, az1] = APRON;
  B.vis(Assets.boxGeo(ax1 - ax0, 0.3, az1 - az0), slab, (ax0 + ax1) / 2, -0.15, (az0 + az1) / 2, c);

  // Stand 21: lead-in line (centre line of the nose gear), stop bar, stand number, safety lines
  B.line(-36, 0, AC.nose + 6, 0, 0.16, M.yellow);
  B.line(-38, 4, -36, 0, 0.16, M.yellow);
  B.line(AC.nose - 5.4, -2.2, AC.nose - 5.4, 2.2, 0.35, M.yellow);
  B.line(AC.nose - 5.4, 0, AC.nose - 3.2, 0, 0.16, M.yellow);
  B.vis(Assets.boxGeo(2.4, 0.02, 1.5), standMat(B), AC.nose + 3.2, 0.013, 0, { ...c, keepUV: true, ry: -Math.PI / 2 });
  // Red equipment restraint line round the stand, the stand's service road along the south edge
  const red = M.red.clone(); red.color.setHex(0x8a1c10);   // (the shared red turned salmon pink in the daylight)
  const x0 = -38.5, x1 = 36, z0 = -30.6, z1 = 28.5;
  B.line(x0, z0, x1, z0, 0.2, red); B.line(x0, z1, x1, z1, 0.2, red); B.line(x1, z0, x1, z1, 0.2, red);
  [30.2, 33].forEach((z) => B.line(-40, z, HALF_X + 2, z, 0.14, M.whiteLine));
  for (let x = -40; x < HALF_X + 2; x += 6) B.line(x, 31.6, x + 3, 31.6, 0.12, M.whiteLine);
  // Hatched no-parking box under the jet bridge's drive column, and the hatched gate lane along the terminal
  hatch(B, JET.x, -8.2, 5.5, 3.4);
  hatch(B, 9, -31.9, 40, 2.6);
  // Lettering on the stand: "21" by the stop bar, oil stains
  for (let i = 0; i < 14; i++) {
    const x = -24 + Assets.hash(i, 1, 9) * 52, z = (Assets.hash(i, 2, 9) - 0.5) * 18;
    B.vis(Assets.getGeo('stain', () => new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2)), stainMat(), x, 0.008, z, { ...c, sx: 0.6 + Assets.hash(i, 3, 9) * 1.4, sz: 0.5 + Assets.hash(i, 4, 9), keepUV: true });
  }

  terminalFacade(B, M);
  edges(B, M);
  floodlights(B, M);
}

/** Yellow diagonal hatching inside a yellow frame, centred at (x, z), w along X and d along Z. */
function hatch(B, x, z, w, d) {
  const tex = B.decalTex((ctx, W, H) => {
    ctx.fillStyle = 'rgba(226,181,44,0.9)';
    for (let i = -H; i < W + H; i += 48) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 14, 0); ctx.lineTo(i + 14 - H, H); ctx.lineTo(i - H, H); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = 'rgba(226,181,44,0.95)'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, W - 10, H - 10);
  }, 512, Math.max(64, Math.round(512 * d / w)));
  B.vis(B.plane(w, d), B.decalMat(tex), x, 0.012, z, { ...c, keepUV: true });
}

// ---------------------------------------------------------------------------
// The terminal
// ---------------------------------------------------------------------------
function terminalFacade(B, M) {
  const z = TERMINAL.z, h = TERMINAL.h, x0 = -40, x1 = HALF_X + 0.5, len = x1 - x0, cx = (x0 + x1) / 2;
  const curtain = new THREE.MeshStandardMaterial({ map: curtainTex(), roughness: 0.12, metalness: 0.55, emissive: 0x0d1418, vertexColors: true });
  curtain.userData.uv = 4.5; curtain.envMapIntensity = 1.1;
  // Ground floor: concrete with roller shutters and service doors, one collider for the whole face
  B.vis(Assets.boxGeo(len, 4.4, 0.6), M.concPlain, cx, 2.2, z - 0.3, { tint: 0xd8d4cb });
  for (let x = x0 + 4; x < x1 - 3; x += 9) {
    if (Math.abs(x - JET.x) < 3) continue;
    B.vis(Assets.boxGeo(4.2, 3.4, 0.06), M.corr, x, 1.7, z + 0.03, { tint: 0x9aa2aa, uv: 2 });
    B.vis(Assets.boxGeo(4.4, 0.25, 0.2), M.steel, x, 3.5, z + 0.1, { tint: 0x5f656c });
  }
  for (let x = x0 + 8.5; x < x1 - 3; x += 18) {
    if (Math.abs(x - JET.x) < 3) continue;
    B.vis(Assets.boxGeo(1.1, 2.2, 0.06), M.paint, x, 1.1, z + 0.03, { tint: 0x46505a });
  }
  // Gate lounge glass above, mullions, a canopy at the floor line and the parapet with the airport's name
  B.vis(Assets.boxGeo(len, h - 5.4, 0.3), curtain, cx, 4.4 + (h - 5.4) / 2, z - 0.15, {});
  B.vis(Assets.boxGeo(len, 1.0, 0.8), M.white, cx, h - 0.5, z - 0.2, { tint: 0xe7e5df });
  B.vis(Assets.boxGeo(len, 0.3, 1.6), M.white, cx, 4.55, z + 0.5, { tint: 0xd5d3cc });
  B.collider(cx, h / 2, z - 0.25, len, h, 0.7, 0, { surface: 'concrete' });
  B.vis(Assets.boxGeo(26, 1.4, 0.05), nameMat(B), 4, h - 0.5, z + 0.22, { ...c, keepUV: true });
  // Where the fixed link meets the terminal: a closed fire door at the end of the link
  B.vis(Assets.boxGeo(JET.halfW * 2 + 0.6, 3.1, 0.6), M.white, JET.x, AC.floor + 1.3, z + 0.1, { tint: 0xc4c7cc });
  B.vis(Assets.boxGeo(JET.halfW * 2 - 0.1, 2.45, 0.08), M.paint, JET.x, AC.floor + 1.25, z + 0.48, { tint: 0x8b2a22 });
  B.vis(Assets.boxGeo(2.4, 0.85, 0.04), gateMat(B), JET.x + 3.6, AC.floor + 3.2, z + 0.04, { ...c, keepUV: true });
  // The rest of the building behind the facade, for the long views
  B.vis(Assets.boxGeo(len, h - 0.5, 40), M.concPlain, cx, (h - 0.5) / 2, z - 20.6, { ...c, tint: 0xcfcbc2 });
  B.vis(Assets.boxGeo(len - 6, 1.6, 30), M.steel, cx, h + 0.3, z - 20, { ...c, tint: 0x8d949b });
}

// ---------------------------------------------------------------------------
// Edges: jersey barriers with wire (east and south), floodlight masts
// ---------------------------------------------------------------------------
function edges(B, M) {
  const jersey = Assets.getGeo('aeroJersey', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.3, 0); s.lineTo(0.3, 0); s.lineTo(0.3, 0.08); s.lineTo(0.12, 0.3); s.lineTo(0.1, 0.95); s.lineTo(-0.1, 0.95); s.lineTo(-0.12, 0.3); s.lineTo(-0.3, 0.08); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 2.9, bevelEnabled: false });
    g.translate(0, 0, -1.45);
    return g;
  });
  const run = (xa, za, xb, zb) => {
    const len = Math.hypot(xb - xa, zb - za), n = Math.ceil(len / 3), ry = Math.atan2(xb - xa, zb - za);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, k = Assets.hash(i, Math.round(xa), 5);
      B.vis(jersey, M.concPlain, xa + (xb - xa) * t, 0, za + (zb - za) * t, { ry: ry + (k - 0.5) * 0.05, tint: new THREE.Color(0xc6c3bb).multiplyScalar(0.94 + k * 0.12) });
    }
    B.props.wire(xa, za, xb, zb, 1.3);
    B.collider((xa + xb) / 2, 0.8, (za + zb) / 2, 0.6, 1.6, len, ry, { surface: 'concrete' });
  };
  run(HALF_X + 0.4, -33.4, HALF_X + 0.4, HALF_Z + 0.4);
  run(-40, HALF_Z + 0.4, HALF_X + 0.4, HALF_Z + 0.4);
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
  return Assets.pixelTex(256, (u, v, x, y) => {
    const n = Assets.fbm(u * 8, v * 8, 8, 11, 4), fine = Assets.vnoise(u * 64, v * 64, 64, 3);
    const slabId = Assets.hash(Math.floor(u * 2), Math.floor(v * 2), 4);
    let g = 100 + slabId * 14 + (n - 0.5) * 30 + (fine - 0.5) * 12;
    const jx = Math.min(x % 128, 128 - (x % 128)), jy = Math.min(y % 128, 128 - (y % 128));
    if (jx < 1.5 || jy < 1.5) g = 58;
    else if (jx < 3 || jy < 3) g -= 22;
    return [g, g - 2, g - 6];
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

/** Glass curtain wall, 4.5 m tile: three columns of panes, two rows, a hint of the lounge's lights behind. */
function curtainTex() {
  return Assets.canvasTex(256, (ctx, w) => {
    const g = ctx.createLinearGradient(0, 0, 0, w);
    g.addColorStop(0, '#5f7d90'); g.addColorStop(0.5, '#33495a'); g.addColorStop(1, '#22313d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = 'rgba(255,240,210,0.35)';
    for (let x = 8; x < w; x += 40) { ctx.fillRect(x, 20, 22, 4); ctx.fillRect(x + 18, 148, 22, 4); }
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.moveTo(0, w * 0.7); ctx.lineTo(w * 0.6, 0); ctx.lineTo(w * 0.8, 0); ctx.lineTo(0, w * 0.95); ctx.fill();
    ctx.fillStyle = '#d9dcdf';
    for (let i = 0; i <= 3; i++) ctx.fillRect(i * w / 3 - 3, 0, 6, w);
    ctx.fillRect(0, w / 2 - 3, w, 6); ctx.fillRect(0, 0, w, 3); ctx.fillRect(0, w - 3, w, 3);
  });
}

let names = null;
function nameMat(B) {
  if (!names) names = B.decalMat(B.signTex([{ text: 'AEROPORTO HUMBERTO DELGADO  ·  LISBOA', y: 0.55, size: 0.62 }], { bg: '#e7e5df', fg: '#16365c', w: 2048, h: 110 }));
  names.transparent = false; names.depthWrite = true;
  return names;
}
let gate = null;
function gateMat(B) {
  if (!gate) gate = B.decalMat(B.signTex([{ text: '21', y: 0.56, size: 0.78, x: 0.16 }, { text: 'PORTA · GATE', y: 0.55, size: 0.26, x: 0.64 }], { bg: '#ffd400', fg: '#111', w: 512, h: 180 }));
  gate.transparent = false; gate.depthWrite = true;
  return gate;
}
let stand = null;
function standMat(B) {
  if (!stand) stand = B.decalMat(B.signTex([{ text: '21', y: 0.55, size: 0.9 }], { bg: 'rgba(0,0,0,0)', fg: '#e2b52c', w: 384, h: 240 }));
  return stand;
}
