/**
 * Everything beyond the play area, built without shadows: the taxiways and the runway (markings, lights) on their
 * lawn, the other hangars, Terminal 2, the control tower and its fire station, and Lisbon on the side you
 * can see (city.js, skyline.js).
 *
 * Where things stand comes from the site plan (site.js), surveyed from the real airport.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { thin } from '../../world/light-shaders.js';
import { grassAround } from './apron.js';
import { airportCity } from './city.js';
import { shed, terminal2 } from './sheds.js';
import { BUILDINGS, FIELDS, LANDSIDE, LANE, LINKS, RUNWAY, TAXIWAY, paved } from './site.js';
import { skyline } from './skyline.js';
import { fireStation, tower } from './tower.js';

const c = { cast: false };

export function* scenery(B, M) {
  airfield(B, M); yield;
  const at = (id) => BUILDINGS.find((b) => b.id === id);
  terminal2(B, M, at('t2')); yield;
  shed(B, M, { ...at('hangar5'), doors: 6 });
  shed(B, M, { ...at('hangarNorth'), doors: 16 });
  shed(B, M, { ...at('tapMaintenance'), doors: 5 }); yield;
  fireStation(B, M, at('fireStation'));
  tower(B, M); yield;
  skyline(B, M, yield* airportCity(B, M));
}

// ---------------------------------------------------------------------------
// Taxiway and runway
// ---------------------------------------------------------------------------
function airfield(B, M) {
  const RZ = RUNWAY.z, TZ = TAXIWAY.z, RX0 = RUNWAY.x0, RX1 = RUNWAY.x1;
  const pave = ([x0, x1, z0, z1], tint) => B.vis(Assets.boxGeo(x1 - x0, 0.1, z1 - z0), M.asphalt, (x0 + x1) / 2, 0.0, (z0 + z1) / 2, { ...c, tint });
  const taxi = [TAXIWAY.x0, TAXIWAY.x1, TZ - TAXIWAY.w / 2, TZ + TAXIWAY.w / 2];
  [LANE, taxi, ...LINKS, ...LANDSIDE].forEach((r) => pave(r, 0x8e8c88));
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
  const sock = thin(new THREE.MeshStandardMaterial({ color: 0xf26a1b, roughness: 0.95, side: THREE.DoubleSide }), 0.35);
  B.vis(Assets.getGeo('sock', () => new THREE.ConeGeometry(0.6, 3.2, 10, 1, true).rotateZ(Math.PI / 2)), sock, 151.8, 5.7, 283, c);
  for (let k = -6; k <= 6; k++) B.vis(Assets.boxGeo(0.3, 3, 0.3), M.paint, RX0 - 150, 1.5, RZ + k * 4, { ...c, tint: 0xd02a2a });
}
