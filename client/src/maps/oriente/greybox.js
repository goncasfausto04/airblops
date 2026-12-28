/**
 * The Oriente map's solids: every box in layout.js blocks what it shows, and those drawn piece by piece from the plan (the
 * platforms, the trees, the information boards) are drawn here through their own files. The rest have a file each that
 * draws them from the same plan: trains, wagons, cafe, post, bridge, escalators, cover, fittings. Also here: the mesh and
 * the unseen walls at the edges, and what is seen past them (the rest of the station, the street, the Airbus
 * office and AURA as plain blocks).
 *
 * API: solids(B), edges(B), outside(B)
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { infoBoard } from './boards.js';
import { wireMat } from './bridge.js';
import { SURFACE } from './cover.js';
import { WELLS } from './escalators.js';
import { AIRBUS, AURA, HX, HZ, PLAT, STATION, STREET, TREES, boxes } from './layout.js';
import { platform } from './platform.js';
import { farTree, tree } from './tree.js';

/** What each kind sounds like, and whether bullets and the minimap count it: what draws it is in the other files. */
const LOOK = {
  trainfloor: { map: false, surface: 'metal' }, trainwall: { surface: 'metal' }, cab: { surface: 'metal' }, gear: { surface: 'metal', map: false },
  seat: { surface: 'fabric' }, roof: { map: false, surface: 'metal' }, evac: { surface: 'metal' }, wagon: { surface: 'metal' }, wreck: { surface: 'metal' },
  lift: { surface: 'metal' }, well: { surface: 'metal' }, kiosk: { surface: 'metal' }, board: { surface: 'metal' },
  counter: { surface: 'wood' }, machine: { surface: 'metal' }, bench: { surface: 'fabric' }, table: { surface: 'wood' }, aircon: { surface: 'metal' },
  bridge: { map: false, surface: 'metal', topSurface: 'wood' },
};
const MESH = 3.4;         // the top of the mesh over the low walls
const POST = 0x5c6268;

/** The roof's edge beams a tree brings: two of its own, and those along the roof's own edge. */
const beams = (x, z) => ['+x', '+z', ...(z === STATION.rows[0] ? ['-z'] : []), ...(x < TREES - STATION.x ? ['-x'] : [])];

const middle = (b) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2, b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0];

export function* solids(B) {
  let n = 0;
  for (const b of boxes) {
    if (b.kind === 'platform') platform(B, b, false, b.z0 < 0 && b.z1 > 0 ? WELLS() : []);
    else if (b.kind === 'tree') {
      const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
      B.collider(x, (b.y0 + b.y1) / 2, z, b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, 0, { surface: 'metal' });
      tree(B, x, z, beams(x, z));
    } else if (b.kind === 'pane') B.pane(...middle(b));
    else if (b.kind !== 'stair') B.collider(...middle(b), 0, b.look ? { surface: SURFACE[b.look] } : LOOK[b.kind]);
    if (b.kind === 'board') infoBoard(B, b, n % 2 === 0);
    if (++n % 40 === 0) yield;
  }
}

export function edges(B) {
  const M = B.mats, steel = { tint: POST, cast: false }, h = MESH - 1.2, y = 1.2 + h / 2;
  // Mesh over the two low walls: the Airbus office is seen through the one at x = 34
  B.vis(Assets.boxGeo(0.02, h, HZ * 2), wireMat(), HX + 0.2, y, 0);
  B.vis(Assets.boxGeo(HX * 2, h, 0.02), wireMat(), 0, y, -HZ - 0.2);
  B.vis(Assets.boxGeo(0.08, 0.08, HZ * 2 + 0.08), M.steel, HX + 0.2, MESH + 0.04, 0, steel);
  B.vis(Assets.boxGeo(HX * 2, 0.08, 0.08), M.steel, 0, MESH + 0.04, -HZ - 0.2, steel);
  for (let z = -HZ; z <= HZ; z += HZ / 5) B.vis(Assets.boxGeo(0.08, h, 0.08), M.steel, HX + 0.2, y, z, steel);
  for (let x = -HX; x < HX; x += HX / 7) B.vis(Assets.boxGeo(0.08, h, 0.08), M.steel, x, y, -HZ - 0.2, steel);
  // Nobody leaves the play area, whatever they climb; bullets do. The south one fills the space behind the shut train
  const out = { map: false, shot: false }, evac = boxes.find((b) => b.kind === 'evac');
  B.collider(0, 6, -HZ - 0.5, HX * 2 + 4, 12, 1, 0, out);
  B.collider(0, 6, evac.z0 + 2.5, HX * 2 + 4, 12, 4.8, 0, out);
  for (const s of [-1, 1]) B.collider(s * (HX + 0.5), 6, 0, 1, 12, HZ * 2 + 4, 0, out);
}

/** A block with the given outline ([x, z] corners) from y0 up. */
function prism(B, outline, y0, h, tint) {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  B.vis(new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }), B.mats.concPlain, 0, y0, 0, { rx: -Math.PI / 2, tint, cast: false, ao: false });
}

export function outside(B) {
  const M = B.mats, far = { cast: false, ao: false }, L = 130;
  // The station's viaduct, only its sides: track.js lays the ballast over it, and the escalators' hall is inside
  for (const s of [-1, 1]) {
    B.vis(Assets.boxGeo(L * 2, -STREET - 0.1, 0.2), M.concPlain, 0, STREET / 2 - 0.05, 6 + s * 39.8, { ...far, tint: 0xa9a59c });
    B.vis(Assets.boxGeo(0.2, -STREET - 0.1, 79.4), M.concPlain, s * (L - 0.1), STREET / 2 - 0.05, 6, { ...far, tint: 0xa9a59c });
  }
  B.vis(B.plane(900, 900), M.concrete, 0, STREET, 0, { ...far, tint: 0x9b9c9b });
  // The platforms and the roof go on past both ends, and there is a fourth platform behind the shut train. The sun
  // comes from +x and +z, so the first trees on those sides throw their shadow into the map and are whole ones
  for (const z of STATION.rows) {
    const on = (x0, x1) => platform(B, { x0, x1, y0: 0, y1: PLAT, z0: z - STATION.wide / 2, z1: z + STATION.wide / 2 }, true);
    if (z > HZ) on(-STATION.x, STATION.x); else { on(HX + 0.4, STATION.x); on(-STATION.x, -HX - 0.4); }
    for (let x = TREES / 2 - STATION.x; x < STATION.x; x += TREES) {
      if (z < HZ && Math.abs(x) < HX) continue;
      (x > -HX && x < HX + TREES ? tree : farTree)(B, x, z, beams(x, z));
    }
  }
  // The office and AURA, one block per storey in two greys so their height can be counted
  for (const [{ storey, parts }, a, b] of [[AIRBUS, 0xb08c62, 0x86a7a5], [AURA, 0x8c4a38, 0xa8604b]]) {
    for (const p of parts) for (let i = 0; i < p.storeys; i++) prism(B, p.outline, STREET + i * storey, storey, i % 2 ? b : a);
  }
}
