/**
 * The footbridge over the tracks: a works bridge of boards on two steel beams, with mesh guards, its two stairs, a tower
 * of concrete ballast blocks under it in each track lane, posts down to the kiosk's roof, and the station's signs hung on
 * its sides. The plan has its floor, the stairs and the towers (layout.js); the guards' colliders are here.
 *
 * API: bridge(B), wireMat() (see-through wire mesh, for the fences round the map too)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { bar, kitMats } from '../../world/vehicle-kit.js';
import { DECK, boxes } from './layout.js';
import { sign, signMat } from './signs.js';

const RAIL = 1.15;                          // the guards' height
const POST = 0x5c6268, BEAM = 0x6d5f4a;     // (the beams: brown primer, so that the deck reads as put up in a hurry)
const LOW = 3.94, UNDER = DECK - 0.06;      // the beams' underside, the boards'
const c0 = { cast: false }, c1 = { cast: false, ao: false }, { hash } = Assets;

/** See-through wire mesh, 10 cm to a square: it stops people, not bullets. (An even film over the view greyed the office.) */
let wire = null;
export function wireMat() {
  if (wire) return wire;
  const map = Assets.canvasTex(256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(98,106,112,0.9)';
    for (let i = 0; i < 5; i++) { ctx.fillRect((i * w) / 5, 0, 2, h); ctx.fillRect(0, (i * h) / 5, w, 2); }
  });
  wire = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  wire.userData.uv = 0.5;
  return wire;
}

export function bridge(B) {
  const { x1: bx, z1: bz } = boxes.find((b) => b.kind === 'bridge'), stairs = boxes.filter((b) => b.kind === 'stair');
  for (const b of stairs) {
    // up from the end nearer its own platform's lift side to the bridge, so each half's climbs towards x = 0
    const from = Math.abs(b.x0) > Math.abs(b.x1) ? b.x0 : b.x1, steps = 14;
    B.stairs(from, (b.z0 + b.z1) / 2, -Math.sign(from), 0, b.z1 - b.z0, b.y1 - b.y0, steps, (b.x1 - b.x0) / steps, POST, [1, 1], b.y0);
  }
  floor(B, bx, bz);
  towers(B);
  // The guards, open where the two stairs land
  const y = DECK + RAIL / 2;
  for (const s of [1, -1]) {
    const { z0, z1 } = stairs.find((b) => Math.sign(b.x0 + b.x1) === s);
    for (const [a, b] of [[-bz, z0], [z1, bz]]) if (b - a > 0.05) guard(B, s * (bx - 0.04), y, (a + b) / 2, 0.06, b - a);
    guard(B, 0, y, s * (bz - 0.04), bx * 2 - 0.2, 0.06);
  }
  // The signs, on the beams' outer sides: the station's name over the middle platform, line numbers over the others
  const put = (name, w, s, z) => B.vis(sign(name, w), signMat(), s * (bx + 0.064), (LOW + UNDER) / 2, z, { ...c1, keepUV: true, ry: (s * Math.PI) / 2 });
  const back = (w, s, z) => B.vis(Assets.boxGeo(0.02, 0.34, w + 0.04), kitMats().paint, s * (bx + 0.053), (LOW + UNDER) / 2, z, { ...c0, tint: 0x23282c });
  for (const s of [-1, 1]) for (const [name, w, z] of [['NOME', 2.4, 0], ['LINHA65', 1.2, 2.4 * s], ['LINHA87', 1.2, -13.45], ['LINHA43', 1.2, 13.45]]) { put(name, w, s, z); back(w, s, z); }
}

/** Boards across two I-beams, tied together below by struts and crosses. */
function floor(B, bx, bz) {
  const M = B.mats, n = Math.round((bz * 2) / 0.44), w = (bz * 2) / n, geo = Assets.boxGeo(bx * 2, 0.06, +(w - 0.008).toFixed(3)), beam = { tint: BEAM };
  for (let i = 0; i < n; i++) B.vis(geo, M.wood, 0, DECK - 0.03, -bz + (i + 0.5) * w, { tint: [0xb59a74, 0xa58a66, 0xc2a881, 0x957c5d][Math.floor(hash(i, 1, 131) * 4)], cast: true });
  for (const s of [-1, 1]) {
    const x = s * (bx - 0.05), h = UNDER - LOW;
    B.vis(Assets.boxGeo(0.03, h - 0.02, bz * 2 - 0.02), M.steel, x, LOW + h / 2, 0, beam);
    for (const y of [LOW + 0.012, UNDER - 0.013]) B.vis(Assets.boxGeo(0.19, 0.024, bz * 2 - 0.01), M.steel, x, y, 0, beam);
    for (let z = -bz + 0.2; z < bz; z += 1.5) B.vis(Assets.boxGeo(0.14, h - 0.05, 0.016), M.steel, x, LOW + h / 2, z, { ...c0, ...beam });
  }
  const step = (bz * 2 - 0.4) / 14, r = bx - 0.07;
  for (let i = 0; i <= 14; i++) {
    const z = -bz + 0.2 + i * step; B.vis(Assets.boxGeo(r * 2, 0.12, 0.08), M.steel, 0, UNDER - 0.09, z, { ...c0, ...beam });
    if (i < 14) for (const s of [-1, 1]) bar(B, [-s * r, UNDER - 0.17 - (s > 0 ? 0.045 : 0), z], [s * r, UNDER - 0.17 - (s > 0 ? 0.045 : 0), z + step], 0.04, M.steel, { ...c0, ...beam });
  }
}

