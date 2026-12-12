/**
 * Everything beyond the play area, built without shadows: the terminal running
 * on east and west with the next stands and their jet bridges, the taxiway and
 * the runway (markings and edge lights), the control tower behind the
 * terminal, and Lisbon all round the airport: blocks of flats and old houses
 * on low hills, and the suburbs' towers further out.
 *
 * The airport's layout is not a survey of the real one: the stand, the taxiway
 * and the runway are placed so that the aircraft moving on them pass in view of
 * the apron (see a321.js).
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { houseRoof, storeyHeight, townMaterials } from '../ponte/city.js';
import { RUNWAY_Z, STANDS_X, TAXIWAY_Z } from './a321.js';
import { APRON, TERMINAL, grassAround } from './apron.js';

const c = { cast: false };
const PASTELS = [0xf3e7c8, 0xf1d3b3, 0xe9c4b8, 0xd8e3e8, 0xf4efe6, 0xe8d38f, 0xc9d9c3, 0xf0c9a0];
const MODERN = [0xf2efe8, 0xe6e1d6, 0xd9d4ca, 0xeadbc8, 0xcfd6da];
const ROOFS = [0xc0603a, 0xb3532f, 0xcc7448, 0xa8492c];

export function scenery(B, M) {
  terminalWings(B, M);
  airfield(B, M);
  tower(B, M, -96, -128);
  town(B);
}

// ---------------------------------------------------------------------------
// Terminal, stands
// ---------------------------------------------------------------------------
function terminalWings(B, M) {
  const z = TERMINAL.z, h = TERMINAL.h;
  const curtain = new THREE.MeshStandardMaterial({ color: 0x3c5466, roughness: 0.15, metalness: 0.6, emissive: 0x0b1116 });
  // East: the concourse with the next gates (their stands hold the parked A321s)
  B.vis(Assets.boxGeo(170, h, 40), M.concPlain, 46.5 + 85, h / 2, z - 20, { ...c, tint: 0xd8d4cb });
  B.vis(Assets.boxGeo(170, h - 5.05, 0.2), curtain, 46.5 + 85, 4.45 + (h - 5.05) / 2, z + 0.05, c);   // (its foot inside the canopy)
  B.vis(Assets.boxGeo(170, 0.3, 1.6), M.white, 46.5 + 85, 4.55, z + 0.8, { ...c, tint: 0xd5d3cc });
  STANDS_X.forEach((x) => standBridge(B, M, x, z));
  // West, behind the hangar: older, lower buildings
  B.vis(Assets.boxGeo(140, 10, 46), M.concPlain, -190, 5, z - 10, { ...c, tint: 0xcfcbc2 });
  B.vis(Assets.boxGeo(60, 8, 36), M.concPlain, -150, 4, 48, { ...c, tint: 0xd2cdc2 });
}

/** A fixed jet bridge out to the parked aircraft's front door (nose-in, door 1 is 5 m aft of the nose, so at z = -22.5). */
function standBridge(B, M, x, z) {
  const doorZ = -23.1, len = doorZ - z;
  B.vis(Assets.boxGeo(2.6, 2.7, len), M.white, x - 3.4, 4.4, (z + doorZ) / 2, { ...c, tint: 0xc4c7cc });
  B.vis(Assets.boxGeo(0.4, 3.5, 0.4), M.steel, x - 3.4, 1.75, doorZ + 1.5, { ...c, tint: 0x6b7178 });
  B.vis(Assets.boxGeo(3.4, 2.9, 2.0), M.white, x - 3.4, 4.4, doorZ + 0.6, { ...c, tint: 0xc9ccd0 });
  B.line(x, -26, x, 30, 0.16, M.yellow);
}

