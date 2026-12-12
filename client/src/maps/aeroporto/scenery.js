/**
 * Everything beyond the play area, built without shadows: the terminal running
 * on east and west with the next stands and their jet bridges, the taxiway and
 * the runway (markings and edge lights), the control tower behind the
 * terminal, and Lisbon all round the airport: blocks of flats and old houses
 * on low hills, and the suburbs' towers further out.
 *
 * Where things stand comes from the site plan (site.js), surveyed from the real airport.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { STANDS_X } from './a321.js';
import { TERMINAL, grassAround } from './apron.js';
import { airportCity } from './city.js';
import { BUILDINGS, FIELDS, LANE, LINKS, RUNWAY, TAXIWAY, TOWER, paved } from './site.js';

const c = { cast: false };

export function scenery(B, M) {
  terminalWings(B, M);
  airfield(B, M);
  siteBuildings(B, M);
  tower(B, M, TOWER.x, TOWER.z, TOWER.h);
  airportCity(B, M);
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
  const RZ = RUNWAY.z, TZ = TAXIWAY.z, RX0 = RUNWAY.x0, RX1 = RUNWAY.x1;
  const pave = ([x0, x1, z0, z1], tint) => B.vis(Assets.boxGeo(x1 - x0, 0.1, z1 - z0), M.asphalt, (x0 + x1) / 2, 0.0, (z0 + z1) / 2, { ...c, tint });
  const taxi = [TAXIWAY.x0, TAXIWAY.x1, TZ - TAXIWAY.w / 2, TZ + TAXIWAY.w / 2];
  [LANE, taxi, ...LINKS].forEach((r) => pave(r, 0x8e8c88));
  pave([RX0, RX1, RZ - RUNWAY.paved / 2, RZ + RUNWAY.paved / 2], 0x6f6d6a);
  FIELDS.forEach((f) => grassAround(B, M, f, paved()));
  // Centre lines (yellow) of the taxiway, the lane and the links, and the hold lines before the runway
  const laneZ = (LANE[2] + LANE[3]) / 2, y = 0.06;
  B.line(TAXIWAY.x0, TZ, TAXIWAY.x1 - 20, TZ, 0.4, M.yellow, y);
  B.line(LANE[0], laneZ, LANE[1], laneZ, 0.4, M.yellow, y);
  LINKS.forEach(([x0, x1, z0, z1], i) => {
    const x = (x0 + x1) / 2, toRunway = z1 === RZ - RUNWAY.paved / 2;
    B.line(x, z0 === LANE[3] ? laneZ : z0 - 12, x, toRunway ? z1 : z1 + 11, 0.4, M.yellow, y);
    if (toRunway) [3, 4].forEach((d) => B.line(x0, z1 - d, x1, z1 - d, 0.35, M.yellow, y));
    if (i === 0 || i === 1) B.line(x, laneZ, x, 60, 0.3, M.yellow, 0.07);
  });
  // The runway: edges, centre line, thresholds, touchdown zones
  [-22.5, 22.5].forEach((dz) => B.line(RX0, RZ + dz, RX1, RZ + dz, 0.9, M.whiteLine, y));
  for (let x = RX0 + 80; x < RX1 - 80; x += 50) B.line(x, RZ, x + 30, RZ, 0.9, M.whiteLine, y);
  [[RX0, 1], [RX1, -1]].forEach(([end, s]) => {
    for (let k = -7; k <= 7; k++) if (k) B.line(end + s * 8, RZ + k * 2.8, end + s * 38, RZ + k * 2.8, 1.8, M.whiteLine, y);
    [300, 450].forEach((d) => [-1, 1].forEach((dz) => B.line(end + s * d, RZ + dz * 9, end + s * (d + 45), RZ + dz * 9, 4, M.whiteLine, y)));
  });
  // Edge lights (runway white, taxiway blue) and the approach lights before the south threshold
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d6, emissiveIntensity: 1.2 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x9ec5ff, emissive: 0x2f6bff, emissiveIntensity: 1.4 });
  const geo = Assets.boxGeo(0.4, 0.35, 0.4), open = (x, z) => !LINKS.some((l) => x > l[0] - 1 && x < l[1] + 1 && Math.abs(z - (l[2] + l[3]) / 2) < (l[3] - l[2]) / 2 + 3);
  for (let x = RX0; x <= RX1; x += 60) [-24, 24].forEach((dz) => { if (dz > 0 || open(x, RZ - 31)) B.vis(geo, lamp, x, 0.2, RZ + dz, c); });
  for (let x = -1000; x <= 1000; x += 40) [-12.5, 12.5].forEach((dz) => { if (open(x, TZ + dz)) B.vis(geo, blue, x, 0.2, TZ + dz, c); });
  for (let x = RX1 + 30; x < RX1 + 420; x += 30) B.vis(Assets.boxGeo(0.6, 2.4, 6), lamp, x, 1.2, RZ, c);
  // Windsock between the taxiway and the runway, and the instrument landing system's antennas past the north end
  B.vis(Assets.cylGeo(0.12, 0.12, 6, 6), M.steel, 150, 3, 283, { ...c, tint: 0xd9dbdc });
  B.vis(Assets.getGeo('sock', () => new THREE.ConeGeometry(0.6, 3.2, 10, 1, true).rotateZ(Math.PI / 2)), M.paint, 151.8, 5.7, 283, { ...c, tint: 0xf26a1b });
  for (let k = -6; k <= 6; k++) B.vis(Assets.boxGeo(0.3, 3, 0.3), M.paint, RX0 - 150, 1.5, RZ + k * 4, { ...c, tint: 0xd02a2a });
}

// ---------------------------------------------------------------------------
// Terminal 2, the other hangars and the workshops, where they really stand (site.js)
// ---------------------------------------------------------------------------
function siteBuildings(B, M) {
  const glass = new THREE.MeshStandardMaterial({ color: 0x3c5466, roughness: 0.15, metalness: 0.6, emissive: 0x0b1116 });
  BUILDINGS.forEach(({ id, x0, x1, z0, z1, h }) => {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    if (id === 't2') {
      B.vis(Assets.boxGeo(w, h, d), M.concPlain, x, h / 2, z, { ...c, tint: 0xd8d4cb });
      B.vis(Assets.boxGeo(w + 0.4, 3, d + 0.4), glass, x, 5.2, z, c);
      B.vis(Assets.boxGeo(w + 1.2, 0.6, d + 1.2), M.white, x, h + 0.3, z, { ...c, tint: 0xd5d3cc });
      return;
    }
    // A shed with its doors on the runway side (+Z), a low barrel roof and a band under the eaves
    B.vis(Assets.boxGeo(w, h, d), M.corr, x, h / 2, z, { ...c, tint: 0xd2d4d6, uv: 3 });
    B.vis(Assets.getGeo('shedRoof', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2)), M.steel, x, h, z, { ...c, sx: w, sy: h * 0.36, sz: d, tint: 0xa9b0b6 });
    B.vis(Assets.boxGeo(w * 0.82, h * 0.72, 0.3), M.panel, x, h * 0.36, z1 + 0.1, { ...c, tint: 0xb9bfc4 });
    B.vis(Assets.boxGeo(w, 1.6, 0.3), M.paint, x, h * 0.86, z1 + 0.1, { ...c, tint: 0x1c8f4f });
  });
}

// ---------------------------------------------------------------------------
// Control tower
// ---------------------------------------------------------------------------
/** h: to the top of the cab's roof. */
function tower(B, M, x, z, top) {
  const h = top - 8.4, glass = new THREE.MeshStandardMaterial({ color: 0x24394a, roughness: 0.1, metalness: 0.7, emissive: 0x0a1218 });
  B.vis(Assets.cylGeo(5, 7, 12, 16), M.concPlain, x, 6, z, { ...c, tint: 0xd6d2c9 });
  B.vis(Assets.cylGeo(2.8, 3.4, h - 12, 16), M.concPlain, x, 12 + (h - 12) / 2, z, { ...c, tint: 0xe7e4dd });
  B.vis(Assets.cylGeo(5.6, 4.0, 3, 16), M.white, x, h + 1.5, z, { ...c, tint: 0xe9ebee });
  B.vis(Assets.cylGeo(6.2, 5.6, 4.2, 16), glass, x, h + 5.1, z, c);
  B.vis(Assets.cylGeo(6.8, 6.4, 1.2, 16), M.white, x, h + 7.8, z, { ...c, tint: 0xe9ebee });
  B.vis(Assets.cylGeo(0.15, 0.15, 7, 6), M.steel, x + 2, h + 11.9, z, { ...c, tint: 0xd02a2a });
}
