/**
 * Outside the windows, five storeys down: the street with its trees, Lisbon's blocks and tiled roofs going down
 * to the river. Only the sides with windows have a city. Scenery only: no shadows, no colliders; the buildings
 * share the bridge's four town materials.
 *
 * API: city(B, M)
 */
import { Assets } from '../../assets/index.js';
import { houseRoof, townMaterials } from '../ponte/city.js';
import { HX, HZ, STREET } from './layout.js';

const c = { cast: false };
const PASTELS = [0xf1ede4, 0xe9cf7a, 0xe6aaa2, 0xe0a866, 0xaecbe0, 0xf3e2c0, 0xd2dcb8, 0xf4f1ea, 0xf6efe2];
const ROOFS = [0xc0603a, 0xb3532f, 0xcc7448, 0xa8492c];
const PITCH = 24, STREETS = 9;         // metres between block centres, and between their walls
const RIVER = 330;                     // where the land ends (+Z)
/** How far the ground has dropped at z: the hill goes down to the river. */
const land = (z) => STREET - Math.min(1, Math.max(0, (z - 30) / (RIVER - 30))) * 16;

export function city(B, M) {
  const T = townMaterials();
  B.vis(B.plane(1500, 900), M.asphalt, 0, STREET - 17.5, 200, { ...c, tint: 0x8f8d88 });
  B.vis(B.plane(150, 110), M.asphalt, 0, STREET, 22, { ...c, tint: 0x9a9a98 });
  B.vis(B.plane(2400, 700), M.water, 0, STREET - 15.5, RIVER + 350, { ...c, keepUV: false });
  // Our own building, for who looks down along it
  B.vis(Assets.boxGeo(HX * 2 + 0.8, -STREET - 0.02, HZ * 2 + 0.8), T.modern, 0, STREET / 2 - 0.02, 0, { ...c, tint: 0xf2efe8, groundY: STREET, uv: 16 });
  for (let gx = -13; gx <= 13; gx++) for (let gz = -5; gz <= 13; gz++) {
    const x = gx * PITCH, z = gz * PITCH + 14;
    if (Math.abs(x) < 34 && z < 42) continue;                         // our own block and the street round it
    if (z < -30 && Math.abs(x) < 60 - z) continue;                    // behind the wall without windows
    if (z > RIVER - 14) continue;
    block(B, T, x, z, gx, gz);
  }
  trees(B, M);
  farShore(B, M, T);
}

/** A block of two to four houses sharing walls round a corner. */
function block(B, T, x, z, gx, gz) {
  const r = (k) => Assets.hash(gx * 31 + gz, k, 211), g = land(z), size = PITCH - STREETS;
  if (r(0) < 0.07) return;                                             // a square
  const n = 2, w = size / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const q = (k) => Assets.hash(gx * 57 + i, gz * 43 + j, 220 + k), modern = r(1) < 0.16;
    const storeys = modern ? 6 + Math.floor(r(2) * 3) : 3 + Math.floor(q(1) * 3), H = storeys * 3.3;
    const px = x + (i - 0.5) * w, pz = z + (j - 0.5) * w, tint = PASTELS[Math.floor((modern ? r(3) : q(2)) * PASTELS.length)];
    B.vis(Assets.boxGeo(w, H + 3, w), modern ? T.modern : T.facade, px, g + H / 2 - 1.5, pz, { ...c, tint, groundY: g, uv: 13.2 });
    if (modern) B.vis(Assets.boxGeo(w, 0.4, w), T.flat, px, g + H + 0.2, pz, { ...c, tint: 0xa9a196 });
    else B.vis(houseRoof(), T.roof, px, g + H, pz, { ...c, sx: w + 0.5, sy: 2.2 + q(3), sz: w + 0.5, tint: ROOFS[Math.floor(q(4) * ROOFS.length)] });
  }
}

/** Trees along the street under the windows. */
function trees(B, M) {
  const crown = Assets.sphGeo(1, 8, 6), tree = (x, z, i) => {
    const s = 2.6 + Assets.hash(i, 1, 230) * 1.4;
    B.vis(Assets.cylGeo(0.2, 0.28, 1, 5, true), M.grass, x, STREET + 2, z, { ...c, sy: 4, tint: 0x5a4632 });
    B.vis(crown, M.grass, x, STREET + 4.4 + s * 0.5, z, { ...c, sx: s, sy: s * 0.85, sz: s, tint: i % 2 ? 0x4b7038 : 0x3d6334 });
  };
  for (let i = 0; i < 11; i++) tree(-40 + i * 8, 24, i);
  for (let i = 0; i < 5; i++) { tree(-32, -12 + i * 8, i + 20); tree(32, -12 + i * 8, i + 30); }
}

/** Across the river: low hills with a few pale blocks. */
function farShore(B, M, T) {
  for (let i = 0; i < 26; i++) {
    const r = (k) => Assets.hash(i, k, 240), x = -900 + i * 72, z = 960 + r(1) * 60;
    B.vis(Assets.sphGeo(1, 12, 6), M.grass, x, STREET - 24, z, { ...c, sx: 90 + r(2) * 60, sy: 34 + r(3) * 26, sz: 60, tint: 0x6c8065 });
    B.vis(Assets.boxGeo(26, 16, 12), T.modern, x + r(4) * 30, STREET - 4 + r(5) * 8, 890, { ...c, tint: 0xeae6dc, uv: 14, groundY: -60 });
  }
}