// ---------------------------------------------------------------------------
// Taxiway and runway
// ---------------------------------------------------------------------------
function airfield(B, M) {
  const asphalt = { ...c, tint: 0x8e8c88 };
  // Link from the apron to the taxiway, the taxiway, the runway and the shoulders
  const taxi = [-1800, 1800, TAXIWAY_Z - 11.5, TAXIWAY_Z + 11.5], runway = [-1900, 1900, RUNWAY_Z - 30, RUNWAY_Z + 30];
  const links = [[56, 84, APRON[3], taxi[2]], [-174, -146, taxi[3], runway[2]]];   // (edge to edge: overlapping, they flickered)
  const pave = ([x0, x1, z0, z1], o) => B.vis(Assets.boxGeo(x1 - x0, 0.1, z1 - z0), M.asphalt, (x0 + x1) / 2, 0.0, (z0 + z1) / 2, o);
  [taxi, ...links].forEach((r) => pave(r, asphalt));
  pave(runway, { ...c, tint: 0x6f6d6a });
  grassAround(B, M, [APRON, taxi, runway, ...links]);
  // Markings: taxiway centre line (yellow), runway edges and centre line (white), threshold bars, touchdown zones
  B.line(-1800, TAXIWAY_Z, 1800, TAXIWAY_Z, 0.3, M.yellow, 0.06);
  B.line(70, 42, 70, TAXIWAY_Z, 0.3, M.yellow, 0.06);
  B.line(-160, TAXIWAY_Z, -160, RUNWAY_Z, 0.3, M.yellow, 0.06);
  [-22.5, 22.5].forEach((dz) => B.line(-1900, RUNWAY_Z + dz, 1900, RUNWAY_Z + dz, 0.9, M.whiteLine, 0.06));
  for (let x = -1850; x < 1850; x += 50) B.line(x, RUNWAY_Z, x + 30, RUNWAY_Z, 0.9, M.whiteLine, 0.06);
  [-1, 1].forEach((s) => {
    for (let k = -7; k <= 7; k++) if (k) B.line(s * 1880, RUNWAY_Z + k * 2.8, s * 1850, RUNWAY_Z + k * 2.8, 1.8, M.whiteLine, 0.06);
    [300, 450].forEach((d) => [-1, 1].forEach((dz) => B.line(s * (1850 - d), RUNWAY_Z + dz * 9, s * (1850 - d - 45), RUNWAY_Z + dz * 9, 4, M.whiteLine, 0.06)));
  });
  // Edge lights (runway white, taxiway blue) and a row of approach lights past the west end
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 1.2 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x9ec5ff, emissive: 0x2f6bff, emissiveIntensity: 1.4 });
  const geo = Assets.boxGeo(0.4, 0.35, 0.4);
  for (let x = -1850; x <= 1850; x += 60) [-24, 24].forEach((dz) => B.vis(geo, lamp, x, 0.2, RUNWAY_Z + dz, c));
  for (let x = -1000; x <= 1000; x += 40) [-12.5, 12.5].forEach((dz) => B.vis(geo, blue, x, 0.2, TAXIWAY_Z + dz, c));
  for (let x = -1880; x > -2300; x -= 30) B.vis(Assets.boxGeo(0.6, 2.4, 6), lamp, x, 1.2, RUNWAY_Z, c);
  // Windsock and the instrument landing system's antenna array at the far end
  B.vis(Assets.cylGeo(0.12, 0.12, 6, 6), M.steel, 240, 3, RUNWAY_Z - 60, { ...c, tint: 0xd9dbdc });
  B.vis(Assets.getGeo('sock', () => new THREE.ConeGeometry(0.6, 3.2, 10, 1, true).rotateZ(Math.PI / 2)), M.paint, 241.8, 5.7, RUNWAY_Z - 60, { ...c, tint: 0xf26a1b });
  for (let k = -6; k <= 6; k++) B.vis(Assets.boxGeo(0.3, 3, 0.3), M.paint, 2050, 1.5, RUNWAY_Z + k * 4, { ...c, tint: 0xd02a2a });
}

// ---------------------------------------------------------------------------
// Control tower
// ---------------------------------------------------------------------------
function tower(B, M, x, z) {
  const h = 55, glass = new THREE.MeshStandardMaterial({ color: 0x24394a, roughness: 0.1, metalness: 0.7, emissive: 0x0a1218 });
  B.vis(Assets.cylGeo(5, 7, 12, 16), M.concPlain, x, 6, z, { ...c, tint: 0xd6d2c9 });
  B.vis(Assets.cylGeo(2.8, 3.4, h - 12, 16), M.concPlain, x, 12 + (h - 12) / 2, z, { ...c, tint: 0xe7e4dd });
  B.vis(Assets.cylGeo(5.6, 4.0, 3, 16), M.white, x, h + 1.5, z, { ...c, tint: 0xe9ebee });
  B.vis(Assets.cylGeo(6.2, 5.6, 4.2, 16), glass, x, h + 5.1, z, c);
  B.vis(Assets.cylGeo(6.8, 6.4, 1.2, 16), M.white, x, h + 7.8, z, { ...c, tint: 0xe9ebee });
  B.vis(Assets.cylGeo(0.15, 0.15, 7, 6), M.steel, x + 2, h + 11.9, z, { ...c, tint: 0xd02a2a });
}