/** What carries it: concrete blocks stacked between four posts in each track lane, and posts on the kiosk's roof. */
function towers(B) {
  const M = B.mats, steel = { tint: BEAM };
  for (const b of boxes.filter((t) => t.look === 'tower')) {
    const L = b.x1 - b.x0, D = b.z1 - b.z0, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, h = b.y1 / 4, r = L / 2 - 0.1, q = D / 2 - 0.12;
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const o = { tint: [0xb1aca0, 0xa39e92, 0xbcb7ab][Math.floor(hash(i, s + 2 + (z > 0 ? 5 : 0), 132) * 3)] }, y = (i + 0.5) * h;
      if (i % 2) B.vis(Assets.chamferBox(L / 2 - 0.006, h - 0.008, D - 0.01, 0.03), M.concPlain, x + s * L / 4, y, z, o);
      else B.vis(Assets.chamferBox(L - 0.01, h - 0.008, D / 2 - 0.006, 0.03), M.concPlain, x, y, z + s * D / 4, o);
      // the pockets they are lifted by
      if (i % 2 === 0) for (const e of [-1, 1]) B.vis(Assets.boxGeo(0.012, 0.09, 0.22), M.dark, x + e * (L / 2 - 0.007), y + 0.16, z + s * D / 4, c0);
    }
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      B.vis(Assets.boxGeo(0.1, LOW - b.y1, 0.1), M.steel, x + i * r, (LOW + b.y1) / 2, z + j * q, steel);
      B.vis(Assets.boxGeo(0.2, 0.02, 0.2), M.steel, x + i * r, b.y1 + 0.006, z + j * q, { ...c0, ...steel });
    }
    for (const i of [-1, 1]) for (const s of [-1, 1]) bar(B, [x + i * r, b.y1 + 0.12, z - s * q], [x + i * r, LOW - 0.08, z + s * q], 0.045, M.steel, { ...c0, ...steel });
    for (const j of [-1, 1]) for (const s of [-1, 1]) bar(B, [x - s * r, b.y1 + 0.12, z + j * q], [x + s * r, LOW - 0.08, z + j * q], 0.045, M.steel, { ...c0, ...steel });
    for (const j of [-1, 1]) B.vis(Assets.boxGeo(L, 0.1, 0.1), M.steel, x, LOW - 0.04, z + j * q, { ...c0, ...steel });
  }
  const kiosk = boxes.find((b) => b.kind === 'kiosk');
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) { B.vis(Assets.boxGeo(0.1, LOW - kiosk.y1, 0.1), M.steel, i * 0.75, (LOW + kiosk.y1) / 2, j, steel); bar(B, [i * 0.75, kiosk.y1 + 0.12, -j], [i * 0.75, LOW - 0.08, j], 0.045, M.steel, { ...c0, ...steel }); }
    B.vis(Assets.boxGeo(1.6, 0.1, 0.1), M.steel, 0, LOW - 0.04, i, { ...c0, ...steel }); B.vis(Assets.boxGeo(0.16, 0.05, 2.2), M.steel, i * 0.75, kiosk.y1 + 0.022, 0, steel);
  }
}

/** A guard rail: mesh between a top rail and posts, a kick plate at its foot. */
function guard(B, x, y, z, sx, sz) {
  const M = B.mats, long = Math.max(sx, sz), alongZ = sz > sx, steel = { tint: POST }, dim = (v) => +v.toFixed(3);
  B.vis(Assets.boxGeo(alongZ ? 0.02 : sx, RAIL - 0.08, alongZ ? sz : 0.02), wireMat(), x, y - 0.02, z);
  B.vis(Assets.boxGeo(alongZ ? 0.06 : sx, 0.06, alongZ ? sz : 0.06), M.steel, x, y + RAIL / 2 - 0.03, z, steel);
  B.vis(Assets.boxGeo(alongZ ? 0.03 : dim(sx - 0.02), 0.13, alongZ ? dim(sz - 0.02) : 0.03), M.wood, x, y - RAIL / 2 + 0.068, z, { ...c0, tint: 0xc9a23a });
  const n = Math.max(1, Math.round(long / 2.2));
  for (let i = 0; i <= n; i++) {
    const d = (i / n - 0.5) * (long - 0.05);
    B.vis(Assets.boxGeo(0.05, RAIL - 0.06, 0.05), M.steel, x + (alongZ ? 0 : d), y - 0.03, z + (alongZ ? d : 0), steel);
  }
  B.collider(x, y, z, sx, RAIL, sz, 0, { shot: false, surface: 'metal', map: false });
}