// ---------------------------------------------------------------------------
// Lisbon round the airport
// ---------------------------------------------------------------------------
function town(B) {
  const mats = townMaterials();
  // Low hills under the city (flattened domes in the grass colour)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Assets.hash(i, 1, 21) * 0.3, d = 1500 + Assets.hash(i, 2, 21) * 900;
    const r = 500 + Assets.hash(i, 3, 21) * 500;
    B.vis(Assets.sphGeo(1, 16, 8), B.mats.grass, Math.cos(a) * d, -r * 0.08, Math.sin(a) * d, { sx: r, sy: r * 0.14 + 40, sz: r * 0.8, tint: 0x8f9a62, ...c });
  }
  const hill = (x, z) => {
    let y = 0;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Assets.hash(i, 1, 21) * 0.3, d = 1500 + Assets.hash(i, 2, 21) * 900;
      const r = 500 + Assets.hash(i, 3, 21) * 500, hx = (x - Math.cos(a) * d) / r, hz = (z - Math.sin(a) * d) / (r * 0.8);
      const k = 1 - hx * hx - hz * hz;
      if (k > 0) y = Math.max(y, -r * 0.08 + (r * 0.14 + 40) * Math.sqrt(k));
    }
    return y;
  };
  // Blocks on a jittered grid, outside the airfield (the runway strip and the terminal area stay clear)
  const step = 46;
  for (let gz = -2400; gz <= 2400; gz += step) for (let gx = -2600; gx <= 2600; gx += step) {
    const r = (k) => Assets.hash(Math.round(gx / step) + 1000, Math.round(gz / step) + 1000, 300 + k);
    const x = gx + (r(1) - 0.5) * 18, z = gz + (r(2) - 0.5) * 18, d = Math.hypot(x, z);
    if (d < 420 || d > 2300) continue;
    if (z > -80 && z < 300 && Math.abs(x) < 2300) continue;               // taxiway, runway and their strips
    if (z > -200 && z <= -80 && x > -320 && x < 260) continue;            // behind the terminal: car parks
    if (r(3) > 0.55 + Math.min(0.3, (d - 420) / 2000)) continue;
    const g = hill(x, z), ry = (r(4) - 0.5) * 0.5 + (Math.abs(x) > Math.abs(z) ? Math.PI / 2 : 0);
    const f = B.frame(x, z, ry), size = 14 + r(5) * 12;
    if (r(6) < 0.4) {
      const storeys = 6 + Math.floor(r(7) * 9), H = storeyHeight(storeys), w = size * 1.4, dd = size * 0.8;
      f.vis(Assets.boxGeo(w, H + 4, dd), mats.modern, 0, g - 4 + (H + 4) / 2, 0, { tint: MODERN[Math.floor(r(8) * MODERN.length)], groundY: g, ...c });
      f.vis(Assets.boxGeo(w + 0.5, 0.6, dd + 0.5), mats.flat, 0, g + H + 0.3, 0, { tint: 0x8d8a84, ...c });
    } else {
      const storeys = 3 + Math.floor(r(7) * 4), H = storeyHeight(storeys), w = size, dd = size * 0.8;
      f.vis(Assets.boxGeo(w, H + 4, dd), mats.facade, 0, g - 4 + (H + 4) / 2, 0, { tint: PASTELS[Math.floor(r(8) * PASTELS.length)], groundY: g, ...c });
      f.vis(houseRoof(), mats.roof, 0, g + H, 0, { sx: w + 0.6, sy: Math.min(w, dd) * 0.3, sz: dd + 0.6, tint: ROOFS[Math.floor(r(9) * ROOFS.length)], ...c });
    }
  }
}
